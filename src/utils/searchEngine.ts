import type {
  CategoryDefinition,
  MagazineArticle,
  ProductItem,
  UserProfile,
} from '../types/database';
import { hasDisruptivePattern, sanitizeTypedInput } from './inputSanitizer';
import { getEffectiveStockStatus, isProductPubliclyVisible } from './productVisibility';

export interface HelpSearchPage {
  id: string;
  path: string;
  titleFa: string;
  titleEn: string;
  subtitleFa: string;
  subtitleEn: string;
  keywords: string[];
}

export interface SearchHelpOrArticleHit {
  kind: 'help' | 'article';
  id: string;
  path: string;
  titleFa: string;
  titleEn: string;
  subtitleFa: string;
  subtitleEn: string;
}

export const SITE_HELP_PAGES: HelpSearchPage[] = [
  {
    id: 'help-about',
    path: '/about',
    titleFa: 'درباره دات‌کالا و فناوری نمایش زنده (AR)',
    titleEn: 'About dotKala & Live AR Preview',
    subtitleFa: 'معرفی پلتفرم، نحوه کار نمایش در محیط واقعی و همکاری با غرفه‌ها',
    subtitleEn: 'About the platform, live room preview, and partner stores',
    keywords: ['درباره', 'درباره ما', 'نمایش زنده', 'ar', 'واقعیت افزوده', 'نحوه کار', 'راهنما', 'about'],
  },
  {
    id: 'help-contact',
    path: '/contact',
    titleFa: 'تماس با پشتیبانی و راهنمای خرید',
    titleEn: 'Contact Support & Buying Guide',
    subtitleFa: 'پاسخگویی به سوالات سفارش، همکاری غرفه‌داران و پیگیری خرید',
    subtitleEn: 'Customer support, store onboarding, and order inquiries',
    keywords: ['تماس', 'تماس با ما', 'پشتیبانی', 'شماره', 'آدرس', 'سوال', 'همکاری', 'فروشنده', 'contact', 'support'],
  },
  {
    id: 'help-terms',
    path: '/terms',
    titleFa: 'شرایط استفاده، گارانتی و قوانین بازگشت کالا',
    titleEn: 'Terms, Warranty & Return Policy',
    subtitleFa: 'ضوابط ثبت سفارش، لغو سفارش، مرجوعی و حقوق خریدار',
    subtitleEn: 'Order rules, cancellations, returns, and buyer protection',
    keywords: ['قوانین', 'شرایط', 'بازگشت', 'مرجوع', 'مرجوعی', 'لغو', 'ضمانت', 'گارانتی', 'ارسال', 'terms', 'return'],
  },
  {
    id: 'help-privacy',
    path: '/privacy',
    titleFa: 'حریم خصوصی و امنیت دوربین در نمایش زنده',
    titleEn: 'Privacy Policy & Camera Security',
    subtitleFa: 'محافظت از اطلاعات سفارش و عدم ذخیره تصاویر دوربین کاربر',
    subtitleEn: 'Data protection and client-side camera privacy',
    keywords: ['حریم خصوصی', 'امنیت', 'دوربین', 'اطلاعات', 'privacy', 'security'],
  },
  {
    id: 'help-blog',
    path: '/blog',
    titleFa: 'مجله دکوراسیون، راهنمای ابعاد و انتخاب محصول',
    titleEn: 'Decor Magazine & Sizing Guides',
    subtitleFa: 'مقالات تخصصی انتخاب فرش، کاغذدیواری، پارکت و نورپردازی',
    subtitleEn: 'Expert guides for rugs, wallpapers, flooring, and lighting',
    keywords: ['مجله', 'مقاله', 'مقالات', 'بلاگ', 'راهنمای خرید', 'دکوراسیون', 'ابعاد', 'blog', 'guide'],
  },
  {
    id: 'help-cart',
    path: '/cart',
    titleFa: 'سبد خرید و تکمیل سفارش',
    titleEn: 'Shopping Cart & Checkout',
    subtitleFa: 'مشاهده اقلام سبد خرید، کد تخفیف و وضعیت سفارش‌ها',
    subtitleEn: 'Review cart items, discount coupons, and orders',
    keywords: ['سبد خرید', 'سفارش', 'پرداخت', 'فاکتور', 'کد تخفیف', 'cart', 'checkout', 'order'],
  },
];

export const TRENDING_SEARCH_SUGGESTIONS: { fa: string; en: string }[] = [
  { fa: 'فرش ابریشم', en: 'Silk rug' },
  { fa: 'کاغذ دیواری', en: 'Wallpaper' },
  { fa: 'پارکت چوب', en: 'Wood parquet' },
  { fa: 'تابلوفرش', en: 'Wall art' },
  { fa: 'شرایط بازگشت', en: 'Return policy' },
  { fa: 'نمایش زنده AR', en: 'Live AR guide' },
];

const RECENT_SEARCH_KEY = 'npv_recent_searches_v1';
const MAX_RECENT_SEARCHES = 6;

