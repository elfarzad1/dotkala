import type { ProductItem, StoreCollection } from '../types/database';
import { resolveEffectiveDiscount } from './discount';
import { getEffectiveStockStatus } from './productVisibility';
import { normalizeSearchText } from './searchEngine';

export interface ColorOptionDef {
  value: string;
  fa: string;
  en: string;
  hex: string;
}

export const COLOR_FILTER_OPTIONS: ColorOptionDef[] = [
  { value: 'red', fa: 'سرخ / قرمز', en: 'Red', hex: '#b91c1c' },
  { value: 'cream', fa: 'کرم / بژ', en: 'Cream / Beige', hex: '#efe5c8' },
  { value: 'blue', fa: 'لاجورد / آبی', en: 'Blue', hex: '#1d4ed8' },
  { value: 'gold', fa: 'طلایی', en: 'Gold', hex: '#c89b2b' },
  { value: 'gray', fa: 'طوسی / دودی', en: 'Gray', hex: '#71717a' },
  { value: 'green', fa: 'سبز / زمرد', en: 'Green', hex: '#2e6b4f' },
  { value: 'white', fa: 'سفید / مرمر', en: 'White', hex: '#f8fafc' },
  { value: 'black', fa: 'مشکی', en: 'Black', hex: '#18181b' },
  { value: 'brown', fa: 'قهوه‌ای / چوبی', en: 'Brown', hex: '#7c4a2d' },
];

export interface CatalogPriceBounds {
  min: number;
  max: number;
  hasPrices: boolean;
}

export interface CatalogFacetCounts {
  totalCount: number;
  inStockCount: number;
  color: Record<string, number>;
  material: Record<string, number>;
  weave: { hand: number; machine: number };
  seller: Record<string, number>;
}

export interface CatalogFilterCriteria {
  search?: string;
  sellerIds?: Set<string>;
  weave?: string;
  color?: string;
  material?: string;
  hashtag?: string;
  minWidth?: number | null;
  minHeight?: number | null;
  minPrice?: number | null;
  maxPrice?: number | null;
  inStockOnly?: boolean;
  collectionProductIds?: Set<string> | null;
  sort?: string;
}

export function getEffectiveItemPrice(
  product: ProductItem,
  collections: StoreCollection[]
): number | null {
  if (product.price == null) return null;
  const resolved = resolveEffectiveDiscount(product, collections);
  return resolved.finalPrice ?? Number(product.price);
}

