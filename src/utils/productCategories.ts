import {
  BaseProductType,
  CategoryDefinition,
  CategoryFilterKey,
  ProductItem,
  UserProfile,
} from '../types/database';

export const CORE_BASE_TYPES: BaseProductType[] = [
  'rug',
  'table-rug',
  'floor-covering',
  'wall-covering',
];

export const BASE_TYPE_LABELS: {
  id: BaseProductType;
  fa: string;
  en: string;
  engineFa: string;
  engineEn: string;
}[] = [
  {
    id: 'rug',
    fa: 'کف‌پوش تکرارنشدنی (فرش و گلیم)',
    en: 'Non-Repeating Floor (Rugs & Carpets)',
    engineFa: 'یک تخته مستقل روی زمین با ابعاد دقیق سانتی‌متری (قابل استفاده در دکور آماده)',
    engineEn: 'Single-piece floor scale placement (supports Premade Decor)',
  },
  {
    id: 'table-rug',
    fa: 'دیوارپوش تکرارنشدنی (تابلوفرش و آثار دیواری)',
    en: 'Non-Repeating Wall (Tapestry & Framed Art)',
    engineFa: 'یک اثر مستقل و یکپارچه روی دیوار بدون کاشی‌کاری تکرارشونده',
    engineEn: 'Single-piece vertical wall placement with frame options',
  },
  {
    id: 'floor-covering',
    fa: 'کف‌پوش تکرارپذیر (پارکت، سنگ و سرامیک)',
    en: 'Repeating Floor (Parquet, Stone & Tile)',
    engineFa: 'الگوی تایل تکرارشونده روی کف با بندکشی و چیدمان‌های هندسی',
    engineEn: 'Tiled floor surface repeat engine with grout & pattern modes',
  },
  {
    id: 'wall-covering',
    fa: 'دیوارپوش تکرارپذیر (کاغذدیواری و سنگ نما)',
    en: 'Repeating Wall (Wallpaper & Cladding)',
    engineFa: 'الگوی رولی یا تایلی تکرارشونده روی دیوار با مقیاس‌دهی خودکار',
    engineEn: 'Seamless or tiled vertical wall repeat engine',
  },
];

export const ALL_CATEGORY_FILTERS: { key: CategoryFilterKey; fa: string; en: string }[] = [
  { key: 'color', fa: 'فیلتر رنگ', en: 'Color' },
  { key: 'material', fa: 'فیلتر جنس / متریال', en: 'Material' },
  { key: 'weave', fa: 'فیلتر نوع بافت (دستباف/ماشینی)', en: 'Weave Type' },
  { key: 'size', fa: 'فیلتر ابعاد (طول و عرض)', en: 'Dimensions' },
  { key: 'price', fa: 'مرتب‌سازی قیمت', en: 'Price Sort' },
  { key: 'collection', fa: 'فیلتر کالکشن غرفه', en: 'Store Collections' },
  { key: 'hashtags', fa: 'فیلتر هشتگ‌های تخصصی دسته', en: 'Category Hashtags' },
];

export const DEFAULT_CATEGORY_FILTERS: CategoryFilterKey[] = [
  'color',
  'material',
  'weave',
  'size',
  'price',
  'collection',
  'hashtags',
];

export const PRODUCT_CATEGORIES: { id: BaseProductType; fa: string; en: string }[] = [
  { id: 'rug', fa: 'فرش و قالیچه', en: 'Rugs' },
  { id: 'table-rug', fa: 'تابلوفرش و دیوارکوب', en: 'Table rugs' },
  { id: 'floor-covering', fa: 'کف‌پوش', en: 'Floor coverings' },
  { id: 'wall-covering', fa: 'دیوارپوش', en: 'Wall coverings' },
];

