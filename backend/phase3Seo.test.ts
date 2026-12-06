import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySeoOverride,
  buildArticleJsonLd,
  buildProductJsonLd,
  buildRobotsTxt,
  buildSitemapIndexXml,
  buildSitemapXml,
  DEFAULT_SEO_DESC_FA,
  DEFAULT_SEO_TITLE_FA,
  injectSsrHtml,
  resolveOgImageUrl,
  sanitizeCanonicalUrl,
  shouldNoIndexRequest,
  SsrPageMeta,
} from './seoCore';
import {
  DEFAULT_PUBLIC_CATEGORIES,
  resolveSsrPageForRequest,
  SeoOverrideStorageAdapter,
} from './seoSsr';

test('Phase 3 SEO: default homepage title stays <= 60 characters and omits fake data', () => {
  assert.ok(DEFAULT_SEO_TITLE_FA.length <= 60, `Title too long: ${DEFAULT_SEO_TITLE_FA.length}`);
  assert.ok(DEFAULT_SEO_DESC_FA.length <= 160);
});

test('Phase 3 SEO: sanitizeCanonicalUrl strips query filter and tracking params', () => {
  assert.equal(
    sanitizeCanonicalUrl('https://dotvisionx.com/dotkala/dotvisionx/rug/?sort=price-low&utm_source=ig&fbclid=123#top'),
    'https://dotvisionx.com/dotkala/dotvisionx/rug'
  );
  assert.equal(
    sanitizeCanonicalUrl('/blog/guide-wallpaper-parquet-ar/?lang=en&search=test', 'https://dotvisionx.com'),
    'https://dotvisionx.com/blog/guide-wallpaper-parquet-ar'
  );
  assert.equal(
    sanitizeCanonicalUrl('https://dotvisionx.com/?utm_medium=cpc'),
    'https://dotvisionx.com/'
  );
});

test('Phase 3 SEO: resolveOgImageUrl rejects SVG/data URIs and falls back to /og-default.jpg', () => {
  const base = 'https://dotvisionx.com';
  assert.equal(resolveOgImageUrl('/favicon.svg', base), 'https://dotvisionx.com/og-default.jpg');
  assert.equal(resolveOgImageUrl('data:image/png;base64,abc', base), 'https://dotvisionx.com/og-default.jpg');
  assert.equal(resolveOgImageUrl('/media/u1/rug.webp', base), 'https://dotvisionx.com/media/u1/rug.webp');
  assert.equal(resolveOgImageUrl('https://cdn.example.com/photo.jpg', base), 'https://cdn.example.com/photo.jpg');
});

test('Phase 3 SEO: shouldNoIndexRequest flags cart, dashboards, and filter query URLs', () => {
  assert.equal(shouldNoIndexRequest('/cart'), true);
  assert.equal(shouldNoIndexRequest('/admin/seo'), true);
  assert.equal(shouldNoIndexRequest('/dotkala/dotvisionx/rug', { sort: 'price-high' }), true);
  assert.equal(shouldNoIndexRequest('/dotkala/dotvisionx/rug', { search: 'تبریز' }), true);
  assert.equal(shouldNoIndexRequest('/dotkala/dotvisionx/rug', {}), false);
  assert.equal(shouldNoIndexRequest('/terms', {}), false);
});

test('Phase 3 SEO: buildProductJsonLd omits fake reviews and fake zero price', () => {
  const schemaWithPrice = buildProductJsonLd(
    {
      id: 'prod-1',
      titleFa: 'فرش تبریز سالار',
      titleEn: 'Tabriz Salar Rug',
      descriptionFa: 'فرش دستباف ابریشم و پشم',
      imageUrl: '/media/seller-1/rug.jpg',
      categorySlug: 'rug',
      sellerName: 'گالری تبریز',
      price: 15000000,
      priceInquiryOnly: false,
      stockStatus: 'in_stock',
      canonicalPath: '/dotkala/tabriz/rug/tabriz-salar-rug',
      ratingStats: null,
    },
    'https://dotvisionx.com/dotkala/tabriz/rug/tabriz-salar-rug',
    'https://dotvisionx.com/media/seller-1/rug.jpg',
    'https://dotvisionx.com',
    true
  );

  assert.equal((schemaWithPrice.offers as any).priceCurrency, 'IRR');
  assert.equal((schemaWithPrice.offers as any).price, '150000000');
  assert.equal((schemaWithPrice.offers as any).availability, 'https://schema.org/InStock');
  assert.equal(schemaWithPrice.aggregateRating, undefined);
  assert.equal(schemaWithPrice.review, undefined);

  const schemaInquiry = buildProductJsonLd(
    {
      id: 'prod-2',
      titleFa: 'دیوارپوش سنگی',
      titleEn: 'Stone Wall',
      categorySlug: 'wall-covering',
      price: 0,
      priceInquiryOnly: true,
      stockStatus: 'out_of_stock_renewable',
      canonicalPath: '/dotkala/dotvisionx/wall-covering/stone-wall',
      ratingStats: {
        avgRating: 4.8,
        reviewCount: 2,
        reviews: [{ author: 'مریم', comment: 'عالی', rating: 5, date: '2026-10-01' }],
      },
    },
    'https://dotvisionx.com/dotkala/dotvisionx/wall-covering/stone-wall',
    'https://dotvisionx.com/og-default.jpg',
    'https://dotvisionx.com',
    true
  );

  assert.equal((schemaInquiry.offers as any).price, undefined);
  assert.equal((schemaInquiry.offers as any).availability, 'https://schema.org/OutOfStock');
  assert.equal((schemaInquiry.aggregateRating as any).reviewCount, '2');
  assert.equal((schemaInquiry.review as any)[0].author.name, 'مریم');
});

