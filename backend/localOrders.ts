import express from 'express';
import crypto from 'node:crypto';
import type { Pool } from 'pg';
import { localSessionToken } from './localAuthRoutes';
import { resolveLocalSession } from './localAuth';
import { logError, logInfo, logWarn, resolveClientIp, sendErrorResponse } from './logger';
import { classifyOrderDbError } from './phase1Security';
import {
  canTransitionOrderStatus,
  formatReadableInvoiceNumber,
  isKnownOrderStatus,
  resolveInitialPaymentStatus,
  shouldReleaseCouponOnCancel,
} from './phase2Validation';
import { dispatchOrderNotificationSms, type OrderSmsEventType } from './smsService';
import { dispatchTransactionalEmail, normalizeEmailAddress } from './emailService';
import { validateFullAddressInput, validateReceiptNumber } from '../src/utils/addressValidation';
import { resolveEffectiveDiscount } from '../src/utils/discount';
import { resolveProductOrderingRules } from '../src/utils/productCategories';
import { calculateCouponDiscount, normalizeCouponCode } from '../src/utils/coupon';
import { INPUT_LIMITS, sanitizePlainText } from './inputValidation';

const ORDER_STATUS_FA: Record<string, string> = {
  pending_payment: 'در انتظار تایید پرداخت',
  submitted: 'ثبت‌شده',
  processing: 'در حال آماده‌سازی',
  completed: 'تکمیل و ارسال‌شده',
  cancelled: 'لغوشده',
};

const orderCreateBuckets = new Map<string, number[]>();
function checkOrderCreateRateLimit(req: express.Request, res: express.Response, next: express.NextFunction) {
  const now = Date.now();
  const windowMs = 15 * 60_000;
  const max = 20;
  const cutoff = now - windowMs;
  const key = `order-create:${resolveClientIp(req)}`;
  const recent = (orderCreateBuckets.get(key) || []).filter((ts) => ts > cutoff);
  if (recent.length >= max) {
    orderCreateBuckets.set(key, recent);
    const retryAfterSec = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    logWarn({ category: 'order', action: 'ORDER_RATE_LIMITED', message: 'Order creation rate limit reached', statusCode: 429 }, req);
    return sendErrorResponse(res, 429, 'تعداد درخواست‌های ثبت سفارش بیش از حد مجاز است. لطفاً چند دقیقه بعد تلاش کنید.');
  }
  recent.push(now);
  orderCreateBuckets.set(key, recent);
  if (orderCreateBuckets.size > 5000) {
    for (const [k, list] of orderCreateBuckets) {
      if (!list.length || list[list.length - 1] <= cutoff) orderCreateBuckets.delete(k);
    }
  }
  return next();
}

async function notifyOrderEventNonBlocking(
  pool: Pool,
  orderId: string,
  event: OrderSmsEventType,
  extra?: { statusLabel?: string; adminNote?: string }
): Promise<void> {
  try {
    const res = await pool.query(
      `SELECT o.invoice_number, o.customer_name, o.customer_phone, o.total_amount, o.status,
              u.email, u.phone_number, u.display_name
       FROM public.orders o
       LEFT JOIN public.users u ON u.uid = o.user_id
       WHERE o.id = $1`,
      [orderId]
    );
    if (!res.rowCount) return;
    const row = res.rows[0];
    const targetPhone = row.customer_phone || row.phone_number || '';
    const statusLabel = extra?.statusLabel || ORDER_STATUS_FA[String(row.status)] || String(row.status);

    if (targetPhone) {
      dispatchOrderNotificationSms({
        rawPhone: targetPhone,
        event,
        invoiceNumber: row.invoice_number,
        statusLabel,
      }).catch((err) => {
        logWarn({
          category: 'order',
          action: 'ORDER_SMS_FAILED',
          message: `Order SMS notification failed (${event}): ${err?.message || 'unknown'}`,
          meta: { orderId, event },
        });
      });
    }

    const emailInfo = row.email ? normalizeEmailAddress(String(row.email)) : null;
    if (emailInfo) {
      const purpose =
        event === 'order_created'
          ? 'order_created'
          : event === 'payment_verified'
            ? 'order_payment_verified'
            : event === 'payment_rejected'
              ? 'order_payment_rejected'
              : 'order_status_updated';
      dispatchTransactionalEmail({
        to: emailInfo.email,
        maskedTo: emailInfo.masked,
        purpose,
        userName: row.customer_name || row.display_name || undefined,
        invoiceNumber: row.invoice_number,
        orderStatusLabel: statusLabel,
        orderTotalAmount: Number(row.total_amount || 0),
        adminNote: extra?.adminNote,
      }).catch((err) => {
        logWarn({
          category: 'order',
          action: 'ORDER_EMAIL_FAILED',
          message: `Order email notification failed (${event}): ${err?.message || 'unknown'}`,
          meta: { orderId, event },
        });
      });
    }
  } catch (err: any) {
    logWarn({
      category: 'order',
      action: 'ORDER_NOTIFY_LOOKUP_FAILED',
      message: `Order notification lookup failed: ${err?.message || 'unknown'}`,
      meta: { orderId, event },
    });
  }
}

