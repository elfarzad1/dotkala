import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Pool } from 'pg';
import { localSessionToken } from './localAuthRoutes';
import { resolveLocalSession } from './localAuth';
import { logError, sendErrorResponse } from './logger';
import { INPUT_LIMITS, sanitizePlainText } from './inputValidation';
import { resolveWithinDir } from './mediaTransform';
import { invalidatePublicBootstrapCache } from './bootstrapCache';

const SAFE_REVIEW_PHOTO_RE = /^\/media\/([a-zA-Z0-9_-]{1,100})\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|png|webp))$/i;
const MAX_REVIEW_PHOTOS = 2;
const MAX_REVIEW_PHOTO_BYTES = 2 * 1024 * 1024;

export function localReviewsRouter(
  pool: Pool,
  dataDirectory: string = path.resolve(process.cwd(), 'data')
) {
  const router = express.Router();
  const uploadsRoot = path.resolve(dataDirectory, 'uploads');
  const BASE_COLUMNS =
    "r.id, r.product_id, r.product_title, r.seller_id, r.seller_name, r.user_id, r.user_name, r.rating, r.comment, COALESCE(r.photos, '[]'::jsonb) AS photos, COALESCE(r.is_verified_buyer, false) AS is_verified_buyer, r.is_flagged_by_ai, r.ai_moderation_reason, COALESCE(r.moderation_status, 'approved') AS moderation_status, r.created_at";

  async function validateReviewPhotos(
    rawPhotos: unknown,
    actor: { uid: string; role: string }
  ): Promise<{ ok: true; photos: string[] } | { ok: false; error: string }> {
    if (rawPhotos === undefined || rawPhotos === null) {
      return { ok: true, photos: [] };
    }
    if (!Array.isArray(rawPhotos)) {
      return { ok: false, error: 'فرمت لیست تصاویر نظر نامعتبر است.' };
    }
    if (rawPhotos.length > MAX_REVIEW_PHOTOS) {
      return { ok: false, error: `حداکثر ${MAX_REVIEW_PHOTOS} تصویر برای هر دیدگاه مجاز است.` };
    }

    const validated: string[] = [];
    const seen = new Set<string>();
    for (const item of rawPhotos) {
      if (typeof item !== 'string') {
        return { ok: false, error: 'آدرس تصویر نظر نامعتبر است.' };
      }
      const trimmed = item.trim();
      if (!trimmed) continue;
      const match = trimmed.match(SAFE_REVIEW_PHOTO_RE);
      if (!match) {
        return { ok: false, error: 'فقط تصاویر آپلودشده معتبر سایت در نظر قابل ثبت هستند.' };
      }
      const [, ownerUid, fileName] = match;
      if (actor.role !== 'admin' && ownerUid !== actor.uid) {
        return { ok: false, error: 'شما مجوز استفاده از این فایل تصویری را ندارید.' };
      }
      const normalized = `/media/${ownerUid}/${fileName}`;
      if (seen.has(normalized)) continue;

      let resolvedPath: string;
      try {
        resolvedPath = resolveWithinDir(uploadsRoot, ownerUid, fileName);
      } catch {
        return { ok: false, error: 'مسیر فایل تصویر نامعتبر است.' };
      }

      try {
        const stat = await fs.stat(resolvedPath);
        if (!stat.isFile() || stat.size > MAX_REVIEW_PHOTO_BYTES) {
          return { ok: false, error: 'حجم تصویر ارسالی نظر نباید بیشتر از ۲ مگابایت باشد.' };
        }
      } catch {
        return { ok: false, error: 'فایل تصویر پیوست‌شده در سرور یافت نشد.' };
      }

      seen.add(normalized);
      validated.push(normalized);
    }

    return { ok: true, photos: validated };
  }

  router.get('/', async (req, res) => {
    if (req.query.productId !== undefined && (typeof req.query.productId !== 'string' || req.query.productId.length > 120)) {
      return res.sendStatus(400);
    }
    const scope = typeof req.query.scope === 'string' ? req.query.scope.trim() : '';

    try {
      const token = localSessionToken(req);
      const actor = token ? await resolveLocalSession(pool, token) : null;
      if (token && !actor) return res.sendStatus(401);

      res.setHeader('Cache-Control', 'no-store');

      if (scope === 'mine') {
        if (!actor) return res.sendStatus(401);
        const result = await pool.query(
          `SELECT ${BASE_COLUMNS}, p.image_url AS product_image_url
           FROM public.product_reviews r
           LEFT JOIN public.products p ON p.id = r.product_id
           WHERE r.user_id = $1
           ORDER BY r.created_at DESC LIMIT 2000`,
          [actor.uid]
        );
        return res.json({ reviews: result.rows });
      }

      if (scope === 'manage') {
        if (!actor) return res.sendStatus(401);
        if (actor.role !== 'admin' && actor.role !== 'seller') return res.sendStatus(403);
        const result =
          actor.role === 'admin'
            ? await pool.query(
                `SELECT ${BASE_COLUMNS}, r.user_email, p.image_url AS product_image_url
                 FROM public.product_reviews r
                 LEFT JOIN public.products p ON p.id = r.product_id
                 WHERE ($1::text IS NULL OR r.product_id = $1)
                 ORDER BY r.created_at DESC LIMIT 10000`,
                [req.query.productId || null]
              )
            : await pool.query(
                `SELECT ${BASE_COLUMNS}, p.image_url AS product_image_url
                 FROM public.product_reviews r
                 LEFT JOIN public.products p ON p.id = r.product_id
                 WHERE (r.seller_id = $1 OR p.seller_id = $1)
                   AND ($2::text IS NULL OR r.product_id = $2)
                 ORDER BY r.created_at DESC LIMIT 10000`,
                [actor.uid, req.query.productId || null]
              );
        return res.json({ reviews: result.rows });
      }

      const result = await pool.query(
        `SELECT ${BASE_COLUMNS}
         FROM public.product_reviews r
         JOIN public.products p ON p.id = r.product_id
         WHERE p.approved = true
           AND COALESCE(r.moderation_status, 'approved') = 'approved'
           AND ($1::text IS NULL OR r.product_id = $1)
         ORDER BY r.created_at DESC LIMIT 10000`,
        [req.query.productId || null]
      );
      return res.json({ reviews: result.rows });
    } catch (err) {
      logError({ category: 'review', action: 'LIST_REVIEWS_FAILED', message: 'Failed to list reviews', statusCode: 503 }, err, req);
      return sendErrorResponse(res, 503, 'Reviews unavailable.');
    }
  });

  router.post('/', async (req, res) => {
    const { productId, rating, comment, photos } = req.body || {};
    const commentRes = sanitizePlainText(comment ?? '', INPUT_LIMITS.review, { multiline: true });
    if (
      typeof productId !== 'string' ||
      !productId ||
      productId.length > 120 ||
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5 ||
      !commentRes.ok ||
      !commentRes.value
    ) {
      return res.status(400).json({ error: commentRes.reason || 'متن نظر یا امتیاز نامعتبر است.' });
    }
    const cleanComment = commentRes.value;
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.is_suspended) return res.status(403).json({ error: 'حساب کاربری شما مسدود شده است.' });

      const photosCheck = await validateReviewPhotos(photos, actor);
      if (!photosCheck.ok) {
        return res.status(400).json({ error: 'error' in photosCheck ? photosCheck.error : 'تصویر نامعتبر است.' });
      }

      const verifiedCheck = await pool.query(
        `SELECT EXISTS (
           SELECT 1
           FROM public.orders o
           JOIN public.order_items i ON i.order_id = o.id
           WHERE o.user_id = $1
             AND i.product_id = $2
             AND o.status <> 'cancelled'
             AND COALESCE(o.payment_status, '') <> 'rejected'
         ) AS verified`,
        [actor.uid, productId]
      );
      const isVerifiedBuyer = Boolean(verifiedCheck.rows[0]?.verified);

      const result = await pool.query(
        `INSERT INTO public.product_reviews
          (id, product_id, product_title, seller_id, seller_name, user_id, user_name, user_email, rating, comment, photos, is_verified_buyer, moderation_status)
         SELECT $1, p.id, p.title_fa, p.seller_id, p.seller_name, $2, $3, $4, $5, $6, $7::jsonb, $8, 'pending'
         FROM public.products p
         WHERE p.id = $9 AND p.approved = true
         RETURNING id, product_id, product_title, seller_id, seller_name, user_id, user_name, rating, comment, COALESCE(photos, '[]'::jsonb) AS photos, COALESCE(is_verified_buyer, false) AS is_verified_buyer, is_flagged_by_ai, ai_moderation_reason, moderation_status, created_at`,
        [
          crypto.randomUUID(),
          actor.uid,
          actor.display_name,
          actor.email,
          rating,
          cleanComment,
          JSON.stringify(photosCheck.photos),
          isVerifiedBuyer,
          productId,
        ]
      );
      if (!result.rowCount) return res.status(404).json({ error: 'Product unavailable.' });
      return res.status(201).json({ review: result.rows[0] });
    } catch (err) {
      logError({ category: 'review', action: 'CREATE_REVIEW_FAILED', message: 'Failed to save review', statusCode: 503 }, err, req);
      return sendErrorResponse(res, 503, 'Review could not be saved.');
    }
  });

  router.patch('/:id/status', async (req, res) => {
    const nextStatus = req.body?.status;
    const stripPhotos = Boolean(req.body?.stripPhotos);
    if (!['pending', 'approved', 'rejected'].includes(nextStatus)) {
      return sendErrorResponse(res, 400, 'Invalid review moderation status.');
    }
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);
      const updated = await pool.query(
        `UPDATE public.product_reviews
         SET moderation_status = $1,
             photos = CASE WHEN $2 THEN '[]'::jsonb ELSE COALESCE(photos, '[]'::jsonb) END
         WHERE id = $3
         RETURNING id, product_id, product_title, seller_id, seller_name, user_id, user_name, user_email, rating, comment, COALESCE(photos, '[]'::jsonb) AS photos, COALESCE(is_verified_buyer, false) AS is_verified_buyer, is_flagged_by_ai, ai_moderation_reason, moderation_status, created_at`,
        [nextStatus, stripPhotos, req.params.id]
      );
      if (!updated.rowCount) return res.sendStatus(404);
      invalidatePublicBootstrapCache();
      return res.json({ review: updated.rows[0] });
    } catch (err) {
      logError({ category: 'review', action: 'MODERATE_REVIEW_FAILED', message: 'Failed to update review status', statusCode: 503, meta: { reviewId: req.params.id } }, err, req);
      return sendErrorResponse(res, 503, 'Review status could not be updated.');
    }
  });

  router.post('/purge', async (req, res) => {
    const months = req.body?.months;
    if (!Number.isInteger(months) || months < 1 || months > 1200) return res.sendStatus(400);
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);
      const deleted = await pool.query('DELETE FROM public.product_reviews WHERE created_at < $1', [
        Date.now() - months * 30 * 86400000,
      ]);
      invalidatePublicBootstrapCache();
      return res.json({ deletedCount: deleted.rowCount });
    } catch (err) {
      logError({ category: 'review', action: 'PURGE_REVIEWS_FAILED', message: 'Failed to purge reviews', statusCode: 503 }, err, req);
      return sendErrorResponse(res, 503, 'Reviews could not be removed.');
    }
  });

  router.post('/delete-flagged', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      if (actor.role !== 'admin') return res.sendStatus(403);
      const deleted = await pool.query('DELETE FROM public.product_reviews WHERE is_flagged_by_ai = true');
      invalidatePublicBootstrapCache();
      return res.json({ deletedCount: deleted.rowCount });
    } catch (err) {
      logError({ category: 'review', action: 'DELETE_FLAGGED_REVIEWS_FAILED', message: 'Failed to delete flagged reviews', statusCode: 503 }, err, req);
      return sendErrorResponse(res, 503, 'Flagged reviews could not be removed.');
    }
  });

  router.delete('/:id', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return res.sendStatus(401);
      const deleted = await pool.query(
        `DELETE FROM public.product_reviews r
         WHERE r.id = $1
           AND (
             $2 = 'admin'
             OR r.user_id = $3
             OR ($2 = 'seller' AND EXISTS (SELECT 1 FROM public.products p WHERE p.id = r.product_id AND p.seller_id = $3))
           )
         RETURNING r.id`,
        [req.params.id, actor.role, actor.uid]
      );
      if (!deleted.rowCount) return res.sendStatus(404);
      invalidatePublicBootstrapCache();
      return res.json({ ok: true });
    } catch (err) {
      logError({ category: 'review', action: 'DELETE_REVIEW_FAILED', message: 'Failed to delete review', statusCode: 503, meta: { reviewId: req.params.id } }, err, req);
      return sendErrorResponse(res, 503, 'Review could not be removed.');
    }
  });

  return router;
}
