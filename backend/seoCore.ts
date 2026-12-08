/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type SeoEntityType = 'product' | 'article' | 'category' | 'store' | 'page';

export interface SeoOverrideRecord {
  id: string;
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
  updatedAt?: number;
}

export interface SeoRatingReview {
  author: string;
  comment: string;
  rating: number;
  date: string;
}

export interface SeoRatingStats {
  avgRating: number;
  reviewCount: number;
  reviews?: SeoRatingReview[];
}

export interface SsrProductData {
  id: string;
  titleFa: string;
  titleEn: string;
  descriptionFa?: string | null;
  descriptionEn?: string | null;
  imageUrl?: string | null;
  categorySlug: string;
  categoryNameFa?: string | null;
  categoryNameEn?: string | null;
  sellerId?: string | null;
  sellerName?: string | null;
  sellerNameEn?: string | null;
  price?: number | null;
  priceInquiryOnly?: boolean;
  stockStatus?: string | null;
  updatedAt?: number | null;
  createdAt?: number | null;
  canonicalPath: string;
  ratingStats?: SeoRatingStats | null;
}

export interface SsrArticleData {
  id: string;
  slug: string;
  titleFa: string;
  titleEn?: string | null;
  summaryFa?: string | null;
  summaryEn?: string | null;
  contentFa?: string | null;
  coverImage?: string | null;
  author?: string | null;
  categoryFa?: string | null;
  publishedAt?: string | null;
  targetKeywords?: string[];
  updatedAt?: number | null;
}

export interface SsrStoreData {
  uid: string;
  displayName: string;
  displayNameEn?: string | null;
  companyDescription?: string | null;
  companySlogan?: string | null;
  companyLogo?: string | null;
  location?: string | null;
  canonicalPath: string;
  productCount: number;
}

export interface SsrCategoryData {
  slug: string;
  slugAliases?: string[];
  nameFa: string;
  nameEn: string;
  descriptionFa?: string | null;
  descriptionEn?: string | null;
  coverImage?: string | null;
  priceInquiryOnly?: boolean;
  productCount?: number;
}

export interface SsrSemanticLink {
  label: string;
  href: string;
}

export interface SsrPageMeta {
  statusCode: number;
  title: string;
  description: string;
  canonicalUrl: string;
  ogType: 'website' | 'product' | 'article';
  ogImage: string;
  locale: 'fa_IR' | 'en_US';
  siteName: string;
  noIndex: boolean;
  schemas: Record<string, unknown>[];
  semanticHeading: string;
  semanticParagraph: string;
  semanticLinks: SsrSemanticLink[];
  entityType?: SeoEntityType;
  entityKey?: string;
}

export const DEFAULT_SEO_TITLE_FA = 'dotVisionX | شبیه‌ساز سه‌بعدی و واقعیت افزوده دکوراسیون';
export const DEFAULT_SEO_TITLE_EN = 'dotVisionX | 3D & AR Interior Visualizer';
export const DEFAULT_SEO_DESC_FA =
  'مشاهده سه‌بعدی و واقعیت افزوده (AR) انواع فرش، تابلوفرش، کف‌پوش و دیوارپوش پیش از خرید در dotVisionX.';
export const DEFAULT_SEO_DESC_EN =
  'Visualize Persian rugs, tableau rugs, flooring, and wall coverings in interactive 3D & Mobile AR before buying on dotVisionX.';

const PERSIAN_TRANSLITERATION: Record<string, string> = {
  ا: 'a', آ: 'a', ب: 'b', پ: 'p', ت: 't', ث: 's',
  ج: 'j', چ: 'ch', ح: 'h', خ: 'kh', د: 'd', ذ: 'z',
  ر: 'r', ز: 'z', ژ: 'zh', س: 's', ش: 'sh', ص: 's',
  ض: 'z', ط: 't', ظ: 'z', ع: 'a', غ: 'gh', ف: 'f',
  ق: 'gh', ک: 'k', گ: 'g', ل: 'l', م: 'm', ن: 'n',
  و: 'v', ه: 'h', ی: 'y', ي: 'y', ك: 'k', ة: 'h',
};

