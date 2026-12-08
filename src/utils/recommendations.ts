import { CategoryDefinition, ProductItem, StoreCollection } from '../types/database';
import { resolveEffectiveDiscount } from './discount';
import {
  getEffectiveProductCategorySlug,
  resolveBaseType,
  resolveCategoryDef,
} from './productCategories';

export type RecommendationRelationKind = 'cross-sell' | 'upsell';

export interface SmartRelatedProductItem {
  product: ProductItem;
  categorySlug: string;
  categoryLabelFa: string;
  categoryLabelEn: string;
  relationKind: RecommendationRelationKind;
  reasonFa: string;
  reasonEn: string;
  score: number;
}

const COMPLEMENTARY_BASE_MAP: Record<string, string[]> = {
  rug: ['table-rug', 'wall-covering', 'floor-covering'],
  'table-rug': ['rug', 'wall-covering', 'floor-covering'],
  'floor-covering': ['rug', 'wall-covering', 'table-rug'],
  'wall-covering': ['rug', 'floor-covering', 'table-rug'],
};

function tokenizeText(...parts: Array<string | undefined | null>): Set<string> {
  const tokens = new Set<string>();
  for (const part of parts) {
    if (!part) continue;
    for (const raw of String(part).toLocaleLowerCase().split(/[\s,،؛\-_/|]+/)) {
      const clean = raw.trim();
      if (clean.length >= 2) tokens.add(clean);
    }
  }
  return tokens;
}

function countSharedTokens(a: Set<string>, b: Set<string>): number {
  let shared = 0;
  for (const token of a) {
    if (b.has(token)) shared++;
  }
  return shared;
}

/**
 * Selects a focused, high-intent set of complementary (cross-sell) and collection/upgrade
 * (upsell) items without repeating nearly identical alternatives that trigger decision paralysis.
 */
export function buildSmartRelatedProducts(
  currentProduct: ProductItem | null | undefined,
  visibleProducts: ProductItem[],
  categories: CategoryDefinition[],
  storeCollections: StoreCollection[],
  limit = 4
): SmartRelatedProductItem[] {
  if (!currentProduct) return [];
  const cap = Math.max(1, Math.min(limit, 5));

  const currentSlug = getEffectiveProductCategorySlug(currentProduct, categories);
  const currentBase = resolveBaseType(currentProduct.category || currentSlug, categories);
  const complementaryBases = COMPLEMENTARY_BASE_MAP[currentBase] || ['wall-covering', 'floor-covering', 'rug'];
  const currentPrice = currentProduct.price != null ? Number(currentProduct.price) : null;
  const currentStyleTokens = tokenizeText(
    currentProduct.color,
    currentProduct.material,
    ...(currentProduct.tags || [])
  );

  const candidates = visibleProducts.filter((candidate) => {
    if (!candidate || candidate.id === currentProduct.id || !candidate.imageUrl) return false;
    return true;
  });

  const scored: SmartRelatedProductItem[] = candidates.map((candidate) => {
    const candidateSlug = getEffectiveProductCategorySlug(candidate, categories);
    const candidateDef = resolveCategoryDef(candidateSlug, categories);
    const candidateBase = resolveBaseType(candidate.category || candidateSlug, categories);
    const categoryLabelFa = candidateDef?.nameFa || candidateSlug;
    const categoryLabelEn = candidateDef?.nameEn || candidateSlug;

    const isDifferentCategory = candidateSlug !== currentSlug;
    const complementaryRank = complementaryBases.indexOf(candidateBase);
    const isComplementary = isDifferentCategory && complementaryRank !== -1;

    const sameSeller =
      (Boolean(currentProduct.sellerId) && candidate.sellerId === currentProduct.sellerId) ||
      (Boolean(currentProduct.sellerName) &&
        candidate.sellerName?.trim().toLocaleLowerCase() ===
          currentProduct.sellerName.trim().toLocaleLowerCase());

    const sameCollection =
      Boolean(currentProduct.collectionId) &&
      candidate.collectionId === currentProduct.collectionId;

    const candidateTokens = tokenizeText(
      candidate.color,
      candidate.material,
      ...(candidate.tags || [])
    );
    const sharedStyleCount = countSharedTokens(currentStyleTokens, candidateTokens);

    const candidatePrice = candidate.price != null ? Number(candidate.price) : null;
    const isUpgradeTier =
      currentPrice != null &&
      currentPrice > 0 &&
      candidatePrice != null &&
      candidatePrice > currentPrice * 1.05 &&
      candidatePrice <= currentPrice * 2.2;

    const discountInfo = resolveEffectiveDiscount(candidate, storeCollections);

    let score = 0;
    if (isComplementary) {
      score += 55 - complementaryRank * 8;
    } else if (isDifferentCategory) {
      score += 36;
    } else {
      // Same category only serves well when it is a distinct collection/tier upgrade
      score += sameCollection || isUpgradeTier ? 22 : 4;
    }

    if (sameCollection) score += 26;
    if (sameSeller) score += 16;
    score += Math.min(sharedStyleCount, 4) * 7;
    if (isUpgradeTier) score += 12;
    if (discountInfo.hasDiscount) score += 6;

    // Slight deterministic recency preference
    if (candidate.createdAt) {
      score += Math.min(4, Math.floor((candidate.createdAt / 1e12) % 4));
    }

    const relationKind: RecommendationRelationKind =
      isComplementary || isDifferentCategory ? 'cross-sell' : 'upsell';

    let reasonFa = isComplementary
      ? `تکمیل‌کننده چیدمان در دسته ${categoryLabelFa}`
      : isDifferentCategory
        ? `هماهنگ با سبک فضای شما (${categoryLabelFa})`
        : sameCollection
          ? 'هم‌خانواده در همین کالکشن'
          : 'نسخه ارتقایافته و پرفروش';

    let reasonEn = isComplementary
      ? `Completes the room in ${categoryLabelEn}`
      : isDifferentCategory
        ? `Pairs well (${categoryLabelEn})`
        : sameCollection
          ? 'Same curated collection'
          : 'Curated upgrade choice';

    if (sameCollection && isComplementary) {
      reasonFa = `ست کامل کالکشن · ${categoryLabelFa}`;
      reasonEn = `Collection set · ${categoryLabelEn}`;
    }

    return {
      product: candidate,
      categorySlug: candidateSlug,
      categoryLabelFa,
      categoryLabelEn,
      relationKind,
      reasonFa,
      reasonEn,
      score,
    };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (b.product.createdAt || 0) - (a.product.createdAt || 0) || a.product.id.localeCompare(b.product.id);
  });

  // Enforce diversity across categories so the shopper sees complementary pieces, not 4 look-alikes
  const selected: SmartRelatedProductItem[] = [];
  const usedIds = new Set<string>();
  const categoryUsage = new Map<string, number>();

  for (const item of scored) {
    if (selected.length >= cap) break;
    if (item.relationKind !== 'cross-sell') continue;
    const countInCat = categoryUsage.get(item.categorySlug) || 0;
    if (countInCat >= 1) continue;
    selected.push(item);
    usedIds.add(item.product.id);
    categoryUsage.set(item.categorySlug, countInCat + 1);
  }

  for (const item of scored) {
    if (selected.length >= cap) break;
    if (usedIds.has(item.product.id)) continue;
    const countInCat = categoryUsage.get(item.categorySlug) || 0;
    if (countInCat >= 2) continue;
    selected.push(item);
    usedIds.add(item.product.id);
    categoryUsage.set(item.categorySlug, countInCat + 1);
  }

  for (const item of scored) {
    if (selected.length >= cap) break;
    if (usedIds.has(item.product.id)) continue;
    selected.push(item);
    usedIds.add(item.product.id);
  }

  return selected;
}