export const DEFAULT_CATEGORIES: CategoryDefinition[] = [
  {
    id: 'rug',
    slug: 'rug',
    nameFa: 'فرش و کفپوش غیرتکرارپذیر',
    nameEn: 'Rugs & Non-Repeating Floors',
    descriptionFa: 'فرش‌های دستباف، ماشینی، گلیم و گبه‌های اصیل برای شبیه‌سازی در ابعاد واقعی و دکور آماده.',
    descriptionEn: 'Hand-knotted, woven rugs, kilims and gabbehs visualized at true floor scale.',
    baseType: 'rug',
    filtersConfig: ['color', 'material', 'weave', 'size', 'price', 'collection', 'hashtags'],
    hashtags: [
      { fa: 'فرش_دستباف', en: 'HandKnotted' },
      { fa: 'فرش_ابریشم', en: 'SilkRug' },
      { fa: 'کلاسیک', en: 'Classic' },
      { fa: 'مدرن', en: 'Modern' },
      { fa: 'وینتیج', en: 'Vintage' },
      { fa: 'مینیمال', en: 'Minimalist' },
      { fa: 'تراکم_بالا', en: 'HighDensity' },
      { fa: 'پذیرایی_لوکس', en: 'LuxuryLiving' },
    ],
    materialsConfig: [
      { value: 'silk', labelFa: 'ابریشم خالص', labelEn: 'Pure Silk' },
      { value: 'carpet', labelFa: 'الیاف پشم و کرک', labelEn: 'Wool & Pile' },
      { value: 'bamboo-silk', labelFa: 'ابریشم بامبو', labelEn: 'Bamboo Silk' },
      { value: 'acrylic', labelFa: 'اکریلیک هیت‌ست', labelEn: 'Heat-set Acrylic' },
    ],
    sortOrder: 1,
    isActive: true,
    unitLabelFa: 'تخته',
    unitLabelEn: 'Piece',
    maxOrderQty: null,
    createdAt: 1700000000000,
  },
  {
    id: 'table-rug',
    slug: 'table-rug',
    nameFa: 'تابلوفرش و دیوارکوب (غیرتکرارپذیر)',
    nameEn: 'Wall Rugs & Framed Tapestries',
    descriptionFa: 'تابلوفرش‌های نفیس ابریشمی، مینیاتور و آثار دیواری یکپارچه بدون تکرار.',
    descriptionEn: 'Pictorial woven tapestries and framed wall art positioned at true wall scale.',
    baseType: 'table-rug',
    filtersConfig: ['color', 'material', 'weave', 'size', 'price', 'collection', 'hashtags'],
    hashtags: [
      { fa: 'تابلوفرش', en: 'PictorialRug' },
      { fa: 'ابریشم_تبریز', en: 'TabrizSilk' },
      { fa: 'مینیاتور', en: 'Miniature' },
      { fa: 'قاب_سلطنتی', en: 'RoyalFrame' },
      { fa: 'طرح_منظره', en: 'Landscape' },
      { fa: 'چهره‌بافی', en: 'Portrait' },
    ],
    materialsConfig: [
      { value: 'silk', labelFa: 'ابریشم خالص تبریز', labelEn: 'Pure Tabriz Silk' },
      { value: 'carpet', labelFa: 'کرک و ابریشم', labelEn: 'Wool & Silk Blend' },
      { value: 'canvas', labelFa: 'بوم و مخمل', labelEn: 'Velvet Canvas' },
    ],
    sortOrder: 2,
    isActive: true,
    unitLabelFa: 'تخته',
    unitLabelEn: 'Piece',
    maxOrderQty: 1,
    createdAt: 1700000000000,
  },
  {
    id: 'floor-covering',
    slug: 'floor-covering',
    nameFa: 'کف‌پوش تکرارپذیر (پارکت و سرامیک)',
    nameEn: 'Repeating Floor Coverings',
    descriptionFa: 'پارکت چوب، لمینت، سرامیک اسلب و سنگ‌های ساختمانی با چیدمان هندسی تکرارشونده.',
    descriptionEn: 'Architectural parquet, hardwood planks, and porcelain/marble tiles with repeat layouts.',
    baseType: 'floor-covering',
    filtersConfig: ['color', 'material', 'size', 'price', 'collection', 'hashtags'],
    hashtags: [
      { fa: 'کفپوش_لوکس', en: 'LuxuryFloor' },
      { fa: 'اسلب_بزرگ', en: 'LargeSlab' },
      { fa: 'ضدآب', en: 'Waterproof' },
      { fa: 'ضدخش', en: 'ScratchResistant' },
      { fa: 'براق_سوپرپولیش', en: 'SuperPolished' },
      { fa: 'مات_سنگ', en: 'MatteStone' },
    ],
    materialsConfig: [
      { value: 'wood', labelFa: 'پارکت چوب طبیعی و لمینت', labelEn: 'Natural Wood Parquet' },
      { value: 'stone', labelFa: 'سنگ مرمر و گرانیت اسلب', labelEn: 'Marble & Granite Slab' },
      { value: 'ceramic', labelFa: 'سرامیک پرسلان و تایل', labelEn: 'Porcelain Ceramic Tile' },
      { value: 'pvc', labelFa: 'کفپوش PVC و میکروسمنت', labelEn: 'PVC & Microcement' },
    ],
    sortOrder: 3,
    isActive: true,
    unitLabelFa: 'متر مربع',
    unitLabelEn: 'Sq.m',
    maxOrderQty: null,
    createdAt: 1700000000000,
  },
  {
    id: 'wall-covering',
    slug: 'wall-covering',
    nameFa: 'دیوارپوش تکرارپذیر (کاغذدیواری و آجرنما)',
    nameEn: 'Repeating Wall Coverings',
    descriptionFa: 'کاغذ دیواری‌های طرح‌دار، پنل سه‌بعدی، سنگ دیواری و دیوارکوب‌های رولی یا تایلی.',
    descriptionEn: 'Seamless wallpapers, fluted wall panels, and decorative stone/brick claddings.',
    baseType: 'wall-covering',
    filtersConfig: ['color', 'material', 'size', 'price', 'collection', 'hashtags'],
    hashtags: [
      { fa: 'دیوارپوش_مدرن', en: 'ModernWall' },
      { fa: 'قابل_شستشو', en: 'Washable' },
      { fa: 'پوستر_سه‌بعدی', en: '3DMural' },
      { fa: 'دیوار_تلویزیون', en: 'TVWall' },
      { fa: 'سنگ_نما', en: 'CladdingStone' },
      { fa: 'بدون_درز', en: 'Seamless' },
    ],
    materialsConfig: [
      { value: 'paper', labelFa: 'کاغذ دیواری و سلولوزی', labelEn: 'Luxury Wallpaper' },
      { value: 'stone', labelFa: 'سنگ دیواری و آجر دکوراتیو', labelEn: 'Decorative Stone & Brick' },
      { value: 'wood', labelFa: 'ترمووال و پنل چوبی', labelEn: 'Thermowood & Wood Panel' },
      { value: 'concrete', labelFa: 'پنل سه‌بعدی و بتن اکسپوز', labelEn: '3D Panel & Exposed Concrete' },
    ],
    sortOrder: 4,
    isActive: true,
    unitLabelFa: 'رول',
    unitLabelEn: 'Roll',
    maxOrderQty: null,
    createdAt: 1700000000000,
  },
];

