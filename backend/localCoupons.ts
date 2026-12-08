import express from 'express';
import crypto from 'node:crypto';
import type { Pool } from 'pg';
import { localSessionToken } from './localAuthRoutes';
import { resolveLocalSession } from './localAuth';
import { logError, logWarn, resolveClientIp, sendErrorResponse } from './logger';
import { INPUT_LIMITS, sanitizePlainText } from './inputValidation';
import {
  calculateCouponDiscount,
  isValidCouponCodeFormat,
  normalizeCouponCode,
  type CouponDiscountType,
} from '../src/utils/coupon';

const couponValidateBuckets = new Map<string, number[]>();
function checkCouponValidateRateLimit(req: express.Request, res: express.Response, next: express.NextFunction) {
  const now = Date.now();
  const windowMs = 10 * 60_000;
  const max = 25;
  const cutoff = now - windowMs;
  const key = `coupon-val:${resolveClientIp(req)}`;
  const recent = (couponValidateBuckets.get(key) || []).filter((ts) => ts > cutoff);
  if (recent.length >= max) {
    couponValidateBuckets.set(key, recent);
    const retryAfterSec = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    logWarn({ category: 'coupon', action: 'COUPON_VALIDATE_RATE_LIMITED', message: 'Coupon validate rate limit reached', statusCode: 429 }, req);
    return sendErrorResponse(res, 429, 'تعداد تلاش‌های بررسی کد تخفیف بیش از حد مجاز است. لطفاً چند دقیقه صبر کنید.');
  }
  recent.push(now);
  couponValidateBuckets.set(key, recent);
  if (couponValidateBuckets.size > 5000) {
    for (const [k, list] of couponValidateBuckets) {
      if (!list.length || list[list.length - 1] <= cutoff) couponValidateBuckets.delete(k);
    }
  }
  return next();
}