export function normalizeSearchText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/\u200c/g, ' ')
    .replace(/[يی]/g, 'ی')
    .replace(/[كک]/g, 'ک')
    .replace(/[ةۀ]/g, 'ه')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[^\p{L}\p{N}\s.-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractBigrams(text: string): Set<string> {
  const compact = normalizeSearchText(text).replace(/\s+/g, '');
  const bigrams = new Set<string>();
  for (let i = 0; i < compact.length - 1; i++) {
    bigrams.add(compact.slice(i, i + 2));
  }
  return bigrams;
}

function scoreProductQueryMatch(product: ProductItem, normalizedQuery: string, queryTokens: string[], queryBigrams: Set<string>): {
  exactScore: number;
  fuzzyScore: number;
} {
  const titleFa = normalizeSearchText(product.titleFa || '');
  const titleEn = normalizeSearchText(product.titleEn || '');
  const tags = (product.tags || []).map((t) => normalizeSearchText(t)).filter(Boolean);
  const material = normalizeSearchText(product.material || '');
  const color = normalizeSearchText(product.color || '');
  const seller = normalizeSearchText(product.sellerName || '');
  const category = normalizeSearchText(product.categorySlug || product.category || '');
  const desc = normalizeSearchText(product.descriptionFa || product.descriptionEn || '');

  const combined = [titleFa, titleEn, ...tags, material, color, seller, category, desc].filter(Boolean).join(' ');
  const compactQuery = normalizedQuery.replace(/\s+/g, '');
  const compactTitle = `${titleFa} ${titleEn}`.replace(/\s+/g, '');

  let exactScore = 0;
  if (titleFa === normalizedQuery || titleEn === normalizedQuery) exactScore += 120;
  else if (titleFa.includes(normalizedQuery) || titleEn.includes(normalizedQuery)) exactScore += 80;
  else if (compactQuery.length >= 2 && compactTitle.includes(compactQuery)) exactScore += 70;

  if (tags.some((t) => t.includes(normalizedQuery))) exactScore += 45;
  if (material.includes(normalizedQuery) || color.includes(normalizedQuery)) exactScore += 35;
  if (seller.includes(normalizedQuery) || category.includes(normalizedQuery)) exactScore += 28;
  if (desc.includes(normalizedQuery)) exactScore += 16;

  if (exactScore === 0 && queryTokens.length > 1) {
    const tokenHits = queryTokens.filter((tok) => combined.includes(tok)).length;
    if (tokenHits === queryTokens.length) exactScore += 42;
    else if (tokenHits > 0) exactScore += tokenHits * 15;
  }

  let fuzzyScore = exactScore;
  if (fuzzyScore === 0 && queryTokens.length > 0) {
    for (const tok of queryTokens) {
      if (tok.length >= 2 && combined.includes(tok)) fuzzyScore += 18;
    }
  }

  if (queryBigrams.size > 0 && combined) {
    const prodBigrams = extractBigrams(titleFa + ' ' + titleEn + ' ' + material + ' ' + category + ' ' + tags.join(' '));
    let overlap = 0;
    queryBigrams.forEach((bg) => {
      if (prodBigrams.has(bg)) overlap += 1;
    });
    fuzzyScore += (overlap / Math.max(1, queryBigrams.size)) * 25;
  }

  // Slight natural ranking boost for in-stock + popular items
  if (getEffectiveStockStatus(product) === 'in_stock') {
    if (exactScore > 0) exactScore += 6;
    fuzzyScore += 4;
  }
  fuzzyScore += Math.min(8, Number(product.salesCount || 0) * 0.5 + Number(product.avgRating || 0) * 0.6);

  return { exactScore, fuzzyScore };
}

export interface StorefrontSearchResult {
  matchingCategories: CategoryDefinition[];
  matchingStores: UserProfile[];
  matchingHelpAndArticles: SearchHelpOrArticleHit[];
  matchingProducts: ProductItem[];
  closestFallbackProducts: ProductItem[];
  isFallbackMode: boolean;
}

export function searchStorefrontCatalog(params: {
  query: string;
  products: ProductItem[];
  categories: CategoryDefinition[];
  sellers: UserProfile[];
  articles: MagazineArticle[];
  suspendedSellerIdsSet?: Set<string>;
  maxProducts?: number;
}): StorefrontSearchResult {
  const {
    query,
    products,
    categories,
    sellers,
    articles,
    suspendedSellerIdsSet,
    maxProducts = 6,
  } = params;

  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) {
    return {
      matchingCategories: [],
      matchingStores: [],
      matchingHelpAndArticles: [],
      matchingProducts: [],
      closestFallbackProducts: [],
      isFallbackMode: false,
    };
  }

  const queryTokens = normalizedQuery.split(' ').filter((t) => t.length >= 2);
  const queryBigrams = extractBigrams(normalizedQuery);

  const matchingCategories = categories
    .filter((cat) =>
      [cat.nameFa, cat.nameEn, cat.slug, cat.descriptionFa]
        .filter(Boolean)
        .some((v) => normalizeSearchText(String(v)).includes(normalizedQuery))
    )
    .slice(0, 4);

  const matchingStores = sellers
    .filter(
      (p) =>
        p.role === 'seller' &&
        !p.isSuspended &&
        [p.displayName, p.displayNameEn, p.companySlogan]
          .filter(Boolean)
          .some((v) => normalizeSearchText(String(v)).includes(normalizedQuery))
    )
    .slice(0, 4);

  const helpHits: SearchHelpOrArticleHit[] = SITE_HELP_PAGES.filter((page) => {
    const fields = [page.titleFa, page.titleEn, page.subtitleFa, page.subtitleEn, ...page.keywords];
    const combined = normalizeSearchText(fields.join(' '));
    if (combined.includes(normalizedQuery)) return true;
    return queryTokens.length >= 2 && queryTokens.every((tok) => combined.includes(tok));
  }).map((page) => ({
    kind: 'help',
    id: page.id,
    path: page.path,
    titleFa: page.titleFa,
    titleEn: page.titleEn,
    subtitleFa: page.subtitleFa,
    subtitleEn: page.subtitleEn,
  }));

  const articleHits: SearchHelpOrArticleHit[] = articles
    .filter((art) => {
      const fields = [art.titleFa, art.titleEn, art.categoryFa, art.summaryFa, ...(art.targetKeywords || [])].filter(Boolean);
      const combined = normalizeSearchText(fields.join(' '));
      if (combined.includes(normalizedQuery)) return true;
      return queryTokens.length >= 2 && queryTokens.every((tok) => combined.includes(tok));
    })
    .map((art) => ({
      kind: 'article',
      id: art.id,
      path: `/blog/${encodeURIComponent(art.slug)}`,
      titleFa: art.titleFa,
      titleEn: art.titleEn || art.titleFa,
      subtitleFa: art.categoryFa || 'مجله دکوراسیون',
      subtitleEn: art.categoryEn || 'Decor Magazine',
    }));

  const matchingHelpAndArticles = [...helpHits, ...articleHits].slice(0, 4);

  const visibleProducts = products.filter((p) =>
    isProductPubliclyVisible(p, suspendedSellerIdsSet)
  );

  const scored = visibleProducts.map((product) => ({
    product,
    ...scoreProductQueryMatch(product, normalizedQuery, queryTokens, queryBigrams),
  }));

  const matchingProducts = scored
    .filter((item) => item.exactScore > 0)
    .sort((a, b) => b.exactScore - a.exactScore || b.product.createdAt - a.product.createdAt)
    .slice(0, maxProducts)
    .map((item) => item.product);

  // Never-empty guarantee: whenever exact product matches are empty, surface closest/popular products
  const closestFallbackProducts =
    matchingProducts.length === 0 && visibleProducts.length > 0
      ? [...scored]
          .sort(
            (a, b) =>
              b.fuzzyScore - a.fuzzyScore ||
              Number(b.product.salesCount || 0) - Number(a.product.salesCount || 0) ||
              b.product.createdAt - a.product.createdAt
          )
          .slice(0, maxProducts)
          .map((item) => item.product)
      : [];

  const hasAnyExact =
    matchingCategories.length > 0 ||
    matchingStores.length > 0 ||
    matchingHelpAndArticles.length > 0 ||
    matchingProducts.length > 0;

  return {
    matchingCategories,
    matchingStores,
    matchingHelpAndArticles,
    matchingProducts,
    closestFallbackProducts,
    isFallbackMode: !hasAnyExact && closestFallbackProducts.length > 0,
  };
}