export function normalizeLegacyBaseType(cat?: string | null): BaseProductType {
  const c = (cat || 'rug').toLowerCase().trim();
  if (c === 'table-rug' || c === 'tablo' || c === 'tablo-rug' || c === 'table_rug' || c === 'carpet-tablo' || c === 'wall-art') {
    return 'table-rug';
  }
  if (c === 'floor-covering' || c === 'flooring' || c === 'floor') {
    return 'floor-covering';
  }
  if (c === 'wall-covering' || c === 'wallpaper' || c === 'wall') {
    return 'wall-covering';
  }
  return 'rug';
}

interface CategoryLookupMaps {
  byKey: Map<string, CategoryDefinition>;
  byBaseType: Map<BaseProductType, CategoryDefinition>;
  first: CategoryDefinition | undefined;
}

const categoryLookupCache = new WeakMap<CategoryDefinition[], CategoryLookupMaps>();

function getCategoryLookup(list: CategoryDefinition[]): CategoryLookupMaps {
  const cached = categoryLookupCache.get(list);
  if (cached) return cached;
  const byKey = new Map<string, CategoryDefinition>();
  const byBaseType = new Map<BaseProductType, CategoryDefinition>();
  for (const cat of list) {
    const slugKey = cat.slug.toLowerCase();
    const idKey = cat.id.toLowerCase();
    if (!byKey.has(slugKey)) byKey.set(slugKey, cat);
    if (!byKey.has(idKey)) byKey.set(idKey, cat);
    if (Array.isArray(cat.slugAliases)) {
      for (const alias of cat.slugAliases) {
        const aliasKey = String(alias || '').toLowerCase().trim();
        if (aliasKey && !byKey.has(aliasKey)) {
          byKey.set(aliasKey, cat);
        }
      }
    }
    if (!byBaseType.has(cat.baseType)) byBaseType.set(cat.baseType, cat);
  }
  const built: CategoryLookupMaps = { byKey, byBaseType, first: list[0] };
  categoryLookupCache.set(list, built);
  return built;
}