const COMMON_TERMS: Record<string, string> = {
  فرش: 'rug',
  قالی: 'carpet',
  تابلوفرش: 'tableau-rug',
  تابلو: 'tablo',
  کفپوش: 'flooring',
  کف‌پوش: 'flooring',
  دیوارپوش: 'wall-covering',
  دیوار‌پوش: 'wall-covering',
  کاغذدیواری: 'wallpaper',
  سنگ: 'stone',
  سرامیک: 'ceramic',
  کاشی: 'tile',
  بهشتی: 'beheshti',
  برتر: 'bartar',
  پاینده: 'payandeh',
  هو: 'hoo',
  سالار: 'salar',
  کاشان: 'kashan',
  تبریز: 'tabriz',
  اصفهان: 'isfahan',
  قم: 'qom',
};

export function createSlugServer(text: string): string {
  if (!text) return '';
  let str = text.trim().toLowerCase();

  const latinMatches = str.match(/[a-z0-9]+/g);
  if (latinMatches && latinMatches.join('').length >= 3) {
    return latinMatches.join('-');
  }

  for (const [term, replacement] of Object.entries(COMMON_TERMS)) {
    str = str.replace(new RegExp(term, 'g'), ` ${replacement} `);
  }

  let transliterated = '';
  for (const char of str) {
    if (PERSIAN_TRANSLITERATION[char]) {
      transliterated += PERSIAN_TRANSLITERATION[char];
    } else if (/[a-z0-9]/.test(char)) {
      transliterated += char;
    } else if (/\s+/.test(char)) {
      transliterated += '-';
    }
  }

  const clean = transliterated
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  return clean || 'item';
}

export function assignSlugMap<T>(
  items: T[],
  getId: (item: T) => string,
  getBase: (item: T) => string,
  blocked: Set<string> = new Set()
): Map<string, string> {
  const result = new Map<string, string>();
  const used = new Set(blocked);
  const sorted = [...items].sort((a, b) => {
    const idA = getId(a);
    const idB = getId(b);
    return idA < idB ? -1 : idA > idB ? 1 : 0;
  });
  for (const item of sorted) {
    const root = getBase(item) || 'item';
    let slug = root;
    let num = 2;
    while (used.has(slug)) {
      slug = `${root}-${num++}`;
    }
    used.add(slug);
    result.set(getId(item), slug);
  }
  return result;
}

const RESERVED_STORE_SLUGS = new Set([
  'dotvisionx',
  'npv',
  'best-products',
  'studio',
  'cart',
  'about',
  'contact',
  'blog',
  '404',
]);

export function buildStoreCanonicalPath(
  seller: { uid: string; displayName?: string; displayNameEn?: string },
  allSellers: Array<{ uid: string; displayName?: string; displayNameEn?: string }>
): string {
  const sellers = [...allSellers];
  if (!sellers.some((s) => s.uid === seller.uid)) sellers.push(seller);
  const slug = assignSlugMap(
    sellers,
    (s) => s.uid,
    (s) => createSlugServer(s.displayNameEn || s.displayName || 'store'),
    RESERVED_STORE_SLUGS
  ).get(seller.uid);
  return `/dotkala/${slug || 'store'}`;
}

export function buildProductCanonicalPath(
  product: {
    id: string;
    sellerId?: string | null;
    sellerName?: string | null;
    sellerNameEn?: string | null;
    sellerRole?: string | null;
    category?: string | null;
    categorySlug?: string | null;
    titleFa?: string | null;
    titleEn?: string | null;
  },
  allSellers: Array<{ uid: string; displayName?: string; displayNameEn?: string; role?: string }>,
  allProducts: Array<{
    id: string;
    sellerId?: string | null;
    category?: string | null;
    categorySlug?: string | null;
    titleFa?: string | null;
    titleEn?: string | null;
  }>
): string {
  const seller = allSellers.find((s) => s.uid === product.sellerId);
  const storePrefix =
    !product.sellerId || seller?.role === 'admin' || product.sellerRole === 'admin'
      ? '/dotkala/dotvisionx'
      : seller
      ? buildStoreCanonicalPath(seller, allSellers.filter((s) => s.role !== 'admin'))
      : `/dotkala/${createSlugServer(product.sellerNameEn || product.sellerName || 'store')}`;
  const effectiveCat = product.categorySlug || product.category || 'rug';
  const siblings = allProducts.filter(
    (p) =>
      (p.sellerId || '') === (product.sellerId || '') &&
      (p.categorySlug || p.category || 'rug') === effectiveCat
  );
  if (!siblings.some((p) => p.id === product.id)) siblings.push(product);
  const slug = assignSlugMap(
    siblings,
    (p) => p.id,
    (p) => createSlugServer(p.titleEn || p.titleFa || 'product')
  ).get(product.id);
  return `${storePrefix}/${encodeURIComponent(effectiveCat)}/${slug || 'product'}`;
}

