import { CategoryDefinition, ProductType } from '../types/database';
import { resolveBaseType, resolveCategoryDef } from './productCategories';

export interface MaterialOption {
  value: string;
  labelFa: string;
  labelEn: string;
}

export interface HashtagOption {
  en: string;
  fa: string;
}

/**
 * Returns compatible material options based on the selected product category.
 * Uses dynamic admin-configured category materials when defined, falling back to base engine defaults.
 */
export function getMaterialsForCategory(
  category: ProductType,
  categories?: CategoryDefinition[]
): MaterialOption[] {
  const def = categories ? resolveCategoryDef(category, categories) : undefined;
  if (def && Array.isArray(def.materialsConfig) && def.materialsConfig.length > 0) {
    return def.materialsConfig;
  }

  const base = resolveBaseType(category, categories);
  switch (base) {
    case 'rug':
      return [
        { value: 'carpet', labelFa: 'تاروپود فرش / الیاف', labelEn: 'Carpet / Weave' },
        { value: 'silk', labelFa: 'ابریشم خالص دوشس', labelEn: 'Pure Duchess Silk' },
      ];
    case 'table-rug':
      return [
        { value: 'carpet', labelFa: 'تاروپود فرش / الیاف', labelEn: 'Carpet / Weave' },
        { value: 'silk', labelFa: 'ابریشم خالص دوشس', labelEn: 'Pure Duchess Silk' },
      ];
    case 'floor-covering':
      return [
        { value: 'stone', labelFa: 'سنگ معدنی طبیعی', labelEn: 'Natural Slate Stone' },
        { value: 'wood', labelFa: 'چوب راش یا بلوط', labelEn: 'Oak Wood' },
      ];
    case 'wall-covering':
      return [
        { value: 'paper', labelFa: 'الیاف سلولوزی کاغذ دیواری', labelEn: 'Wallpaper Cellulose' },
        { value: 'stone', labelFa: 'آجرنما یا سنگ آنتیک', labelEn: 'Wall Cladding / Brick' },
      ];
    default:
      return [{ value: 'carpet', labelFa: 'الیاف عمومی', labelEn: 'General Fibers' }];
  }
}

/**
 * Generates predefined hashtags tailored to the active category (dynamic admin hashtags first)
 * and material selection.
 */