export function computeCatalogPriceBounds(
  products: ProductItem[],
  collections: StoreCollection[]
): CatalogPriceBounds {
  let min = Infinity;
  let max = -Infinity;
  for (const p of products) {
    const price = getEffectiveItemPrice(p, collections);
    if (price != null && Number.isFinite(price) && price > 0) {
      if (price < min) min = price;
      if (price > max) max = price;
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return { min: 0, max: 0, hasPrices: false };
  }
  return { min: Math.floor(min), max: Math.ceil(max), hasPrices: max > 0 };
}

function detectWeaveFlags(product: ProductItem): { hand: boolean; machine: boolean } {
  const description = [product.titleFa, product.titleEn, product.material, ...(product.tags || [])]
    .join(' ')
    .toLowerCase()
    .replace(/[‌\s-]/g, '');
  return {
    hand: /دستباف|handmade|handwoven/.test(description),
    machine: /ماشینی|machine/.test(description),
  };
}

export function computeCatalogFacetCounts(products: ProductItem[]): CatalogFacetCounts {
  const color: Record<string, number> = {};
  const material: Record<string, number> = {};
  const seller: Record<string, number> = {};
  let hand = 0;
  let machine = 0;
  let inStockCount = 0;

  for (const p of products) {
    if (getEffectiveStockStatus(p) === 'in_stock') inStockCount += 1;

    const cKey = (p.color || '').trim().toLowerCase();
    if (cKey) color[cKey] = (color[cKey] || 0) + 1;

    const mKey = (p.material || '').trim().toLowerCase();
    if (mKey) material[mKey] = (material[mKey] || 0) + 1;

    if (p.sellerId) seller[p.sellerId] = (seller[p.sellerId] || 0) + 1;

    const w = detectWeaveFlags(p);
    if (w.hand) hand += 1;
    if (w.machine) machine += 1;
  }

  return {
    totalCount: products.length,
    inStockCount,
    color,
    material,
    weave: { hand, machine },
    seller,
  };
}

export function filterAndSortCatalogProducts(
  categoryProducts: ProductItem[],
  criteria: CatalogFilterCriteria,
  collections: StoreCollection[]
): ProductItem[] {
  const normQuery = normalizeSearchText(criteria.search || '');
  const colorLower = (criteria.color || '').trim().toLowerCase();
  const materialLower = (criteria.material || '').trim().toLowerCase();
  const hashtagLower = (criteria.hashtag || '').replace(/^#/, '').trim().toLowerCase();

  const result = categoryProducts.filter((product) => {
    if (criteria.sellerIds && criteria.sellerIds.size > 0 && !criteria.sellerIds.has(product.sellerId)) {
      return false;
    }
    if (criteria.inStockOnly && getEffectiveStockStatus(product) !== 'in_stock') {
      return false;
    }
    if (normQuery) {
      const matchesQuery = [
        product.titleFa,
        product.titleEn,
        product.sellerName,
        product.sellerNameEn,
        product.material,
        product.color,
        ...(product.tags || []),
      ].some((v) => normalizeSearchText(String(v || '')).includes(normQuery));
      if (!matchesQuery) return false;
    }
    if (criteria.weave) {
      const w = detectWeaveFlags(product);
      if (criteria.weave === 'hand' && !w.hand) return false;
      if (criteria.weave === 'machine' && !w.machine) return false;
    }
    if (colorLower && (product.color || '').trim().toLowerCase() !== colorLower) {
      return false;
    }
    if (materialLower && (product.material || '').trim().toLowerCase() !== materialLower) {
      return false;
    }
    if (
      hashtagLower &&
      !(product.tags || []).some((t) => t.replace(/^#/, '').trim().toLowerCase() === hashtagLower)
    ) {
      return false;
    }
    if (criteria.minWidth != null && (product.width == null || product.width < criteria.minWidth)) {
      return false;
    }
    if (criteria.minHeight != null && (product.height == null || product.height < criteria.minHeight)) {
      return false;
    }
    if (criteria.collectionProductIds && !criteria.collectionProductIds.has(product.id)) {
      return false;
    }

    if (criteria.minPrice != null || criteria.maxPrice != null) {
      const eff = getEffectiveItemPrice(product, collections);
      if (eff == null) return false;
      if (criteria.minPrice != null && eff < criteria.minPrice) return false;
      if (criteria.maxPrice != null && eff > criteria.maxPrice) return false;
    }

    return true;
  });

  const sortMode = criteria.sort || 'newest';
  const stockRank = (p: ProductItem) => (getEffectiveStockStatus(p) === 'in_stock' ? 0 : 1);

  return [...result].sort((first, second) => {
    if (sortMode === 'oldest') {
      return first.createdAt - second.createdAt;
    }
    if (sortMode === 'price-low' || sortMode === 'price-high') {
      const p1 = getEffectiveItemPrice(first, collections);
      const p2 = getEffectiveItemPrice(second, collections);
      if (p1 == null && p2 == null) return second.createdAt - first.createdAt;
      if (p1 == null) return 1;
      if (p2 == null) return -1;
      return sortMode === 'price-low' ? p1 - p2 : p2 - p1;
    }

    const stockDiff = stockRank(first) - stockRank(second);
    if (stockDiff !== 0) return stockDiff;

    if (sortMode === 'best-selling') {
      const salesDiff = Number(second.salesCount || 0) - Number(first.salesCount || 0);
      if (salesDiff !== 0) return salesDiff;
      const ratingDiff = Number(second.avgRating || 0) - Number(first.avgRating || 0);
      if (ratingDiff !== 0) return ratingDiff;
      return second.createdAt - first.createdAt;
    }

    if (sortMode === 'popular') {
      const ratingDiff = Number(second.avgRating || 0) - Number(first.avgRating || 0);
      if (ratingDiff !== 0) return ratingDiff;
      const reviewDiff = Number(second.reviewCount || 0) - Number(first.reviewCount || 0);
      if (reviewDiff !== 0) return reviewDiff;
      const salesDiff = Number(second.salesCount || 0) - Number(first.salesCount || 0);
      if (salesDiff !== 0) return salesDiff;
      return second.createdAt - first.createdAt;
    }

    return second.createdAt - first.createdAt;
  });
}
