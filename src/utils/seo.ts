/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Language, FlooringMaterial, Category } from '../types';
import { CategoryDefinition } from '../types/database';

export interface SEOArticleInput {
  title: string;
  description?: string;
  image?: string;
  author?: string;
  publishedAt?: string;
  keywords?: string[];
  slug?: string;
  category?: string;
}

export interface ClientSeoOverride {
  id: string;
  entityType: 'product' | 'article' | 'category' | 'store' | 'page';
  entityKey: string;
  titleFa?: string | null;
  descriptionFa?: string | null;
  titleEn?: string | null;
  descriptionEn?: string | null;
  focusKeywords?: string[];
  canonicalUrl?: string | null;
  ogImage?: string | null;
  noIndex?: boolean;
}

export interface SEOProps {
  title?: string;
  description?: string;
  keywords?: string[];
  image?: string;
  url?: string;
  type?: 'website' | 'product' | 'article';
  language?: Language;
  category?: Category | null;
  categoryDef?: CategoryDefinition | null;
  product?: FlooringMaterial | null;
  price?: number | null;
  priceInquiryOnly?: boolean;
  stockStatus?: string;
  sellerName?: string;
  article?: SEOArticleInput | null;
  breadcrumbs?: Array<{ name: string; url: string }>;
  siteNameFa?: string;
  siteNameEn?: string;
  noIndex?: boolean;
  seoEntityType?: 'product' | 'article' | 'category' | 'store' | 'page';
  seoEntityKey?: string;
  ratingStats?: {
    avgRating: number;
    reviewCount: number;
    reviews?: Array<{
      author: string;
      comment: string;
      rating: number;
      date: string;
    }>;
  };
}

const DEFAULT_SEO = {
  siteNameFa: 'dotVisionX',
  siteNameEn: 'dotVisionX',
  defaultTitleFa: 'dotVisionX | شبیه‌ساز سه‌بعدی و واقعیت افزوده دکوراسیون',
  defaultTitleEn: 'dotVisionX | 3D & AR Interior Visualizer',
  defaultDescFa:
    'مشاهده سه‌بعدی و واقعیت افزوده (AR) انواع فرش، تابلوفرش، کف‌پوش و دیوارپوش پیش از خرید در dotVisionX.',
  defaultDescEn:
    'Visualize Persian rugs, tableau rugs, flooring, and wall coverings in interactive 3D & Mobile AR before buying on dotVisionX.',
  domainUrl: typeof window !== 'undefined' ? window.location.origin : 'https://dotvisionx.com',
};

const PERSIAN_TRANSLITERATION: Record<string, string> = {
  'ا': 'a', 'آ': 'a', 'ب': 'b', 'پ': 'p', 'ت': 't', 'ث': 's',
  'ج': 'j', 'چ': 'ch', 'ح': 'h', 'خ': 'kh', 'د': 'd', 'ذ': 'z',
  'ر': 'r', 'ز': 'z', 'ژ': 'zh', 'س': 's', 'ش': 'sh', 'ص': 's',
  'ض': 'z', 'ط': 't', 'ظ': 'z', 'ع': 'a', 'غ': 'gh', 'ف': 'f',
  'ق': 'gh', 'ک': 'k', 'گ': 'g', 'ل': 'l', 'م': 'm', 'ن': 'n',
  'و': 'v', 'ه': 'h', 'ی': 'y', 'ي': 'y', 'ك': 'k', 'ة': 'h'
};

const COMMON_TERMS: Record<string, string> = {
  'فرش': 'rug',
  'قالی': 'carpet',
  'تابلوفرش': 'tableau-rug',
  'تابلو': 'tablo',
  'کفپوش': 'flooring',
  'کف‌پوش': 'flooring',
  'دیوارپوش': 'wall-covering',
  'دیوار‌پوش': 'wall-covering',
  'کاغذدیواری': 'wallpaper',
  'سنگ': 'stone',
  'سرامیک': 'ceramic',
  'کاشی': 'tile',
  'بهشتی': 'beheshti',
  'برتر': 'bartar',
  'پاینده': 'payandeh',
  'هو': 'hoo',
  'سالار': 'salar',
  'کاشان': 'kashan',
  'تبریز': 'tabriz',
  'اصفهان': 'isfahan',
  'قم': 'qom'
};