export function getPredefinedTags(
  category: ProductType,
  material: string,
  categories?: CategoryDefinition[]
): HashtagOption[] {
  const def = categories ? resolveCategoryDef(category, categories) : undefined;
  if (def && Array.isArray(def.hashtags) && def.hashtags.length > 0) {
    const seenCustom = new Set<string>();
    return def.hashtags.filter(tag => {
      const key = `${tag.en}|${tag.fa}`;
      if (seenCustom.has(key) || (!tag.en && !tag.fa)) return false;
      seenCustom.add(key);
      return true;
    });
  }

  const base = resolveBaseType(category, categories);
  const commonTags: HashtagOption[] = [
    { en: 'modern', fa: 'مدرن' },
    { en: 'classic', fa: 'کلاسیک' },
    { en: 'traditional', fa: 'سنتی' },
    { en: 'minimal', fa: 'مینیمال' },
    { en: 'luxury', fa: 'لوکس' },
    { en: 'premium', fa: 'نفیس' },
    { en: 'design', fa: 'طراحی_داخلی' },
    { en: 'handcrafted', fa: 'هنر_دست' },
  ];

  let specificTags: HashtagOption[] = [];

  if (base === 'rug') {
    specificTags = [
      { en: 'handwoven', fa: 'دست‌بافت' },
      { en: 'persian_carpet', fa: 'فرش_ایرانی' },
      { en: 'rug_flooring', fa: 'فرش_کفپوش' },
      { en: 'tabriz_rug', fa: 'فرش_تبریز' },
      { en: 'kashan_rug', fa: 'فرش_کاشان' },
      { en: 'antique_look', fa: 'طرح_عتیقه' },
      { en: 'oriental_decor', fa: 'دکور_شرقی' },
      { en: 'export_quality', fa: 'فرش_صادراتی' },
    ];
    if (material === 'silk') {
      specificTags.push(
        { en: 'pure_silk', fa: 'ابریشم_خالص' },
        { en: 'silk_rug', fa: 'فرش_ابریشم' },
        { en: 'high_knot_density', fa: 'رج‌شمار_بالا' },
        { en: 'qom_silk', fa: 'ابریشم_قم' },
        { en: 'duchess_luxury', fa: 'مجلل_دوشس' }
      );
    } else {
      specificTags.push(
        { en: 'wool_rug', fa: 'فرش_پشمی' },
        { en: 'tribal_pattern', fa: 'نقش_عشایری' },
        { en: 'authentic_weaving', fa: 'بافت_اصیل' }
      );
    }
  } else if (base === 'table-rug') {
    specificTags = [
      { en: 'pictorial_carpet', fa: 'تابلوفرش' },
      { en: 'wall_art', fa: 'فرش_دیواری' },
      { en: 'royal_frame', fa: 'قاب_سلطنتی' },
      { en: 'miniature_art', fa: 'طرح_مینیاتور' },
      { en: 'persian_miniature', fa: 'نگارگری_ایرانی' },
      { en: 'masterpiece', fa: 'شاهکار_دیواری' },
      { en: 'scenery_tapestry', fa: 'طرح_منظره' },
    ];
    if (material === 'silk') {
      specificTags.push(
        { en: 'silk_tapestry', fa: 'تابلوفرش_ابریشم' },
        { en: 'shimmering_threads', fa: 'تاروپود_براق' },
        { en: 'museum_quality', fa: 'کیفیت_موزه‌ای' }
      );
    } else {
      specificTags.push(
        { en: 'wool_tapestry', fa: 'تابلوفرش_پشمی' },
        { en: 'traditional_frame', fa: 'قاب_سنتی' }
      );
    }
  } else if (base === 'floor-covering') {
    specificTags = [
      { en: 'flooring_repeatable', fa: 'کفپوش_تکرارشدنی' },
      { en: 'durable_floor', fa: 'کفپوش_مقاوم' },
      { en: 'interior_flooring', fa: 'کف‌سازی' },
      { en: 'waterproof_floor', fa: 'کفپوش_ضدآب' },
      { en: 'seamless_floor', fa: 'کفپوش_یکپارچه' },
    ];
    if (material === 'stone') {
      specificTags.push(
        { en: 'natural_stone', fa: 'سنگ_طبیعی' },
        { en: 'marble_luxury', fa: 'سنگ_اسلب' },
        { en: 'slate_covering', fa: 'پوشش_سنگی' },
        { en: 'ceramic_tiles', fa: 'سرامیک_لوکس' }
      );
    } else if (material === 'wood') {
      specificTags.push(
        { en: 'hardwood_parquet', fa: 'پارکت_چوب' },
        { en: 'oak_wood_floor', fa: 'چوب_بلوط_راش' },
        { en: 'warm_wood_decor', fa: 'دکوراسیون_گرما‌بخش' },
        { en: 'engineered_wood', fa: 'مهندسی_چوب' }
      );
    }
  } else if (base === 'wall-covering') {
    specificTags = [
      { en: 'wall_covering', fa: 'دیوارپوش' },
      { en: 'wall_cladding', fa: 'پوشش_دیوار' },
      { en: 'washable_wall', fa: 'قابل_شستشو' },
      { en: 'accent_wall', fa: 'دیوار_شاخص' },
      { en: 'easy_install', fa: 'نصب_سریع_آسان' },
    ];
    if (material === 'paper') {
      specificTags.push(
        { en: 'wallpaper', fa: 'کاغذدیواری' },
        { en: 'cellulose_fibers', fa: 'سلولوزی_کاغذدیواری' },
        { en: 'damask_pattern', fa: 'طرح_داماسک' },
        { en: 'embossed_texture', fa: 'بافت_برجسته' }
      );
    } else if (material === 'stone') {
      specificTags.push(
        { en: 'brick_cladding', fa: 'آجرنما_هلندی' },
        { en: '3d_wall_stone', fa: 'سنگ_آنتیک_دیوار' },
        { en: 'stone_facade', fa: 'دیوارپوش_سنگی_آجر' },
        { en: 'exposed_brick', fa: 'آجر_طبیعی' }
      );
    }
  }

  const combined = [...commonTags, ...specificTags];
  const seen = new Set<string>();
  return combined.filter(item => {
    if (seen.has(item.en)) return false;
    seen.add(item.en);
    return true;
  });
}