/**
 * Deterministic Bayesian rating + curated discount/recency scorer for homepage showcase.
 * Ensures category diversity across the top rows instead of random shuffling.
 */
export function getSmartHomepageProducts(
  visibleProducts: ProductItem[],
  getProductRating: (id: string) => { avgRating: number; reviewCount: number },
  categories: CategoryDefinition[],
  storeCollections: StoreCollection[],
  limit = 8
): ProductItem[] {
  const cap = Math.max(1, limit);
  const scored = visibleProducts
    .filter((product) => Boolean(product?.imageUrl))
    .map((product) => {
      const rating = getProductRating(product.id);
      const bayesianRating =
        (rating.avgRating * rating.reviewCount + 3.8 * 4) / (rating.reviewCount + 4);
      const discount = resolveEffectiveDiscount(product, storeCollections);
      const hasReviewBoost = rating.reviewCount > 0 ? 18 + Math.min(rating.reviewCount, 10) * 1.2 : 0;
      const discountBoost = discount.hasDiscount ? Math.min(discount.discountPercent, 40) * 0.25 : 0;
      const collectionBoost = product.collectionId ? 4 : 0;
      const recencyBoost = product.createdAt ? Math.min(6, product.createdAt / 1e12) : 0;
      const totalScore = bayesianRating * 10 + hasReviewBoost + discountBoost + collectionBoost + recencyBoost;
      return {
        product,
        categorySlug: getEffectiveProductCategorySlug(product, categories),
        totalScore,
      };
    })
    .sort((a, b) => {
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      return (b.product.createdAt || 0) - (a.product.createdAt || 0) || a.product.id.localeCompare(b.product.id);
    });

  // Round-robin pass by category so top homepage showcase surfaces diverse categories first
  const selected: ProductItem[] = [];
  const usedIds = new Set<string>();
  const buckets = new Map<string, ProductItem[]>();
  for (const entry of scored) {
    const list = buckets.get(entry.categorySlug) || [];
    list.push(entry.product);
    buckets.set(entry.categorySlug, list);
  }

  let addedInRound = true;
  while (selected.length < cap && addedInRound) {
    addedInRound = false;
    for (const [, list] of buckets) {
      if (selected.length >= cap) break;
      const next = list.shift();
      if (next && !usedIds.has(next.id)) {
        selected.push(next);
        usedIds.add(next.id);
        addedInRound = true;
      }
    }
  }

  return selected;
}
