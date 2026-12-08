/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import net from 'node:net';
import crypto from 'node:crypto';
import type { Pool } from 'pg';
import { getOrLoadSsrSnapshot } from './bootstrapCache';
import {
  applySeoOverride,
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
  buildOrganizationAndWebsiteJsonLd,
  buildProductCanonicalPath,
  buildProductJsonLd,
  buildStoreCanonicalPath,
  createSlugServer,
  DEFAULT_SEO_DESC_EN,
  DEFAULT_SEO_DESC_FA,
  DEFAULT_SEO_TITLE_EN,
  DEFAULT_SEO_TITLE_FA,
  resolveOgImageUrl,
  sanitizeCanonicalUrl,
  SeoEntityType,
  SeoOverrideRecord,
  shouldNoIndexRequest,
  SitemapArticleEntry,
  SitemapCategoryEntry,
  SitemapProductEntry,
  SitemapStoreEntry,
  SsrArticleData,
  SsrCategoryData,
  SsrPageMeta,
  SsrProductData,
  SsrSemanticLink,
  truncateSeoDescription,
  truncateSeoTitle,
} from './seoCore';

export const DEFAULT_PUBLIC_CATEGORIES: SsrCategoryData[] = [
  {
    slug: 'wall-covering',
    nameFa: 'دیوارپوش و کاغذدیواری',
    nameEn: 'Wall Coverings',
    descriptionFa: 'مجموعه تخصصی دیوارپوش‌های سنگی، مرمر، بتنی، چوبی و کاغذدیواری با شبیه‌ساز سه‌بعدی.',
    descriptionEn: 'Luxury marble, stone, wood, and wallpaper wall coverings in 3D & AR.',
  },
  {
    slug: 'floor-covering',
    nameFa: 'کف‌پوش، پارکت و سرامیک',
    nameEn: 'Floor Coverings & Parquet',
    descriptionFa: 'انواع پارکت، لمینت، گرانیت و سرامیک کف با قابلیت تنظیم بندکشی و چیدمان سه‌بعدی.',
    descriptionEn: 'Parquet, laminate, stone, and ceramic floor coverings with custom grout simulation.',
  },
  {
    slug: 'rug',
    nameFa: 'فرش دستباف و ماشینی',
    nameEn: 'Persian Rugs & Carpets',
    descriptionFa: 'شبیه‌سازی سه‌بعدی و واقعیت افزوده فرش‌های دستباف و ماشینی تبریز، اصفهان و کاشان در فضای خانه.',
    descriptionEn: 'Handcrafted and machine-woven Persian rugs visualized in 3D and Mobile AR.',
  },
  {
    slug: 'table-rug',
    nameFa: 'تابلوفرش و دیوارکوب',
    nameEn: 'Tableau Rugs',
    descriptionFa: 'تابلوفرش‌های ابریشمی و استادباف با قاب‌های کلاسیک و مدرن قابل تست روی دیوار.',
    descriptionEn: 'Silk and woven tableau rugs rendered in lifelike 3D wall environments.',
  },
];

const CATEGORY_ALIASES: Record<string, { titleFa: string; titleEn: string; descFa: string; descEn: string }> = {
  'rug-expo': {
    titleFa: 'نمایشگاه مجازی و گالری هوشمند | dotVisionX AR Expo',
    titleEn: 'Smart Virtual Exhibition & Gallery | dotVisionX',
    descFa: 'بازدید از گالری‌های فرش و محصولات دکوراسیون در فضای واقعیت افزوده و سه‌بعدی.',
    descEn: 'Explore virtual 3D exhibition halls and mobile AR galleries.',
  },
  'final-selection-test': {
    titleFa: 'آزمایشگاه چیدمان و مقایسه چندمحصولی | dotVisionX',
    titleEn: 'Multi-Product Layout Visualizer | dotVisionX',
    descFa: 'مقایسه همزمان چند طرح فرش، کف‌پوش و دیوارپوش در یک فضای سه‌بعدی تعاملی.',
    descEn: 'Compare multiple rugs and surfaces side-by-side in interactive 3D.',
  },
  'premade-decor': {
    titleFa: 'دکوراسیون آماده و پیش‌تنظیم‌شده | dotVisionX',
    titleEn: 'Curated Ready Interior Scenes | dotVisionX',
    descFa: 'انتخاب و تست محصولات روی فضاهای دکوراسیون آماده با چیدمان واقعی.',
    descEn: 'Test rugs and surface finishes on curated interior room scenes.',
  },
};

export interface SeoOverrideStorageAdapter {
  readDisk: () => SeoOverrideRecord[];
  writeDisk: (records: SeoOverrideRecord[]) => void;
}

function normalizeOverrideRow(row: any): SeoOverrideRecord {
  return {
    id: String(row.id),
    entityType: row.entity_type || row.entityType || 'page',
    entityKey: String(row.entity_key ?? row.entityKey ?? ''),
    titleFa: row.title_fa ?? row.titleFa ?? null,
    descriptionFa: row.description_fa ?? row.descriptionFa ?? null,
    titleEn: row.title_en ?? row.titleEn ?? null,
    descriptionEn: row.description_en ?? row.descriptionEn ?? null,
    focusKeywords: Array.isArray(row.focus_keywords || row.focusKeywords)
      ? (row.focus_keywords || row.focusKeywords).map((k: unknown) => String(k).trim()).filter(Boolean)
      : [],
    canonicalUrl: row.canonical_url ?? row.canonicalUrl ?? null,
    ogImage: row.og_image ?? row.ogImage ?? null,
    noIndex: Boolean(row.no_index ?? row.noIndex ?? false),
    updatedBy: row.updated_by ?? row.updatedBy ?? null,
    updatedAt: Number(row.updated_at ?? row.updatedAt ?? Date.now()),
  };
}

export async function listSeoOverrides(
  pool: Pool | null,
  localAuthEnabled: boolean,
  diskAdapter: SeoOverrideStorageAdapter
): Promise<SeoOverrideRecord[]> {
  if (localAuthEnabled && pool) {
    try {
      const res = await pool.query('SELECT * FROM public.seo_overrides ORDER BY updated_at DESC LIMIT 500');
      return res.rows.map(normalizeOverrideRow);
    } catch {
      return diskAdapter.readDisk();
    }
  }
  return diskAdapter.readDisk();
}

export async function upsertSeoOverride(
  pool: Pool | null,
  localAuthEnabled: boolean,
  diskAdapter: SeoOverrideStorageAdapter,
  input: {
    entityType: SeoEntityType;
    entityKey: string;
    titleFa?: string | null;
    descriptionFa?: string | null;
    titleEn?: string | null;
    descriptionEn?: string | null;
    focusKeywords?: string[];
    canonicalUrl?: string | null;
    ogImage?: string | null;
    noIndex?: boolean;
    updatedBy?: string | null;
  }
): Promise<SeoOverrideRecord> {
  const now = Date.now();
  const cleanKey = String(input.entityKey || '').trim() || '/';
  const keywords = Array.isArray(input.focusKeywords)
    ? input.focusKeywords.map((k) => String(k || '').trim()).filter(Boolean).slice(0, 20)
    : [];

  if (localAuthEnabled && pool) {
    const id = `seo-${crypto.randomUUID()}`;
    const res = await pool.query(
      `INSERT INTO public.seo_overrides
        (id, entity_type, entity_key, title_fa, description_fa, title_en, description_en, focus_keywords, canonical_url, og_image, no_index, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       ON CONFLICT (entity_type, entity_key) DO UPDATE SET
         title_fa = EXCLUDED.title_fa,
         description_fa = EXCLUDED.description_fa,
         title_en = EXCLUDED.title_en,
         description_en = EXCLUDED.description_en,
         focus_keywords = EXCLUDED.focus_keywords,
         canonical_url = EXCLUDED.canonical_url,
         og_image = EXCLUDED.og_image,
         no_index = EXCLUDED.no_index,
         updated_by = EXCLUDED.updated_by,
         updated_at = EXCLUDED.updated_at
       RETURNING *`,
      [
        id,
        input.entityType,
        cleanKey,
        input.titleFa?.trim() || null,
        input.descriptionFa?.trim() || null,
        input.titleEn?.trim() || null,
        input.descriptionEn?.trim() || null,
        keywords,
        input.canonicalUrl?.trim() || null,
        input.ogImage?.trim() || null,
        Boolean(input.noIndex),
        input.updatedBy || null,
        now,
      ]
    );
    return normalizeOverrideRow(res.rows[0]);
  }

  const existing = diskAdapter.readDisk();
  const idx = existing.findIndex(
    (item) => item.entityType === input.entityType && item.entityKey === cleanKey
  );
  const record: SeoOverrideRecord = {
    id: idx >= 0 ? existing[idx].id : `seo-${crypto.randomUUID()}`,
    entityType: input.entityType,
    entityKey: cleanKey,
    titleFa: input.titleFa?.trim() || null,
    descriptionFa: input.descriptionFa?.trim() || null,
    titleEn: input.titleEn?.trim() || null,
    descriptionEn: input.descriptionEn?.trim() || null,
    focusKeywords: keywords,
    canonicalUrl: input.canonicalUrl?.trim() || null,
    ogImage: input.ogImage?.trim() || null,
    noIndex: Boolean(input.noIndex),
    updatedBy: input.updatedBy || null,
    updatedAt: now,
  };
  const next = idx >= 0 ? existing.map((item, i) => (i === idx ? record : item)) : [record, ...existing];
  diskAdapter.writeDisk(next);
  return record;
}