export function createSlug(text: string): string {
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
    .replace(/[^a-z0-9\-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  return clean || 'item';
}

export const CATEGORY_SEO_DATA: Record<
  string,
  { titleFa: string; titleEn: string; descFa: string; descEn: string; keywordsFa: string[]; keywordsEn: string[] }
> = {
  cart: {
    titleFa: 'سبد خرید و مقایسه طرح‌ها | dotVisionX',
    titleEn: 'Selection & Comparison Cart | dotVisionX',
    descFa: 'بررسی، مقایسه همزمان و شبیه‌سازی سه‌بعدی و واقعیت افزوده کالاهای منتخب شما در dotVisionX.',
    descEn: 'Review, compare, and simulate your selected rugs, floor tiles, and wall coverings in 3D and Mobile AR.',
    keywordsFa: ['سبد انتخاب', 'مقایسه فرش', 'پرو همزمان دکوراسیون'],
    keywordsEn: ['selection basket', 'decor comparison', 'rug test cart'],
  },
  decor: {
    titleFa: 'پاساژ دکوراسیون دات‌کالا | dotVisionX',
    titleEn: 'Dotkala Decor Marketplace | dotVisionX',
    descFa: 'گردش در پاساژ دکوراسیون دات‌کالا، کشف برندهای همکار و بررسی سه‌بعدی انواع فرش، تابلوفرش، کف‌پوش و دیوارپوش.',
    descEn: 'Explore partner boutiques, discover interior designs, and experience interactive 3D and AR simulation.',
    keywordsFa: ['پاساژ دکوراسیون', 'فروشگاه‌های همکار', 'شبیه‌ساز دکوراسیون'],
    keywordsEn: ['decor marketplace', 'partner showrooms', 'interior simulation'],
  },
  'wall-covering': {
    titleFa: 'دیوارپوش‌های لوکس و مدرن | dotVisionX',
    titleEn: 'Luxury & Modern Wall Coverings | dotVisionX',
    descFa: 'مجموعه تخصصی دیوارپوش‌های سنگی، مرمر، بتنی و چوبی با شبیه‌سازی سه‌بعدی آنلاین روی دیوار.',
    descEn: 'Explore premium marble, stone, wood, and concrete wall coverings in real-time 3D.',
    keywordsFa: ['دیوارپوش', 'دیوارپوش مرمر', 'دیوارپوش بتنی'],
    keywordsEn: ['wall covering', 'marble wall', 'stone wall tile'],
  },
  'floor-covering': {
    titleFa: 'کف‌پوش و سنگ‌های دکوراتیو | dotVisionX',
    titleEn: 'Decorative Floor Coverings & Tiles | dotVisionX',
    descFa: 'مشاهده آنلاین انواع کف‌پوش گرانیتی، سنگ، پارکت و کاشی با قابلیت تنظیم بندکشی و چیدمان سه‌بعدی.',
    descEn: 'Discover luxury granite, marble, wood parquet, and floor tiles with custom grout patterns.',
    keywordsFa: ['کفپوش', 'سنگ کف', 'پارکت'],
    keywordsEn: ['floor covering', 'floor tiles', 'parquet flooring'],
  },
  rug: {
    titleFa: 'فرش دستباف و ماشینی ایرانی | dotVisionX',
    titleEn: 'Persian Rugs & Carpets | dotVisionX',
    descFa: 'شبیه‌سازی سه‌بعدی و واقعیت افزوده فرش‌های نفیس تبریز، اصفهان، کاشان و قم در پذیرایی و اتاق شما.',
    descEn: 'View handcrafted and machine-woven Persian rugs in high-fidelity 3D and Mobile AR.',
    keywordsFa: ['فرش', 'فرش تبریز', 'واقعیت افزوده فرش'],
    keywordsEn: ['persian rug', 'handcrafted rug', 'AR rug visualizer'],
  },
  'table-rug': {
    titleFa: 'تابلوفرش‌های نفیس و هنری | dotVisionX',
    titleEn: 'Exquisite Tableau Rugs | dotVisionX',
    descFa: 'مشاهده تابلوفرش‌های ابریشمی و استادباف با قاب‌های کلاسیک و مدرن روی دیوار خانه.',
    descEn: 'Exquisite silk tableau rugs and framed woven artworks rendered in lifelike 3D environments.',
    keywordsFa: ['تابلوفرش', 'تابلو فرش ابریشم', 'تابلوفرش استادباف'],
    keywordsEn: ['tableau rug', 'woven artwork', 'framed silk rug'],
  },
  'rug-expo': {
    titleFa: 'نمایشگاه مجازی و گالری هوشمند | dotVisionX',
    titleEn: 'Smart Virtual Exhibition & Gallery | dotVisionX',
    descFa: 'تجربه بازدید از گالری‌های فرش و محصولات دکوراسیون در فضای واقعیت افزوده و سه‌بعدی.',
    descEn: 'Virtual 3D exhibition halls and mobile AR galleries for luxury rug collections.',
    keywordsFa: ['نمایشگاه آنلاین فرش', 'گالری مجازی', 'dotVisionX Expo'],
    keywordsEn: ['virtual rug expo', 'AR gallery', '3D exhibition hall'],
  },
  'final-selection-test': {
    titleFa: 'آزمایشگاه چیدمان و مقایسه هوشمند | dotVisionX',
    titleEn: 'Multi-Product Layout Visualizer | dotVisionX',
    descFa: 'مقایسه همزمان چند طرح فرش و پوشش در یک محیط سه‌بعدی و انتخاب بهترین گزینه برای دکوراسیون.',
    descEn: 'Compare multiple rugs and surface materials simultaneously in an interactive 3D scene.',
    keywordsFa: ['تست چیدمان', 'مقایسه فرش', 'تست دکوراسیون'],
    keywordsEn: ['multi product visualizer', 'rug comparison', 'interior testing'],
  },
};

const FILTER_OR_TRACKING_PARAMS = new Set([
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

function sanitizeClientCanonical(rawUrl: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : DEFAULT_SEO.domainUrl;
  try {
    const parsed = new URL(rawUrl, origin);
    parsed.hash = '';
    const kept = new URLSearchParams();
    parsed.searchParams.forEach((v, k) => {
      const lower = k.toLowerCase();
      if (lower.startsWith('utm_') || lower.startsWith('mc_') || FILTER_OR_TRACKING_PARAMS.has(lower)) {
        return;
      }
      kept.append(k, v);
    });
    parsed.search = kept.toString() ? `?${kept.toString()}` : '';
    if (parsed.pathname.length > 1) {
      parsed.pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    }
    return parsed.toString();
  } catch {
    return `${origin}/`;
  }
}

function hasFilterOrNoIndexQuery(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  for (const key of params.keys()) {
    if (
      [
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
      ].includes(key.toLowerCase())
    ) {
      return true;
    }
  }
  return false;
}

function resolveClientOgImage(candidate?: string | null): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : DEFAULT_SEO.domainUrl;
  const fallback = `${origin}/og-default.jpg`;
  const raw = String(candidate || '').trim();
  if (!raw || /^(data|blob):/i.test(raw)) return fallback;
  if (raw.split('?')[0].split('#')[0].toLowerCase().endsWith('.svg')) return fallback;
  if (raw.startsWith('/')) return `${origin}${raw}`;
  if (/^https?:\/\//i.test(raw)) return raw;
  return fallback;
}

let cachedOverrides: ClientSeoOverride[] | null = null;
let overridesPromise: Promise<ClientSeoOverride[]> | null = null;

export function invalidateSeoOverridesCache() {
  cachedOverrides = null;
  overridesPromise = null;
}

export async function getClientSeoOverrides(): Promise<ClientSeoOverride[]> {
  if (cachedOverrides) return cachedOverrides;
  if (overridesPromise) return overridesPromise;
  if (typeof fetch === 'undefined') return [];
  overridesPromise = fetch('/api/seo-overrides/public')
    .then(async (res) => {
      if (!res.ok) return [];
      const data = await res.json().catch(() => ({}));
      return Array.isArray(data?.overrides) ? (data.overrides as ClientSeoOverride[]) : [];
    })
    .catch(() => [])
    .then((rows) => {
      cachedOverrides = rows;
      return rows;
    });
  return overridesPromise;
}

function resolveOverrideMatch(props: SEOProps, overrides: ClientSeoOverride[]): ClientSeoOverride | null {
  if (!overrides.length) return null;
  if (props.seoEntityType && props.seoEntityKey) {
    const exact = overrides.find(
      (o) => o.entityType === props.seoEntityType && o.entityKey === props.seoEntityKey
    );
    if (exact) return exact;
  }
  if (props.product?.id) {
    const prodMatch = overrides.find((o) => o.entityType === 'product' && o.entityKey === props.product!.id);
    if (prodMatch) return prodMatch;
  }
  if (props.article?.slug) {
    const artMatch = overrides.find((o) => o.entityType === 'article' && o.entityKey === props.article!.slug);
    if (artMatch) return artMatch;
  }
  if (props.categoryDef?.slug || props.category) {
    const key = props.categoryDef?.slug || String(props.category);
    const catMatch = overrides.find((o) => o.entityType === 'category' && o.entityKey === key);
    if (catMatch) return catMatch;
  }
  if (typeof window !== 'undefined') {
    const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
    const pageMatch = overrides.find((o) => o.entityType === 'page' && o.entityKey === currentPath);
    if (pageMatch) return pageMatch;
  }
  return null;
}

/**
 * Updates dynamic meta tags in the document head
 */
export function updateDynamicMetaTags(props: SEOProps, overridesList?: ClientSeoOverride[]) {
  if (typeof document === 'undefined') return;

  const isFa = props.language !== 'en';
  const siteName = isFa ? props.siteNameFa || DEFAULT_SEO.siteNameFa : props.siteNameEn || DEFAULT_SEO.siteNameEn;
  const origin = typeof window !== 'undefined' ? window.location.origin : DEFAULT_SEO.domainUrl;
  const rawUrl = props.url || (typeof window !== 'undefined' ? window.location.href : DEFAULT_SEO.domainUrl);
  const override = resolveOverrideMatch(props, overridesList || cachedOverrides || []);

  // 1. Determine Title
  let title = (isFa ? override?.titleFa : override?.titleEn) || override?.titleFa || props.title;
  if (!title) {
    if (props.product) {
      const prodName = isFa ? props.product.nameFa : props.product.nameEn;
      title = `${prodName} | ${props.sellerName || siteName}`;
    } else if (props.categoryDef) {
      const catName = isFa ? props.categoryDef.nameFa : props.categoryDef.nameEn;
      title = `${catName} | ${isFa ? 'شبیه‌ساز دکوراسیون dotVisionX' : 'dotVisionX 3D Visualizer'}`;
    } else if (props.category && CATEGORY_SEO_DATA[props.category]) {
      title = isFa ? CATEGORY_SEO_DATA[props.category].titleFa : CATEGORY_SEO_DATA[props.category].titleEn;
    } else {
      title = isFa ? DEFAULT_SEO.defaultTitleFa : DEFAULT_SEO.defaultTitleEn;
    }
  }

  // 2. Determine Description
  let description =
    (isFa ? override?.descriptionFa : override?.descriptionEn) || override?.descriptionFa || props.description;
  if (!description) {
    if (props.product) {
      const prodDesc = isFa ? props.product.descriptionFa : props.product.descriptionEn;
      const prodName = isFa ? props.product.nameFa : props.product.nameEn;
      description =
        prodDesc ||
        `${isFa ? 'مشاهده سه‌بعدی و واقعیت افزوده' : 'Interactive 3D & AR visualizer for'} ${prodName} ${
          isFa ? 'در dotVisionX.' : 'on dotVisionX.'
        }`;
    } else if (props.categoryDef) {
      description =
        (isFa ? props.categoryDef.descriptionFa : props.categoryDef.descriptionEn) ||
        (props.category && CATEGORY_SEO_DATA[props.category]
          ? isFa
            ? CATEGORY_SEO_DATA[props.category].descFa
            : CATEGORY_SEO_DATA[props.category].descEn
          : isFa
          ? DEFAULT_SEO.defaultDescFa
          : DEFAULT_SEO.defaultDescEn);
    } else if (props.category && CATEGORY_SEO_DATA[props.category]) {
      description = isFa ? CATEGORY_SEO_DATA[props.category].descFa : CATEGORY_SEO_DATA[props.category].descEn;
    } else {
      description = isFa ? DEFAULT_SEO.defaultDescFa : DEFAULT_SEO.defaultDescEn;
    }
  }

  // 3. Canonical & Image & Robots
  const canonicalHref = override?.canonicalUrl
    ? sanitizeClientCanonical(override.canonicalUrl)
    : sanitizeClientCanonical(rawUrl);

  const image = resolveClientOgImage(
    override?.ogImage || props.image || props.article?.image || props.product?.imageUrl || props.product?.customTextureUrl
  );

  const isNoIndex = Boolean(props.noIndex || override?.noIndex || props.category === 'cart' || hasFilterOrNoIndexQuery());

  // --- Apply Document Updates ---
  document.title = title;
  document.documentElement.lang = isFa ? 'fa' : 'en';
  document.documentElement.dir = isFa ? 'rtl' : 'ltr';

  // Remove obsolete meta keywords if present
  document.querySelectorAll('meta[name="keywords"]').forEach((el) => el.remove());

  const setMeta = (nameAttr: 'name' | 'property', nameValue: string, contentValue: string) => {
    let element = document.querySelector(`meta[${nameAttr}="${nameValue}"]`);
    if (!element) {
      element = document.createElement('meta');
      element.setAttribute(nameAttr, nameValue);
      document.head.appendChild(element);
    }
    element.setAttribute('content', contentValue);
  };

  setMeta('name', 'description', description);
  setMeta('name', 'author', 'dotVisionX');
  setMeta(
    'name',
    'robots',
    isNoIndex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
  );

  setMeta('property', 'og:site_name', siteName);
  setMeta('property', 'og:title', title);
  setMeta('property', 'og:description', description);
  setMeta('property', 'og:type', props.product ? 'product' : props.type || 'website');
  setMeta('property', 'og:url', canonicalHref);
  setMeta('property', 'og:image', image);
  setMeta('property', 'og:locale', isFa ? 'fa_IR' : 'en_US');

  setMeta('name', 'twitter:card', 'summary_large_image');
  setMeta('name', 'twitter:title', title);
  setMeta('name', 'twitter:description', description);
  setMeta('name', 'twitter:image', image);

  let canonicalLink = document.querySelector('link[rel="canonical"]') as HTMLLinkElement;
  if (!canonicalLink) {
    canonicalLink = document.createElement('link');
    canonicalLink.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalLink);
  }
  canonicalLink.setAttribute('href', canonicalHref);

  const setHreflang = (langCode: string, hrefVal: string) => {
    let linkEl = document.querySelector(`link[rel="alternate"][hreflang="${langCode}"]`) as HTMLLinkElement;
    if (!linkEl) {
      linkEl = document.createElement('link');
      linkEl.setAttribute('rel', 'alternate');
      linkEl.setAttribute('hreflang', langCode);
      document.head.appendChild(linkEl);
    }
    linkEl.setAttribute('href', hrefVal);
  };

  const cleanNoQuery = canonicalHref.split('?')[0].split('#')[0];
  setHreflang('fa', `${cleanNoQuery}?lang=fa`);
  setHreflang('en', `${cleanNoQuery}?lang=en`);
  setHreflang('x-default', cleanNoQuery);

  updateSchemaJsonLd(props, isFa, origin, canonicalHref, image, title, description);
}

/**
 * Generates & injects Schema.org JSON-LD scripts into document head (strictly authentic data only)
 */
function updateSchemaJsonLd(
  props: SEOProps,
  isFa: boolean,
  origin: string,
  canonicalUrl: string,
  imageUrl: string,
  title: string,
  description: string
) {
  if (typeof document === 'undefined') return;

  const schemas: any[] = [];
  const defaultOg = `${origin}/og-default.jpg`;

  // 1. Organization Schema
  schemas.push({
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'dotVisionX',
    alternateName: 'دیوار پوش و کف پوش dotVisionX',
    url: `${origin}/`,
    logo: defaultOg,
    description: DEFAULT_SEO.defaultDescFa,
    sameAs: ['https://instagram.com/dotvisionx'],
  });

  // 2. WebSite Schema
  schemas.push({
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: isFa ? DEFAULT_SEO.siteNameFa : DEFAULT_SEO.siteNameEn,
    url: `${origin}/`,
    inLanguage: isFa ? 'fa-IR' : 'en-US',
  });

  // 3. Product Schema (real price & real reviews only — never fake zero price or mock reviews)
  if (props.product) {
    const prodName = isFa ? props.product.nameFa : props.product.nameEn;
    const prodDesc = isFa ? props.product.descriptionFa : props.product.descriptionEn;
    const hasConfirmedPrice =
      !props.priceInquiryOnly && typeof props.price === 'number' && Number.isFinite(props.price) && props.price > 0;

    const offers: Record<string, any> = {
      '@type': 'Offer',
      url: canonicalUrl,
      availability:
        (props.stockStatus || 'in_stock') === 'in_stock'
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: {
        '@type': 'Organization',
        name: props.sellerName || 'dotVisionX',
      },
    };
    if (hasConfirmedPrice) {
      offers.priceCurrency = 'IRR';
      offers.price = String(Math.round(Number(props.price) * 10));
    }

    const productSchema: any = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: prodName,
      image: [imageUrl],
      description: prodDesc || description,
      sku: props.product.id,
      brand: {
        '@type': 'Brand',
        name: props.sellerName || 'dotVisionX',
      },
      offers,
    };

    if (props.ratingStats && props.ratingStats.reviewCount > 0 && props.ratingStats.avgRating > 0) {
      productSchema.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: String(Number(props.ratingStats.avgRating.toFixed(1))),
        reviewCount: String(props.ratingStats.reviewCount),
        bestRating: '5',
        worstRating: '1',
      };

      if (props.ratingStats.reviews && props.ratingStats.reviews.length > 0) {
        productSchema.review = props.ratingStats.reviews.map((r) => ({
          '@type': 'Review',
          author: { '@type': 'Person', name: r.author },
          datePublished: r.date,
          reviewBody: r.comment,
          reviewRating: {
            '@type': 'Rating',
            ratingValue: String(r.rating),
            bestRating: '5',
            worstRating: '1',
          },
        }));
      }
    }

    schemas.push(productSchema);
  }

  // 3B. Article Schema
  if (props.article) {
    const art = props.article;
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: art.title || title,
      description: art.description || description,
      image: [resolveClientOgImage(art.image || imageUrl)],
      author: {
        '@type': 'Organization',
        name: art.author || 'تیم تحریریه dotVisionX',
      },
      publisher: {
        '@type': 'Organization',
        name: 'dotVisionX',
        logo: {
          '@type': 'ImageObject',
          url: defaultOg,
        },
      },
      datePublished: art.publishedAt || new Date().toISOString().split('T')[0],
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': canonicalUrl,
      },
      articleSection: art.category || (isFa ? 'مجله دکوراسیون' : 'Interior Design'),
      inLanguage: isFa ? 'fa-IR' : 'en-US',
    });
  }

  // 4. BreadcrumbList Schema
  const breadcrumbItems =
    props.breadcrumbs && props.breadcrumbs.length > 0
      ? props.breadcrumbs.map((b, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: b.name,
          item: b.url.startsWith('http') ? b.url : `${origin}${b.url.startsWith('/') ? b.url : `/${b.url}`}`,
        }))
      : (() => {
          const items = [
            {
              '@type': 'ListItem',
              position: 1,
              name: isFa ? 'صفحه اصلی' : 'Home',
              item: `${origin}/`,
            },
          ];

          if (props.category || props.categoryDef) {
            const slug = props.categoryDef?.slug || props.category || 'rug';
            const catTitle = props.categoryDef
              ? isFa
                ? props.categoryDef.nameFa
                : props.categoryDef.nameEn
              : isFa
              ? CATEGORY_SEO_DATA[slug]?.titleFa || slug
              : CATEGORY_SEO_DATA[slug]?.titleEn || slug;
            items.push({
              '@type': 'ListItem',
              position: 2,
              name: catTitle,
              item: `${origin}/dotkala/dotvisionx/${slug}`,
            });
          }

          if (props.product) {
            const prodName = isFa ? props.product.nameFa : props.product.nameEn;
            items.push({
              '@type': 'ListItem',
              position: items.length + 1,
              name: prodName,
              item: canonicalUrl,
            });
          }

          return items;
        })();

  schemas.push({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbItems,
  });

  let scriptEl = document.getElementById('seo-jsonld') as HTMLScriptElement;
  if (!scriptEl) {
    scriptEl = document.createElement('script');
    scriptEl.id = 'seo-jsonld';
    scriptEl.type = 'application/ld+json';
    document.head.appendChild(scriptEl);
  }
  scriptEl.textContent = JSON.stringify(schemas, null, 2);
}