const FILTER_OR_TRACKING_QUERY_KEYS = new Set([
  'fbclid',
  'gclid',
  'yclid',
  'ref',
  'sort',
  'search',
  'q',
  'filter',
  'page',
  'minwidth',
  'minheight',
  'color',
  'material',
  'hashtag',
  'collection',
  'weave',
  'view',
  'productid',
  'p',
  'lang',
  'step',
]);

export function sanitizeCanonicalUrl(rawUrl: string, baseUrlFallback = 'https://dotvisionx.com'): string {
  const cleanBase = baseUrlFallback.replace(/\/+$/, '');
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return `${cleanBase}/`;

  try {
    const parsed = trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? new URL(trimmed)
      : new URL(trimmed.startsWith('/') ? trimmed : `/${trimmed}`, `${cleanBase}/`);

    parsed.hash = '';
    const keptParams = new URLSearchParams();
    parsed.searchParams.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (lower.startsWith('utm_') || lower.startsWith('mc_') || FILTER_OR_TRACKING_QUERY_KEYS.has(lower)) {
        return;
      }
      keptParams.append(key, value);
    });
    parsed.search = keptParams.toString() ? `?${keptParams.toString()}` : '';
    if (parsed.pathname.length > 1) {
      parsed.pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    }
    return parsed.toString();
  } catch {
    const noHash = trimmed.split('#')[0].split('?')[0];
    if (noHash.startsWith('/')) {
      const normalizedPath = noHash.length > 1 ? noHash.replace(/\/+$/, '') : '/';
      return `${cleanBase}${normalizedPath}`;
    }
    return `${cleanBase}/`;
  }
}

export function resolveOgImageUrl(candidate: string | null | undefined, baseUrl: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const fallback = `${cleanBase}/og-default.jpg`;
  const raw = String(candidate || '').trim();
  if (!raw) return fallback;
  if (/^(data|blob):/i.test(raw)) return fallback;

  const withoutQuery = raw.split('?')[0].split('#')[0].toLowerCase();
  if (withoutQuery.endsWith('.svg')) return fallback;

  if (raw.startsWith('/')) {
    return `${cleanBase}${raw}`;
  }
  if (/^https?:\/\//i.test(raw)) {
    return raw;
  }
  return fallback;
}

const NOINDEX_PATH_PREFIXES = [
  '/cart',
  '/dashboard',
  '/admin',
  '/seller',
  '/account',
  '/checkout',
  '/login',
  '/register',
  '/api',
];

const NOINDEX_QUERY_PARAMS = new Set([
  'sort',
  'search',
  'q',
  'filter',
  'color',
  'material',
  'hashtag',
  'collection',
  'weave',
  'minwidth',
  'minheight',
  'page',
  'view',
  'step',
]);