export async function deleteSeoOverrideById(
  pool: Pool | null,
  localAuthEnabled: boolean,
  diskAdapter: SeoOverrideStorageAdapter,
  id: string
): Promise<boolean> {
  if (localAuthEnabled && pool) {
    const res = await pool.query('DELETE FROM public.seo_overrides WHERE id = $1 RETURNING id', [id]);
    return Boolean(res.rowCount && res.rowCount > 0);
  }
  const existing = diskAdapter.readDisk();
  const next = existing.filter((item) => item.id !== id);
  if (next.length === existing.length) return false;
  diskAdapter.writeDisk(next);
  return true;
}

export async function findSeoOverride(
  pool: Pool | null,
  localAuthEnabled: boolean,
  diskAdapter: SeoOverrideStorageAdapter,
  entityType: SeoEntityType,
  entityKey: string
): Promise<SeoOverrideRecord | null> {
  if (localAuthEnabled && pool) {
    try {
      const res = await pool.query(
        'SELECT * FROM public.seo_overrides WHERE entity_type = $1 AND entity_key = $2 LIMIT 1',
        [entityType, entityKey]
      );
      return res.rows[0] ? normalizeOverrideRow(res.rows[0]) : null;
    } catch {
      // Fallback to disk below
    }
  }
  const list = diskAdapter.readDisk();
  return list.find((item) => item.entityType === entityType && item.entityKey === entityKey) || null;
}

function toIsoDate(value: unknown): string | undefined {
  if (value == null || value === '') return undefined;
  const num = Number(value);
  if (Number.isFinite(num) && num > 1000000000) {
    return new Date(num).toISOString();
  }
  const parsed = Date.parse(String(value));
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString();
  }
  return undefined;
}

interface CatalogSnapshot {
  categories: SsrCategoryData[];
  sellers: Array<{
    uid: string;
    displayName: string;
    displayNameEn: string;
    companyDescription: string;
    companySlogan: string;
    companyLogo: string;
    location: string;
    role: string;
    updatedAt?: string;
    canonicalPath: string;
  }>;
  products: Array<SsrProductData & { updatedAtIso?: string }>;
}

async function loadCatalogSnapshot(
  pool: Pool | null,
  localAuthEnabled: boolean
): Promise<CatalogSnapshot> {
  if (!localAuthEnabled || !pool) {
    return {
      categories: DEFAULT_PUBLIC_CATEGORIES,
      sellers: [],
      products: [],
    };
  }

  return getOrLoadSsrSnapshot(async () => {
    try {
      const [catRes, sellerRes, prodRes] = await Promise.all([
        pool.query(
          'SELECT slug, slug_aliases, name_fa, name_en, description_fa, description_en, cover_image, price_inquiry_only FROM public.categories WHERE is_active = true ORDER BY sort_order, id'
        ),
        pool.query(
          "SELECT uid, display_name, display_name_en, company_description, company_slogan, company_logo, location, role, created_at FROM public.users WHERE role = 'seller' AND NOT is_suspended ORDER BY COALESCE(store_sort_order, 1000) ASC, created_at DESC LIMIT 500"
        ),
        pool.query(`
          SELECT p.id, p.title_fa, p.title_en, p.description_fa, p.description_en, p.image_url,
                 p.category, p.category_slug, p.seller_id, p.seller_name, p.seller_name_en,
                 p.price, p.stock_status, p.created_at,
                 u.role AS seller_role, u.is_suspended AS seller_suspended,
                 c.name_fa AS cat_name_fa, c.name_en AS cat_name_en, c.price_inquiry_only AS cat_price_inquiry
          FROM public.products p
          LEFT JOIN public.users u ON u.uid = p.seller_id
          LEFT JOIN public.categories c ON c.slug = COALESCE(p.category_slug, p.category)
          WHERE p.approved = true
            AND COALESCE(p.moderation_status, 'approved') = 'approved'
            AND (u.uid IS NULL OR NOT u.is_suspended)
          ORDER BY p.created_at DESC
          LIMIT 5000
        `),
      ]);

    const categories: SsrCategoryData[] =
      catRes.rows.length > 0
        ? catRes.rows.map((r: any) => ({
            slug: String(r.slug || '').trim(),
            slugAliases: Array.isArray(r.slug_aliases) ? r.slug_aliases.map((s: unknown) => String(s || '').trim()).filter(Boolean) : [],
            nameFa: String(r.name_fa || ''),
            nameEn: String(r.name_en || ''),
            descriptionFa: r.description_fa ? String(r.description_fa) : null,
            descriptionEn: r.description_en ? String(r.description_en) : null,
            coverImage: r.cover_image ? String(r.cover_image) : null,
            priceInquiryOnly: Boolean(r.price_inquiry_only),
          }))
        : DEFAULT_PUBLIC_CATEGORIES;

    const rawSellers = sellerRes.rows.map((r: any) => ({
      uid: String(r.uid || ''),
      displayName: String(r.display_name || ''),
      displayNameEn: String(r.display_name_en || ''),
      companyDescription: String(r.company_description || ''),
      companySlogan: String(r.company_slogan || ''),
      companyLogo: String(r.company_logo || ''),
      location: String(r.location || ''),
      role: String(r.role || 'seller'),
      updatedAt: toIsoDate(r.created_at),
    }));

    const sellers = rawSellers.map((s) => ({
      ...s,
      canonicalPath: buildStoreCanonicalPath(s, rawSellers),
    }));

    const rawProducts = prodRes.rows.map((r: any) => ({
      id: String(r.id),
      sellerId: r.seller_id ? String(r.seller_id) : null,
      sellerName: r.seller_name ? String(r.seller_name) : null,
      sellerNameEn: r.seller_name_en ? String(r.seller_name_en) : null,
      sellerRole: r.seller_role ? String(r.seller_role) : null,
      category: r.category ? String(r.category) : null,
      categorySlug: String(r.category_slug || r.category || 'rug'),
      categoryNameFa: r.cat_name_fa ? String(r.cat_name_fa) : null,
      categoryNameEn: r.cat_name_en ? String(r.cat_name_en) : null,
      titleFa: String(r.title_fa || ''),
      titleEn: String(r.title_en || ''),
      descriptionFa: r.description_fa ? String(r.description_fa) : null,
      descriptionEn: r.description_en ? String(r.description_en) : null,
      imageUrl: r.image_url ? String(r.image_url) : null,
      price: r.price != null ? Number(r.price) : null,
      priceInquiryOnly: Boolean(r.cat_price_inquiry),
      stockStatus: String(r.stock_status || 'in_stock'),
      createdAt: r.created_at != null ? Number(r.created_at) : null,
      updatedAtIso: toIsoDate(r.created_at),
    }));

    const products = rawProducts.map((p) => ({
      ...p,
      canonicalPath: buildProductCanonicalPath(p, rawSellers, rawProducts),
    }));

      return { categories, sellers, products };
    } catch {
      return {
        categories: DEFAULT_PUBLIC_CATEGORIES,
        sellers: [],
        products: [],
      };
    }
  });
}