function mapCouponRow(row: any) {
  return {
    id: String(row.id),
    code: String(row.code),
    title: row.title ? String(row.title) : null,
    discountType: (row.discount_type === 'fixed' ? 'fixed' : 'percent') as CouponDiscountType,
    discountValue: Number(row.discount_value),
    maxDiscountAmount: row.max_discount_amount == null ? null : Number(row.max_discount_amount),
    minOrderAmount: row.min_order_amount == null ? 0 : Number(row.min_order_amount),
    maxTotalUses: row.max_total_uses == null ? null : Number(row.max_total_uses),
    isActive: Boolean(row.is_active),
    startsAt: row.starts_at == null ? null : Number(row.starts_at),
    expiresAt: row.expires_at == null ? null : Number(row.expires_at),
    usedCount: row.used_count == null ? 0 : Number(row.used_count),
    totalDiscounted: row.total_discounted == null ? 0 : Number(row.total_discounted),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

export function localCouponsRouter(pool: Pool) {
  const router = express.Router();

  // Admin: list all coupons with redemption analytics
  router.get('/', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);

      const result = await pool.query(
        `SELECT c.*,
                COUNT(r.id)::int AS used_count,
                COALESCE(SUM(r.discount_amount), 0) AS total_discounted
         FROM public.coupons c
         LEFT JOIN public.coupon_redemptions r ON r.coupon_id = c.id
         GROUP BY c.id
         ORDER BY c.created_at DESC`
      );
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ coupons: result.rows.map(mapCouponRow) });
    } catch (err) {
      logError({ category: 'coupon', action: 'LIST_COUPONS_FAILED', message: 'Failed to list coupons', statusCode: 503 }, err, req);
      return sendErrorResponse(res, 503, 'Coupons unavailable.');
    }
  });

  // Admin: create coupon
  router.post('/', async (req, res) => {
    const {
      code,
      title = '',
      discountType,
      discountValue,
      maxDiscountAmount = null,
      minOrderAmount = 0,
      maxTotalUses = null,
      isActive = true,
      startsAt = null,
      expiresAt = null,
    } = req.body || {};

    const normalizedCode = normalizeCouponCode(typeof code === 'string' ? code : '');
    if (!isValidCouponCodeFormat(normalizedCode)) {
      return res.status(400).json({ error: 'کد تخفیف باید ۳ تا ۴۰ کاراکتر انگلیسی، عدد، خط تیره یا زیرخط باشد.' });
    }
    if (discountType !== 'percent' && discountType !== 'fixed') {
      return res.status(400).json({ error: 'نوع تخفیف نامعتبر است.' });
    }
    const parsedValue = Number(discountValue);
    if (!Number.isFinite(parsedValue) || !Number.isInteger(parsedValue) || parsedValue <= 0) {
      return res.status(400).json({ error: 'مقدار تخفیف باید عدد صحیح مثبت باشد.' });
    }
    if (discountType === 'percent' && (parsedValue < 1 || parsedValue > 100)) {
      return res.status(400).json({ error: 'درصد تخفیف باید بین ۱ تا ۱۰۰ باشد.' });
    }

    let parsedMaxCap: number | null = null;
    if (discountType === 'percent' && maxDiscountAmount != null && maxDiscountAmount !== '') {
      const capNum = Number(maxDiscountAmount);
      if (!Number.isFinite(capNum) || !Number.isInteger(capNum) || capNum <= 0) {
        return res.status(400).json({ error: 'سقف مبلغ تخفیف باید عدد صحیح مثبت (به تومان) باشد.' });
      }
      parsedMaxCap = capNum;
    }

    const parsedMinOrder = minOrderAmount != null && minOrderAmount !== '' ? Number(minOrderAmount) : 0;
    if (!Number.isFinite(parsedMinOrder) || !Number.isInteger(parsedMinOrder) || parsedMinOrder < 0) {
      return res.status(400).json({ error: 'حداقل مبلغ سفارش نامعتبر است.' });
    }

    let parsedMaxTotalUses: number | null = null;
    if (maxTotalUses != null && maxTotalUses !== '') {
      const totalUsesNum = Number(maxTotalUses);
      if (!Number.isFinite(totalUsesNum) || !Number.isInteger(totalUsesNum) || totalUsesNum <= 0) {
        return res.status(400).json({ error: 'سقف کل دفعات استفاده کوپن باید عدد صحیح مثبت باشد.' });
      }
      parsedMaxTotalUses = totalUsesNum;
    }

    const parsedStartsAt = startsAt != null && startsAt !== '' ? Number(startsAt) : null;
    const parsedExpiresAt = expiresAt != null && expiresAt !== '' ? Number(expiresAt) : null;
    if (
      (parsedStartsAt != null && (!Number.isFinite(parsedStartsAt) || parsedStartsAt <= 0)) ||
      (parsedExpiresAt != null && (!Number.isFinite(parsedExpiresAt) || parsedExpiresAt <= 0))
    ) {
      return res.status(400).json({ error: 'تاریخ شروع یا انقضا نامعتبر است.' });
    }
    if (parsedStartsAt != null && parsedExpiresAt != null && parsedExpiresAt <= parsedStartsAt) {
      return res.status(400).json({ error: 'تاریخ پایان اعتبار باید بعد از تاریخ شروع باشد.' });
    }

    const titleCheck = sanitizePlainText(title ?? '', INPUT_LIMITS.title);
    if (!titleCheck.ok) {
      return res.status(400).json({ error: titleCheck.reason || 'عنوان کد تخفیف معتبر نیست.' });
    }

    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);

      const now = Date.now();
      const inserted = await pool.query(
        `INSERT INTO public.coupons
          (id, code, title, discount_type, discount_value, max_discount_amount, min_order_amount, max_total_uses, is_active, starts_at, expires_at, created_by, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13)
         RETURNING *, 0::int AS used_count, 0::numeric AS total_discounted`,
        [
          crypto.randomUUID(),
          normalizedCode,
          titleCheck.value || null,
          discountType,
          parsedValue,
          parsedMaxCap,
          parsedMinOrder,
          parsedMaxTotalUses,
          Boolean(isActive),
          parsedStartsAt,
          parsedExpiresAt,
          actor.uid,
          now,
        ]
      );
      return res.status(201).json({ coupon: mapCouponRow(inserted.rows[0]) });
    } catch (err: any) {
      if (err?.code === '23505') {
        return sendErrorResponse(res, 409, 'این کد تخفیف قبلاً ثبت شده است.');
      }
      logError({ category: 'coupon', action: 'CREATE_COUPON_FAILED', message: 'Failed to create coupon', statusCode: 503 }, err, req);
      return sendErrorResponse(res, 503, 'ایجاد کد تخفیف ناموفق بود.');
    }
  });

  // Admin: toggle active or update coupon configuration & validity window
  router.patch('/:id', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);

      const currentRes = await pool.query('SELECT * FROM public.coupons WHERE id = $1', [req.params.id]);
      if (!currentRes.rowCount) return res.sendStatus(404);
      const current = currentRes.rows[0];

      const body = req.body || {};
      let nextTitle = current.title;
      if (body.title !== undefined) {
        const titleCheck = sanitizePlainText(body.title ?? '', INPUT_LIMITS.title);
        if (!titleCheck.ok) {
          return res.status(400).json({ error: titleCheck.reason || 'عنوان کد تخفیف معتبر نیست.' });
        }
        nextTitle = titleCheck.value || null;
      }
      const nextType: CouponDiscountType =
        body.discountType !== undefined
          ? body.discountType === 'fixed'
            ? 'fixed'
            : body.discountType === 'percent'
            ? 'percent'
            : (() => {
                throw new Error('INVALID_TYPE');
              })()
          : current.discount_type;
      const nextValue =
        body.discountValue !== undefined ? Number(body.discountValue) : Number(current.discount_value);
      if (!Number.isFinite(nextValue) || !Number.isInteger(nextValue) || nextValue <= 0) {
        return res.status(400).json({ error: 'مقدار تخفیف نامعتبر است.' });
      }
      if (nextType === 'percent' && (nextValue < 1 || nextValue > 100)) {
        return res.status(400).json({ error: 'درصد تخفیف باید بین ۱ تا ۱۰۰ باشد.' });
      }

      let nextMaxCap: number | null =
        current.max_discount_amount == null ? null : Number(current.max_discount_amount);
      if (nextType === 'fixed') {
        nextMaxCap = null;
      } else if (body.maxDiscountAmount !== undefined) {
        if (body.maxDiscountAmount === null || body.maxDiscountAmount === '') {
          nextMaxCap = null;
        } else {
          const capNum = Number(body.maxDiscountAmount);
          if (!Number.isFinite(capNum) || !Number.isInteger(capNum) || capNum <= 0) {
            return res.status(400).json({ error: 'سقف مبلغ تخفیف نامعتبر است.' });
          }
          nextMaxCap = capNum;
        }
      }

      const nextMinOrder =
        body.minOrderAmount !== undefined ? Number(body.minOrderAmount || 0) : Number(current.min_order_amount || 0);
      if (!Number.isFinite(nextMinOrder) || !Number.isInteger(nextMinOrder) || nextMinOrder < 0) {
        return res.status(400).json({ error: 'حداقل مبلغ سفارش نامعتبر است.' });
      }

      const nextIsActive = body.isActive !== undefined ? Boolean(body.isActive) : Boolean(current.is_active);
      let nextMaxTotalUses: number | null =
        current.max_total_uses == null ? null : Number(current.max_total_uses);
      if (body.maxTotalUses !== undefined) {
        if (body.maxTotalUses === null || body.maxTotalUses === '') {
          nextMaxTotalUses = null;
        } else {
          const parsedCap = Number(body.maxTotalUses);
          if (!Number.isFinite(parsedCap) || !Number.isInteger(parsedCap) || parsedCap <= 0) {
            return res.status(400).json({ error: 'سقف کل استفاده نامعتبر است.' });
          }
          nextMaxTotalUses = parsedCap;
        }
      }
      const nextStartsAt =
        body.startsAt !== undefined
          ? body.startsAt === null || body.startsAt === ''
            ? null
            : Number(body.startsAt)
          : current.starts_at == null
          ? null
          : Number(current.starts_at);
      const nextExpiresAt =
        body.expiresAt !== undefined
          ? body.expiresAt === null || body.expiresAt === ''
            ? null
            : Number(body.expiresAt)
          : current.expires_at == null
          ? null
          : Number(current.expires_at);

      if (
        (nextStartsAt != null && (!Number.isFinite(nextStartsAt) || nextStartsAt <= 0)) ||
        (nextExpiresAt != null && (!Number.isFinite(nextExpiresAt) || nextExpiresAt <= 0))
      ) {
        return res.status(400).json({ error: 'تاریخ اعتبار نامعتبر است.' });
      }
      if (nextStartsAt != null && nextExpiresAt != null && nextExpiresAt <= nextStartsAt) {
        return res.status(400).json({ error: 'تاریخ انقضا باید بعد از تاریخ شروع باشد.' });
      }

      const updated = await pool.query(
        `UPDATE public.coupons
         SET title = $1, discount_type = $2, discount_value = $3, max_discount_amount = $4,
             min_order_amount = $5, max_total_uses = $6, is_active = $7, starts_at = $8, expires_at = $9, updated_at = $10
         WHERE id = $11
         RETURNING *,
           (SELECT COUNT(*)::int FROM public.coupon_redemptions WHERE coupon_id = $11) AS used_count,
           (SELECT COALESCE(SUM(discount_amount), 0) FROM public.coupon_redemptions WHERE coupon_id = $11) AS total_discounted`,
        [
          nextTitle,
          nextType,
          nextValue,
          nextMaxCap,
          nextMinOrder,
          nextMaxTotalUses,
          nextIsActive,
          nextStartsAt,
          nextExpiresAt,
          Date.now(),
          req.params.id,
        ]
      );
      return res.json({ coupon: mapCouponRow(updated.rows[0]) });
    } catch (err: any) {
      if (err?.message === 'INVALID_TYPE') {
        return sendErrorResponse(res, 400, 'نوع تخفیف نامعتبر است.');
      }
      logError({ category: 'coupon', action: 'UPDATE_COUPON_FAILED', message: 'Failed to update coupon', statusCode: 503, meta: { couponId: req.params.id } }, err, req);
      return sendErrorResponse(res, 503, 'بروزرسانی کد تخفیف ناموفق بود.');
    }
  });

  // Admin: delete coupon
  router.delete('/:id', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);
      const deleted = await pool.query('DELETE FROM public.coupons WHERE id = $1 RETURNING id', [req.params.id]);
      if (!deleted.rowCount) return res.sendStatus(404);
      return res.json({ ok: true });
    } catch (err) {
      logError({ category: 'coupon', action: 'DELETE_COUPON_FAILED', message: 'Failed to delete coupon', statusCode: 503, meta: { couponId: req.params.id } }, err, req);
      return sendErrorResponse(res, 503, 'حذف کد تخفیف ناموفق بود.');
    }
  });

  // Authenticated Buyer: validate coupon for cart subtotal (enforces 1-time per profile & expiry & cap)
  router.post('/validate', checkCouponValidateRateLimit, async (req, res) => {
    const rawCode = req.body?.code;
    const subtotal = Number(req.body?.subtotal);
    const normalizedCode = normalizeCouponCode(typeof rawCode === 'string' ? rawCode : '');
    if (!normalizedCode || normalizedCode.length > 40) {
      return res.status(400).json({ error: 'لطفاً کد تخفیف معتبر وارد کنید.' });
    }
    if (!Number.isFinite(subtotal) || subtotal <= 0) {
      return res.status(400).json({ error: 'مبلغ سبد خرید برای اعمال تخفیف باید بیشتر از صفر باشد.' });
    }

    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) {
        return res.status(401).json({ error: 'برای اعمال کد تخفیف، ابتدا وارد حساب کاربری خود شوید.' });
      }
      if (actor.is_suspended) {
        return res.status(403).json({ error: 'حساب کاربری شما مسدود است.' });
      }

      const couponRes = await pool.query('SELECT * FROM public.coupons WHERE upper(code) = $1 LIMIT 1', [
        normalizedCode,
      ]);
      if (!couponRes.rowCount) {
        return res.status(404).json({ error: 'کد تخفیف واردشده یافت نشد.' });
      }
      const coupon = couponRes.rows[0];
      const nowMs = Date.now();

      if (!coupon.is_active) {
        return res.status(400).json({ error: 'این کد تخفیف در حال حاضر غیرفعال است.' });
      }
      if (coupon.starts_at != null && nowMs < Number(coupon.starts_at)) {
        return res.status(400).json({ error: 'زمان اعتبار این کد تخفیف هنوز آغاز نشده است.' });
      }
      if (coupon.expires_at != null && nowMs > Number(coupon.expires_at)) {
        return res.status(400).json({ error: 'مهلت استفاده از این کد تخفیف به پایان رسیده است.' });
      }

      if (coupon.max_total_uses != null) {
        const totalUsesRes = await pool.query(
          'SELECT COUNT(*)::int AS cnt FROM public.coupon_redemptions WHERE coupon_id = $1',
          [coupon.id]
        );
        if (Number(totalUsesRes.rows[0]?.cnt || 0) >= Number(coupon.max_total_uses)) {
          return res.status(409).json({
            error: 'ظرفیت استفاده از این کد تخفیف به پایان رسیده است.',
          });
        }
      }

      const usedRes = await pool.query(
        'SELECT 1 FROM public.coupon_redemptions WHERE coupon_id = $1 AND user_id = $2 LIMIT 1',
        [coupon.id, actor.uid]
      );
      if (usedRes.rowCount) {
        return res.status(409).json({
          error: 'شما قبلاً از این کد تخفیف استفاده کرده‌اید (محدودیت یک بار برای هر حساب کاربری).',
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
        if (calc.reason === 'min_order_not_met') {
          return res.status(400).json({
            error: `حداقل مبلغ سبد برای این کد تخفیف ${Number(coupon.min_order_amount).toLocaleString('fa-IR')} تومان است.`,
          });
        }
        return res.status(400).json({ error: 'امکان اعمال این کد تخفیف روی سبد فعلی وجود ندارد.' });
      }

      return res.json({
        coupon: mapCouponRow({ ...coupon, used_count: 0, total_discounted: 0 }),
        discountAmount: calc.discountAmount,
        finalTotal: calc.finalTotal,
        cappedByMax: calc.cappedByMax,
      });
    } catch (err) {
      logError({ category: 'coupon', action: 'VALIDATE_COUPON_FAILED', message: 'Failed to validate coupon', statusCode: 503 }, err, req);
      return sendErrorResponse(res, 503, 'بررسی کد تخفیف ناموفق بود.');
    }
  });

  return router;
}
