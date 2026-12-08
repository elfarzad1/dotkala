import express from 'express';
import crypto from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { localSessionToken } from './localAuthRoutes';
import { resolveLocalSession } from './localAuth';
import { logError, sendErrorResponse } from './logger';
import { invalidatePublicBootstrapCache } from './bootstrapCache';
import { INPUT_LIMITS, sanitizePlainText, validateSafeUrl } from './inputValidation';

const productFields = ['title_fa', 'title_en', 'description_fa', 'description_en', 'image_url', 'category', 'category_slug', 'collection_id', 'tags', 'color', 'material', 'price', 'width', 'height', 'ar_aspect_ratio', 'stock_status', 'out_of_stock_at', 'renewal_deadline_at', 'has_nudity', 'discount_percent', 'discount_starts_at', 'discount_ends_at', 'discount_updated_at', 'unit_label_fa', 'unit_label_en', 'max_order_qty', 'size_variants'];
const collectionFields = ['name_fa', 'name_en', 'slug', 'description', 'sort_order', 'discount_percent', 'discount_starts_at', 'discount_ends_at', 'discount_updated_at'];

const ARABIC_TO_PERSIAN_TITLE_CHARS: Record<string, string> = {
  'ي': 'ی',
  'ك': 'ک',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
};

function normalizeProductTitleKey(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[يك۰-۹٠-٩]/g, (ch) => ARABIC_TO_PERSIAN_TITLE_CHARS[ch] ?? ch)
    .toLowerCase();
}

function validDiscountFields(data: any): boolean {
  if ('discount_percent' in data && data.discount_percent !== null && (!Number.isSafeInteger(data.discount_percent) || data.discount_percent < 0 || data.discount_percent > 99)) return false;
  for (const key of ['discount_starts_at', 'discount_ends_at', 'discount_updated_at']) {
    if (key in data && data[key] !== null && (typeof data[key] !== 'number' || !Number.isFinite(data[key]) || data[key] < 0)) return false;
  }
  if (data.discount_starts_at != null && data.discount_ends_at != null && Number(data.discount_ends_at) < Number(data.discount_starts_at)) return false;
  return true;
}

function normalizeIncomingDiscountFields(data: Record<string, any>) {
  const hasDiscountTouch = ['discount_percent', 'discount_starts_at', 'discount_ends_at'].some((k) => k in data);
  if (!hasDiscountTouch) return;
  if ('discount_percent' in data && (!data.discount_percent || Number(data.discount_percent) <= 0)) {
    data.discount_percent = null;
    data.discount_starts_at = null;
    data.discount_ends_at = null;
    data.discount_updated_at = null;
  } else if (data.discount_updated_at === undefined) {
    data.discount_updated_at = Date.now();
  }
}