test('Phase 3 SEO: injectSsrHtml injects dynamic head, strips keywords, prevents script injection, and populates root', () => {
  const template = `<!doctype html><html><head>
    <title>Old</title>
    <meta name="description" content="Old desc" />
    <meta name="keywords" content="spam" />
    <meta name="robots" content="index, follow" />
    <meta property="og:title" content="Old" />
    <meta property="og:description" content="Old" />
    <meta property="og:image" content="/favicon.svg" />
    <script id="seo-jsonld" type="application/ld+json">{}</script>
  </head><body><div id="root"></div></body></html>`;

  const meta: SsrPageMeta = {
    statusCode: 200,
    title: 'فرش "افشان" <test>',
    description: 'توضیح تخصصی محصول',
    canonicalUrl: 'https://dotvisionx.com/product/p1',
    ogType: 'product',
    ogImage: 'https://dotvisionx.com/og-default.jpg',
    locale: 'fa_IR',
    siteName: 'dotVisionX',
    noIndex: false,
    schemas: [
      buildArticleJsonLd(
        {
          id: 'a1',
          slug: 's1',
          titleFa: 'تست </script><script>alert(1)</script>',
        },
        'https://dotvisionx.com/blog/s1',
        'https://dotvisionx.com/og-default.jpg',
        'https://dotvisionx.com'
      ),
    ],
    semanticHeading: 'فرش دستباف افشان',
    semanticParagraph: 'مشاهده سه‌بعدی در خانه',
    semanticLinks: [{ label: 'دات‌کالا', href: '/dotkala' }],
  };

  const rendered = injectSsrHtml(template, meta);
  assert.ok(!rendered.includes('name="keywords"'));
  assert.ok(rendered.includes('<title>فرش &quot;افشان&quot; &lt;test&gt;</title>'));
  assert.ok(rendered.includes('<link rel="canonical" href="https://dotvisionx.com/product/p1" />'));
  assert.ok(rendered.includes('<meta property="og:image" content="https://dotvisionx.com/og-default.jpg" />'));
  assert.ok(!rendered.includes('</script><script>alert(1)</script>'));
  assert.ok(rendered.includes('\\u003c/script>'));
  assert.ok(rendered.includes('<h1>فرش دستباف افشان</h1>'));
});

test('Phase 3 SEO: robots.txt and sitemap.xml generate clean non-duplicate canonical URLs with images', () => {
  const robots = buildRobotsTxt('https://dotvisionx.com');
  assert.ok(robots.includes('Disallow: /cart'));
  assert.ok(robots.includes('Disallow: /*?*sort='));
  assert.ok(robots.includes('Sitemap: https://dotvisionx.com/sitemap.xml'));

  const sitemap = buildSitemapXml({
    baseUrl: 'https://dotvisionx.com',
    staticLastmod: '2026-11-30T00:00:00.000Z',
    categories: DEFAULT_PUBLIC_CATEGORIES.map((c) => ({ slug: c.slug })),
    stores: [{ canonicalPath: '/dotkala/tabriz-gallery', lastmod: '2026-11-29T00:00:00.000Z' }],
    products: [
      {
        canonicalPath: '/dotkala/tabriz-gallery/rug/afshan-1',
        title: 'فرش افشان & <خاص>',
        imageUrl: '/media/s1/rug.jpg',
        lastmod: '2026-11-28T00:00:00.000Z',
      },
    ],
    articles: [{ slug: 'guide-ar', title: 'راهنمای AR', lastmod: '2026-11-25T00:00:00.000Z' }],
  });

  assert.ok(sitemap.includes('/terms'));
  assert.ok(sitemap.includes('/privacy'));
  assert.ok(sitemap.includes('/return-policy'));
  assert.ok(sitemap.includes('<loc>https://dotvisionx.com/dotkala/dotvisionx/rug</loc>'));
  // Ensure duplicate /rug root category is NOT emitted alongside /dotkala/dotvisionx/rug
  assert.ok(!sitemap.includes('<loc>https://dotvisionx.com/rug</loc>'));
  assert.ok(sitemap.includes('<image:loc>https://dotvisionx.com/media/s1/rug.jpg</image:loc>'));
  assert.ok(sitemap.includes('فرش افشان &amp; &lt;خاص&gt;'));

  const idxXml = buildSitemapIndexXml(
    'https://dotvisionx.com',
    ['/sitemap-core.xml', '/sitemap-products-1.xml'],
    '2026-11-30T00:00:00.000Z'
  );
  assert.ok(idxXml.includes('<sitemapindex'));
  assert.ok(idxXml.includes('https://dotvisionx.com/sitemap-products-1.xml'));
});

