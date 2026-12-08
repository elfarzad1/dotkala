import express from 'express';
import type { Pool } from 'pg';
import { localSessionToken } from './localAuthRoutes';
import { resolveLocalSession } from './localAuth';
import { invalidatePublicBootstrapCache } from './bootstrapCache';
import { INPUT_LIMITS, sanitizePlainText, validateSafeUrl } from './inputValidation';
import { logError, sendErrorResponse } from './logger';

export function localHeroRouter(pool: Pool) {
  const router = express.Router();

  router.get('/', async (req, res) => {
    try {
      const result = await pool.query('SELECT * FROM public.hero_slides ORDER BY sort_order, created_at');
      return res.json({ slides: result.rows });
    } catch (err) {
      logError(
        { category: 'catalog', action: 'LIST_HERO_FAILED', message: 'Failed to list hero slides', statusCode: 503 },
        err,
        req
      );
      return sendErrorResponse(res, 503, 'Hero slides unavailable.');
    }
  });

  router.put('/:id', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return sendErrorResponse(res, 401, 'احراز هویت الزامی است.');
      if (actor.role !== 'admin') return sendErrorResponse(res, 403, 'فقط مدیر کل اجازه ویرایش بنر را دارد.');

      if (!/^[a-zA-Z0-9_-]{1,100}$/.test(req.params.id)) {
        return sendErrorResponse(res, 400, 'شناسه بنر نامعتبر است.');
      }

      const slide = req.body || {};
      if (!slide || typeof slide !== 'object' || Array.isArray(slide)) {
        return sendErrorResponse(res, 400, 'اطلاعات اسلاید نامعتبر است.');
      }

      if (
        !['category', 'studio', 'premade-decor', 'url'].includes(slide.target_type) ||
        !Number.isSafeInteger(slide.sort_order)
      ) {
        return sendErrorResponse(res, 400, 'تنظیمات مقصد یا ترتیب اسلاید نامعتبر است.');
      }

      const titleRes = sanitizePlainText(slide.title, INPUT_LIMITS.title);
      if (!titleRes.ok || !titleRes.value) {
        return sendErrorResponse(res, 400, titleRes.reason || 'عنوان اسلاید الزامی است.');
      }

      const descRes = sanitizePlainText(slide.description ?? '', INPUT_LIMITS.description, { multiline: true });
      if (!descRes.ok) {
        return sendErrorResponse(res, 400, `توضیحات بنر: ${descRes.reason}`);
      }

      const labelRes = sanitizePlainText(slide.label ?? '', INPUT_LIMITS.shortLabel);
      if (!labelRes.ok) {
        return sendErrorResponse(res, 400, `برچسب بنر: ${labelRes.reason}`);
      }

      const actionEnabled = slide.action_enabled !== false;
      const actionLabelRes = sanitizePlainText(slide.action_label ?? '', INPUT_LIMITS.shortLabel);
      if (!actionLabelRes.ok) {
        return sendErrorResponse(res, 400, `متن دکمه بنر: ${actionLabelRes.reason}`);
      }

      const imageCheck = validateSafeUrl(slide.image_url, {
        allowRelative: true,
        allowPreset: true,
        maxLength: INPUT_LIMITS.url,
      });
      if (!imageCheck.ok || !imageCheck.value) {
        return sendErrorResponse(res, 400, imageCheck.reason || 'تصویر بنر الزامی است.');
      }

      let safeTargetValue = '';
      if (actionEnabled) {
        if (slide.target_type === 'url') {
          const targetUrlCheck = validateSafeUrl(slide.target_value, {
            allowRelative: true,
            maxLength: INPUT_LIMITS.url,
          });
          if (!targetUrlCheck.ok || !targetUrlCheck.value) {
            return sendErrorResponse(res, 400, targetUrlCheck.reason || 'لینک مقصد دکمه بنر معتبر نیست.');
          }
          safeTargetValue = targetUrlCheck.value;
        } else {
          const targetRes = sanitizePlainText(slide.target_value ?? '', INPUT_LIMITS.slug);
          if (!targetRes.ok) {
            return sendErrorResponse(res, 400, `مقصد دکمه بنر: ${targetRes.reason}`);
          }
          safeTargetValue = targetRes.value || (slide.target_type === 'studio' ? 'studio' : slide.target_type === 'premade-decor' ? 'premade-decor' : 'categories');
        }
      } else {
        const targetRes = sanitizePlainText(slide.target_value ?? '', INPUT_LIMITS.url);
        safeTargetValue = targetRes.ok ? targetRes.value : '';
      }

      const overlayColorRaw = String(slide.overlay_color || '#14271e').trim();
      const safeOverlayColor = /^#[0-9a-fA-F]{3,8}$/.test(overlayColorRaw) ? overlayColorRaw : '#14271e';

      const result = await pool.query(
        `INSERT INTO public.hero_slides
          (id, label, title, description, action_label, action_enabled, target_type, target_value, image_url, overlay_enabled, overlay_color, sort_order, is_active, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         ON CONFLICT (id) DO UPDATE SET
          label = EXCLUDED.label,
          title = EXCLUDED.title,
          description = EXCLUDED.description,
          action_label = EXCLUDED.action_label,
          action_enabled = EXCLUDED.action_enabled,
          target_type = EXCLUDED.target_type,
          target_value = EXCLUDED.target_value,
          image_url = EXCLUDED.image_url,
          overlay_enabled = EXCLUDED.overlay_enabled,
          overlay_color = EXCLUDED.overlay_color,
          sort_order = EXCLUDED.sort_order,
          is_active = EXCLUDED.is_active
         RETURNING *`,
        [
          req.params.id,
          labelRes.value,
          titleRes.value,
          descRes.value,
          actionLabelRes.value || 'مشاهده',
          actionEnabled,
          slide.target_type,
          safeTargetValue,
          imageCheck.value,
          slide.overlay_enabled !== false,
          safeOverlayColor,
          slide.sort_order,
          slide.is_active !== false,
          Number.isSafeInteger(slide.created_at) ? slide.created_at : Date.now(),
        ]
      );
      invalidatePublicBootstrapCache();
      return res.json({ slide: result.rows[0] });
    } catch (err) {
      logError(
        { category: 'catalog', action: 'SAVE_HERO_FAILED', message: 'Failed to save hero slide', statusCode: 503, meta: { slideId: req.params.id } },
        err,
        req
      );
      return sendErrorResponse(res, 503, 'Hero slide could not be saved.');
    }
  });

  router.delete('/:id', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return sendErrorResponse(res, 401, 'احراز هویت الزامی است.');
      if (actor.role !== 'admin') return sendErrorResponse(res, 403, 'فقط مدیر کل اجازه حذف بنر را دارد.');

      const result = await pool.query('DELETE FROM public.hero_slides WHERE id = $1 RETURNING id', [req.params.id]);
      if (result.rowCount) {
        invalidatePublicBootstrapCache();
        return res.json({ status: 'success' });
      }
      return sendErrorResponse(res, 404, 'Slide not found.');
    } catch (err) {
      logError(
        { category: 'catalog', action: 'DELETE_HERO_FAILED', message: 'Failed to delete hero slide', statusCode: 503, meta: { slideId: req.params.id } },
        err,
        req
      );
      return sendErrorResponse(res, 503, 'Hero slide could not be deleted.');
    }
  });

  return router;
}