export function localOrdersRouter(pool: Pool) {
  const router = express.Router();

  // Admin & Seller: list orders (sellers only see orders containing their items, never card-to-card receipt numbers)
  router.get('/', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (!['admin', 'seller'].includes(actor.role)) return res.sendStatus(403);
      const reqLimit = Math.min(500, Math.max(1, Number.parseInt(String(req.query.limit || '250'), 10) || 250));
      const reqOffset = Math.max(0, Number.parseInt(String(req.query.offset || '0'), 10) || 0);
      const result = await pool.query(
        `SELECT o.id, o.invoice_number, o.user_id, o.customer_name, o.customer_phone,
                o.shipping_address, o.address_id, o.shipping_latitude, o.shipping_longitude, o.shipping_postal_code,
                o.notes, o.status, o.payment_method, o.payment_status,
                CASE WHEN $1 = 'admin' THEN o.receipt_number ELSE NULL END AS receipt_number,
                o.payment_reviewed_by, o.payment_reviewed_at, o.payment_admin_note,
                o.created_at,
                COALESCE(o.subtotal_amount, SUM(i.unit_price * i.quantity)) AS subtotal_amount,
                o.coupon_code,
                COALESCE(o.coupon_discount_amount, 0) AS coupon_discount_amount,
                o.total_amount AS order_total_amount,
                CASE WHEN $1 = 'admin' THEN o.total_amount ELSE SUM(i.unit_price * i.quantity) END AS total_amount,
                o.return_request_status, o.return_request_type, o.return_reason,
                o.return_admin_note, o.return_requested_at, o.return_resolved_at,
                json_agg(
                  json_build_object(
                    'id', i.id,
                    'product_id', i.product_id,
                    'product_title', i.product_title,
                    'product_image_url', p.image_url,
                    'variant_id', i.variant_id,
                    'variant_label', i.variant_label,
                    'seller_id', i.seller_id,
                    'quantity', i.quantity,
                    'unit_price', i.unit_price
                  ) ORDER BY i.id
                ) AS items
         FROM public.orders o
         JOIN public.order_items i ON i.order_id = o.id
         LEFT JOIN public.products p ON p.id = i.product_id
         WHERE ($1 = 'admin' OR i.seller_id = $2)
         GROUP BY o.id
         ORDER BY o.created_at DESC
         LIMIT $3 OFFSET $4`,
        [actor.role, actor.uid, reqLimit, reqOffset]
      );
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ orders: result.rows });
    } catch (err) {
      logError({ category: 'order', action: 'LIST_ORDERS_FAILED', message: 'Failed to list orders', statusCode: 503 }, err, req);
      return sendErrorResponse(res, 503, 'Orders unavailable.');
    }
  });

  // Buyer: list signed-in customer's own orders
  router.get('/my', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      const result = await pool.query(
        `SELECT o.id, o.invoice_number, o.user_id, o.customer_name, o.customer_phone,
                o.shipping_address, o.address_id, o.shipping_latitude, o.shipping_longitude, o.shipping_postal_code,
                o.notes, o.status, o.payment_method, o.payment_status, o.receipt_number,
                o.payment_reviewed_by, o.payment_reviewed_at, o.payment_admin_note,
                o.created_at,
                COALESCE(o.subtotal_amount, o.total_amount) AS subtotal_amount,
                o.coupon_code,
                COALESCE(o.coupon_discount_amount, 0) AS coupon_discount_amount,
                o.total_amount,
                o.return_request_status, o.return_request_type, o.return_reason,
                o.return_admin_note, o.return_requested_at, o.return_resolved_at,
                COALESCE(
                  json_agg(
                    json_build_object(
                      'id', i.id,
                      'product_id', i.product_id,
                      'product_title', i.product_title,
                      'product_image_url', p.image_url,
                      'variant_id', i.variant_id,
                      'variant_label', i.variant_label,
                      'seller_id', i.seller_id,
                      'quantity', i.quantity,
                      'unit_price', i.unit_price
                    ) ORDER BY i.id
                  ) FILTER (WHERE i.id IS NOT NULL),
                  '[]'::json
                ) AS items
         FROM public.orders o
         LEFT JOIN public.order_items i ON i.order_id = o.id
         LEFT JOIN public.products p ON p.id = i.product_id
         WHERE o.user_id = $1
         GROUP BY o.id
         ORDER BY o.created_at DESC
         LIMIT 200`,
        [actor.uid]
      );
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ orders: result.rows });
    } catch (err) {
      logError({ category: 'order', action: 'MY_ORDERS_FAILED', message: 'Failed to list customer orders', statusCode: 503 }, err, req);
      return sendErrorResponse(res, 503, 'Orders unavailable.');
    }
  });

  router.get('/customer-stats', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);
      const result = await pool.query('SELECT user_id, count(*)::int AS count, sum(total_amount) AS total_amount FROM public.orders WHERE user_id IS NOT NULL GROUP BY user_id');
      return res.json({ stats: result.rows });
    } catch (err) {
      logError({ category: 'order', action: 'CUSTOMER_STATS_FAILED', message: 'Failed to compute order stats', statusCode: 503 }, err, req);
      return sendErrorResponse(res, 503, 'Order statistics unavailable.');
    }
  });

  // Admin: update order status with strict state machine & coupon release on cancel
  router.patch('/:id/status', async (req, res) => {
    const status = req.body?.status;
    if (!isKnownOrderStatus(status)) {
      return sendErrorResponse(res, 400, 'وضعیت انتخاب‌شده معتبر نیست.');
    }
    const client = await pool.connect().catch((err) => {
      logError({ category: 'order', action: 'DB_CONNECT_FAILED', message: 'Pool connect failed in status update', statusCode: 503 }, err, req);
      return null;
    });
    if (!client) return sendErrorResponse(res, 503, 'Database unavailable.');
    try {
      const actor = await resolveLocalSession(client, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);

      await client.query('BEGIN');
      const found = await client.query(
        'SELECT id, status, payment_method, payment_status FROM public.orders WHERE id = $1 FOR UPDATE',
        [req.params.id]
      );
      if (!found.rowCount) {
        await client.query('ROLLBACK');
        return res.sendStatus(404);
      }
      const order = found.rows[0];
      const transition = canTransitionOrderStatus(order.status, status);
      if (!transition.allowed) {
        await client.query('ROLLBACK');
        return sendErrorResponse(res, 409, transition.error || 'تغییر وضعیت مجاز نیست.');
      }
      if (
        order.payment_method === 'card_to_card' &&
        order.payment_status !== 'verified' &&
        (status === 'submitted' || status === 'processing' || status === 'completed')
      ) {
        await client.query('ROLLBACK');
        return sendErrorResponse(res, 409, 'پیش از تایید رسید پرداخت کارت‌به‌کارت، تغییر به این وضعیت مجاز نیست. ابتدا پرداخت را تایید کنید.');
      }

      const updated = await client.query(
        'UPDATE public.orders SET status = $1 WHERE id = $2 RETURNING status',
        [status, req.params.id]
      );
      if (shouldReleaseCouponOnCancel(order.status, status)) {
        await client.query('DELETE FROM public.coupon_redemptions WHERE order_id = $1', [order.id]);
      }
      await client.query('COMMIT');

      logInfo({
        category: 'order',
        action: 'ORDER_STATUS_UPDATED',
        message: `Order status changed from ${order.status} to ${status}`,
        userId: actor.uid,
        meta: { orderId: req.params.id, prevStatus: order.status, nextStatus: status },
      }, req);
      void notifyOrderEventNonBlocking(pool, req.params.id, 'order_status_updated', {
        statusLabel: ORDER_STATUS_FA[status] || status,
      });
      return res.json({ status: updated.rows[0].status });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      logError({ category: 'order', action: 'UPDATE_STATUS_FAILED', message: 'Failed to update order status', statusCode: 503, meta: { orderId: req.params.id } }, err, req);
      return sendErrorResponse(res, 503, 'Order status could not be updated.');
    } finally {
      client.release();
    }
  });

  // Admin: verify or reject card-to-card payment receipt
  router.patch('/:id/payment-status', async (req, res) => {
    const { decision, adminNote = '' } = req.body || {};
    const noteRes = sanitizePlainText(adminNote ?? '', INPUT_LIMITS.message, { multiline: true });
    if ((decision !== 'verified' && decision !== 'rejected') || !noteRes.ok) {
      return sendErrorResponse(res, 400, noteRes.reason || 'نتیجه بررسی پرداخت یا یادداشت ادمین معتبر نیست.');
    }
    const cleanAdminNote = noteRes.value;

    const client = await pool.connect().catch((err) => {
      logError({ category: 'order', action: 'DB_CONNECT_FAILED', message: 'Pool connect failed in payment review', statusCode: 503 }, err, req);
      return null;
    });
    if (!client) return sendErrorResponse(res, 503, 'Database unavailable.');
    try {
      const actor = await resolveLocalSession(client, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);

      await client.query('BEGIN');
      const found = await client.query(
        'SELECT id, status, payment_method, payment_status FROM public.orders WHERE id = $1 FOR UPDATE',
        [req.params.id]
      );
      if (!found.rowCount) {
        await client.query('ROLLBACK');
        return res.sendStatus(404);
      }
      const order = found.rows[0];
      if (order.status === 'cancelled' || order.status === 'completed') {
        await client.query('ROLLBACK');
        return sendErrorResponse(res, 409, 'امکان تغییر وضعیت پرداخت برای سفارش تکمیل‌شده یا لغوشده وجود ندارد.');
      }
      if (order.payment_status !== 'pending_verification') {
        await client.query('ROLLBACK');
        return sendErrorResponse(res, 409, 'این سفارش در انتظار تایید پرداخت نیست.');
      }

      const now = Date.now();
      const noteValue = cleanAdminNote || null;
      const nextStatus =
        decision === 'verified'
          ? (order.status === 'pending_payment' ? 'submitted' : order.status)
          : 'cancelled';

      const updated = await client.query(
        `UPDATE public.orders
         SET payment_status = $1,
             status = $2,
             payment_reviewed_by = $3,
             payment_reviewed_at = $4,
             payment_admin_note = $5
         WHERE id = $6
         RETURNING id, status, payment_status, payment_reviewed_by, payment_reviewed_at, payment_admin_note`,
        [decision, nextStatus, actor.uid, now, noteValue, req.params.id]
      );

      if (decision === 'rejected' && shouldReleaseCouponOnCancel(order.status, nextStatus)) {
        await client.query('DELETE FROM public.coupon_redemptions WHERE order_id = $1', [order.id]);
      }
      await client.query('COMMIT');

      logInfo({
        category: 'order',
        action: decision === 'verified' ? 'ORDER_PAYMENT_VERIFIED' : 'ORDER_PAYMENT_REJECTED',
        message: `Admin ${decision} card-to-card payment for order ${req.params.id}`,
        userId: actor.uid,
        meta: { orderId: req.params.id, decision },
      }, req);
      void notifyOrderEventNonBlocking(
        pool,
        req.params.id,
        decision === 'verified' ? 'payment_verified' : 'payment_rejected',
        { adminNote: noteValue || undefined }
      );
      return res.json({ order: updated.rows[0] });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      logError({ category: 'order', action: 'PAYMENT_REVIEW_FAILED', message: 'Payment review failed', statusCode: 503, meta: { orderId: req.params.id } }, err, req);
      return sendErrorResponse(res, 503, 'بروزرسانی وضعیت پرداخت ناموفق بود.');
    } finally {
      client.release();
    }
  });

  // Buyer: submit cancel or return request on own order
  router.post('/:id/return-request', async (req, res) => {
    const { type, reason } = req.body || {};
    const reasonRes = sanitizePlainText(reason ?? '', INPUT_LIMITS.message, { multiline: true });
    if ((type !== 'cancel' && type !== 'return') || !reasonRes.ok || reasonRes.value.length < 4) {
      return res.status(400).json({ error: reasonRes.reason || 'نوع درخواست یا دلیل آن معتبر نیست (حداقل ۴ کاراکتر).' });
    }
    const cleanReason = reasonRes.value;

    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.is_suspended) return res.status(403).json({ error: 'حساب کاربری شما مسدود است.' });

      const found = await pool.query(
        'SELECT id, status, return_request_status FROM public.orders WHERE id = $1 AND user_id = $2',
        [req.params.id, actor.uid]
      );
      if (!found.rowCount) return res.sendStatus(404);
      const order = found.rows[0];

      if (order.status === 'cancelled') {
        return res.status(400).json({ error: 'این سفارش قبلاً لغو شده است.' });
      }
      if (order.return_request_status === 'pending' || order.return_request_status === 'approved') {
        return res.status(409).json({ error: 'برای این سفارش قبلاً درخواست فعال ثبت شده است.' });
      }
      if (type === 'cancel' && !['pending_payment', 'submitted', 'processing'].includes(order.status)) {
        return res.status(400).json({ error: 'فقط سفارش‌های در انتظار تایید، ثبت‌شده یا در حال بررسی قابل درخواست لغو هستند.' });
      }
      if (type === 'return' && order.status !== 'completed') {
        return res.status(400).json({ error: 'درخواست مرجوعی فقط برای سفارش‌های تکمیل‌شده و تحویل‌داده امکان‌پذیر است.' });
      }

      const now = Date.now();
      const updated = await pool.query(
        `UPDATE public.orders
         SET return_request_status = 'pending',
             return_request_type = $1,
             return_reason = $2,
             return_requested_at = $3,
             return_resolved_at = NULL,
             return_admin_note = NULL
         WHERE id = $4 AND user_id = $5
         RETURNING id, return_request_status, return_request_type, return_reason, return_admin_note, return_requested_at, return_resolved_at`,
        [type, cleanReason, now, req.params.id, actor.uid]
      );
      return res.json({ order: updated.rows[0] });
    } catch (err) {
      logError({ category: 'order', action: 'RETURN_REQUEST_FAILED', message: 'Return request submission failed', statusCode: 503, meta: { orderId: req.params.id } }, err, req);
      return sendErrorResponse(res, 503, 'ثبت درخواست ناموفق بود.');
    }
  });

  // Admin: approve or reject buyer's return/cancellation request
  router.patch('/:id/return-request', async (req, res) => {
    const { decision, adminNote = '' } = req.body || {};
    const noteRes = sanitizePlainText(adminNote ?? '', INPUT_LIMITS.message, { multiline: true });
    if ((decision !== 'approved' && decision !== 'rejected') || !noteRes.ok) {
      return res.status(400).json({ error: noteRes.reason || 'نتیجه بررسی یا یادداشت معتبر نیست.' });
    }
    const cleanAdminNote = noteRes.value;

    const client = await pool.connect().catch((err) => {
      logError({ category: 'order', action: 'DB_CONNECT_FAILED', message: 'Pool connect failed in return review', statusCode: 503 }, err, req);
      return null;
    });
    if (!client) return sendErrorResponse(res, 503, 'Database unavailable.');
    try {
      const actor = await resolveLocalSession(client, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);

      await client.query('BEGIN');
      const found = await client.query(
        'SELECT id, status, return_request_status, return_request_type FROM public.orders WHERE id = $1 FOR UPDATE',
        [req.params.id]
      );
      if (!found.rowCount) {
        await client.query('ROLLBACK');
        return res.sendStatus(404);
      }
      const order = found.rows[0];
      if (order.return_request_status !== 'pending') {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'این سفارش درخواست در انتظار بررسی ندارد.' });
      }

      const nextOrderStatus =
        decision === 'approved' && order.return_request_type === 'cancel' ? 'cancelled' : order.status;
      if (nextOrderStatus !== order.status) {
        const transition = canTransitionOrderStatus(order.status, nextOrderStatus);
        if (!transition.allowed) {
          await client.query('ROLLBACK');
          return sendErrorResponse(res, 409, transition.error || 'تغییر وضعیت سفارش مجاز نیست.');
        }
      }
      const now = Date.now();
      const updated = await client.query(
        `UPDATE public.orders
         SET return_request_status = $1,
             return_admin_note = $2,
             return_resolved_at = $3,
             status = $4
         WHERE id = $5
         RETURNING id, status, return_request_status, return_request_type, return_reason, return_admin_note, return_requested_at, return_resolved_at`,
        [
          decision,
          cleanAdminNote || null,
          now,
          nextOrderStatus,
          req.params.id,
        ]
      );
      if (shouldReleaseCouponOnCancel(order.status, nextOrderStatus)) {
        await client.query('DELETE FROM public.coupon_redemptions WHERE order_id = $1', [order.id]);
      }
      await client.query('COMMIT');
      if (nextOrderStatus !== order.status) {
        void notifyOrderEventNonBlocking(pool, req.params.id, 'order_status_updated', {
          statusLabel: ORDER_STATUS_FA[nextOrderStatus] || nextOrderStatus,
        });
      }
      return res.json({ order: updated.rows[0] });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      logError({ category: 'order', action: 'RETURN_REVIEW_FAILED', message: 'Return request review failed', statusCode: 503, meta: { orderId: req.params.id } }, err, req);
      return sendErrorResponse(res, 503, 'بروزرسانی وضعیت درخواست ناموفق بود.');
    } finally {
      client.release();
    }
  });

  router.post('/', checkOrderCreateRateLimit, async (req, res) => {
    const {
      addressId,
      paymentMethod,
      receiptNumber,
      items,
      requestKey,
      couponCode,
    } = req.body || {};

    const makeLineKey = (productId: string, variantId?: unknown) =>
      `${productId}::${typeof variantId === 'string' ? variantId.trim() : ''}`;
    const normalizedCouponCode =
      typeof couponCode === 'string' && couponCode.trim() ? normalizeCouponCode(couponCode) : null;
    const normalizedAddressId = typeof addressId === 'string' ? addressId.trim() : '';

    if (!normalizedAddressId || normalizedAddressId.length > 120) {
      return sendErrorResponse(res, 400, 'انتخاب یک آدرس ثبت‌شده به همراه موقعیت مکانی روی نقشه و کد پستی برای ثبت سفارش الزامی است.', {
        code: 'ADDRESS_REQUIRED',
      });
    }

    if (!['cod', 'card_to_card'].includes(paymentMethod)) {
      return sendErrorResponse(res, 400, 'روش پرداخت انتخاب‌شده معتبر نیست.');
    }

    let normalizedReceipt: string | null = null;
    if (paymentMethod === 'card_to_card') {
      const receiptCheck = validateReceiptNumber(receiptNumber);
      if (!receiptCheck.valid) {
        return sendErrorResponse(res, 400, receiptCheck.error || 'شماره پیگیری پرداخت کارت‌به‌کارت معتبر نیست.');
      }
      normalizedReceipt = receiptCheck.normalized;
    }

    if (
      (normalizedCouponCode != null && normalizedCouponCode.length > 40) ||
      !Array.isArray(items) ||
      items.length < 1 ||
      items.length > 100 ||
      items.some(
        (item) =>
          !item ||
          typeof item.product_id !== 'string' ||
          item.product_id.length > 120 ||
          (item.variant_id != null && (typeof item.variant_id !== 'string' || item.variant_id.length > 120)) ||
          !Number.isSafeInteger(item.quantity) ||
          item.quantity < 1 ||
          item.quantity > 100 ||
          !Number.isSafeInteger(item.expected_price) ||
          item.expected_price < 0
      ) ||
      new Set(items.map((item) => makeLineKey(item.product_id, item.variant_id))).size !== items.length ||
      typeof requestKey !== 'string' ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(requestKey)
    ) {
      return sendErrorResponse(res, 400, 'اطلاعات سفارش معتبر نیست.');
    }

    const client = await pool.connect().catch((err) => {
      logError({ category: 'order', action: 'DB_CONNECT_FAILED', message: 'Pool connect failed while saving order', statusCode: 503 }, err, req);
      return null;
    });
    if (!client) return sendErrorResponse(res, 503, 'Database unavailable.');

    try {
      const token = localSessionToken(req);
      const user = token ? await resolveLocalSession(client, token) : null;
      if (!user) {
        return sendErrorResponse(res, 401, 'برای ثبت نهایی سفارش، ابتدا باید وارد حساب کاربری خود شوید.', {
          code: 'AUTH_REQUIRED',
        });
      }
      if (user.is_suspended) {
        return sendErrorResponse(res, 403, 'حساب کاربری شما مسدود است.');
      }

      await client.query('BEGIN');
      const keyHash = crypto.createHash('sha256').update(requestKey).digest('hex');
      const fingerprint = crypto
        .createHash('sha256')
        .update(
          JSON.stringify({
            addressId: normalizedAddressId,
            paymentMethod,
            receiptNumber: normalizedReceipt ?? '',
            couponCode: normalizedCouponCode,
            items,
            userId: user.uid,
          })
        )
        .digest('hex');

      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [keyHash]);
      const existing = await client.query(
        `SELECT invoice_number, status, payment_status, total_amount, subtotal_amount, coupon_code, coupon_discount_amount, request_fingerprint
         FROM public.orders WHERE request_key_hash = $1`,
        [keyHash]
      );
      if (existing.rowCount) {
        if (existing.rows[0].request_fingerprint !== fingerprint) {
          await client.query('ROLLBACK');
          return res.status(409).json({ code: 'ORDER_REQUEST_MISMATCH', error: 'Order request does not match the original.' });
        }
        await client.query('COMMIT');
        return res.json({
          invoice_number: existing.rows[0].invoice_number,
          status: existing.rows[0].status,
          payment_status: existing.rows[0].payment_status,
          total_amount: Number(existing.rows[0].total_amount),
          subtotal_amount: existing.rows[0].subtotal_amount == null ? Number(existing.rows[0].total_amount) : Number(existing.rows[0].subtotal_amount),
          coupon_code: existing.rows[0].coupon_code || null,
          coupon_discount_amount: Number(existing.rows[0].coupon_discount_amount || 0),
        });
      }

      // Verify saved address belongs to user and includes map coordinates + valid 10-digit postal code
      const addressRes = await client.query(
        `SELECT id, label, recipient_name, recipient_phone, province, city, address, postal_code, latitude, longitude
         FROM public.user_addresses
         WHERE id = $1 AND user_id = $2`,
        [normalizedAddressId, user.uid]
      );
      if (!addressRes.rowCount) {
        await client.query('ROLLBACK');
        return sendErrorResponse(res, 400, 'آدرس انتخاب‌شده یافت نشد. لطفاً ابتدا آدرس خود را در دفترچه آدرس ثبت کنید.', {
          code: 'ADDRESS_REQUIRED',
        });
      }
      const savedAddressRow = addressRes.rows[0];
      const addrCheck = validateFullAddressInput({
        label: savedAddressRow.label,
        recipientName: savedAddressRow.recipient_name,
        recipientPhone: savedAddressRow.recipient_phone,
        province: savedAddressRow.province,
        city: savedAddressRow.city,
        address: savedAddressRow.address,
        postalCode: savedAddressRow.postal_code,
        latitude: savedAddressRow.latitude,
        longitude: savedAddressRow.longitude,
      });
      if (!addrCheck.valid || !addrCheck.data) {
        await client.query('ROLLBACK');
        return sendErrorResponse(res, 400, addrCheck.error || 'آدرس انتخاب‌شده ناقص است. لطفاً موقعیت نقشه و کد پستی ۱۰ رقمی را تکمیل کنید.', {
          code: 'ADDRESS_INCOMPLETE',
        });
      }
      const verifiedAddr = addrCheck.data;
      const canonicalShippingAddress = `${verifiedAddr.province}، ${verifiedAddr.city}، ${verifiedAddr.address} (کد پستی: ${verifiedAddr.postalCode})`;

      const identifiers = Array.from(new Set(items.map((item) => item.product_id))).sort();
      const products = await client.query(
        `SELECT p.id, p.seller_id, p.title_fa, p.title_en, p.price, p.approved, p.moderation_status, p.stock_status, p.collection_id,
                p.category, p.category_slug, p.tags, p.material, p.description_fa, p.description_en,
                p.unit_label_fa, p.unit_label_en, p.max_order_qty, p.size_variants,
                p.discount_percent, p.discount_starts_at, p.discount_ends_at, p.discount_updated_at,
                c.discount_percent AS col_discount_percent, c.discount_starts_at AS col_discount_starts_at,
                c.discount_ends_at AS col_discount_ends_at, c.discount_updated_at AS col_discount_updated_at,
                cat.slug AS cat_slug, cat.name_fa AS cat_name_fa, cat.name_en AS cat_name_en,
                cat.base_type AS cat_base_type, cat.price_inquiry_only AS cat_price_inquiry_only,
                cat.show_last_price_on_inquiry AS cat_show_last_price,
                cat.unit_label_fa AS cat_unit_label_fa, cat.unit_label_en AS cat_unit_label_en,
                cat.max_order_qty AS cat_max_order_qty, cat.has_size_variants AS cat_has_size_variants
         FROM public.products p
         LEFT JOIN public.store_collections c ON c.id = p.collection_id
         LEFT JOIN public.categories cat ON cat.slug = COALESCE(p.category_slug, p.category)
         WHERE p.id = ANY($1::text[])
         ORDER BY p.id
         FOR SHARE OF p`,
        [identifiers]
      );
      const byId = new Map<string, any>(products.rows.map((product) => [product.id, product]));
      if (identifiers.some((id) => !byId.has(id))) {
        await client.query('ROLLBACK');
        return res.status(409).json({
          code: 'ORDER_PRICE_CHANGED',
          error: 'برخی کالاهای سبد خرید دیگر در فروشگاه موجود نیستند. سبد خرید بروزرسانی می‌شود.',
        });
      }
      const nowMs = Date.now();
      const unitPricesByLineKey = new Map<string, number>();
      const variantLabelByLineKey = new Map<string, string | null>();
      let subtotal = 0;
      for (const item of items) {
        const product = byId.get(item.product_id);
        const lineKey = makeLineKey(item.product_id, item.variant_id);
        const catSlug = product.cat_slug || product.category_slug || product.category || 'rug';
        const effectiveCats = product.cat_slug
          ? [
              {
                id: catSlug,
                slug: catSlug,
                nameFa: product.cat_name_fa || '',
                nameEn: product.cat_name_en || '',
                baseType: product.cat_base_type || product.category || 'rug',
                filtersConfig: [],
                hashtags: [],
                materialsConfig: [],
                sortOrder: 0,
                isActive: true,
                priceInquiryOnly: Boolean(product.cat_price_inquiry_only),
                showLastPriceOnInquiry: Boolean(product.cat_show_last_price),
                unitLabelFa: product.cat_unit_label_fa || undefined,
                unitLabelEn: product.cat_unit_label_en || undefined,
                maxOrderQty: product.cat_max_order_qty == null ? null : Number(product.cat_max_order_qty),
                hasSizeVariants: Boolean(product.cat_has_size_variants),
                createdAt: 0,
              },
            ]
          : undefined;
        const orderingRules = resolveProductOrderingRules(
          {
            titleFa: product.title_fa,
            titleEn: product.title_en,
            category: product.category,
            categorySlug: product.category_slug,
            tags: Array.isArray(product.tags) ? product.tags : [],
            material: product.material,
            descriptionFa: product.description_fa,
            descriptionEn: product.description_en,
            unitLabelFa: product.unit_label_fa,
            unitLabelEn: product.unit_label_en,
            maxOrderQty: product.max_order_qty == null ? null : Number(product.max_order_qty),
          },
          effectiveCats
        );
        if (orderingRules.priceInquiryOnly) {
          await client.query('ROLLBACK');
          return res.status(409).json({ error: 'کالاهای این دسته‌بندی فقط از طریق استعلام قیمت قابل ثبت هستند.' });
        }
        if (orderingRules.maxOrderQty != null && item.quantity > orderingRules.maxOrderQty) {
          await client.query('ROLLBACK');
          return res.status(400).json({
            error: `حداکثر تعداد مجاز سفارش برای «${product.title_fa}» برابر با ${orderingRules.maxOrderQty} ${orderingRules.unitLabelFa} است.`,
          });
        }
        const variants = Array.isArray(product.size_variants) ? product.size_variants : [];
        const requestedVariantId = typeof item.variant_id === 'string' && item.variant_id.trim() ? item.variant_id.trim() : null;
        let matchedVariant: any = null;
        if (requestedVariantId) {
          matchedVariant = variants.find((v: any) => v && v.id === requestedVariantId) || null;
          if (!matchedVariant) {
            await client.query('ROLLBACK');
            return res.status(400).json({ error: `اندازه انتخاب‌شده برای «${product.title_fa}» دیگر در دسترس نیست.` });
          }
        } else if (variants.length > 0 && product.cat_has_size_variants) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: `انتخاب اندازه محصول برای «${product.title_fa}» الزامی است.` });
        }
        const rawPrice = matchedVariant ? Number(matchedVariant.price) : Number(product.price);
        if (!product.approved || product.moderation_status === 'rejected' || product.stock_status !== 'in_stock' || (!matchedVariant && product.price === null) || !Number.isSafeInteger(rawPrice) || rawPrice < 0) {
          await client.query('ROLLBACK');
          return res.status(409).json({
            code: 'ORDER_PRICE_CHANGED',
            error: `وضعیت موجودی «${product.title_fa}» تغییر کرده است. سبد خرید با اطلاعات جدید بروزرسانی می‌شود.`,
          });
        }
        const effective = resolveEffectiveDiscount(
          {
            price: rawPrice,
            collectionId: product.collection_id,
            discountPercent: product.discount_percent,
            discountStartsAt: product.discount_starts_at,
            discountEndsAt: product.discount_ends_at,
            discountUpdatedAt: product.discount_updated_at,
          },
          product.collection_id
            ? {
                id: product.collection_id,
                discountPercent: product.col_discount_percent,
                discountStartsAt: product.col_discount_starts_at,
                discountEndsAt: product.col_discount_ends_at,
                discountUpdatedAt: product.col_discount_updated_at,
              }
            : null,
          nowMs
        );
        const finalUnitPrice = effective.finalPrice;
        if (finalUnitPrice === null || !Number.isSafeInteger(finalUnitPrice) || finalUnitPrice < 0 || finalUnitPrice !== item.expected_price) {
          await client.query('ROLLBACK');
          return res.status(409).json({
            code: 'ORDER_PRICE_CHANGED',
            error: 'قیمت یا تخفیف برخی کالاهای سبد خرید تغییر کرده است. قیمت‌های جدید بارگذاری شدند؛ لطفاً دوباره بررسی و ثبت کنید.',
          });
        }
        unitPricesByLineKey.set(lineKey, finalUnitPrice);
        variantLabelByLineKey.set(
          lineKey,
          matchedVariant ? String(matchedVariant.label || `${matchedVariant.widthCm}×${matchedVariant.heightCm}`) : null
        );
        subtotal += finalUnitPrice * item.quantity;
        if (!Number.isSafeInteger(subtotal)) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'Invalid order total.' });
        }
      }

      // Coupon validation, global max_total_uses & atomic 1-time per profile redemption
      let couponDiscountAmount = 0;
      let finalTotal = subtotal;
      let redeemedCouponId: string | null = null;

      if (normalizedCouponCode) {
        const couponRes = await client.query(
          'SELECT * FROM public.coupons WHERE upper(code) = $1 FOR UPDATE',
          [normalizedCouponCode]
        );
        if (!couponRes.rowCount) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'کد تخفیف واردشده معتبر نیست.' });
        }
        const coupon = couponRes.rows[0];
        if (!coupon.is_active) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'این کد تخفیف غیرفعال شده است.' });
        }
        if (coupon.starts_at != null && nowMs < Number(coupon.starts_at)) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'زمان اعتبار این کد تخفیف هنوز آغاز نشده است.' });
        }
        if (coupon.expires_at != null && nowMs > Number(coupon.expires_at)) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: 'مهلت اعتبار این کد تخفیف به پایان رسیده است.' });
        }
        if (coupon.max_total_uses != null) {
          const totalUsedRes = await client.query(
            'SELECT count(*)::int AS total_used FROM public.coupon_redemptions WHERE coupon_id = $1',
            [coupon.id]
          );
          const totalUsed = Number(totalUsedRes.rows[0]?.total_used || 0);
          if (totalUsed >= Number(coupon.max_total_uses)) {
            await client.query('ROLLBACK');
            return res.status(409).json({ error: 'ظرفیت استفاده از این کد تخفیف به پایان رسیده است.' });
          }
        }
        const alreadyUsed = await client.query(
          'SELECT 1 FROM public.coupon_redemptions WHERE coupon_id = $1 AND user_id = $2 LIMIT 1',
          [coupon.id, user.uid]
        );
        if (alreadyUsed.rowCount) {
          await client.query('ROLLBACK');
          return res.status(409).json({
            error: 'هر حساب کاربری تنها یک بار مجاز به استفاده از این کد تخفیف است.',
          });
        }
        const calc = calculateCouponDiscount(
          {
            discountType: coupon.discount_type === 'fixed' ? 'fixed' : 'percent',
            discountValue: Number(coupon.discount_value),
            maxDiscountAmount: coupon.max_discount_amount == null ? null : Number(coupon.max_discount_amount),
            minOrderAmount: Number(coupon.min_order_amount || 0),
          },
          subtotal
        );
        if (!calc.valid) {
          await client.query('ROLLBACK');
          return res.status(400).json({
            error:
              calc.reason === 'min_order_not_met'
                ? `حداقل مبلغ سبد برای این کد تخفیف ${Number(coupon.min_order_amount).toLocaleString('fa-IR')} تومان است.`
                : 'امکان اعمال این کد تخفیف وجود ندارد.',
          });
        }
        couponDiscountAmount = calc.discountAmount;
        finalTotal = calc.finalTotal;
        redeemedCouponId = String(coupon.id);
      }

      const id = crypto.randomUUID();
      const seqRes = await client.query("SELECT nextval('public.order_invoice_seq') AS seq");
      const invoice = formatReadableInvoiceNumber(seqRes.rows[0].seq);
      const initialOrderStatus = paymentMethod === 'card_to_card' ? 'pending_payment' : 'submitted';
      const initialPaymentStatus = resolveInitialPaymentStatus(paymentMethod);
      const notes = `Payment: ${paymentMethod}${normalizedReceipt ? `; receipt: ${normalizedReceipt}` : ''}`;

      await client.query(
        `INSERT INTO public.orders
          (id, invoice_number, user_id, customer_name, customer_phone, shipping_address,
           address_id, shipping_latitude, shipping_longitude, shipping_postal_code, shipping_snapshot,
           notes, status, payment_method, payment_status, receipt_number,
           subtotal_amount, coupon_code, coupon_discount_amount, total_amount,
           request_key_hash, request_fingerprint)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)`,
        [
          id,
          invoice,
          user.uid,
          verifiedAddr.recipientName,
          verifiedAddr.recipientPhone,
          canonicalShippingAddress,
          normalizedAddressId,
          verifiedAddr.latitude,
          verifiedAddr.longitude,
          verifiedAddr.postalCode,
          JSON.stringify(verifiedAddr),
          notes,
          initialOrderStatus,
          paymentMethod,
          initialPaymentStatus,
          normalizedReceipt,
          subtotal,
          normalizedCouponCode,
          couponDiscountAmount,
          finalTotal,
          keyHash,
          fingerprint,
        ]
      );
      for (const item of items) {
        const product = byId.get(item.product_id);
        const lineKey = makeLineKey(item.product_id, item.variant_id);
        const unitPrice = unitPricesByLineKey.get(lineKey) ?? Number(product.price);
        const variantLabel = variantLabelByLineKey.get(lineKey) ?? null;
        const variantId = typeof item.variant_id === 'string' && item.variant_id.trim() ? item.variant_id.trim() : null;
        await client.query(
          'INSERT INTO public.order_items (id, order_id, product_id, seller_id, product_title, quantity, unit_price, variant_id, variant_label) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
          [crypto.randomUUID(), id, product.id, product.seller_id, product.title_fa, item.quantity, unitPrice, variantId, variantLabel]
        );
      }
      if (redeemedCouponId) {
        await client.query(
          `INSERT INTO public.coupon_redemptions (id, coupon_id, user_id, order_id, discount_amount, redeemed_at)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [crypto.randomUUID(), redeemedCouponId, user.uid, id, couponDiscountAmount, nowMs]
        );
      }
      await client.query('COMMIT');

      logInfo({
        category: 'order',
        action: 'ORDER_CREATED',
        message: `Order ${invoice} created (${paymentMethod})`,
        userId: user.uid,
        meta: { orderId: id, invoice, paymentMethod, totalAmount: finalTotal },
      }, req);

      void notifyOrderEventNonBlocking(pool, id, 'order_created');

      return res.status(201).json({
        invoice_number: invoice,
        status: initialOrderStatus,
        payment_status: initialPaymentStatus,
        subtotal_amount: subtotal,
        coupon_code: normalizedCouponCode,
        coupon_discount_amount: couponDiscountAmount,
        total_amount: finalTotal,
      });
    } catch (err: any) {
      await client.query('ROLLBACK').catch(() => {});
      const classified = classifyOrderDbError(err);
      if (classified.status === 409) {
        logWarn(
          {
            category: 'order',
            action: 'ORDER_CONFLICT',
            message: `Order conflict (${classified.kind})`,
            statusCode: 409,
            pgCode: typeof err?.code === 'string' ? err.code : null,
            pgConstraint: typeof err?.constraint === 'string' ? err.constraint : null,
          },
          req
        );
      } else {
        logError(
          {
            category: 'order',
            action: 'ORDER_SAVE_FAILED',
            message: 'Order could not be saved',
            statusCode: classified.status,
            meta: { itemCount: Array.isArray(items) ? items.length : 0, paymentMethod },
          },
          err,
          req
        );
      }
      return sendErrorResponse(
        res,
        classified.status,
        classified.error,
        classified.code ? { code: classified.code } : undefined
      );
    } finally {
      client.release();
    }
  });
  return router;
}