export function resolveCategoryDef(
  slugOrCat: string | null | undefined,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES
): CategoryDefinition | undefined {
  const list = categories.length > 0 ? categories : DEFAULT_CATEGORIES;
  const lookup = getCategoryLookup(list);
  const raw = (slugOrCat || '').toLowerCase().trim();
  if (!raw) return lookup.byKey.get('rug') || lookup.first;

  const exact = lookup.byKey.get(raw);
  if (exact) return exact;

  const base = normalizeLegacyBaseType(raw);
  return lookup.byKey.get(base) || lookup.byBaseType.get(base);
}

export function resolveBaseType(
  slugOrCat: string | null | undefined,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES
): BaseProductType {
  const raw = (slugOrCat || '').toLowerCase().trim();
  if (!raw) return 'rug';
  const list = categories.length > 0 ? categories : DEFAULT_CATEGORIES;
  const def = getCategoryLookup(list).byKey.get(raw);
  if (def) return def.baseType;
  return normalizeLegacyBaseType(raw);
}

export function getEffectiveProductCategorySlug(
  product: Pick<ProductItem, 'category' | 'categorySlug'>,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES
): string {
  const candidate = (product.categorySlug || product.category || 'rug').toLowerCase().trim();
  const list = categories.length > 0 ? categories : DEFAULT_CATEGORIES;
  const exact = getCategoryLookup(list).byKey.get(candidate);
  if (exact) return exact.slug;
  return normalizeLegacyBaseType(candidate);
}

export function doesProductMatchCategory(
  product: Pick<ProductItem, 'category' | 'categorySlug'>,
  targetSlug: string,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES
): boolean {
  const target = targetSlug.toLowerCase().trim();
  if (!target || target === 'all') return true;
  if (target === 'premade-decor') {
    return resolveBaseType(product.categorySlug || product.category, categories) === 'rug';
  }
  const prodSlug = getEffectiveProductCategorySlug(product, categories).toLowerCase();
  if (prodSlug === target) return true;

  // Allow legacy aliases when matching one of the 4 core slugs
  if (CORE_BASE_TYPES.includes(target as BaseProductType)) {
    const prodExplicitCustomSlug = product.categorySlug?.toLowerCase().trim();
    if (
      prodExplicitCustomSlug &&
      prodExplicitCustomSlug !== target &&
      getCategoryLookup(categories).byKey.has(prodExplicitCustomSlug)
    ) {
      return false;
    }
    return normalizeLegacyBaseType(product.categorySlug || product.category) === target;
  }

  return false;
}

export function allowedProductCategories(
  user: UserProfile | null,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES
): string[] {
  const active = (categories.length > 0 ? categories : DEFAULT_CATEGORIES).filter(c => c.isActive);
  const allSlugs = active.map(c => c.slug);
  if (user?.role === 'seller' && user.allowedCategories != null) {
    const allowedSet = new Set(user.allowedCategories.map(s => s.toLowerCase().trim()));
    return active.filter(c => allowedSet.has(c.slug.toLowerCase())).map(c => c.slug);
  }
  return allSlugs;
}