function validProduct(data: any): boolean {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  if (!Object.keys(data).every(key => productFields.includes(key))) return false;
  const textChecks: Array<{ key: string; max: number; required?: boolean; multiline?: boolean }> = [
    { key: 'title_fa', max: INPUT_LIMITS.title, required: true },
    { key: 'title_en', max: INPUT_LIMITS.title, required: true },
    { key: 'description_fa', max: INPUT_LIMITS.description, multiline: true },
    { key: 'description_en', max: INPUT_LIMITS.description, multiline: true },
    { key: 'category', max: INPUT_LIMITS.slug, required: true },
    { key: 'category_slug', max: INPUT_LIMITS.slug },
    { key: 'color', max: INPUT_LIMITS.color, required: true },
    { key: 'material', max: INPUT_LIMITS.material, required: true },
    { key: 'unit_label_fa', max: INPUT_LIMITS.shortLabel },
    { key: 'unit_label_en', max: INPUT_LIMITS.shortLabel },
  ];
  for (const rule of textChecks) {
    if (!(rule.key in data) || data[rule.key] === null) {
      if (rule.required && rule.key in data) return false;
      continue;
    }
    const res = sanitizePlainText(data[rule.key], rule.max, { multiline: rule.multiline });
    if (!res.ok) return false;
    if (rule.required && !res.value) return false;
    data[rule.key] = res.value || (rule.required ? res.value : null);
  }
  if ('image_url' in data) {
    const imgRes = validateSafeUrl(data.image_url, { allowRelative: true, maxLength: INPUT_LIMITS.url });
    if (!imgRes.ok || !imgRes.value) return false;
    data.image_url = imgRes.value;
  }
  if ('price' in data && data.price !== null && (!Number.isSafeInteger(data.price) || data.price < 0)) return false;
  if ('tags' in data) {
    if (!Array.isArray(data.tags) || data.tags.length > 100) return false;
    const cleanedTags: string[] = [];
    for (const tag of data.tags) {
      const tagRes = sanitizePlainText(tag, INPUT_LIMITS.tag);
      if (!tagRes.ok) return false;
      if (tagRes.value) cleanedTags.push(tagRes.value);
    }
    data.tags = cleanedTags;
  }
  if ('stock_status' in data && !['in_stock', 'out_of_stock_renewable', 'out_of_stock_permanent'].includes(data.stock_status)) return false;
  if ('collection_id' in data && data.collection_id !== null && (typeof data.collection_id !== 'string' || data.collection_id.length > 120)) return false;
  for (const key of ['width', 'height', 'out_of_stock_at', 'renewal_deadline_at']) if (key in data && data[key] !== null && (typeof data[key] !== 'number' || !Number.isFinite(data[key]) || data[key] < 0)) return false;
  if ('ar_aspect_ratio' in data && data.ar_aspect_ratio !== null && (typeof data.ar_aspect_ratio !== 'number' || !Number.isFinite(data.ar_aspect_ratio) || data.ar_aspect_ratio <= 0.05 || data.ar_aspect_ratio > 20)) return false;
  if ('has_nudity' in data && typeof data.has_nudity !== 'boolean') return false;
  if ('max_order_qty' in data && data.max_order_qty !== null && (!Number.isSafeInteger(data.max_order_qty) || data.max_order_qty < 1 || data.max_order_qty > 999)) return false;
  if ('size_variants' in data) {
    if (!Array.isArray(data.size_variants) || data.size_variants.length > 50) return false;
    for (const v of data.size_variants) {
      if (
        !v ||
        typeof v !== 'object' ||
        typeof v.id !== 'string' || !v.id.trim() || v.id.length > 100 ||
        typeof v.widthCm !== 'number' || !Number.isFinite(v.widthCm) || v.widthCm <= 0 || v.widthCm > 10000 ||
        typeof v.heightCm !== 'number' || !Number.isFinite(v.heightCm) || v.heightCm <= 0 || v.heightCm > 10000 ||
        typeof v.price !== 'number' || !Number.isSafeInteger(v.price) || v.price < 0
      ) {
        return false;
      }
      const labelRes = sanitizePlainText(v.label, INPUT_LIMITS.shortLabel);
      if (!labelRes.ok || !labelRes.value) return false;
      v.label = labelRes.value;
    }
  }
  if (!validDiscountFields(data)) return false;
  return true;
}

function validCollection(data: any): boolean {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  if (!Object.keys(data).every(key => collectionFields.includes(key))) return false;
  if ('sort_order' in data && !Number.isSafeInteger(data.sort_order)) return false;
  if (!validDiscountFields(data)) return false;
  for (const key of ['name_fa', 'name_en', 'slug', 'description'] as const) {
    if (!(key in data)) continue;
    const max = key === 'description' ? INPUT_LIMITS.description : key === 'slug' ? INPUT_LIMITS.slug : INPUT_LIMITS.title;
    const res = sanitizePlainText(data[key] ?? '', max, { multiline: key === 'description' });
    if (!res.ok) return false;
    data[key] = res.value;
  }
  return true;
}

async function checkCollection(client: PoolClient, collectionId: unknown, sellerId: string) {
  if (!collectionId) return true;
  return Boolean((await client.query('SELECT 1 FROM public.store_collections WHERE id = $1 AND seller_id = $2', [collectionId, sellerId])).rowCount);
}

