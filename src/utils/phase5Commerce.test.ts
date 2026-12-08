import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getRecentlyViewedProductIds,
  recordRecentlyViewedProduct,
  resolveRecentlyViewedProducts,
  MAX_RECENTLY_VIEWED,
  MinimalStorage,
} from './recentlyViewed.ts';
import {
  buildSmartRelatedProducts,
  getSmartHomepageProducts,
} from './recommendations.ts';
import { DEFAULT_CATEGORIES } from './productCategories.ts';
import { ProductItem, StoreCollection } from '../types/database.ts';

function createMemoryStorage(): MinimalStorage {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function makeProduct(overrides: Partial<ProductItem>): ProductItem {
  return {
    id: overrides.id || 'p-default',
    titleFa: overrides.titleFa || 'محصول نمونه',
    titleEn: overrides.titleEn || 'Sample Product',
    category: overrides.category || 'rug',
    sellerId: overrides.sellerId || 'seller-1',
    sellerName: overrides.sellerName || 'فروشگاه یک',
    imageUrl: overrides.imageUrl || '/uploads/sample.webp',
    price: overrides.price ?? 10_000_000,
    color: overrides.color || 'کرم طلایی',
    material: overrides.material || 'ابریشم و پشم',
    tags: overrides.tags || ['مدرن', 'کرم'],
    createdAt: overrides.createdAt ?? 1_700_000_000_000,
    ...overrides,
  };
}

test('recordRecentlyViewedProduct deduplicates, orders latest-first, and enforces cap', () => {
  const storage = createMemoryStorage();
  for (let i = 1; i <= MAX_RECENTLY_VIEWED + 4; i++) {
    recordRecentlyViewedProduct(`prod-${i}`, storage);
  }
  const list = getRecentlyViewedProductIds(storage);
  assert.equal(list.length, MAX_RECENTLY_VIEWED);
  assert.equal(list[0], `prod-${MAX_RECENTLY_VIEWED + 4}`);

  recordRecentlyViewedProduct('prod-8', storage);
  const reordered = getRecentlyViewedProductIds(storage);
  assert.equal(reordered[0], 'prod-8');
  assert.equal(reordered.filter((id) => id === 'prod-8').length, 1);
});

test('resolveRecentlyViewedProducts filters excluded product and preserves visibility', () => {
  const products = [
    makeProduct({ id: 'p1', titleFa: 'فرش یک' }),
    makeProduct({ id: 'p2', titleFa: 'تابلوفرش دو', category: 'table-rug' }),
    makeProduct({ id: 'p3', titleFa: 'کاغذ دیواری سه', category: 'wall-covering' }),
  ];
  const resolved = resolveRecentlyViewedProducts(['p3', 'missing-id', 'p1', 'p2'], products, {
    excludeProductId: 'p1',
    limit: 5,
  });
  assert.deepEqual(
    resolved.map((item) => item.id),
    ['p3', 'p2']
  );
});

test('buildSmartRelatedProducts prioritizes complementary categories and caps items to prevent indecision', () => {
  const current = makeProduct({
    id: 'rug-main',
    category: 'rug',
    sellerId: 'brand-a',
    sellerName: 'برند الف',
    collectionId: 'col-royal',
    price: 12_000_000,
    color: 'کرم فیروزه‌ای',
  });

  const catalog: ProductItem[] = [
    current,
    makeProduct({ id: 'rug-alt-1', category: 'rug', sellerId: 'brand-b', price: 11_000_000 }),
    makeProduct({ id: 'rug-alt-2', category: 'rug', sellerId: 'brand-c', price: 12_500_000 }),
    makeProduct({
      id: 'wall-comp',
      category: 'wall-covering',
      sellerId: 'brand-a',
      collectionId: 'col-royal',
      color: 'کرم',
    }),
    makeProduct({
      id: 'table-comp',
      category: 'table-rug',
      sellerId: 'brand-a',
      color: 'فیروزه‌ای',
    }),
    makeProduct({
      id: 'floor-comp',
      category: 'floor-covering',
      sellerId: 'brand-b',
      color: 'کرم',
    }),
    makeProduct({
      id: 'rug-upgrade',
      category: 'rug',
      sellerId: 'brand-a',
      collectionId: 'col-royal',
      price: 18_000_000,
    }),
  ];

  const collections: StoreCollection[] = [
    {
      id: 'col-royal',
      sellerId: 'brand-a',
      nameFa: 'کالکشن رویال',
      slug: 'royal',
      sortOrder: 0,
      createdAt: 1,
      discountPercent: 15,
    },
  ];

  const related = buildSmartRelatedProducts(current, catalog, DEFAULT_CATEGORIES, collections, 4);
  assert.equal(related.length, 4);
  assert.ok(related.every((r) => r.product.id !== current.id));
  const crossSellCount = related.filter((r) => r.relationKind === 'cross-sell').length;
  assert.ok(crossSellCount >= 3, 'Should prioritize complementary cross-sell categories over duplicate rugs');
  assert.equal(related[0].product.id, 'wall-comp');
  assert.ok(related.some((r) => r.product.id === 'table-comp'));
  assert.ok(related.every((r) => Boolean(r.categoryLabelFa)));
});

test('getSmartHomepageProducts is deterministic and spans categories cleanly', () => {
  const catalog: ProductItem[] = [
    makeProduct({ id: 'r1', category: 'rug', createdAt: 100 }),
    makeProduct({ id: 'r2', category: 'rug', createdAt: 200 }),
    makeProduct({ id: 'f1', category: 'floor-covering', createdAt: 300 }),
    makeProduct({ id: 'w1', category: 'wall-covering', createdAt: 400 }),
    makeProduct({ id: 't1', category: 'table-rug', createdAt: 500 }),
  ];
  const ratings = (id: string) =>
    id === 'w1' ? { avgRating: 4.9, reviewCount: 12 } : { avgRating: 4.5, reviewCount: 2 };

  const first = getSmartHomepageProducts(catalog, ratings, DEFAULT_CATEGORIES, [], 5);
  const second = getSmartHomepageProducts(catalog, ratings, DEFAULT_CATEGORIES, [], 5);

  assert.deepEqual(
    first.map((p) => p.id),
    second.map((p) => p.id)
  );
  assert.equal(new Set(first.slice(0, 4).map((p) => p.category)).size, 4);
});