async function loadProductRatingsForSsr(
  pool: Pool | null,
  localAuthEnabled: boolean,
  productId: string
): Promise<SsrProductData['ratingStats']> {
  if (!localAuthEnabled || !pool) return null;
  try {
    const res = await pool.query(
      `SELECT user_name, comment, rating, created_at
       FROM public.product_reviews
       WHERE product_id = $1 AND COALESCE(is_flagged_by_ai, false) = false
       ORDER BY created_at DESC
       LIMIT 10`,
      [productId]
    );
    const aggRes = await pool.query(
      `SELECT COUNT(*)::int AS review_count, COALESCE(AVG(rating), 0)::float AS avg_rating
       FROM public.product_reviews
       WHERE product_id = $1 AND COALESCE(is_flagged_by_ai, false) = false`,
      [productId]
    );
    const count = Number(aggRes.rows[0]?.review_count || 0);
    const avg = Number(aggRes.rows[0]?.avg_rating || 0);
    if (count <= 0) return null;
    return {
      reviewCount: count,
      avgRating: avg,
      reviews: res.rows.map((r: any) => ({
        author: String(r.user_name || 'کاربر'),
        comment: String(r.comment || ''),
        rating: Number(r.rating || 5),
        date: toIsoDate(r.created_at)?.split('T')[0] || new Date().toISOString().split('T')[0],
      })),
    };
  } catch {
    return null;
  }
}

export async function loadArticlesForSsr(
  pool: Pool | null,
  localAuthEnabled: boolean,
  inMemoryArticles: any[]
): Promise<SsrArticleData[]> {
  let rows = inMemoryArticles;
  if (localAuthEnabled && pool) {
    try {
      const dbRes = await pool.query(
        'SELECT id, slug, title_fa, title_en, summary_fa, content_fa, author, category_fa, cover_image, target_keywords, published_at, created_at, article_data FROM public.magazine_articles ORDER BY created_at DESC LIMIT 500'
      );
      rows = dbRes.rows.map((r: any) => ({
        ...(r.article_data || {}),
        id: r.id,
        slug: r.slug,
        titleFa: r.title_fa || r.article_data?.titleFa,
        titleEn: r.title_en || r.article_data?.titleEn,
        summaryFa: r.summary_fa || r.article_data?.summaryFa,
        contentFa: r.content_fa || r.article_data?.contentFa,
        author: r.author || r.article_data?.author,
        categoryFa: r.category_fa || r.article_data?.categoryFa,
        coverImage: r.cover_image || r.article_data?.coverImage,
        targetKeywords: r.target_keywords || r.article_data?.targetKeywords,
        publishedAt: r.published_at || r.article_data?.publishedAt,
        createdAt: r.created_at,
      }));
    } catch {
      rows = inMemoryArticles;
    }
  }
  return rows.map((a: any) => ({
    id: String(a.id || ''),
    slug: String(a.slug || a.id || ''),
    titleFa: String(a.titleFa || ''),
    titleEn: a.titleEn ? String(a.titleEn) : null,
    summaryFa: a.summaryFa ? String(a.summaryFa) : null,
    summaryEn: a.summaryEn ? String(a.summaryEn) : null,
    contentFa: a.contentFa ? String(a.contentFa) : null,
    coverImage: a.coverImage ? String(a.coverImage) : null,
    author: a.author ? String(a.author) : null,
    categoryFa: a.categoryFa ? String(a.categoryFa) : null,
    publishedAt: a.publishedAt ? String(a.publishedAt) : null,
    targetKeywords: Array.isArray(a.targetKeywords) ? a.targetKeywords : [],
    updatedAt: Number(a.createdAt || 0) || undefined,
  }));
}

export async function loadSitemapDataFromBackend(params: {
  pool: Pool | null;
  localAuthEnabled: boolean;
  inMemoryArticles: any[];
}): Promise<{
  categories: SitemapCategoryEntry[];
  stores: SitemapStoreEntry[];
  products: SitemapProductEntry[];
  articles: SitemapArticleEntry[];
}> {
  const [snapshot, articles] = await Promise.all([
    loadCatalogSnapshot(params.pool, params.localAuthEnabled),
    loadArticlesForSsr(params.pool, params.localAuthEnabled, params.inMemoryArticles),
  ]);

  const categories: SitemapCategoryEntry[] = snapshot.categories.map((c) => ({
    slug: c.slug,
  }));

  const stores: SitemapStoreEntry[] = snapshot.sellers.map((s) => ({
    canonicalPath: s.canonicalPath,
    lastmod: s.updatedAt,
  }));

  const products: SitemapProductEntry[] = snapshot.products
    .filter((p) => (p.stockStatus || 'in_stock') === 'in_stock')
    .map((p) => ({
      canonicalPath: p.canonicalPath,
      title: p.titleFa,
      imageUrl: p.imageUrl,
      lastmod: p.updatedAtIso,
    }));

  const articleEntries: SitemapArticleEntry[] = articles.map((a) => ({
    slug: a.slug || a.id,
    title: a.titleFa,
    coverImage: a.coverImage,
    lastmod: a.updatedAt ? new Date(a.updatedAt).toISOString() : undefined,
  }));

  return {
    categories,
    stores,
    products,
    articles: articleEntries,
  };
}

