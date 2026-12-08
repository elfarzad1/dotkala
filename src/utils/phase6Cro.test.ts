import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isValidProductId,
  parseGuestWishlistRaw,
  sanitizeWishlistIds,
  mergeGuestAndAccountFavorites,
} from './guestWishlist';
import {
  normalizeSearchText,
  searchStorefrontCatalog,
  sanitizeRecentSearchTerm,
} from './searchEngine';
import {
  computeCatalogFacetCounts,
  computeCatalogPriceBounds,
  filterAndSortCatalogProducts,
} from './catalogFilters';
import {
  computeReviewStats,
  filterProductReviews,
  sanitizeReviewPhotos,
} from './reviewAnalytics';
import type { CategoryDefinition, MagazineArticle, ProductItem, ProductReview, UserProfile } from '../types/database';

function makeProduct(overrides: Partial<ProductItem> = {}): ProductItem {
  return {
    id: overrides.id || 'prod-1',
    sellerId: overrides.sellerId || 'seller-1',
    sellerName: overrides.sellerName || 'نگارستان کاشان',
    titleFa: overrides.titleFa || 'فرش دستباف ابریشم قرمز',
    titleEn: overrides.titleEn || 'Handmade Red Silk Rug',
    imageUrl: '/media/seller-1/11111111-1111-1111-1111-111111111111.webp',
    category: overrides.category || 'rug',
    tags: overrides.tags || ['دستباف', 'ابریشم'],
    color: overrides.color || 'red',
    material: overrides.material || 'silk',
    createdAt: overrides.createdAt || 1700000000000,
    approved: true,
    moderationStatus: 'approved',
    price: overrides.price !== undefined ? overrides.price : 12_000_000,
    stockStatus: overrides.stockStatus || 'in_stock',
    ...overrides,
  };
}

test('guestWishlist rejects XSS/prototype pollution payloads and filters merged favorites against catalog', () => {
  assert.equal(isValidProductId('prod_12-ab'), true);
  assert.equal(isValidProductId('__proto__'), false);
  assert.equal(isValidProductId('constructor'), false);
  assert.equal(isValidProductId('<script>alert(1)</script>'), false);

  const parsed = parseGuestWishlistRaw(
    JSON.stringify(['prod-1', '__proto__', '<img src=x>', 'prod-1', 'prod-2'])
  );
  assert.deepEqual(parsed, ['prod-1', 'prod-2']);

  assert.deepEqual(sanitizeWishlistIds('not-an-array'), []);

  const validCatalogIds = new Set(['prod-1', 'prod-3']);
  const { merged, addedCount } = mergeGuestAndAccountFavorites(
    ['prod-3'],
    ['prod-1', 'nonexistent-forged-id', '__proto__'],
    validCatalogIds
  );
  assert.deepEqual(merged, ['prod-3', 'prod-1']);
  assert.equal(addedCount, 1);
});

test('searchEngine normalizes Persian characters, indexes help pages, and never returns empty state', () => {
  assert.equal(normalizeSearchText('فرش\u200cكاشان يزد'), 'فرش کاشان یزد');
  assert.equal(sanitizeRecentSearchTerm('<script>alert(1)</script>'), '');
  assert.equal(sanitizeRecentSearchTerm('فرش ابریشم'), 'فرش ابریشم');

  const categories: CategoryDefinition[] = [
    {
      id: 'rug',
      slug: 'rug',
      nameFa: 'فرش و گلیم',
      nameEn: 'Rugs',
      baseType: 'rug',
      filtersConfig: ['color', 'material', 'price'],
      hashtags: [],
      materialsConfig: [],
      sortOrder: 1,
      isActive: true,
      createdAt: 1,
    },
  ];
  const sellers: UserProfile[] = [];
  const articles: MagazineArticle[] = [
    {
      id: 'art-1',
      titleFa: 'راهنمای خرید پارکت و کاغذدیواری',
      slug: 'guide-parquet',
      categoryFa: 'راهنمای چیدمان',
      readTimeFa: '۴ دقیقه',
      targetKeywords: ['پارکت'],
      seoScore: 95,
      estimatedMonthlyTraffic: 500,
      summaryFa: 'نکات کاربردی',
      contentFa: 'متن کامل',
      author: 'تحریریه',
      publishedAt: '2026-01-01',
    },
  ];
  const products = [
    makeProduct({ id: 'p-1', titleFa: 'فرش کاشان دستباف', salesCount: 10 }),
    makeProduct({ id: 'p-2', titleFa: 'پارکت بلوط طبیعی', category: 'floor-covering', salesCount: 3 }),
  ];

  // Help page matching
  const helpRes = searchStorefrontCatalog({
    query: 'شرایط بازگشت کالا',
    products,
    categories,
    sellers,
    articles,
  });
  assert.ok(helpRes.matchingHelpAndArticles.some((h) => h.path === '/terms'));

  // Persian character variant matching (Arabic Kaf/Yeh + ZWNJ)
  const variantRes = searchStorefrontCatalog({
    query: 'فرش\u200cكاشان',
    products,
    categories,
    sellers,
    articles,
  });
  assert.equal(variantRes.matchingProducts[0]?.id, 'p-1');

  // Nonsense query MUST still return closest fallback products (never empty!)
  const nonsenseRes = searchStorefrontCatalog({
    query: 'zzzzqxx9911notfound',
    products,
    categories,
    sellers,
    articles,
  });
  assert.equal(nonsenseRes.matchingProducts.length, 0);
  assert.equal(nonsenseRes.isFallbackMode, true);
  assert.ok(nonsenseRes.closestFallbackProducts.length > 0);
});