export function sanitizeRecentSearchTerm(raw: string): string {
  if (typeof raw !== 'string') return '';
  if (hasDisruptivePattern(raw)) return '';
  const cleaned = sanitizeTypedInput(raw, 60, { multiline: false }).trim();
  return cleaned.length >= 2 ? cleaned : '';
}

export function loadRecentSearches(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCH_KEY);
    if (!raw || raw.length > 4096) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed) {
      const clean = sanitizeRecentSearchTerm(String(item || ''));
      if (!clean) continue;
      const key = normalizeSearchText(clean);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(clean);
      if (out.length >= MAX_RECENT_SEARCHES) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function recordRecentSearch(term: string, existing?: string[]): string[] {
  const clean = sanitizeRecentSearchTerm(term);
  const current = existing ? [...existing] : loadRecentSearches();
  if (!clean) return current;

  const cleanKey = normalizeSearchText(clean);
  const next = [
    clean,
    ...current.filter((item) => normalizeSearchText(item) !== cleanKey),
  ].slice(0, MAX_RECENT_SEARCHES);

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  }
  return next;
}

export function removeRecentSearch(term: string, existing?: string[]): string[] {
  const targetKey = normalizeSearchText(term);
  const current = existing ? [...existing] : loadRecentSearches();
  const next = current.filter((item) => normalizeSearchText(item) !== targetKey);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      if (next.length === 0) window.localStorage.removeItem(RECENT_SEARCH_KEY);
      else window.localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  }
  return next;
}

export function clearRecentSearches(): string[] {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(RECENT_SEARCH_KEY);
    } catch {
      // Ignore
    }
  }
  return [];
}