export async function resolveSsrPageForRequest(params: {
  pathname: string;
  query: Record<string, unknown>;
  baseUrl: string;
  pool: Pool | null;
  localAuthEnabled: boolean;
  inMemoryArticles: any[];
  diskAdapter: SeoOverrideStorageAdapter;
  siteNameFa?: string;
  siteNameEn?: string;
}): Promise<SsrPageMeta> {
  const {
    pathname,
    query,
    baseUrl,
    pool,
    localAuthEnabled,
    inMemoryArticles,
    diskAdapter,
    siteNameFa = 'dotVisionX',
    siteNameEn = 'dotVisionX',
  } = params;
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const isFa = String(query?.lang || '').toLowerCase() !== 'en';
  const siteName = isFa ? siteNameFa : siteNameEn;
  const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/';
  const noIndexByQueryOrPath = shouldNoIndexRequest(cleanPath, query);

  const [snapshot, articles] = await Promise.all([
    loadCatalogSnapshot(pool, localAuthEnabled),
    loadArticlesForSsr(pool, localAuthEnabled, inMemoryArticles),
  ]);

  const defaultLinks: SsrSemanticLink[] = [
    { label: 'پاساژ دکوراسیون دات‌کالا', href: '/dotkala' },
    ...snapshot.categories.slice(0, 4).map((c) => ({
      label: c.nameFa,
      href: `/dotkala/dotvisionx/${encodeURIComponent(c.slug)}`,
    })),
    { label: 'مجله تخصصی دکوراسیون', href: '/blog' },
    { label: 'درباره ما', href: '/about' },
  ];

  const buildNotFound = (reason: 'page' | 'product' | 'store' | 'category' | 'article'): SsrPageMeta => {
    const titles: Record<typeof reason, string> = {
      page: '۴۰۴ — صفحه مورد نظر یافت نشد | dotVisionX',
      product: '۴۰۴ — محصول مورد نظر یافت نشد | dotVisionX',
      store: '۴۰۴ — غرفه یا فروشگاه یافت نشد | dotVisionX',
      category: '۴۰۴ — دسته‌بندی مورد نظر یافت نشد | dotVisionX',
      article: '۴۰۴ — مقاله مورد نظر یافت نشد | dotVisionX',
    };
    const headings: Record<typeof reason, string> = {
      page: 'صفحه یا آدرس مورد نظر یافت نشد',
      product: 'محصول مورد نظر یافت نشد یا غیرفعال شده است',
      store: 'فروشگاه یا غرفه مورد نظر یافت نشد',
      category: 'دسته‌بندی مورد نظر یافت نشد',
      article: 'مقاله مورد نظر در مجله یافت نشد',
    };
    const descs: Record<typeof reason, string> = {
      page: 'آدرس واردشده در وب‌سایت dotVisionX وجود ندارد یا جابجا شده است.',
      product: 'این محصول ممکن است حذف شده، هنوز تایید نهایی نشده یا غرفه آن غیرفعال باشد.',
      store: 'این غرفه یافت نشد یا موقتاً غیرفعال شده است.',
      category: 'دسته‌بندی درخواستی معتبر نیست یا غیرفعال شده است.',
      article: 'مقاله درخواستی در مجله تخصصی dotVisionX یافت نشد.',
    };
    return {
      statusCode: 404,
      title: titles[reason],
      description: descs[reason],
      canonicalUrl: sanitizeCanonicalUrl(cleanPath, cleanBase),
      ogType: 'website',
      ogImage: resolveOgImageUrl(null, cleanBase),
      locale: isFa ? 'fa_IR' : 'en_US',
      siteName,
      noIndex: true,
      schemas: [
        ...buildOrganizationAndWebsiteJsonLd(cleanBase, siteName, isFa),
        buildBreadcrumbJsonLd([{ name: 'صفحه اصلی', url: '/' }], cleanBase),
      ],
      semanticHeading: headings[reason],
      semanticParagraph: descs[reason],
      semanticLinks: defaultLinks,
    };
  };

  // Helper to apply any saved override from public.seo_overrides
  const withOverride = async (
    baseMeta: SsrPageMeta,
    entityType: SeoEntityType,
    entityKey: string
  ): Promise<SsrPageMeta> => {
    const override = await findSeoOverride(pool, localAuthEnabled, diskAdapter, entityType, entityKey);
    const merged = applySeoOverride(
      { ...baseMeta, entityType, entityKey },
      override,
      cleanBase,
      isFa
    );
    return merged;
  };

  // 1. Homepage /
  if (cleanPath === '/') {
    const meta: SsrPageMeta = {
      statusCode: 200,
      title: isFa ? DEFAULT_SEO_TITLE_FA : DEFAULT_SEO_TITLE_EN,
      description: isFa ? DEFAULT_SEO_DESC_FA : DEFAULT_SEO_DESC_EN,
      canonicalUrl: `${cleanBase}/`,
      ogType: 'website',
      ogImage: resolveOgImageUrl(null, cleanBase),
      locale: isFa ? 'fa_IR' : 'en_US',
      siteName,
      noIndex: noIndexByQueryOrPath,
      schemas: [
        ...buildOrganizationAndWebsiteJsonLd(cleanBase, siteName, isFa),
        buildBreadcrumbJsonLd([{ name: isFa ? 'صفحه اصلی' : 'Home', url: '/' }], cleanBase),
      ],
      semanticHeading: isFa ? 'شبیه‌ساز سه‌بعدی و واقعیت افزوده dotVisionX' : 'dotVisionX 3D & AR Interior Visualizer',
      semanticParagraph: isFa ? DEFAULT_SEO_DESC_FA : DEFAULT_SEO_DESC_EN,
      semanticLinks: defaultLinks,
    };
    return withOverride(meta, 'page', '/');
  }

  // 2. Decor Mall (/dotkala or legacy /decor) & Best Products & Studio
  if (cleanPath === '/dotkala' || cleanPath === '/decor') {
    const meta: SsrPageMeta = {
      statusCode: 200,
      title: truncateSeoTitle(
        isFa ? 'پاساژ دکوراسیون دات‌کالا | dotVisionX' : 'Dotkala Decor Marketplace | dotVisionX'
      ),
      description: truncateSeoDescription(
        isFa
          ? 'گردش در پاساژ دکوراسیون دات‌کالا، مقایسه غرفه‌های تخصصی و پیش‌نمایش سه‌بعدی و AR انواع فرش، کف‌پوش و دیوارپوش.'
          : 'Explore Dotkala partner showrooms and preview rugs, flooring, and wall coverings in 3D & AR.'
      ),
      canonicalUrl: `${cleanBase}/dotkala`,
      ogType: 'website',
      ogImage: resolveOgImageUrl(null, cleanBase),
      locale: isFa ? 'fa_IR' : 'en_US',
      siteName,
      noIndex: noIndexByQueryOrPath,
      schemas: [
        ...buildOrganizationAndWebsiteJsonLd(cleanBase, siteName, isFa),
        buildBreadcrumbJsonLd(
          [
            { name: isFa ? 'صفحه اصلی' : 'Home', url: '/' },
            { name: isFa ? 'پاساژ دات‌کالا' : 'Dotkala', url: '/dotkala' },
          ],
          cleanBase
        ),
      ],
      semanticHeading: isFa ? 'پاساژ تخصصی دکوراسیون دات‌کالا' : 'Dotkala Interior Decor Marketplace',
      semanticParagraph: isFa
        ? 'مشاهده محصولات تاییدشده از برندهای معتبر با امکان شبیه‌سازی سه‌بعدی و واقعیت افزوده پیش از خرید.'
        : 'Browse approved products from verified stores with 3D and Augmented Reality visualization.',
      semanticLinks: defaultLinks,
    };
    return withOverride(meta, 'page', '/dotkala');
  }

  if (cleanPath === '/dotkala/studio' || cleanPath === '/decor/studio') {
    const meta: SsrPageMeta = {
      statusCode: 200,
      title: truncateSeoTitle('استودیو شبیه‌سازی سه‌بعدی دات‌کالا | dotVisionX'),
      description: truncateSeoDescription(
        'انتخاب ابزار شبیه‌سازی سه‌بعدی دیوارپوش، کف‌پوش، فرش و تابلوفرش روی فضای واقعی با خط‌کش AR.'
      ),
      canonicalUrl: `${cleanBase}/dotkala/studio`,
      ogType: 'website',
      ogImage: resolveOgImageUrl(null, cleanBase),
      locale: isFa ? 'fa_IR' : 'en_US',
      siteName,
      noIndex: noIndexByQueryOrPath,
      schemas: [
        ...buildOrganizationAndWebsiteJsonLd(cleanBase, siteName, isFa),
        buildBreadcrumbJsonLd(
          [
            { name: 'صفحه اصلی', url: '/' },
            { name: 'دات‌کالا', url: '/dotkala' },
            { name: 'استودیو سه‌بعدی', url: '/dotkala/studio' },
          ],
          cleanBase
        ),
      ],
      semanticHeading: 'استودیو شبیه‌سازی سه‌بعدی و AR',
      semanticParagraph: 'تست زنده انواع متریال دکوراسیون در فضای سه‌بعدی و دوربین موبایل.',
      semanticLinks: defaultLinks,
    };
    return withOverride(meta, 'page', '/dotkala/studio');
  }

  const bestMatch = cleanPath.match(/^\/dotkala\/best-products(?:\/([^/]+))?$/);
  if (bestMatch) {
    const bestCat = bestMatch[1] ? decodeURIComponent(bestMatch[1]) : '';
    const canonical = bestCat ? `${cleanBase}/dotkala/best-products/${encodeURIComponent(bestCat)}` : `${cleanBase}/dotkala/best-products`;
    const meta: SsrPageMeta = {
      statusCode: 200,
      title: truncateSeoTitle('محصولات برتر دات‌کالا | dotVisionX'),
      description: truncateSeoDescription('پرامتیازترین محصولات فرش، کف‌پوش، دیوارپوش و تابلوفرش به انتخاب خریداران dotVisionX.'),
      canonicalUrl: canonical,
      ogType: 'website',
      ogImage: resolveOgImageUrl(null, cleanBase),
      locale: isFa ? 'fa_IR' : 'en_US',
      siteName,
      noIndex: noIndexByQueryOrPath,
      schemas: [
        ...buildOrganizationAndWebsiteJsonLd(cleanBase, siteName, isFa),
        buildBreadcrumbJsonLd(
          [
            { name: 'صفحه اصلی', url: '/' },
            { name: 'محصولات برتر', url: '/dotkala/best-products' },
          ],
          cleanBase
        ),
      ],
      semanticHeading: 'محصولات برتر دکوراسیون dotVisionX',
      semanticParagraph: 'برترین طرح‌های منتخب بر اساس امتیاز و کیفیت ساخت.',
      semanticLinks: defaultLinks,
    };
    return withOverride(meta, 'page', cleanPath);
  }

  // 3. Cart (200 OK, always noindex)
  if (cleanPath === '/cart') {
    return {
      statusCode: 200,
      title: isFa ? 'سبد خرید و مقایسه طرح‌ها | dotVisionX' : 'Shopping & Comparison Cart | dotVisionX',
      description: isFa
        ? 'مدیریت سبد خرید، مقایسه همزمان طرح‌ها و ثبت سفارش امن در dotVisionX.'
        : 'Manage your selection cart and complete your checkout securely on dotVisionX.',
      canonicalUrl: `${cleanBase}/cart`,
      ogType: 'website',
      ogImage: resolveOgImageUrl(null, cleanBase),
      locale: isFa ? 'fa_IR' : 'en_US',
      siteName,
      noIndex: true,
      schemas: buildOrganizationAndWebsiteJsonLd(cleanBase, siteName, isFa),
      semanticHeading: isFa ? 'سبد خرید dotVisionX' : 'dotVisionX Cart',
      semanticParagraph: isFa ? 'بررسی و تکمیل سفارش کالاهای منتخب.' : 'Review and place your order.',
      semanticLinks: defaultLinks,
    };
  }

  // 4. Static Informational & Legal Pages
  const staticPages: Record<string, { titleFa: string; descFa: string; titleEn: string; descEn: string; headingFa: string }> = {
    '/about': {
      titleFa: 'درباره dotVisionX | شبیه‌ساز ۳بعدی و واقعیت افزوده',
      descFa: 'آشنایی با پلتفرم dotVisionX؛ فناوری نمایش سه‌بعدی و واقعیت افزوده فرش، پارکت و دیوارپوش برای خرید مطمئن.',
      titleEn: 'About dotVisionX | 3D & AR Interior Platform',
      descEn: 'Learn how dotVisionX brings 3D and AR preview technology to Iranian decor brands and shoppers.',
      headingFa: 'درباره پلتفرم dotVisionX',
    },
    '/contact': {
      titleFa: 'تماس با ما و پشتیبانی | dotVisionX',
      descFa: 'ارتباط با پشتیبانی dotVisionX، ثبت درخواست همکاری غرفه‌ها، استعلام قیمت و راهنمای ثبت سفارش.',
      titleEn: 'Contact Support & Sales | dotVisionX',
      descEn: 'Reach dotVisionX support, partner onboarding, and order assistance.',
      headingFa: 'تماس با تیم پشتیبانی dotVisionX',
    },
    '/terms': {
      titleFa: 'قوانین و شرایط استفاده | dotVisionX',
      descFa: 'شرایط و مقررات استفاده از پلتفرم دات‌ویژن‌ایکس، حقوق کاربران، فروشندگان و قوانین ثبت سفارش.',
      titleEn: 'Terms of Service | dotVisionX',
      descEn: 'Terms and conditions for shopping and selling on dotVisionX.',
      headingFa: 'قوانین و شرایط استفاده dotVisionX',
    },
    '/privacy': {
      titleFa: 'حریم خصوصی و امنیت داده‌ها | dotVisionX',
      descFa: 'سیاست حفظ حریم خصوصی، نحوه نگهداری اطلاعات حساب، آدرس‌ها و امنیت داده‌های کاربران در dotVisionX.',
      titleEn: 'Privacy Policy | dotVisionX',
      descEn: 'How dotVisionX protects user account data, addresses, and privacy.',
      headingFa: 'حریم خصوصی کاربران در dotVisionX',
    },
    '/return-policy': {
      titleFa: 'رویه لغو، بازگشت و ضمانت کالا | dotVisionX',
      descFa: 'شرایط لغو سفارش، بازگشت کالاهای استاندارد و سفارشی و زمان‌بندی بازپرداخت وجه در dotVisionX.',
      titleEn: 'Return & Refund Policy | dotVisionX',
      descEn: 'Order cancellation, return conditions, and refund timelines at dotVisionX.',
      headingFa: 'رویه لغو و بازگشت کالا در dotVisionX',
    },
  };

  if (staticPages[cleanPath]) {
    const sp = staticPages[cleanPath];
    const meta: SsrPageMeta = {
      statusCode: 200,
      title: truncateSeoTitle(isFa ? sp.titleFa : sp.titleEn),
      description: truncateSeoDescription(isFa ? sp.descFa : sp.descEn),
      canonicalUrl: `${cleanBase}${cleanPath}`,
      ogType: 'website',
      ogImage: resolveOgImageUrl(null, cleanBase),
      locale: isFa ? 'fa_IR' : 'en_US',
      siteName,
      noIndex: noIndexByQueryOrPath,
      schemas: [
        ...buildOrganizationAndWebsiteJsonLd(cleanBase, siteName, isFa),
        buildBreadcrumbJsonLd(
          [
            { name: isFa ? 'صفحه اصلی' : 'Home', url: '/' },
            { name: isFa ? sp.headingFa : sp.titleEn, url: cleanPath },
          ],
          cleanBase
        ),
      ],
      semanticHeading: sp.headingFa,
      semanticParagraph: sp.descFa,
      semanticLinks: defaultLinks,
    };
    return withOverride(meta, 'page', cleanPath);
  }

  // 5. Blog Index & Blog Article (/blog, /blog/:slug)
  if (cleanPath === '/blog') {
    const meta: SsrPageMeta = {
      statusCode: 200,
      title: truncateSeoTitle('مجله تخصصی دکوراسیون و سئو چیدمان | dotVisionX'),
      description: truncateSeoDescription(
        'مقالات تخصصی انتخاب فرش دستباف و ماشینی، کاغذدیواری، پارکت و راهنمای تست واقعیت افزوده در منزل.'
      ),
      canonicalUrl: `${cleanBase}/blog`,
      ogType: 'website',
      ogImage: resolveOgImageUrl(articles[0]?.coverImage, cleanBase),
      locale: isFa ? 'fa_IR' : 'en_US',
      siteName,
      noIndex: noIndexByQueryOrPath,
      schemas: [
        ...buildOrganizationAndWebsiteJsonLd(cleanBase, siteName, isFa),
        buildBreadcrumbJsonLd(
          [
            { name: 'صفحه اصلی', url: '/' },
            { name: 'مجله دکوراسیون', url: '/blog' },
          ],
          cleanBase
        ),
      ],
      semanticHeading: 'مجله تخصصی دکوراسیون داخلی dotVisionX',
      semanticParagraph: 'راهنمای علمی و کاربردی خرید فرش، کف‌پوش و دیوارپوش با کمک فناوری واقعیت افزوده.',
      semanticLinks: [
        ...articles.slice(0, 8).map((a) => ({
          label: a.titleFa,
          href: `/blog/${encodeURIComponent(a.slug || a.id)}`,
        })),
        ...defaultLinks,
      ],
    };
    return withOverride(meta, 'page', '/blog');
  }

  const blogMatch = cleanPath.match(/^\/blog\/([^/]+)$/);
  if (blogMatch) {
    const requestedSlug = decodeURIComponent(blogMatch[1]);
    const article = articles.find((a) => a.slug === requestedSlug || a.id === requestedSlug);
    if (!article) {
      return buildNotFound('article');
    }
    const canonical = `${cleanBase}/blog/${encodeURIComponent(article.slug || article.id)}`;
    const ogImage = resolveOgImageUrl(article.coverImage, cleanBase);
    const meta: SsrPageMeta = {
      statusCode: 200,
      title: truncateSeoTitle(`${article.titleFa} | مجله dotVisionX`),
      description: truncateSeoDescription(article.summaryFa || article.titleFa),
      canonicalUrl: canonical,
      ogType: 'article',
      ogImage,
      locale: isFa ? 'fa_IR' : 'en_US',
      siteName,
      noIndex: noIndexByQueryOrPath,
      schemas: [
        ...buildOrganizationAndWebsiteJsonLd(cleanBase, siteName, isFa),
        buildArticleJsonLd(article, canonical, ogImage, cleanBase, isFa),
        buildBreadcrumbJsonLd(
          [
            { name: 'صفحه اصلی', url: '/' },
            { name: 'مجله', url: '/blog' },
            { name: article.titleFa, url: canonical },
          ],
          cleanBase
        ),
      ],
      semanticHeading: article.titleFa,
      semanticParagraph: article.summaryFa || (article.contentFa || '').slice(0, 260),
      semanticLinks: defaultLinks,
    };
    return withOverride(meta, 'article', article.id || article.slug);
  }

  // 6. Product Detail Routes (/product/:id OR /dotkala/:store/:cat/:prodSlug)
  const productRouteMatch = cleanPath.match(/^\/product\/([^/]+)$/);
  const legacyDoubleDashMatch = cleanPath.match(/^\/(?:dotkala|decor)\/[^/]+\/[^/]+\/[^/]+--([^/]+)$/);
  const decorProductMatch = cleanPath.match(/^\/(?:dotkala|decor)\/([^/]+)\/([^/]+)\/([^/]+)$/);

  if (productRouteMatch || legacyDoubleDashMatch || decorProductMatch) {
    let matchedProduct: SsrProductData | undefined;
    if (productRouteMatch) {
      const pid = decodeURIComponent(productRouteMatch[1]);
      matchedProduct = snapshot.products.find((p) => p.id === pid);
    } else if (legacyDoubleDashMatch) {
      const pid = decodeURIComponent(legacyDoubleDashMatch[1]);
      matchedProduct = snapshot.products.find((p) => p.id === pid);
    } else if (decorProductMatch) {
      const normalizedReq = cleanPath
        .replace(/^\/decor(?=\/|$)/, '/dotkala')
        .replace(/^\/dotkala\/npv(?=\/|$)/, '/dotkala/dotvisionx');
      matchedProduct = snapshot.products.find((p) => p.canonicalPath === normalizedReq);
    }

    if (!matchedProduct) {
      return buildNotFound('product');
    }

    const ratingStats = await loadProductRatingsForSsr(pool, localAuthEnabled, matchedProduct.id);
    const enrichedProduct: SsrProductData = { ...matchedProduct, ratingStats };
    const canonical = `${cleanBase}${enrichedProduct.canonicalPath}`;
    const ogImage = resolveOgImageUrl(enrichedProduct.imageUrl, cleanBase);
    const prodName = isFa ? enrichedProduct.titleFa : enrichedProduct.titleEn || enrichedProduct.titleFa;
    const storeDisplay = enrichedProduct.sellerName || siteName;
    const priceSuffix =
      !enrichedProduct.priceInquiryOnly && enrichedProduct.price && enrichedProduct.price > 0
        ? ` · ${Number(enrichedProduct.price).toLocaleString('fa-IR')} تومان`
        : '';

    const meta: SsrPageMeta = {
      statusCode: 200,
      title: truncateSeoTitle(`${prodName} | ${storeDisplay}`),
      description: truncateSeoDescription(
        (isFa ? enrichedProduct.descriptionFa : enrichedProduct.descriptionEn) ||
          `مشاهده سه‌بعدی و واقعیت افزوده (AR) ${prodName} از فروشگاه ${storeDisplay}${priceSuffix}`
      ),
      canonicalUrl: canonical,
      ogType: 'product',
      ogImage,
      locale: isFa ? 'fa_IR' : 'en_US',
      siteName,
      noIndex: noIndexByQueryOrPath,
      schemas: [
        ...buildOrganizationAndWebsiteJsonLd(cleanBase, siteName, isFa),
        buildProductJsonLd(enrichedProduct, canonical, ogImage, cleanBase, isFa),
        buildBreadcrumbJsonLd(
          [
            { name: 'صفحه اصلی', url: '/' },
            {
              name: enrichedProduct.categoryNameFa || enrichedProduct.categorySlug,
              url: `/dotkala/dotvisionx/${encodeURIComponent(enrichedProduct.categorySlug)}`,
            },
            { name: prodName, url: canonical },
          ],
          cleanBase
        ),
      ],
      semanticHeading: prodName,
      semanticParagraph:
        enrichedProduct.descriptionFa ||
        `پیش‌نمایش سه‌بعدی و AR ${prodName} در فروشگاه ${storeDisplay}${priceSuffix}`,
      semanticLinks: [
        {
          label: `فروشگاه ${storeDisplay}`,
          href: `/dotkala/dotvisionx/${encodeURIComponent(enrichedProduct.categorySlug)}`,
        },
        ...defaultLinks,
      ],
    };
    return withOverride(meta, 'product', enrichedProduct.id);
  }

  // 7. Category Route (/dotkala/dotvisionx/:cat or /dotkala/npv/:cat)
  const motherCatMatch = cleanPath.match(/^\/(?:dotkala|decor)\/(?:dotvisionx|npv)\/([^/]+)$/);
  if (motherCatMatch) {
    const catSlug = decodeURIComponent(motherCatMatch[1]);
    const catDef = snapshot.categories.find(
      (c) => c.slug === catSlug || (Array.isArray(c.slugAliases) && c.slugAliases.includes(catSlug))
    );
    const alias = CATEGORY_ALIASES[catSlug];
    if (!catDef && !alias) {
      return buildNotFound('category');
    }
    const effectiveCatSlug = catDef ? catDef.slug : catSlug;
    const catName = catDef ? (isFa ? catDef.nameFa : catDef.nameEn) : alias!.titleFa;
    const catDesc =
      (catDef ? (isFa ? catDef.descriptionFa : catDef.descriptionEn) : alias?.descFa) ||
      `مشاهده و تست سه‌بعدی محصولات دسته‌بندی ${catName} در dotVisionX.`;
    const canonical = `${cleanBase}/dotkala/dotvisionx/${encodeURIComponent(effectiveCatSlug)}`;
    const catProducts = snapshot.products
      .filter((p) => p.categorySlug === effectiveCatSlug || p.categorySlug === catSlug)
      .slice(0, 8);

    const meta: SsrPageMeta = {
      statusCode: 200,
      title: truncateSeoTitle(catDef ? `${catName} | شبیه‌ساز ۳بعدی dotVisionX` : alias!.titleFa),
      description: truncateSeoDescription(catDesc),
      canonicalUrl: canonical,
      ogType: 'website',
      ogImage: resolveOgImageUrl(catDef?.coverImage || catProducts[0]?.imageUrl, cleanBase),
      locale: isFa ? 'fa_IR' : 'en_US',
      siteName,
      noIndex: noIndexByQueryOrPath,
      schemas: [
        ...buildOrganizationAndWebsiteJsonLd(cleanBase, siteName, isFa),
        {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: catName,
          description: catDesc,
          url: canonical,
        },
        buildBreadcrumbJsonLd(
          [
            { name: 'صفحه اصلی', url: '/' },
            { name: 'دات‌کالا', url: '/dotkala' },
            { name: catName, url: canonical },
          ],
          cleanBase
        ),
      ],
      semanticHeading: catName,
      semanticParagraph: catDesc,
      semanticLinks: [
        ...catProducts.map((p) => ({ label: p.titleFa, href: p.canonicalPath })),
        ...defaultLinks,
      ],
    };
    return withOverride(meta, 'category', catSlug);
  }

  // 8. Storefront Routes (/store/:uidOrSlug or /dotkala/:storeSlug or /dotkala/:storeSlug/:catSlug)
  const storeDirectMatch = cleanPath.match(/^\/store\/([^/]+)$/);
  const decorStoreMatch = cleanPath.match(/^\/(?:dotkala|decor)\/([^/]+)(?:\/([^/]+))?$/);
  if (storeDirectMatch || decorStoreMatch) {
    const storeSeg = decodeURIComponent((storeDirectMatch ? storeDirectMatch[1] : decorStoreMatch![1]) || '');
    const subCatSeg = decorStoreMatch?.[2] ? decodeURIComponent(decorStoreMatch[2]) : '';

    const seller = snapshot.sellers.find((s) => {
      if (storeDirectMatch) {
        return (
          s.uid === storeSeg ||
          createSlugServer(s.displayNameEn) === createSlugServer(storeSeg) ||
          createSlugServer(s.displayName) === createSlugServer(storeSeg)
        );
      }
      const normPath = `/dotkala/${storeSeg}`;
      return (
        s.canonicalPath === normPath ||
        s.uid === storeSeg ||
        createSlugServer(s.displayNameEn) === createSlugServer(storeSeg) ||
        createSlugServer(s.displayName) === createSlugServer(storeSeg)
      );
    });

    if (!seller) {
      return buildNotFound('store');
    }

    if (
      subCatSeg &&
      !snapshot.categories.some(
        (c) => c.slug === subCatSeg || (Array.isArray(c.slugAliases) && c.slugAliases.includes(subCatSeg))
      )
    ) {
      return buildNotFound('category');
    }

    const storeProducts = snapshot.products.filter((p) => p.sellerId === seller.uid);
    const storeName = isFa ? seller.displayName : seller.displayNameEn || seller.displayName;
    const canonical = subCatSeg
      ? `${cleanBase}${seller.canonicalPath}/${encodeURIComponent(subCatSeg)}`
      : `${cleanBase}${seller.canonicalPath}`;
    const desc =
      seller.companyDescription ||
      seller.companySlogan ||
      `مشاهده ${storeProducts.length} محصول از فروشگاه ${storeName} با پیش‌نمایش سه‌بعدی و واقعیت افزوده در dotVisionX.`;

    const meta: SsrPageMeta = {
      statusCode: 200,
      title: truncateSeoTitle(`فروشگاه ${storeName} | پاساژ dotVisionX`),
      description: truncateSeoDescription(desc),
      canonicalUrl: canonical,
      ogType: 'website',
      ogImage: resolveOgImageUrl(seller.companyLogo || storeProducts[0]?.imageUrl, cleanBase),
      locale: isFa ? 'fa_IR' : 'en_US',
      siteName,
      noIndex: noIndexByQueryOrPath,
      schemas: [
        ...buildOrganizationAndWebsiteJsonLd(cleanBase, siteName, isFa),
        {
          '@context': 'https://schema.org',
          '@type': 'Store',
          name: storeName,
          alternateName: seller.displayNameEn || undefined,
          description: desc,
          url: canonical,
          image: resolveOgImageUrl(seller.companyLogo || storeProducts[0]?.imageUrl, cleanBase),
        },
        buildBreadcrumbJsonLd(
          [
            { name: 'صفحه اصلی', url: '/' },
            { name: 'دات‌کالا', url: '/dotkala' },
            { name: storeName, url: canonical },
          ],
          cleanBase
        ),
      ],
      semanticHeading: `غرفه اختصاصی ${storeName}`,
      semanticParagraph: desc,
      semanticLinks: [
        ...storeProducts.slice(0, 8).map((p) => ({ label: p.titleFa, href: p.canonicalPath })),
        ...defaultLinks,
      ],
    };
    return withOverride(meta, 'store', seller.uid);
  }

  // 9. Direct single-segment active category/studio routes (/:catSlug)
  const singleSegMatch = cleanPath.match(/^\/([^/]+)$/);
  if (singleSegMatch) {
    const seg = decodeURIComponent(singleSegMatch[1]);
    const catDef = snapshot.categories.find(
      (c) => c.slug === seg || (Array.isArray(c.slugAliases) && c.slugAliases.includes(seg))
    );
    const alias = CATEGORY_ALIASES[seg];
    if (catDef || alias) {
      const name = catDef ? (isFa ? catDef.nameFa : catDef.nameEn) : alias!.titleFa;
      const desc =
        (catDef ? (isFa ? catDef.descriptionFa : catDef.descriptionEn) : alias?.descFa) ||
        `شبیه‌ساز سه‌بعدی و واقعیت افزوده ${name} در dotVisionX.`;
      const canonical = catDef
        ? `${cleanBase}/dotkala/dotvisionx/${encodeURIComponent(catDef.slug)}`
        : `${cleanBase}/${encodeURIComponent(seg)}`;
      const meta: SsrPageMeta = {
        statusCode: 200,
        title: truncateSeoTitle(catDef ? `${name} | شبیه‌ساز ۳بعدی dotVisionX` : alias!.titleFa),
        description: truncateSeoDescription(desc),
        canonicalUrl: canonical,
        ogType: 'website',
        ogImage: resolveOgImageUrl(catDef?.coverImage, cleanBase),
        locale: isFa ? 'fa_IR' : 'en_US',
        siteName,
        noIndex: noIndexByQueryOrPath,
        schemas: [
          ...buildOrganizationAndWebsiteJsonLd(cleanBase, siteName, isFa),
          buildBreadcrumbJsonLd(
            [
              { name: 'صفحه اصلی', url: '/' },
              { name: name, url: canonical },
            ],
            cleanBase
          ),
        ],
        semanticHeading: name,
        semanticParagraph: desc,
        semanticLinks: defaultLinks,
      };
      return withOverride(meta, 'category', seg);
    }
  }

  // 10. Everything else is an authentic HTTP 404 (no more soft-404!)
  return buildNotFound('page');
}