test('catalogFilters computes accurate facet counts, price bounds, stock filter, and best-selling/popular sorting', () => {
  const products = [
    makeProduct({ id: 'a', color: 'red', material: 'silk', price: 5_000_000, salesCount: 2, avgRating: 4.2, reviewCount: 4 }),
    makeProduct({ id: 'b', color: 'blue', material: 'wool', price: 15_000_000, salesCount: 20, avgRating: 4.9, reviewCount: 15 }),
    makeProduct({ id: 'c', color: 'red', material: 'silk', price: 9_000_000, stockStatus: 'out_of_stock_renewable', renewalDeadlineAt: Date.now() + 86_400_000, salesCount: 50, avgRating: 5.0, reviewCount: 30 }),
  ];

  const counts = computeCatalogFacetCounts(products);
  assert.equal(counts.totalCount, 3);
  assert.equal(counts.inStockCount, 2);
  assert.equal(counts.color.red, 2);
  assert.equal(counts.color.blue, 1);
  assert.equal(counts.material.silk, 2);

  const bounds = computeCatalogPriceBounds(products, []);
  assert.equal(bounds.hasPrices, true);
  assert.equal(bounds.min, 5_000_000);
  assert.equal(bounds.max, 15_000_000);

  // Best-selling prioritizes in-stock items first even if out-of-stock item had historical sales
  const bestSelling = filterAndSortCatalogProducts(products, { sort: 'best-selling' }, []);
  assert.deepEqual(
    bestSelling.map((p) => p.id),
    ['b', 'a', 'c']
  );

  // Price filter + in-stock only
  const inStockMid = filterAndSortCatalogProducts(
    products,
    { inStockOnly: true, minPrice: 10_000_000, maxPrice: 20_000_000 },
    []
  );
  assert.deepEqual(
    inStockMid.map((p) => p.id),
    ['b']
  );
});

test('reviewAnalytics calculates rating breakdown and filters verified/photo/critical reviews', () => {
  const reviews: ProductReview[] = [
    {
      id: 'r1',
      productId: 'p1',
      productTitle: 'Test',
      sellerId: 's1',
      userId: 'u1',
      userName: 'سارا',
      rating: 5,
      comment: 'عالی بود',
      createdAt: 10,
      moderationStatus: 'approved',
      isVerifiedBuyer: true,
      photos: ['/media/u1/11111111-1111-1111-1111-111111111111.webp'],
    },
    {
      id: 'r2',
      productId: 'p1',
      productTitle: 'Test',
      sellerId: 's1',
      userId: 'u2',
      userName: 'رضا',
      rating: 2,
      comment: 'نسبتاً معمولی',
      createdAt: 20,
      moderationStatus: 'approved',
      isVerifiedBuyer: false,
      photos: [],
    },
  ];

  const stats = computeReviewStats(reviews);
  assert.equal(stats.total, 2);
  assert.equal(stats.avgRating, 3.5);
  assert.equal(stats.withPhotosCount, 1);
  assert.equal(stats.criticalCount, 1);
  assert.equal(stats.verifiedCount, 1);
  assert.equal(stats.breakdown.find((b) => b.star === 5)?.percent, 50);

  assert.equal(filterProductReviews(reviews, { withPhotosOnly: true }).length, 1);
  assert.equal(filterProductReviews(reviews, { criticalOnly: true }).length, 1);
  assert.equal(filterProductReviews(reviews, { verifiedOnly: true }).length, 1);
  assert.equal(filterProductReviews(reviews, { rating: 2 }).length, 1);

  assert.deepEqual(
    sanitizeReviewPhotos([
      '/media/u1/11111111-1111-1111-1111-111111111111.webp',
      'javascript:alert(1)',
      '/media/u1/22222222-2222-2222-2222-222222222222.png',
      '/media/u1/33333333-3333-3333-3333-333333333333.jpg',
    ]),
    [
      '/media/u1/11111111-1111-1111-1111-111111111111.webp',
      '/media/u1/22222222-2222-2222-2222-222222222222.png',
    ]
  );
});
