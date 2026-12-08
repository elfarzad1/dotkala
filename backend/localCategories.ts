import express from 'express';
import type { Pool } from 'pg';
import { localSessionToken } from './localAuthRoutes';
import { resolveLocalSession } from './localAuth';
import { logError, sendErrorResponse } from './logger';
import { invalidatePublicBootstrapCache } from './bootstrapCache';
import { INPUT_LIMITS, sanitizePlainText, validateSafeUrl } from './inputValidation';

const columns = [
  'id',
  'slug',
  'slug_aliases',
  'name_fa',
  'name_en',
  'description_fa',
  'description_en',
  'base_type',
  'filters_config',
  'hashtags',
  'materials_config',
  'cover_image',
  'sort_order',
  'is_active',
  'price_inquiry_only',
  'show_last_price_on_inquiry',
  'unit_label_fa',
  'unit_label_en',
  'max_order_qty',
  'has_size_variants',
  'created_at',
] as const;
const bases = ['rug', 'table-rug', 'floor-covering', 'wall-covering'];
const filters = ['color', 'material', 'weave', 'size', 'price', 'collection', 'hashtags'];

export function localCategoriesRouter(pool: Pool) {
  const router = express.Router();
  router.get('/', async (req, res) => {
    try {
      const { rows } = await pool.query('SELECT * FROM public.categories ORDER BY sort_order, id');
      return res.json({ categories: rows });
    } catch (err) {
      logError({ category: 'catalog', action: 'LIST_CATEGORIES_FAILED', message: 'Failed to list categories', statusCode: 503 }, err, req);
      return sendErrorResponse(res, 503, 'Category service unavailable.');
    }
  });
  router.use(async (req, res, next) => {
    try {
      const user = await resolveLocalSession(pool, localSessionToken(req));
      if (!user) return sendErrorResponse(res, 401, 'Authentication required.');
      if (user.role !== 'admin') return sendErrorResponse(res, 403, 'Administrator required.');
      next();
    } catch (err) {
      logError({ category: 'catalog', action: 'CATEGORY_AUTH_FAILED', message: 'Category auth failed', statusCode: 503 }, err, req);
      return sendErrorResponse(res, 503, 'Authentication service unavailable.');
    }
  });
  router.put('/:id', async (req, res) => {
    const category = req.body;
    if (!category || typeof category !== 'object' || Array.isArray(category) ||
      typeof category.id !== 'string' || category.id !== req.params.id || category.id.length > 120 || !category.id ||
      typeof category.slug !== 'string' || !category.slug.trim() || category.slug.length > 120 ||
      typeof category.name_fa !== 'string' || !category.name_fa.trim() || category.name_fa.length > 200 ||
      typeof category.name_en !== 'string' || !category.name_en.trim() || category.name_en.length > 200 ||
      !bases.includes(category.base_type) || !Array.isArray(category.filters_config) ||
      category.filters_config.some((filter: unknown) => typeof filter !== 'string' || !filters.includes(filter)) ||
      !Array.isArray(category.hashtags) || category.hashtags.length > 200 || !Array.isArray(category.materials_config) || category.materials_config.length > 200 ||
      !Number.isSafeInteger(category.sort_order) || typeof category.is_active !== 'boolean' ||
      (category.price_inquiry_only != null && typeof category.price_inquiry_only !== 'boolean') ||
      (category.show_last_price_on_inquiry != null && typeof category.show_last_price_on_inquiry !== 'boolean') ||
      (category.has_size_variants != null && typeof category.has_size_variants !== 'boolean') ||
      (category.unit_label_fa != null && (typeof category.unit_label_fa !== 'string' || category.unit_label_fa.length > 60)) ||
      (category.unit_label_en != null && (typeof category.unit_label_en !== 'string' || category.unit_label_en.length > 60)) ||
      (category.max_order_qty != null && (!Number.isSafeInteger(category.max_order_qty) || category.max_order_qty < 1 || category.max_order_qty > 999)) ||
      !Number.isSafeInteger(category.created_at) ||
      ['description_fa', 'description_en', 'cover_image'].some(key => category[key] != null && (typeof category[key] !== 'string' || category[key].length > 4000))) {
      return res.status(400).json({ error: 'Invalid category.' });
    }
    const cleanSlug = category.slug.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{0,119}$/.test(cleanSlug)) {
      return res.status(400).json({ error: 'شناسه آدرس (Slug) باید فقط شامل حروف کوچک انگلیسی، عدد و خط تیره باشد.' });
    }

    const nameFaRes = sanitizePlainText(category.name_fa, INPUT_LIMITS.title);
    const nameEnRes = sanitizePlainText(category.name_en, INPUT_LIMITS.title);
    const descFaRes = sanitizePlainText(category.description_fa ?? '', INPUT_LIMITS.description, { multiline: true });
    const descEnRes = sanitizePlainText(category.description_en ?? '', INPUT_LIMITS.description, { multiline: true });
    const unitFaRes = sanitizePlainText(category.unit_label_fa ?? '', INPUT_LIMITS.shortLabel);
    const unitEnRes = sanitizePlainText(category.unit_label_en ?? '', INPUT_LIMITS.shortLabel);
    const coverRes = validateSafeUrl(category.cover_image ?? '', { allowRelative: true, maxLength: INPUT_LIMITS.url });
    if (!nameFaRes.ok || !nameEnRes.ok || !descFaRes.ok || !descEnRes.ok || !unitFaRes.ok || !unitEnRes.ok || !coverRes.ok) {
      return res.status(400).json({ error: 'مقادیر دسته‌بندی شامل کاراکتر غیرمجاز یا بیش از سقف مجاز است.' });
    }

    const normalizedBase: Record<string, any> = {
      ...category,
      slug: cleanSlug,
      name_fa: nameFaRes.value,
      name_en: nameEnRes.value,
      description_fa: descFaRes.value || null,
      description_en: descEnRes.value || null,
      cover_image: coverRes.value || null,
      price_inquiry_only: Boolean(category.price_inquiry_only),
      show_last_price_on_inquiry: Boolean(category.price_inquiry_only && category.show_last_price_on_inquiry),
      has_size_variants: Boolean(category.has_size_variants),
      unit_label_fa: unitFaRes.value || null,
      unit_label_en: unitEnRes.value || null,
      max_order_qty: category.max_order_qty == null ? null : Number(category.max_order_qty),
    };

    const client = await pool.connect().catch(() => null);
    if (!client) return res.status(503).json({ error: 'Database unavailable.' });
    try {
      await client.query('BEGIN');
      const existingRes = await client.query(
        "SELECT id, slug, base_type, COALESCE(slug_aliases, '[]'::jsonb) AS slug_aliases FROM public.categories WHERE id = $1 FOR UPDATE",
        [normalizedBase.id]
      );
      const existingRow = existingRes.rows[0] || null;
      if (bases.includes(normalizedBase.id) && normalizedBase.base_type !== normalizedBase.id) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'ساختار فنی سه‌بعدی ۴ دسته پایه قابل تغییر نیست.' });
      }
      if (existingRow && bases.includes(existingRow.id) && normalizedBase.base_type !== existingRow.base_type) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'ساختار فنی سه‌بعدی دسته‌های پایه قابل تغییر نیست.' });
      }
      const oldSlug = existingRow?.slug ? String(existingRow.slug).toLowerCase() : null;
      const existingAliases: string[] = Array.isArray(existingRow?.slug_aliases)
        ? existingRow.slug_aliases.map((item: unknown) => String(item || '').trim().toLowerCase()).filter(Boolean)
        : [];
      const reqAliases: string[] = Array.isArray(category.slug_aliases)
        ? category.slug_aliases
            .map((item: unknown) => String(item || '').trim().toLowerCase())
            .filter((item: string) => /^[a-z0-9][a-z0-9-]{0,119}$/.test(item))
        : [];
      const aliasSet = new Set<string>([...existingAliases, ...reqAliases]);
      if (oldSlug && oldSlug !== cleanSlug) {
        aliasSet.add(oldSlug);
      }
      aliasSet.delete(cleanSlug);
      normalizedBase.slug_aliases = Array.from(aliasSet).slice(0, 12);

      const values = columns.map(column =>
        ['filters_config', 'hashtags', 'materials_config', 'slug_aliases'].includes(column)
          ? JSON.stringify(normalizedBase[column])
          : normalizedBase[column] ?? null
      );
      const placeholders = columns.map((_, index) => `$${index + 1}`).join(', ');
      const updates = columns.filter(column => column !== 'id' && column !== 'created_at').map(column => `${column} = EXCLUDED.${column}`).join(', ');

      const result = await client.query(
        `INSERT INTO public.categories (${columns.join(', ')}) VALUES (${placeholders}) ON CONFLICT (id) DO UPDATE SET ${updates} RETURNING *`,
        values
      );
      if (oldSlug && oldSlug !== cleanSlug) {
        await client.query(
          'UPDATE public.products SET category_slug = $1 WHERE COALESCE(category_slug, category) = $2',
          [cleanSlug, oldSlug]
        );
        await client.query(
          'UPDATE public.users SET allowed_categories = array_replace(allowed_categories, $1, $2) WHERE $1 = ANY(allowed_categories)',
          [oldSlug, cleanSlug]
        );
        await client.query(
          `UPDATE public.users
           SET custom_menu_config = jsonb_set(
             custom_menu_config,
             '{productCategoryAccess}',
             (
               SELECT COALESCE(jsonb_agg(CASE WHEN elem = $1 THEN $2 ELSE elem END), '[]'::jsonb)
               FROM jsonb_array_elements_text(custom_menu_config->'productCategoryAccess') AS elem
             )
           )
           WHERE jsonb_typeof(custom_menu_config->'productCategoryAccess') = 'array'
             AND custom_menu_config->'productCategoryAccess' ? $1`,
          [oldSlug, cleanSlug]
        );
      }
      await client.query('COMMIT');
      invalidatePublicBootstrapCache();
      return res.json({ category: result.rows[0], previousSlug: oldSlug });
    } catch (error: any) {
      await client.query('ROLLBACK').catch(() => {});
      if (error?.code === '23505') return sendErrorResponse(res, 409, 'این آدرس (Slug) قبلاً برای دسته‌بندی دیگری ثبت شده است.');
      logError({ category: 'catalog', action: 'SAVE_CATEGORY_FAILED', message: 'Failed to save category', statusCode: 503, meta: { categoryId: req.params.id } }, error, req);
      return sendErrorResponse(res, 503, 'Category could not be saved.');
    } finally {
      client.release();
    }
  });
  router.delete('/:id', async (req, res) => {
    if (bases.includes(req.params.id)) return sendErrorResponse(res, 400, 'Core categories cannot be deleted.');
    try {
      const result = await pool.query(`DELETE FROM public.categories c WHERE c.id = $1
        AND NOT EXISTS (SELECT 1 FROM public.products p WHERE COALESCE(p.category_slug, p.category) = c.slug) RETURNING c.id`, [req.params.id]);
      if (!result.rowCount) return sendErrorResponse(res, 409, 'Category does not exist or is used by products.');
      invalidatePublicBootstrapCache();
      return res.json({ ok: true });
    } catch (err) {
      logError({ category: 'catalog', action: 'DELETE_CATEGORY_FAILED', message: 'Failed to delete category', statusCode: 503, meta: { categoryId: req.params.id } }, err, req);
      return sendErrorResponse(res, 503, 'Category could not be deleted.');
    }
  });
  return router;
}