async function probeTcpPort(host: string, port: number, timeoutMs = 3500): Promise<{
  reachable: boolean;
  resolvedIp?: string;
  latencyMs: number;
  error?: string;
}> {
  const started = Date.now();
  let resolvedIp: string | undefined;
  try {
    const lookup = await dns.lookup(host);
    resolvedIp = lookup.address;
  } catch (err: any) {
    return {
      reachable: false,
      latencyMs: Date.now() - started,
      error: `DNS lookup failed: ${err?.code || err?.message || 'unknown'}`,
    };
  }

  return new Promise((resolve) => {
    const socket = net.connect({ host, port, timeout: timeoutMs });
    let settled = false;
    const finish = (reachable: boolean, error?: string) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({
        reachable,
        resolvedIp,
        latencyMs: Date.now() - started,
        error,
      });
    };
    socket.on('connect', () => finish(true));
    socket.on('timeout', () => finish(false, `TCP port ${port} connection timed out after ${timeoutMs}ms`));
    socket.on('error', (err: any) => finish(false, err?.code || err?.message || 'TCP connection error'));
  });
}

export interface VpsSeoDiagnosticsResult {
  checkedAt: string;
  vpsStatus: 'healthy' | 'blocked_or_sanctioned' | 'degraded';
  geminiConfigured: boolean;
  geminiBaseUrl: string;
  geminiModel: string;
  geminiApiCheck: {
    status: 'ok' | 'missing_key' | 'sanctioned_403' | 'network_blocked' | 'auth_401' | 'error';
    httpStatus?: number;
    latencyMs?: number;
    detailFa: string;
  };
  ports: {
    geminiPort443: { host: string; port: number; reachable: boolean; resolvedIp?: string; latencyMs: number; error?: string };
    translatePort443: { host: string; port: number; reachable: boolean; resolvedIp?: string; latencyMs: number; error?: string };
  };
  infrastructure: {
    dbMode: 'postgres' | 'preview-disk';
    publicSiteUrl: string;
    ogDefaultImageExists: boolean;
    ssrEnabled: boolean;
    sitemapReady: boolean;
    robotsReady: boolean;
  };
  recommendationFa: string;
}