export interface ProductOrderingRules {
  priceInquiryOnly: boolean;
  showLastPriceOnInquiry: boolean;
  unitLabelFa: string;
  unitLabelEn: string;
  maxOrderQty: number | null;
}

const HANDMADE_KEYWORDS = ['دستباف', 'دست بافت', 'دست‌باف', 'handwoven', 'handmade', 'hand-knotted', 'handknotted'];

export function getBaseTypeDefaultUnit(baseType: BaseProductType): {
  unitFa: string;
  unitEn: string;
  defaultMaxQty: number | null;
} {
  switch (baseType) {
    case 'wall-covering':
      return { unitFa: 'رول', unitEn: 'Roll', defaultMaxQty: null };
    case 'floor-covering':
      return { unitFa: 'متر مربع', unitEn: 'Sq.m', defaultMaxQty: null };
    case 'table-rug':
      return { unitFa: 'تخته', unitEn: 'Piece', defaultMaxQty: 1 };
    case 'rug':
    default:
      return { unitFa: 'تخته', unitEn: 'Piece', defaultMaxQty: null };
  }
}

export function isHandmadeProduct(
  product?: Partial<Pick<ProductItem, 'titleFa' | 'titleEn' | 'tags' | 'material' | 'descriptionFa' | 'descriptionEn'>> | null,
  categoryDef?: Pick<CategoryDefinition, 'slug' | 'nameFa' | 'nameEn'> | null
): boolean {
  const parts = [
    product?.titleFa || '',
    product?.titleEn || '',
    product?.material || '',
    product?.descriptionFa || '',
    product?.descriptionEn || '',
    categoryDef?.slug || '',
    categoryDef?.nameFa || '',
    categoryDef?.nameEn || '',
    ...(Array.isArray(product?.tags) ? product.tags : []),
  ]
    .join(' ')
    .toLowerCase();
  return HANDMADE_KEYWORDS.some((kw) => parts.includes(kw));
}

export function resolveProductOrderingRules(
  product?: Partial<ProductItem> | null,
  categories: CategoryDefinition[] = DEFAULT_CATEGORIES
): ProductOrderingRules {
  const catDef = resolveCategoryDef(product?.categorySlug || product?.category || 'rug', categories);
  const baseType = catDef?.baseType || resolveBaseType(product?.categorySlug || product?.category, categories);
  const baseDefault = getBaseTypeDefaultUnit(baseType);

  const priceInquiryOnly = Boolean(catDef?.priceInquiryOnly);
  const showLastPriceOnInquiry = Boolean(priceInquiryOnly && catDef?.showLastPriceOnInquiry);

  const unitLabelFa =
    (product?.unitLabelFa && product.unitLabelFa.trim()) ||
    (catDef?.unitLabelFa && catDef.unitLabelFa.trim()) ||
    baseDefault.unitFa;
  const unitLabelEn =
    (product?.unitLabelEn && product.unitLabelEn.trim()) ||
    (catDef?.unitLabelEn && catDef.unitLabelEn.trim()) ||
    baseDefault.unitEn;

  let maxOrderQty: number | null = null;
  if (product?.maxOrderQty != null && Number.isFinite(Number(product.maxOrderQty)) && Number(product.maxOrderQty) >= 1) {
    maxOrderQty = Math.floor(Number(product.maxOrderQty));
  } else if (catDef?.maxOrderQty != null && Number.isFinite(Number(catDef.maxOrderQty)) && Number(catDef.maxOrderQty) >= 1) {
    maxOrderQty = Math.floor(Number(catDef.maxOrderQty));
  } else if (baseDefault.defaultMaxQty != null) {
    maxOrderQty = baseDefault.defaultMaxQty;
  } else if (baseType === 'rug' && isHandmadeProduct(product, catDef)) {
    maxOrderQty = 1;
  }

  return {
    priceInquiryOnly,
    showLastPriceOnInquiry,
    unitLabelFa,
    unitLabelEn,
    maxOrderQty,
  };
}