test('Phase 3 SEO: resolveSsrPageForRequest returns real 404 for unknown routes & applies seo_overrides', async () => {
  const storeMem: any[] = [];
  const adapter: SeoOverrideStorageAdapter = {
    readDisk: () => storeMem,
    writeDisk: (next) => {
      storeMem.splice(0, storeMem.length, ...next);
    },
  };

  storeMem.push({
    id: 'ovr-1',
    entityType: 'page',
    entityKey: '/terms',
    titleFa: 'قوانین اختصاصی ویرایش‌شده | dotVisionX',
    descriptionFa: 'توضیحات سئوی ذخیره‌شده توسط ادمین برای صفحه قوانین',
  });

  const articles = [
    {
      id: 'art-1',
      slug: 'guide-wallpaper-parquet-ar',
      titleFa: 'راهنمای کاغذدیواری و پارکت AR',
      summaryFa: 'خلاصه تست مقاله',
      contentFa: 'متن کامل مقاله',
    },
  ];

  const termsRes = await resolveSsrPageForRequest({
    pathname: '/terms',
    query: {},
    baseUrl: 'https://dotvisionx.com',
    pool: null,
    localAuthEnabled: false,
    inMemoryArticles: articles,
    diskAdapter: adapter,
  });
  assert.equal(termsRes.statusCode, 200);
  assert.equal(termsRes.title, 'قوانین اختصاصی ویرایش‌شده | dotVisionX');
  assert.equal(termsRes.noIndex, false);

  const notFoundProduct = await resolveSsrPageForRequest({
    pathname: '/product/does-not-exist',
    query: {},
    baseUrl: 'https://dotvisionx.com',
    pool: null,
    localAuthEnabled: false,
    inMemoryArticles: articles,
    diskAdapter: adapter,
  });
  assert.equal(notFoundProduct.statusCode, 404);
  assert.equal(notFoundProduct.noIndex, true);

  const notFoundUnknown = await resolveSsrPageForRequest({
    pathname: '/random-unknown-xyz',
    query: {},
    baseUrl: 'https://dotvisionx.com',
    pool: null,
    localAuthEnabled: false,
    inMemoryArticles: articles,
    diskAdapter: adapter,
  });
  assert.equal(notFoundUnknown.statusCode, 404);
  assert.equal(notFoundUnknown.noIndex, true);

  const cartRes = await resolveSsrPageForRequest({
    pathname: '/cart',
    query: {},
    baseUrl: 'https://dotvisionx.com',
    pool: null,
    localAuthEnabled: false,
    inMemoryArticles: articles,
    diskAdapter: adapter,
  });
  assert.equal(cartRes.statusCode, 200);
  assert.equal(cartRes.noIndex, true);

  const artRes = await resolveSsrPageForRequest({
    pathname: '/blog/guide-wallpaper-parquet-ar',
    query: {},
    baseUrl: 'https://dotvisionx.com',
    pool: null,
    localAuthEnabled: false,
    inMemoryArticles: articles,
    diskAdapter: adapter,
  });
  assert.equal(artRes.statusCode, 200);
  assert.equal(artRes.ogType, 'article');
});

test('Phase 3 SEO: applySeoOverride respects canonicalUrl and noIndex flags', () => {
  const base: SsrPageMeta = {
    statusCode: 200,
    title: 'Base',
    description: 'Base desc',
    canonicalUrl: 'https://dotvisionx.com/about',
    ogType: 'website',
    ogImage: 'https://dotvisionx.com/og-default.jpg',
    locale: 'fa_IR',
    siteName: 'dotVisionX',
    noIndex: false,
    schemas: [],
    semanticHeading: 'About',
    semanticParagraph: 'Desc',
    semanticLinks: [],
  };

  const applied = applySeoOverride(
    base,
    {
      id: '1',
      entityType: 'page',
      entityKey: '/about',
      titleFa: 'درباره ما سفارشی',
      canonicalUrl: '/about?utm_source=ad',
      noIndex: true,
    },
    'https://dotvisionx.com',
    true
  );

  assert.equal(applied.title, 'درباره ما سفارشی');
  assert.equal(applied.canonicalUrl, 'https://dotvisionx.com/about');
  assert.equal(applied.noIndex, true);
});