async function checkCategory(client: PoolClient, slug: string, base: string) {
  const result = await client.query('SELECT base_type, is_active FROM public.categories WHERE slug = $1', [slug]);
  if (result.rowCount) return result.rows[0].is_active && result.rows[0].base_type === base;
  return ['rug', 'table-rug', 'floor-covering', 'wall-covering'].includes(slug) && slug === base;
}

function categoryAllowed(profile: any, slug: string) {
  const configured = profile.custom_menu_config?.productCategoryAccess;
  if (Array.isArray(configured)) return configured.includes(slug);
  return !profile.allowed_categories?.length || profile.allowed_categories.includes(slug);
}

export function localCatalogRouter(pool: Pool) {
  const router = express.Router();
  router.get('/sellers', async (req, res) => {
    try {
      const result = await pool.query("SELECT uid, display_name, display_name_en, role, allow_direct_chat, company_logo, company_slogan, company_description, location, COALESCE(store_sort_order, 1000) AS store_sort_order, created_at FROM public.users WHERE role = 'seller' AND NOT is_suspended ORDER BY COALESCE(store_sort_order, 1000) ASC, created_at ASC");
      return res.json({ sellers: result.rows });
    } catch (err) {
      logError({ category: 'catalog', action: 'LIST_SELLERS_FAILED', message: 'Failed to list sellers', statusCode: 503 }, err, req);
      return sendErrorResponse(res, 503, 'Seller service unavailable.');
    }
  });
  router.get('/collections', async (req, res) => {
    try { return res.json({ collections: (await pool.query('SELECT * FROM public.store_collections ORDER BY sort_order, id')).rows }); }
    catch (err) {
      logError({ category: 'catalog', action: 'LIST_COLLECTIONS_FAILED', message: 'Failed to list collections', statusCode: 503 }, err, req);
      return sendErrorResponse(res, 503, 'Collection service unavailable.');
    }
  });
  router.use(async (req, res, next) => {
    try {
      const user = await resolveLocalSession(pool, localSessionToken(req));
      if (!user) return sendErrorResponse(res, 401, 'Authentication required.');
      if (user.role !== 'admin' && user.role !== 'seller') return sendErrorResponse(res, 403, 'Seller or administrator required.');
      res.locals.actor = user;
      next();
    } catch (err) {
      logError({ category: 'catalog', action: 'CATALOG_AUTH_FAILED', message: 'Catalog session resolution failed', statusCode: 503 }, err, req);
      return sendErrorResponse(res, 503, 'Authentication service unavailable.');
    }
  });
  router.post('/collections', async (req, res) => {
    const actor = res.locals.actor;
    const { sellerId, ...data } = req.body || {};
    if (!validCollection(data) || !data.name_fa?.trim() || !data.slug?.trim()) return res.status(400).json({ error: 'Invalid collection.' });
    normalizeIncomingDiscountFields(data);
    const owner = actor.role === 'admin' && typeof sellerId === 'string' && sellerId !== 'system-preset' ? sellerId : actor.uid;
    const client = await pool.connect().catch(() => null);
    if (!client) return res.status(503).json({ error: 'Database unavailable.' });
    try {
      await client.query('BEGIN');
      const user = await client.query("SELECT uid, role, max_collections FROM public.users WHERE uid = $1 FOR UPDATE", [owner]);
      if (!user.rowCount || !['seller', 'admin'].includes(user.rows[0].role)) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Invalid collection owner.' }); }
      const count = await client.query('SELECT count(*)::int AS count FROM public.store_collections WHERE seller_id = $1', [owner]);
      if (actor.role !== 'admin' && count.rows[0].count >= user.rows[0].max_collections) { await client.query('ROLLBACK'); return res.status(403).json({ error: 'Collection limit reached.' }); }
      const result = await client.query(
        'INSERT INTO public.store_collections (id, seller_id, name_fa, name_en, slug, description, sort_order, discount_percent, discount_starts_at, discount_ends_at, discount_updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *',
        [crypto.randomUUID(), owner, data.name_fa, data.name_en || '', data.slug, data.description || '', data.sort_order ?? 0, data.discount_percent ?? null, data.discount_starts_at ?? null, data.discount_ends_at ?? null, data.discount_updated_at ?? null]
      );
      await client.query('COMMIT');
      invalidatePublicBootstrapCache();
      return res.status(201).json({ collection: result.rows[0] });
    } catch (error: any) {
      await client.query('ROLLBACK').catch(() => {});
      const status = error?.code === '23505' ? 409 : 503;
      if (status === 503) logError({ category: 'catalog', action: 'CREATE_COLLECTION_FAILED', message: 'Failed to create collection', statusCode: 503 }, error, req);
      return sendErrorResponse(res, status, 'Collection could not be saved.');
    }
    finally { client.release(); }
  });
  router.put('/collections/:id', async (req, res) => {
    const data = req.body ? { ...req.body } : {};
    if (!validCollection(data) || !Object.keys(data).length || ('name_fa' in data && !data.name_fa.trim())) return sendErrorResponse(res, 400, 'Invalid collection.');
    normalizeIncomingDiscountFields(data);
    const keys = Object.keys(data);
    try {
      const result = await pool.query(`UPDATE public.store_collections SET ${keys.map((key, index) => `${key} = $${index + 1}`).join(', ')} WHERE id = $${keys.length + 1} AND ($${keys.length + 2} = 'admin' OR seller_id = $${keys.length + 3}) RETURNING *`, [...keys.map(key => data[key]), req.params.id, res.locals.actor.role, res.locals.actor.uid]);
      if (!result.rowCount) return sendErrorResponse(res, 404, 'Collection unavailable.');
      invalidatePublicBootstrapCache();
      return res.json({ collection: result.rows[0] });
    } catch (error: any) {
      const status = error?.code === '23505' ? 409 : 503;
      if (status === 503) logError({ category: 'catalog', action: 'UPDATE_COLLECTION_FAILED', message: 'Failed to update collection', statusCode: 503, meta: { collectionId: req.params.id } }, error, req);
      return sendErrorResponse(res, status, 'Collection could not be updated.');
    }
  });
  router.delete('/collections/:id', async (req, res) => {
    const client = await pool.connect().catch((err) => {
      logError({ category: 'catalog', action: 'DB_CONNECT_FAILED', message: 'Pool connect failed in delete collection', statusCode: 503 }, err, req);
      return null;
    });
    if (!client) return sendErrorResponse(res, 503, 'Database unavailable.');
    try {
      await client.query('BEGIN');
      const result = await client.query("DELETE FROM public.store_collections WHERE id = $1 AND ($2 = 'admin' OR seller_id = $3) RETURNING id", [req.params.id, res.locals.actor.role, res.locals.actor.uid]);
      if (!result.rowCount) { await client.query('ROLLBACK'); return sendErrorResponse(res, 404, 'Collection unavailable.'); }
      await client.query('UPDATE public.products SET collection_id = NULL WHERE collection_id = $1', [req.params.id]);
      await client.query('COMMIT');
      invalidatePublicBootstrapCache();
      return res.json({ ok: true });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      logError({ category: 'catalog', action: 'DELETE_COLLECTION_FAILED', message: 'Failed to delete collection', statusCode: 503, meta: { collectionId: req.params.id } }, err, req);
      return sendErrorResponse(res, 503, 'Collection could not be deleted.');
    }
    finally { client.release(); }
  });
  router.post('/products', async (req, res) => {
    const actor = res.locals.actor;
    const { sellerId, ...data } = req.body || {};
    if (!validProduct(data) || !data.title_fa?.trim() || !data.title_en?.trim() || !data.image_url || !data.category || !data.color || !data.material) return res.status(400).json({ error: 'Invalid product.' });
    data.title_fa = data.title_fa.trim();
    data.title_en = data.title_en.trim();
    normalizeIncomingDiscountFields(data);
    const owner = actor.role === 'admin' && typeof sellerId === 'string' && sellerId !== 'system-preset' ? sellerId : actor.uid;
    const client = await pool.connect().catch(() => null);
    if (!client) return res.status(503).json({ error: 'Database unavailable.' });
    try {
      await client.query('BEGIN');
      const user = await client.query('SELECT * FROM public.users WHERE uid = $1 FOR UPDATE', [owner]);
      if (!user.rowCount || !['seller', 'admin'].includes(user.rows[0].role)) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Invalid product owner.' }); }
      const profile = user.rows[0];
      if (actor.role === 'seller') {
        const count = await client.query('SELECT count(*)::int AS count FROM public.products WHERE seller_id = $1', [owner]);
        if ((profile.membership_expires_at && Number(profile.membership_expires_at) < Date.now()) || count.rows[0].count >= profile.upload_limit || !categoryAllowed(profile, data.category_slug || data.category) || (data.image_url.startsWith('/media/') && !data.image_url.startsWith(`/media/${actor.uid}/`))) { await client.query('ROLLBACK'); return res.status(403).json({ error: 'Product permission or limit exceeded.' }); }
      }
      const nextFaKey = normalizeProductTitleKey(data.title_fa);
      const nextEnKey = normalizeProductTitleKey(data.title_en);
      const storeTitles = await client.query('SELECT * FROM public.products WHERE seller_id = $1', [owner]);
      const idempotentRetry = storeTitles.rows.find(
        (row) =>
          row.image_url === data.image_url &&
          normalizeProductTitleKey(row.title_fa) === nextFaKey &&
          normalizeProductTitleKey(row.title_en) === nextEnKey
      );
      if (idempotentRetry) {
        await client.query('COMMIT');
        return res.status(200).json({ product: idempotentRetry });
      }
      const duplicateRow = storeTitles.rows.find(
        (row) => normalizeProductTitleKey(row.title_fa) === nextFaKey || normalizeProductTitleKey(row.title_en) === nextEnKey
      );
      if (duplicateRow) {
        await client.query('ROLLBACK');
        const dupField = normalizeProductTitleKey(duplicateRow.title_fa) === nextFaKey ? 'فارسی' : 'انگلیسی';
        return res.status(409).json({
          error: `محصولی با این نام ${dupField} در این فروشگاه قبلاً ثبت شده است. لطفاً نام دیگری انتخاب کنید.`,
        });
      }
      if (!await checkCategory(client, data.category_slug || data.category, data.category)) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Invalid category.' }); }
      if (!await checkCollection(client, data.collection_id, owner)) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Invalid collection owner.' }); }
      const keys = Object.keys(data);
      const serializedValues = keys.map(key => (key === 'size_variants' ? JSON.stringify(data[key] ?? []) : data[key]));
      const initialApproved = actor.role === 'admin';
      const initialModerationStatus = initialApproved ? 'approved' : 'pending';
      const result = await client.query(`INSERT INTO public.products (id, seller_id, seller_name, seller_name_en, approved, moderation_status, rejection_reason, ${keys.join(', ')}) VALUES ($1,$2,$3,$4,$5,$6,NULL,${keys.map((_, index) => `$${index + 7}`).join(', ')}) RETURNING *`, [crypto.randomUUID(), owner, profile.display_name, profile.display_name_en, initialApproved, initialModerationStatus, ...serializedValues]);
      await client.query('COMMIT');
      invalidatePublicBootstrapCache();
      return res.status(201).json({ product: result.rows[0] });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      logError({ category: 'catalog', action: 'CREATE_PRODUCT_FAILED', message: 'Failed to create product', statusCode: 503 }, err, req);
      return sendErrorResponse(res, 503, 'Product could not be saved.');
    }
    finally { client.release(); }
  });
  router.put('/products/:id', async (req, res) => {
    const actor = res.locals.actor;
    const { approved, ...data } = req.body || {};
    if (!validProduct(data) || (!Object.keys(data).length && approved === undefined) || (approved !== undefined && (actor.role !== 'admin' || typeof approved !== 'boolean'))) return sendErrorResponse(res, 400, 'Invalid product update.');
    if ('title_fa' in data && typeof data.title_fa === 'string') data.title_fa = data.title_fa.trim();
    if ('title_en' in data && typeof data.title_en === 'string') data.title_en = data.title_en.trim();
    normalizeIncomingDiscountFields(data);
    const client = await pool.connect().catch((err) => {
      logError({ category: 'catalog', action: 'DB_CONNECT_FAILED', message: 'Pool connect failed in update product', statusCode: 503 }, err, req);
      return null;
    });
    if (!client) return sendErrorResponse(res, 503, 'Database unavailable.');
    try {
      await client.query('BEGIN');
      const result = await client.query("SELECT * FROM public.products WHERE id = $1 AND ($2 = 'admin' OR seller_id = $3) FOR UPDATE", [req.params.id, actor.role, actor.uid]);
      if (!result.rowCount) { await client.query('ROLLBACK'); return sendErrorResponse(res, 404, 'Product unavailable.'); }
      const product = result.rows[0];
      if ('title_fa' in data || 'title_en' in data) {
        await client.query('SELECT 1 FROM public.users WHERE uid = $1 FOR UPDATE', [product.seller_id]);
        const nextFaKey = normalizeProductTitleKey('title_fa' in data ? data.title_fa : product.title_fa);
        const nextEnKey = normalizeProductTitleKey('title_en' in data ? data.title_en : product.title_en);
        const storeTitles = await client.query('SELECT id, title_fa, title_en FROM public.products WHERE seller_id = $1 AND id <> $2', [product.seller_id, req.params.id]);
        const duplicateRow = storeTitles.rows.find(
          (row) => (nextFaKey && normalizeProductTitleKey(row.title_fa) === nextFaKey) || (nextEnKey && normalizeProductTitleKey(row.title_en) === nextEnKey)
        );
        if (duplicateRow) {
          await client.query('ROLLBACK');
          const dupField = nextFaKey && normalizeProductTitleKey(duplicateRow.title_fa) === nextFaKey ? 'فارسی' : 'انگلیسی';
          return sendErrorResponse(
            res,
            409,
            `محصول دیگری با این نام ${dupField} در این فروشگاه وجود دارد. لطفاً نام دیگری انتخاب کنید.`
          );
        }
      }
      const category = data.category ?? product.category;
      const categorySlug = data.category_slug ?? product.category_slug ?? category;
      if (('category' in data || 'category_slug' in data) && !await checkCategory(client, categorySlug, category)) { await client.query('ROLLBACK'); return sendErrorResponse(res, 400, 'Invalid category.'); }
      if (data.stock_status === 'in_stock' && product.stock_status !== 'in_stock' && (!('price' in data) || data.price === null)) {
        const catRes = await client.query('SELECT price_inquiry_only FROM public.categories WHERE slug = $1', [categorySlug]);
        const isPriceInquiryCategory = Boolean(catRes.rows[0]?.price_inquiry_only);
        if (!isPriceInquiryCategory) {
          await client.query('ROLLBACK');
          return sendErrorResponse(res, 400, 'A confirmed price is required.');
        }
      }
      if (actor.role === 'seller') {
        const owner = await client.query('SELECT allowed_categories, custom_menu_config, membership_expires_at FROM public.users WHERE uid = $1', [actor.uid]);
        if ((owner.rows[0].membership_expires_at && Number(owner.rows[0].membership_expires_at) < Date.now()) || (('category' in data || 'category_slug' in data) && !categoryAllowed(owner.rows[0], categorySlug)) || (product.approved && data.image_url && data.image_url !== product.image_url) || (data.image_url?.startsWith('/media/') && !data.image_url.startsWith(`/media/${actor.uid}/`))) { await client.query('ROLLBACK'); return sendErrorResponse(res, 403, 'Product update is not permitted.'); }
      }
      if ('collection_id' in data && !await checkCollection(client, data.collection_id, product.seller_id)) { await client.query('ROLLBACK'); return sendErrorResponse(res, 400, 'Invalid collection owner.'); }
      if (approved !== undefined) {
        data.approved = approved;
        data.moderation_status = approved ? 'approved' : 'pending';
        if (approved) {
          data.rejection_reason = null;
        }
      } else if (actor.role === 'seller' && product.moderation_status === 'rejected') {
        // Seller saving corrections to a rejected product automatically queues it back for Admin review
        data.approved = false;
        data.moderation_status = 'pending';
        data.rejection_reason = null;
      }
      const keys = Object.keys(data);
      const serializedValues = keys.map(key => (key === 'size_variants' ? JSON.stringify(data[key] ?? []) : data[key]));
      const updated = await client.query(`UPDATE public.products SET ${keys.map((key, index) => `${key} = $${index + 1}`).join(', ')} WHERE id = $${keys.length + 1} RETURNING *`, [...serializedValues, req.params.id]);
      await client.query('COMMIT');
      invalidatePublicBootstrapCache();
      return res.json({ product: updated.rows[0] });
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      logError({ category: 'catalog', action: 'UPDATE_PRODUCT_FAILED', message: 'Failed to update product', statusCode: 503, meta: { productId: req.params.id } }, err, req);
      return sendErrorResponse(res, 503, 'Product could not be updated.');
    }
    finally { client.release(); }
  });

  // Admin: Reject a product with mandatory reason (notifies seller for revisions instead of deleting)
  router.post('/products/:id/reject', async (req, res) => {
    const actor = res.locals.actor;
    if (actor.role !== 'admin') return sendErrorResponse(res, 403, 'فقط مدیر کل مجاز به رد محصول است.');
    const reasonCheck = sanitizePlainText(req.body?.reason ?? '', INPUT_LIMITS.message, { multiline: true });
    if (!reasonCheck.ok || reasonCheck.value.length < 4) {
      return sendErrorResponse(res, 400, reasonCheck.reason || 'لطفاً دلیل رد محصول را وارد کنید (بین ۴ تا ۱۰۰۰ کاراکتر).');
    }
    const rawReason = reasonCheck.value;
    try {
      const updated = await pool.query(
        `UPDATE public.products
         SET approved = false,
             moderation_status = 'rejected',
             rejection_reason = $1
         WHERE id = $2
         RETURNING *`,
        [rawReason, req.params.id]
      );
      if (!updated.rowCount) return sendErrorResponse(res, 404, 'محصول یافت نشد.');
      invalidatePublicBootstrapCache();
      return res.json({ product: updated.rows[0] });
    } catch (err) {
      logError({ category: 'catalog', action: 'REJECT_PRODUCT_FAILED', message: 'Failed to reject product', statusCode: 503, meta: { productId: req.params.id } }, err, req);
      return sendErrorResponse(res, 503, 'ثبت رد محصول ناموفق بود.');
    }
  });

  // Seller/Admin: Resubmit a rejected product to the pending moderation queue
  router.post('/products/:id/resubmit', async (req, res) => {
    const actor = res.locals.actor;
    try {
      const updated = await pool.query(
        `UPDATE public.products
         SET approved = false,
             moderation_status = 'pending',
             rejection_reason = NULL
         WHERE id = $1 AND ($2 = 'admin' OR seller_id = $3)
         RETURNING *`,
        [req.params.id, actor.role, actor.uid]
      );
      if (!updated.rowCount) return sendErrorResponse(res, 404, 'محصول یافت نشد یا مجوز دسترسی ندارید.');
      invalidatePublicBootstrapCache();
      return res.json({ product: updated.rows[0] });
    } catch (err) {
      logError({ category: 'catalog', action: 'RESUBMIT_PRODUCT_FAILED', message: 'Failed to resubmit product', statusCode: 503, meta: { productId: req.params.id } }, err, req);
      return sendErrorResponse(res, 503, 'ارسال مجدد محصول ناموفق بود.');
    }
  });

  router.delete('/products/:id', async (req, res) => {
    try {
      const result = await pool.query("DELETE FROM public.products WHERE id = $1 AND ($2 = 'admin' OR seller_id = $3) RETURNING id", [req.params.id, res.locals.actor.role, res.locals.actor.uid]);
      if (!result.rowCount) return sendErrorResponse(res, 404, 'Product unavailable.');
      invalidatePublicBootstrapCache();
      return res.json({ ok: true });
    } catch (err) {
      logError({ category: 'catalog', action: 'DELETE_PRODUCT_FAILED', message: 'Failed to delete product', statusCode: 503, meta: { productId: req.params.id } }, err, req);
      return sendErrorResponse(res, 503, 'Product could not be deleted.');
    }
  });
  return router;
}