export function shouldNoIndexRequest(
  pathname: string,
  query?: URLSearchParams | Record<string, unknown> | null
): boolean {
  const normalizedPath = (pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';
  if (NOINDEX_PATH_PREFIXES.some((prefix) => normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`))) {
    return true;
  }
  if (!query) return false;
  if (query instanceof URLSearchParams) {
    for (const key of query.keys()) {
      if (NOINDEX_QUERY_PARAMS.has(key.toLowerCase())) return true;
    }
    return false;
  }
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '' && NOINDEX_QUERY_PARAMS.has(key.toLowerCase())) {
      return true;
    }
  }
  return false;
}

export function truncateSeoTitle(title: string, maxLen = 60): string {
  const clean = String(title || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export function truncateSeoDescription(desc: string, maxLen = 160): string {
  const clean = String(desc || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export function buildOrganizationAndWebsiteJsonLd(
  baseUrl: string,
  siteName: string,
  isFa = true
): Record<string, unknown>[] {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const ogDefault = `${cleanBase}/og-default.jpg`;
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'dotVisionX',
      alternateName: 'دیوار پوش و کف پوش dotVisionX',
      url: `${cleanBase}/`,
      logo: ogDefault,
      description: isFa ? DEFAULT_SEO_DESC_FA : DEFAULT_SEO_DESC_EN,
      sameAs: ['https://instagram.com/dotvisionx'],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: siteName,
      url: `${cleanBase}/`,
      inLanguage: isFa ? 'fa-IR' : 'en-US',
    },
  ];
}

export function buildBreadcrumbJsonLd(
  items: Array<{ name: string; url: string }>,
  baseUrl: string
): Record<string, unknown> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: item.url.startsWith('http')
        ? item.url
        : `${cleanBase}${item.url.startsWith('/') ? item.url : `/${item.url}`}`,
    })),
  };
}

export function buildProductJsonLd(
  product: SsrProductData,
  canonicalUrl: string,
  ogImage: string,
  baseUrl: string,
  isFa = true
): Record<string, unknown> {
  const name = (isFa ? product.titleFa : product.titleEn) || product.titleFa || product.titleEn;
  const description =
    (isFa ? product.descriptionFa : product.descriptionEn) ||
    product.descriptionFa ||
    product.descriptionEn ||
    `${isFa ? 'مشاهده سه‌بعدی و واقعیت افزوده' : '3D & AR preview of'} ${name}`;

  const hasConfirmedPrice =
    !product.priceInquiryOnly &&
    typeof product.price === 'number' &&
    Number.isFinite(product.price) &&
    product.price > 0;

  const availability =
    (product.stockStatus || 'in_stock') === 'in_stock'
      ? 'https://schema.org/InStock'
      : 'https://schema.org/OutOfStock';

  const offers: Record<string, unknown> = {
    '@type': 'Offer',
    url: canonicalUrl,
    availability,
    itemCondition: 'https://schema.org/NewCondition',
    seller: {
      '@type': 'Organization',
      name: product.sellerName || 'dotVisionX',
    },
  };

  if (hasConfirmedPrice) {
    offers.priceCurrency = 'IRR';
    offers.price = String(Math.round(Number(product.price) * 10));
  }

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    image: [resolveOgImageUrl(ogImage || product.imageUrl, baseUrl)],
    description,
    sku: product.id,
    brand: {
      '@type': 'Brand',
      name: product.sellerName || 'dotVisionX',
    },
    offers,
  };

  if (product.ratingStats && product.ratingStats.reviewCount > 0 && product.ratingStats.avgRating > 0) {
    schema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: String(Number(product.ratingStats.avgRating.toFixed(1))),
      reviewCount: String(product.ratingStats.reviewCount),
      bestRating: '5',
      worstRating: '1',
    };
    if (Array.isArray(product.ratingStats.reviews) && product.ratingStats.reviews.length > 0) {
      schema.review = product.ratingStats.reviews.slice(0, 10).map((rev) => ({
        '@type': 'Review',
        author: {
          '@type': 'Person',
          name: rev.author,
        },
        datePublished: rev.date,
        reviewBody: rev.comment,
        reviewRating: {
          '@type': 'Rating',
          ratingValue: String(rev.rating),
          bestRating: '5',
          worstRating: '1',
        },
      }));
    }
  }

  return schema;
}

export function buildArticleJsonLd(
  article: SsrArticleData,
  canonicalUrl: string,
  ogImage: string,
  baseUrl: string,
  isFa = true
): Record<string, unknown> {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const isoDate =
    article.updatedAt && Number.isFinite(article.updatedAt)
      ? new Date(article.updatedAt).toISOString().split('T')[0]
      : new Date().toISOString().split('T')[0];

  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.titleFa,
    description: article.summaryFa || article.titleFa,
    image: [resolveOgImageUrl(ogImage || article.coverImage, cleanBase)],
    author: {
      '@type': 'Organization',
      name: article.author || 'تیم تحریریه dotVisionX',
    },
    publisher: {
      '@type': 'Organization',
      name: 'dotVisionX',
      logo: {
        '@type': 'ImageObject',
        url: `${cleanBase}/og-default.jpg`,
      },
    },
    datePublished: isoDate,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': canonicalUrl,
    },
    articleSection: article.categoryFa || (isFa ? 'مجله دکوراسیون' : 'Interior Design'),
    inLanguage: isFa ? 'fa-IR' : 'en-US',
  };
}

export function applySeoOverride(
  meta: SsrPageMeta,
  override: SeoOverrideRecord | null | undefined,
  baseUrl: string,
  isFa = true
): SsrPageMeta {
  if (!override) return meta;
  const nextTitle = (isFa ? override.titleFa : override.titleEn) || override.titleFa || meta.title;
  const nextDesc =
    (isFa ? override.descriptionFa : override.descriptionEn) || override.descriptionFa || meta.description;
  const nextCanonical = override.canonicalUrl
    ? sanitizeCanonicalUrl(override.canonicalUrl, baseUrl)
    : meta.canonicalUrl;
  const nextImage = override.ogImage ? resolveOgImageUrl(override.ogImage, baseUrl) : meta.ogImage;
  const nextNoIndex = Boolean(meta.noIndex || override.noIndex);

  return {
    ...meta,
    title: truncateSeoTitle(nextTitle, 70),
    description: truncateSeoDescription(nextDesc, 165),
    canonicalUrl: nextCanonical,
    ogImage: nextImage,
    noIndex: nextNoIndex,
  };
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeXml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function upsertHeadTag(html: string, pattern: RegExp, replacement: string): string {
  if (pattern.test(html)) {
    return html.replace(pattern, replacement);
  }
  return html.replace('</head>', `  ${replacement}\n  </head>`);
}

export function injectSsrHtml(templateHtml: string, meta: SsrPageMeta): string {
  const safeTitle = escapeHtml(meta.title);
  const safeDesc = escapeHtml(meta.description);
  const safeSiteName = escapeHtml(meta.siteName);
  const safeUrl = escapeHtml(meta.canonicalUrl);
  const safeImage = escapeHtml(meta.ogImage);
  const robotsValue = meta.noIndex
    ? 'noindex, nofollow'
    : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

  let out = templateHtml;

  // Remove obsolete meta keywords if present
  out = out.replace(/<meta\s+name=["']keywords["'][^>]*>\s*/gi, '');

  out = upsertHeadTag(out, /<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  out = upsertHeadTag(
    out,
    /<meta\s+name=["']description["'][^>]*>/i,
    `<meta name="description" content="${safeDesc}" />`
  );
  out = upsertHeadTag(
    out,
    /<meta\s+name=["']robots["'][^>]*>/i,
    `<meta name="robots" content="${robotsValue}" />`
  );

  // OpenGraph
  out = upsertHeadTag(
    out,
    /<meta\s+property=["']og:site_name["'][^>]*>/i,
    `<meta property="og:site_name" content="${safeSiteName}" />`
  );
  out = upsertHeadTag(
    out,
    /<meta\s+property=["']og:title["'][^>]*>/i,
    `<meta property="og:title" content="${safeTitle}" />`
  );
  out = upsertHeadTag(
    out,
    /<meta\s+property=["']og:description["'][^>]*>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  );
  out = upsertHeadTag(
    out,
    /<meta\s+property=["']og:type["'][^>]*>/i,
    `<meta property="og:type" content="${escapeHtml(meta.ogType)}" />`
  );
  out = upsertHeadTag(
    out,
    /<meta\s+property=["']og:locale["'][^>]*>/i,
    `<meta property="og:locale" content="${meta.locale}" />`
  );
  out = upsertHeadTag(
    out,
    /<meta\s+property=["']og:url["'][^>]*>/i,
    `<meta property="og:url" content="${safeUrl}" />`
  );
  out = upsertHeadTag(
    out,
    /<meta\s+property=["']og:image["'][^>]*>/i,
    `<meta property="og:image" content="${safeImage}" />`
  );

  // Twitter
  out = upsertHeadTag(
    out,
    /<meta\s+name=["']twitter:title["'][^>]*>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`
  );
  out = upsertHeadTag(
    out,
    /<meta\s+name=["']twitter:description["'][^>]*>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`
  );
  out = upsertHeadTag(
    out,
    /<meta\s+name=["']twitter:image["'][^>]*>/i,
    `<meta name="twitter:image" content="${safeImage}" />`
  );

  // Canonical & Hreflang
  out = upsertHeadTag(
    out,
    /<link\s+rel=["']canonical["'][^>]*>/i,
    `<link rel="canonical" href="${safeUrl}" />`
  );
  if (!meta.noIndex) {
    out = upsertHeadTag(
      out,
      /<link\s+rel=["']alternate["'][^>]*hreflang=["']fa["'][^>]*>/i,
      `<link rel="alternate" hreflang="fa" href="${safeUrl}?lang=fa" />`
    );
    out = upsertHeadTag(
      out,
      /<link\s+rel=["']alternate["'][^>]*hreflang=["']en["'][^>]*>/i,
      `<link rel="alternate" hreflang="en" href="${safeUrl}?lang=en" />`
    );
    out = upsertHeadTag(
      out,
      /<link\s+rel=["']alternate["'][^>]*hreflang=["']x-default["'][^>]*>/i,
      `<link rel="alternate" hreflang="x-default" href="${safeUrl}" />`
    );
  }

  // JSON-LD structured data (escape '<' to prevent closing tag injection)
  const serializedJsonLd = JSON.stringify(meta.schemas, null, 2).replace(/</g, '\\u003c');
  const jsonLdTag = `<script id="seo-jsonld" type="application/ld+json">\n${serializedJsonLd}\n    </script>`;
  if (/<script\s+id=["']seo-jsonld["'][\s\S]*?<\/script>/i.test(out)) {
    out = out.replace(/<script\s+id=["']seo-jsonld["'][\s\S]*?<\/script>/i, jsonLdTag);
  } else {
    out = out.replace('</head>', `    ${jsonLdTag}\n  </head>`);
  }

  // Inject minimal semantic bot-readable HTML inside <div id="root">...</div>
  const linksHtml = meta.semanticLinks
    .slice(0, 12)
    .map((l) => `<li><a href="${escapeHtml(l.href)}">${escapeHtml(l.label)}</a></li>`)
    .join('');

  const semanticBody = `<div id="root"><main style="font-family:sans-serif;max-width:720px;margin:40px auto;padding:16px" dir="${
    meta.locale === 'fa_IR' ? 'rtl' : 'ltr'
  }"><h1>${escapeHtml(meta.semanticHeading)}</h1><p>${escapeHtml(meta.semanticParagraph)}</p>${
    linksHtml ? `<nav aria-label="Links"><ul>${linksHtml}</ul></nav>` : ''
  }</main></div>`;

  out = out.replace(/<div\s+id=["']root["']\s*><\/div>/i, semanticBody);
  return out;
}

export function buildRobotsTxt(baseUrl: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  return `User-agent: *
Allow: /
Disallow: /api/
Disallow: /cart
Disallow: /dashboard
Disallow: /admin
Disallow: /seller
Disallow: /account
Disallow: /checkout
Disallow: /*?*sort=
Disallow: /*?*search=
Disallow: /*?*filter=
Disallow: /*?*view=sim

User-agent: Googlebot
Allow: /

User-agent: Bingbot
Allow: /

User-agent: GPTBot
Allow: /

User-agent: PerplexityBot
Allow: /

Sitemap: ${cleanBase}/sitemap.xml
`;
}

export interface SitemapCategoryEntry {
  slug: string;
  lastmod?: string;
}

export interface SitemapStoreEntry {
  canonicalPath: string;
  lastmod?: string;
}

export interface SitemapProductEntry {
  canonicalPath: string;
  title?: string;
  imageUrl?: string | null;
  lastmod?: string;
}

export interface SitemapArticleEntry {
  slug: string;
  title?: string;
  coverImage?: string | null;
  lastmod?: string;
}

export const SITEMAP_PRODUCT_PAGE_SIZE = 1000;

export function buildSitemapXml(params: {
  baseUrl: string;
  staticLastmod?: string;
  categories: SitemapCategoryEntry[];
  stores: SitemapStoreEntry[];
  products: SitemapProductEntry[];
  articles: SitemapArticleEntry[];
}): string {
  const cleanBase = params.baseUrl.replace(/\/+$/, '');
  const fallbackDate = params.staticLastmod || new Date().toISOString();

  const staticPaths: Array<{ path: string; changefreq: string; priority: string }> = [
    { path: '/', changefreq: 'daily', priority: '1.0' },
    { path: '/dotkala', changefreq: 'daily', priority: '0.95' },
    { path: '/blog', changefreq: 'daily', priority: '0.85' },
    { path: '/about', changefreq: 'monthly', priority: '0.7' },
    { path: '/contact', changefreq: 'monthly', priority: '0.7' },
    { path: '/terms', changefreq: 'yearly', priority: '0.4' },
    { path: '/privacy', changefreq: 'yearly', priority: '0.4' },
    { path: '/return-policy', changefreq: 'yearly', priority: '0.4' },
    { path: '/rug-expo', changefreq: 'weekly', priority: '0.8' },
    { path: '/final-selection-test', changefreq: 'weekly', priority: '0.8' },
  ];

  const seenLocs = new Set<string>();
  const urlTags: string[] = [];

  const pushUrl = (loc: string, lastmod: string, changefreq: string, priority: string, imageBlock = '') => {
    if (seenLocs.has(loc)) return;
    seenLocs.add(loc);
    urlTags.push(
      `<url><loc>${escapeXml(loc)}</loc><lastmod>${escapeXml(lastmod)}</lastmod><changefreq>${changefreq}</changefreq><priority>${priority}</priority>${imageBlock}</url>`
    );
  };

  for (const st of staticPaths) {
    pushUrl(`${cleanBase}${st.path}`, fallbackDate, st.changefreq, st.priority);
  }

  for (const cat of params.categories) {
    const slug = String(cat.slug || '').trim();
    if (!slug) continue;
    pushUrl(
      `${cleanBase}/dotkala/dotvisionx/${encodeURIComponent(slug)}`,
      cat.lastmod || fallbackDate,
      'daily',
      '0.9'
    );
  }

  for (const store of params.stores) {
    if (!store.canonicalPath) continue;
    const p = store.canonicalPath.startsWith('/') ? store.canonicalPath : `/${store.canonicalPath}`;
    pushUrl(`${cleanBase}${p}`, store.lastmod || fallbackDate, 'weekly', '0.85');
  }

  for (const prod of params.products) {
    if (!prod.canonicalPath) continue;
    const p = prod.canonicalPath.startsWith('/') ? prod.canonicalPath : `/${prod.canonicalPath}`;
    const imgUrl = prod.imageUrl && !/^(data|blob):/i.test(prod.imageUrl) && !prod.imageUrl.toLowerCase().endsWith('.svg')
      ? prod.imageUrl.startsWith('/')
        ? `${cleanBase}${prod.imageUrl}`
        : /^https?:\/\//i.test(prod.imageUrl)
        ? prod.imageUrl
        : ''
      : '';
    const imgXml = imgUrl
      ? `<image:image><image:loc>${escapeXml(imgUrl)}</image:loc>${
          prod.title ? `<image:title>${escapeXml(prod.title)}</image:title>` : ''
        }</image:image>`
      : '';
    pushUrl(`${cleanBase}${p}`, prod.lastmod || fallbackDate, 'weekly', '0.8', imgXml);
  }

  for (const art of params.articles) {
    const slug = String(art.slug || '').trim();
    if (!slug) continue;
    const imgUrl = art.coverImage && /^https?:\/\//i.test(art.coverImage) ? art.coverImage : '';
    const imgXml = imgUrl
      ? `<image:image><image:loc>${escapeXml(imgUrl)}</image:loc>${
          art.title ? `<image:title>${escapeXml(art.title)}</image:title>` : ''
        }</image:image>`
      : '';
    pushUrl(`${cleanBase}/blog/${encodeURIComponent(slug)}`, art.lastmod || fallbackDate, 'weekly', '0.75', imgXml);
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  ${urlTags.join('\n  ')}
</urlset>`;
}

export function buildSitemapIndexXml(baseUrl: string, sitemapPaths: string[], lastmod: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const entries = sitemapPaths.map(
    (p) => `<sitemap><loc>${escapeXml(`${cleanBase}${p}`)}</loc><lastmod>${escapeXml(lastmod)}</lastmod></sitemap>`
  );
  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  ${entries.join('\n  ')}
</sitemapindex>`;
}