export async function runVpsSeoDiagnostics(params: {
  apiKey: string;
  geminiBaseUrl: string;
  geminiModel: string;
  localAuthEnabled: boolean;
  baseUrl: string;
  publicDir: string;
}): Promise<VpsSeoDiagnosticsResult> {
  const effectiveBase = (params.geminiBaseUrl || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');
  let geminiHost = 'generativelanguage.googleapis.com';
  let geminiPort = 443;
  try {
    const parsed = new URL(effectiveBase);
    geminiHost = parsed.hostname;
    geminiPort = parsed.port ? Number(parsed.port) : parsed.protocol === 'http:' ? 80 : 443;
  } catch {
    geminiHost = 'generativelanguage.googleapis.com';
  }

  const [geminiTcp, translateTcp] = await Promise.all([
    probeTcpPort(geminiHost, geminiPort, 3500),
    probeTcpPort('translate.googleapis.com', 443, 3500),
  ]);

  let geminiApiCheck: VpsSeoDiagnosticsResult['geminiApiCheck'];
  if (!params.apiKey) {
    geminiApiCheck = {
      status: 'missing_key',
      detailFa: 'کلید GEMINI_API_KEY در سرور تنظیم نشده است.',
    };
  } else if (!geminiTcp.reachable) {
    geminiApiCheck = {
      status: 'network_blocked',
      latencyMs: geminiTcp.latencyMs,
      detailFa: `پورت ${geminiPort} سرور VPS به ${geminiHost} دسترسی ندارد (${geminiTcp.error || 'Timeout'}).`,
    };
  } else {
    const probeStart = Date.now();
    try {
      const probeRes = await fetch(
        `${effectiveBase}/v1beta/models?pageSize=1`,
        {
          method: 'GET',
          headers: { 'x-goog-api-key': params.apiKey, 'User-Agent': 'dotvisionx-diagnostics' },
          signal: AbortSignal.timeout(5000),
        }
      );
      const latencyMs = Date.now() - probeStart;
      if (probeRes.ok) {
        geminiApiCheck = {
          status: 'ok',
          httpStatus: probeRes.status,
          latencyMs,
          detailFa: `اتصال سرور به Gemini برقرار است (پاسخ ${probeRes.status} در ${latencyMs}ms).`,
        };
      } else if (probeRes.status === 403) {
        geminiApiCheck = {
          status: 'sanctioned_403',
          httpStatus: probeRes.status,
          latencyMs,
          detailFa: 'دسترسی IP سرور از سمت گوگل محدود شده است (کد ۴۰۳). از «حالت سیستم ادمین» یا GEMINI_BASE_URL استفاده کنید.',
        };
      } else if (probeRes.status === 400 || probeRes.status === 401) {
        geminiApiCheck = {
          status: 'auth_401',
          httpStatus: probeRes.status,
          latencyMs,
          detailFa: `کلید GEMINI_API_KEY نامعتبر است (کد ${probeRes.status}).`,
        };
      } else {
        geminiApiCheck = {
          status: 'error',
          httpStatus: probeRes.status,
          latencyMs,
          detailFa: `پاسخ غیرمنتظره از Gemini API (کد ${probeRes.status}).`,
        };
      }
    } catch (err: any) {
      geminiApiCheck = {
        status: 'network_blocked',
        latencyMs: Date.now() - probeStart,
        detailFa: `درخواست HTTPS از سرور به Gemini ناموفق بود: ${err?.message || 'Timeout'}`,
      };
    }
  }

  const ogExists = await fs.promises
    .access(path.join(params.publicDir, 'og-default.jpg'))
    .then(() => true)
    .catch(() => false);
  const isHealthy = geminiApiCheck.status === 'ok' && geminiTcp.reachable;
  const isBlockedOrSanctioned =
    geminiApiCheck.status === 'sanctioned_403' ||
    geminiApiCheck.status === 'network_blocked' ||
    !geminiTcp.reachable;

  const recommendationFa = isHealthy
    ? 'اتصال VPS به سرویس‌های سئو و Gemini سالم است. SSR، Sitemap و Robots نیز فعال هستند.'
    : isBlockedOrSanctioned
    ? 'ارتباط مستقیم VPS با پورت ۴۴۳ گوگل/Gemini با محدودیت مواجه است. می‌توانید متغیر GEMINI_BASE_URL را به یک Proxy/Relay متصل کنید یا همین الان بدون نیاز به پورت VPS، از بخش «حالت سیستم ادمین» مقاله و متاتگ بسازید و خروجی JSON را مستقیماً در دیتابیس ثبت کنید.'
    : 'لطفاً وضعیت GEMINI_API_KEY یا فایل /public/og-default.jpg را بررسی کنید؛ تا زمان تنظیم کلید سرور، حالت سیستم ادمین آماده استفاده است.';

  return {
    checkedAt: new Date().toISOString(),
    vpsStatus: isHealthy ? 'healthy' : isBlockedOrSanctioned ? 'blocked_or_sanctioned' : 'degraded',
    geminiConfigured: Boolean(params.apiKey),
    geminiBaseUrl: effectiveBase,
    geminiModel: params.geminiModel,
    geminiApiCheck,
    ports: {
      geminiPort443: { host: geminiHost, port: geminiPort, ...geminiTcp },
      translatePort443: { host: 'translate.googleapis.com', port: 443, ...translateTcp },
    },
    infrastructure: {
      dbMode: params.localAuthEnabled ? 'postgres' : 'preview-disk',
      publicSiteUrl: params.baseUrl,
      ogDefaultImageExists: ogExists,
      ssrEnabled: true,
      sitemapReady: true,
      robotsReady: true,
    },
    recommendationFa,
  };
}

export async function buildAdminCatalogPromptContext(params: {
  pool: Pool | null;
  localAuthEnabled: boolean;
  topic?: string;
  category?: string;
  storeName?: string;
  mode?: 'article' | 'meta';
  entityType?: SeoEntityType;
  entityKey?: string;
}): Promise<{
  stores: string[];
  categories: string[];
  products: string[];
  prompt: string;
  jsonSchemaExample: Record<string, unknown>;
}> {
  const snapshot = await loadCatalogSnapshot(params.pool, params.localAuthEnabled);
  const stores = snapshot.sellers.map((s) => s.displayName).filter(Boolean).slice(0, 15);
  const categories = snapshot.categories.map((c) => c.nameFa).filter(Boolean).slice(0, 15);
  const products = snapshot.products.map((p) => p.titleFa).filter(Boolean).slice(0, 20);

  const topic = (params.topic || '').trim() || `راهنمای انتخاب ${categories[0] || 'فرش و دکوراسیون'} با شبیه‌ساز سه‌بعدی`;
  const categoryLabel = (params.category || '').trim() || categories[0] || 'دکوراسیون داخلی';
  const focusStore = (params.storeName || '').trim() || stores[0] || '';

  if (params.mode === 'meta') {
    const prompt = `به عنوان متخصص ارشد سئو برای پلتفرم dotVisionX متاتگ‌های استاندارد گوگل را فقط به صورت یک JSON معتبر تولید کن:
- نوع صفحه: ${params.entityType || 'page'}
- شناسه صفحه: ${params.entityKey || '/'}
- برندهای فعال: ${stores.join('، ') || 'dotVisionX'}
- دسته‌بندی‌ها: ${categories.join('، ')}
- عنوان Title فارسی حداکثر ۶۰ کاراکتر و Description حداکثر ۱۵۵ کاراکتر باشد.
فقط JSON مطابق الگوی زیر برگردان (بدون متن اضافه):`;

    const jsonSchemaExample = {
      kind: 'seo_override',
      entityType: params.entityType || 'page',
      entityKey: params.entityKey || '/',
      titleFa: 'عنوان سئو حداکثر ۶۰ کاراکتر | dotVisionX',
      descriptionFa: 'توضیحات متا جذاب و دقیق بین ۱۲۰ تا ۱۵۵ کاراکتر با دعوت به تست سه‌بعدی و AR.',
      titleEn: 'Optimized English SEO Title | dotVisionX',
      descriptionEn: 'Concise English meta description under 155 characters.',
      focusKeywords: ['دیوارپوش', 'کفپوش', 'شبیه‌ساز سه بعدی'],
      noIndex: false,
    };
    return { stores, categories, products, prompt, jsonSchemaExample };
  }

  const prompt = `به عنوان سردبیر تخصصی مجله دکوراسیون dotVisionX، یک مقاله فارسی سئومحور (۴۵۰ تا ۶۵۰ کلمه) درباره موضوع زیر بنویس و فقط به صورت JSON خالص برگردان:
- موضوع / کلیدواژه هدف: "${topic}"
- دسته‌بندی: "${categoryLabel}"
- فروشگاه‌های فعال سایت (در متن طبیعی نام ببر): ${stores.join('، ') || 'غرفه‌های معتبر dotVisionX'}
- محصولات واقعی کاتالوگ: ${products.slice(0, 10).join('، ') || 'فرش دستباف، پارکت، دیوارپوش'}
${focusStore ? `- تمرکز ویژه روی فروشگاه: "${focusStore}"` : ''}
- نکات الزامی: معرفی تست ابعاد سه‌بعدی و پرو واقعیت افزوده (AR) پیش از خرید، استفاده از زیرعنوان‌های ### در contentFa.
خروجی باید دقیقاً یک JSON معتبر مطابق ساختار زیر باشد:`;

  const jsonSchemaExample = {
    kind: 'article',
    titleFa: 'عنوان سئوشده مقاله فارسی',
    titleEn: 'SEO English Article Title',
    slug: 'english-seo-slug-here',
    categoryFa: categoryLabel,
    readTimeFa: '۵ دقیقه مطالعه',
    targetKeywords: ['کلیدواژه ۱', 'کلیدواژه ۲', 'کلیدواژه ۳'],
    seoScore: 95,
    estimatedMonthlyTraffic: 3200,
    summaryFa: 'خلاصه ۲ خطی جذاب برای نمایش در کارت مقاله و متای سئو (حداکثر ۱۶۰ کاراکتر).',
    contentFa: 'مقدمه مقاله...\n\n### ۱. زیرعنوان اول\nمتن تخصصی...\n\n### ۲. زیرعنوان دوم\nجمع‌بندی...',
  };

  return { stores, categories, products, prompt, jsonSchemaExample };
}
