import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Grid2X2,
  Layers3,
  Pause,
  Play,
  Search,
  Store,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useAuthSession, useCatalog } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { formatLocalizedNumber, formatLocalizedPrice } from '../utils/i18n';
import { Category } from '../types';
import { ProductItem } from '../types/database';
import {
  BASE_TYPE_LABELS,
  getEffectiveProductCategorySlug,
  resolveCategoryDef,
  resolveProductOrderingRules,
} from '../utils/productCategories';
import { isProductPubliclyVisible } from '../utils/productVisibility';
import { resolveEffectiveDiscount } from '../utils/discount';
import { resolveSiteBrandLogo } from '../utils/siteCms';
import { useReviews } from '../contexts/ReviewsContext';
import { getSmartHomepageProducts } from '../utils/recommendations';
import { useRecentlyViewedProducts } from '../utils/recentlyViewed';
import { INPUT_LIMITS, sanitizeTypedInput } from '../utils/inputSanitizer';
import DecorHero from './DecorHero';
import CategoryCarousel from './CategoryCarousel';
import TopHeaderTools from './TopHeaderTools';
import SiteFooter from './common/SiteFooter';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import { useDebouncedValue } from '../utils/useDebouncedValue';
import SEO from './SEO';
import ResponsiveImage from './common/ResponsiveImage';

interface DecorGatewayProps {
  onSelectCategory: (category: Category) => void;
  onSelectBrand: (name: string) => void;
  onOpenStudio: () => void;
  onOpenProduct: (product: ProductItem) => void;
  onOpenBestProducts: () => void;
  onOpenAccount?: () => void;
  onOpenCart?: () => void;
  onNavigate?: (path: string) => void;
}

function logImageError(urlValue: string, section: string, label: string, attempt = 1, candidates = 1) {
  let source = 'invalid URL';
  try {
    const url = new URL(urlValue, window.location.href);
    source = url.protocol === 'http:' || url.protocol === 'https:' ? url.origin + url.pathname : url.protocol;
  } catch {
    source = 'invalid URL';
  }
  console.warn('[dotVisionX image] Image failed to load', { section, label, source, attempt, candidates });
}

function PreviewImage({
  sources,
  fallback,
  label,
}: {
  sources: string[];
  fallback: 'category' | 'store';
  label: string;
}) {
  const [index, setIndex] = useState(0);
  useEffect(() => setIndex(0), [sources.join('|')]);
  const FallbackIcon = fallback === 'category' ? Grid2X2 : Store;
  return sources[index] ? (
    <ResponsiveImage
      src={sources[index]}
      alt=""
      widths={[320, 480, 640]}
      defaultWidth={480}
      sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
      onError={() => {
        logImageError(sources[index], fallback, label, index + 1, sources.length);
        setIndex((current) => current + 1);
      }}
      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
    />
  ) : (
    <FallbackIcon size={34} strokeWidth={1} className="text-[#9bb0a0]" aria-hidden="true" />
  );
}

export default function DecorGateway({
  onSelectCategory,
  onSelectBrand,
  onOpenStudio,
  onOpenProduct,
  onOpenBestProducts,
  onOpenCart,
  onNavigate,
}: DecorGatewayProps) {
  const { language, isFa, dir, locale } = useLanguage();
  const handleLinkClick = (path: string, e: React.MouseEvent) => {
    if (!onNavigate) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const { allUserProfiles, allProducts, activeCategories, categories, storeCollections, suspendedSellerIdsSet, siteSettings } = useCatalog();
  const { loading } = useAuthSession();
  const { getProductRating, loadAllReviews } = useReviews();
  const isHeaderVisible = useScrollHeaderVisible();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 160);
  const [brandPage, setBrandPage] = useState(0);
  const [brandsPaused, setBrandsPaused] = useState(false);
  const [brandsInteracting, setBrandsInteracting] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [showAllCategoriesModal, setShowAllCategoriesModal] = useState(false);
  const [allCategoriesSearch, setAllCategoriesSearch] = useState('');
  const debouncedAllCategoriesSearch = useDebouncedValue(allCategoriesSearch, 160);
  const [showAllStoresModal, setShowAllStoresModal] = useState(false);
  const [allStoresSearch, setAllStoresSearch] = useState('');
  const debouncedAllStoresSearch = useDebouncedValue(allStoresSearch, 160);
  const [selectedModalStoreCat, setSelectedModalStoreCat] = useState<string | null>(null);

  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const reducedMotion = useReducedMotion();

  const DirectionalArrow = isFa ? ArrowLeft : ArrowRight;
  const CornerArrow = isFa ? ArrowUpLeft : ArrowUpRight;
  const PrevChevron = isFa ? ChevronRight : ChevronLeft;
  const NextChevron = isFa ? ChevronLeft : ChevronRight;

  useEffect(() => {
    loadAllReviews(true);
  }, [loadAllReviews]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  const visibleProducts = useMemo(
    () => allProducts.filter((product) => product.imageUrl && isProductPubliclyVisible(product, suspendedSellerIdsSet)),
    [allProducts, suspendedSellerIdsSet]
  );

  const { recentProducts } = useRecentlyViewedProducts(visibleProducts, {
    limit: isMobileViewport ? 4 : 8,
  });

  const bestPreviewProducts = useMemo(
    () => getSmartHomepageProducts(visibleProducts, getProductRating, categories, storeCollections, 8),
    [visibleProducts, getProductRating, categories, storeCollections]
  );

  const images = useMemo(() => {
    const byCategory = new Map<string, string[]>();
    const bySeller = new Map<string, string[]>();
    const byName = new Map<string, string[]>();
    for (const product of visibleProducts) {
      const category = getEffectiveProductCategorySlug(product, activeCategories);
      const categoryImages = byCategory.get(category) || [];
      categoryImages.push(product.imageUrl);
      byCategory.set(category, categoryImages);
      const sellerImages = bySeller.get(product.sellerId) || [];
      sellerImages.push(product.imageUrl);
      bySeller.set(product.sellerId, sellerImages);
      if (product.sellerName) {
        const name = product.sellerName.trim().toLocaleLowerCase();
        const nameImages = byName.get(name) || [];
        nameImages.push(product.imageUrl);
        byName.set(name, nameImages);
      }
    }
    const order = (options: string[] = []) => options.slice(0, 3);
    return {
      category: (id: string) => order(byCategory.get(id)),
      seller: (id: string, name: string) =>
        order(bySeller.get(id) || byName.get(name.trim().toLocaleLowerCase())),
    };
  }, [visibleProducts, activeCategories]);

  // Single-pass O(N) category & seller product indexes
  const { productsByCategoryMap, productsBySellerIdMap, productsBySellerNameMap } = useMemo(() => {
    const byCat = new Map<string, ProductItem[]>();
    const bySellerId = new Map<string, ProductItem[]>();
    const bySellerName = new Map<string, ProductItem[]>();
    for (const p of visibleProducts) {
      const catSlug = getEffectiveProductCategorySlug(p, activeCategories);
      let catArr = byCat.get(catSlug);
      if (!catArr) {
        catArr = [];
        byCat.set(catSlug, catArr);
      }
      catArr.push(p);

      if (p.sellerId) {
        let sArr = bySellerId.get(p.sellerId);
        if (!sArr) {
          sArr = [];
          bySellerId.set(p.sellerId, sArr);
        }
        sArr.push(p);
      }
      const nName = p.sellerName?.trim().toLocaleLowerCase();
      if (nName) {
        let nArr = bySellerName.get(nName);
        if (!nArr) {
          nArr = [];
          bySellerName.set(nName, nArr);
        }
        nArr.push(p);
      }
    }
    return {
      productsByCategoryMap: byCat,
      productsBySellerIdMap: bySellerId,
      productsBySellerNameMap: bySellerName,
    };
  }, [visibleProducts, activeCategories]);

  const nonEmptyCategories = useMemo(
    () => activeCategories.filter((cat) => (productsByCategoryMap.get(cat.slug)?.length || 0) > 0),
    [activeCategories, productsByCategoryMap]
  );

  // Alphabetically sorted categories in active locale
  const sortedAlphabeticalCategories = useMemo(
    () =>
      [...nonEmptyCategories].sort((a, b) => {
        const aLabel = isFa ? (a.nameFa || a.nameEn || a.slug) : (a.nameEn || a.nameFa || a.slug);
        const bLabel = isFa ? (b.nameFa || b.nameEn || b.slug) : (b.nameEn || b.nameFa || b.slug);
        return aLabel.localeCompare(bLabel, locale);
      }),
    [nonEmptyCategories, isFa, locale]
  );

  const modalFilteredCategories = useMemo(() => {
    const q = debouncedAllCategoriesSearch.trim().replace(/^#/, '').toLocaleLowerCase();
    if (!q) return sortedAlphabeticalCategories;
    return sortedAlphabeticalCategories.filter((cat) => {
      const metaMatch = [
        cat.nameFa,
        cat.nameEn,
        cat.descriptionFa,
        cat.descriptionEn,
        ...(cat.hashtags || []).flatMap((h) => [h.fa, h.en || '']),
      ].some((v) => v?.toLocaleLowerCase().includes(q));
      if (metaMatch) return true;

      const catProducts = productsByCategoryMap.get(cat.slug) || [];
      return catProducts.some((p) =>
        [p.titleFa, p.titleEn, p.material, ...(p.tags || [])].some((v) =>
          v?.toLocaleLowerCase().includes(q)
        )
      );
    });
  }, [sortedAlphabeticalCategories, debouncedAllCategoriesSearch, productsByCategoryMap]);

  const activeSellerProductsIndex = useMemo(() => {
    const sellerIds = new Set<string>();
    const sellerNames = new Set<string>();
    for (const product of visibleProducts) {
      if (product.sellerId) {
        sellerIds.add(product.sellerId);
      }
      const normalizedName = product.sellerName?.trim().toLocaleLowerCase();
      if (normalizedName) {
        sellerNames.add(normalizedName);
      }
    }
    return { sellerIds, sellerNames };
  }, [visibleProducts]);

  const allActiveBrands = useMemo(() => {
    return allUserProfiles
      .filter((profile) => {
        if (profile.role !== 'seller' || profile.isSuspended) return false;
        return (
          activeSellerProductsIndex.sellerIds.has(profile.uid) ||
          (Boolean(profile.displayName?.trim()) &&
            activeSellerProductsIndex.sellerNames.has(profile.displayName.trim().toLocaleLowerCase()))
        );
      })
      .sort((a, b) => {
        const orderDiff = (a.storeSortOrder ?? 1000) - (b.storeSortOrder ?? 1000);
        if (orderDiff !== 0) return orderDiff;
        const aName = isFa ? (a.displayName || '') : (a.displayNameEn || a.displayName || '');
        const bName = isFa ? (b.displayName || '') : (b.displayNameEn || b.displayName || '');
        return aName.localeCompare(bName, locale);
      });
  }, [allUserProfiles, activeSellerProductsIndex, isFa, locale]);

  const categoryBySlugMap = useMemo(() => {
    const map = new Map<string, (typeof activeCategories)[number]>();
    for (const c of activeCategories) map.set(c.slug, c);
    return map;
  }, [activeCategories]);

  const brands = useMemo(() => {
    const query = debouncedSearch.trim().toLocaleLowerCase();
    return allActiveBrands.filter(
      (profile) =>
        !query ||
        [profile.displayName, profile.displayNameEn, profile.companySlogan].some((value) =>
          value?.toLocaleLowerCase().includes(query)
        )
    );
  }, [allActiveBrands, debouncedSearch]);

  const modalFilteredBrands = useMemo(() => {
    const q = debouncedAllStoresSearch.trim().replace(/^#/, '').toLocaleLowerCase();
    return allActiveBrands.filter((profile) => {
      const byId = productsBySellerIdMap.get(profile.uid);
      const normName = profile.displayName?.trim().toLocaleLowerCase();
      const byName = normName ? productsBySellerNameMap.get(normName) : undefined;
      const storeProducts = byId && byId.length > 0 ? byId : (byName || []);

      if (selectedModalStoreCat) {
        const hasCategoryProduct = storeProducts.some(
          (p) => getEffectiveProductCategorySlug(p, activeCategories) === selectedModalStoreCat
        );
        if (!hasCategoryProduct) return false;
      }

      if (!q) return true;

      const storeMetaMatch = [profile.displayName, profile.displayNameEn, profile.companySlogan].some((value) =>
        value?.toLocaleLowerCase().includes(q)
      );
      if (storeMetaMatch) return true;

      return storeProducts.some((p) => {
        const catSlug = getEffectiveProductCategorySlug(p, activeCategories);
        const catDef = categoryBySlugMap.get(catSlug);
        return [
          p.titleFa,
          p.titleEn,
          p.material,
          catDef?.nameFa,
          catDef?.nameEn,
          ...(p.tags || []),
        ].some((val) => val?.toLocaleLowerCase().includes(q));
      });
    });
  }, [
    allActiveBrands,
    debouncedAllStoresSearch,
    selectedModalStoreCat,
    productsBySellerIdMap,
    productsBySellerNameMap,
    activeCategories,
    categoryBySlugMap,
  ]);

  const showCategoriesSection = loading || nonEmptyCategories.length > 0;
  const showBrandsSection = loading || brands.length > 0 || search.trim().length > 0;
  const brandsPerPage = isMobileViewport ? 4 : 8;
  const brandPages = Math.max(1, Math.ceil(brands.length / brandsPerPage));
  const currentBrandPage = Math.min(brandPage, Math.max(0, brandPages - 1));

  useEffect(() => {
    if (brandPages <= 1 || brandsPaused || brandsInteracting || reducedMotion) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setBrandPage((current) => (current + 1) % brandPages);
    }, 9000);
    return () => window.clearInterval(timer);
  }, [brandPages, brandsPaused, brandsInteracting, reducedMotion]);

  const displayedHomepageProducts = useMemo(() => {
    return isMobileViewport ? bestPreviewProducts.slice(0, 4) : bestPreviewProducts.slice(0, 8);
  }, [bestPreviewProducts, isMobileViewport]);

  const getProductTitle = (product: ProductItem) =>
    isFa ? (product.titleFa || product.titleEn || '') : (product.titleEn || product.titleFa || '');
  const getProductDesc = (product: ProductItem) =>
    (isFa ? product.descriptionFa : (product.descriptionEn || product.descriptionFa))?.trim() || '';
  const getCategoryTitle = (cat: (typeof activeCategories)[number]) =>
    isFa ? (cat.nameFa || cat.nameEn || cat.slug) : (cat.nameEn || cat.nameFa || cat.slug);
  const getBrandTitle = (profile: (typeof allActiveBrands)[number]) =>
    isFa ? (profile.displayName || profile.displayNameEn || '') : (profile.displayNameEn || profile.displayName || '');

  return (
    <main dir={dir} className={`${isFa ? 'lang-fa' : 'lang-en'} min-h-screen bg-[#f7f6f2] text-[#25332d]`}>
      <SEO category="decor" language={language} seoEntityType="page" seoEntityKey="/dotkala" />
      <header className={`sticky top-0 z-20 border-b border-[#e6e9e2] bg-[#f7f6f2]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4 sm:px-8 lg:px-12">
          <a
            href="/"
            onClick={(e) => handleLinkClick('/', e)}
            className="flex shrink-0 items-center gap-2.5 text-sm font-black"
            aria-label={
              isFa
                ? `بازگشت به صفحه اصلی ${siteSettings.brandNameFa || siteSettings.brandNameEn || 'dotVisionX'}`
                : `Back to ${siteSettings.brandNameEn || siteSettings.brandNameFa || 'dotVisionX'} home`
            }
          >
            <img
              src={resolveSiteBrandLogo(siteSettings)}
              alt={`${isFa ? 'لوگوی' : 'Logo of'} ${isFa ? (siteSettings.brandNameFa || siteSettings.brandNameEn || 'dotVisionX') : (siteSettings.brandNameEn || siteSettings.brandNameFa || 'dotVisionX')}`}
              width={40}
              height={40}
              decoding="async"
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-full object-cover border border-[#dce4db] shrink-0"
            />
            <span className="hidden sm:inline">
              {isFa ? (siteSettings.brandNameFa || siteSettings.brandNameEn || 'dotVisionX') : (siteSettings.brandNameEn || siteSettings.brandNameFa || 'dotVisionX')}
            </span>
          </a>
          <nav aria-label={isFa ? 'بخش‌های پاساژ' : 'Mall sections'} className="hidden items-center gap-5 text-xs font-bold text-[#617068] md:flex">
            {showCategoriesSection && (
              <a href="#categories" className="hover:text-[#263c35] whitespace-nowrap">
                {isFa ? 'دسته‌ها' : 'Categories'}
              </a>
            )}
            {showBrandsSection && (
              <a href="#brands" className="hover:text-[#263c35] whitespace-nowrap">
                {isFa ? 'فروشگاه‌ها' : 'Stores'}
              </a>
            )}
            <a href="#best-products" className="hover:text-[#263c35] whitespace-nowrap">
              {isFa ? 'برترین‌ها' : 'Top Rated'}
            </a>
            <a href="/contact" onClick={(e) => handleLinkClick('/contact', e)} className="hover:text-[#263c35] whitespace-nowrap">
              {isFa ? 'تماس' : 'Contact'}
            </a>
          </nav>

          <TopHeaderTools language={language} onOpenCart={onOpenCart} />
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 pb-16 pt-6 sm:px-8 sm:pt-9 lg:px-12">
        <DecorHero onSelectCategory={onSelectCategory} onOpenStudio={onOpenStudio} />

        {/* 1. CATEGORIES SECTION (Mobile 2x2 showing 4 items at once + Large Scrollbar + View All button; Desktop 4-up) */}
        {showCategoriesSection && (
          <section id="categories" className="scroll-mt-24 pt-14 sm:pt-20">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <span className="text-xs font-bold text-[#a18b67]">
                  {isFa ? 'انتخاب از میان دسته‌ها' : 'Browse by Category'}
                </span>
                <h2 className="mt-3 text-2xl font-black sm:text-3xl">
                  {isFa ? 'دنبال چه محصولی هستید؟' : 'What Are You Looking For?'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[#78877e]">
                  {isFa
                    ? 'از بین محصولات فروشگاه‌های همکار، دسته دلخواهتان را انتخاب کنید.'
                    : 'Choose a category from our verified partner stores and try items live in your space.'}
                </p>
              </div>
              <Layers3 className="hidden text-[#9aae9e] sm:block" size={28} aria-hidden="true" />
            </div>

            {loading && nonEmptyCategories.length === 0 ? (
              <p className="mt-7 rounded-2xl bg-white p-6 text-sm text-[#78877e]" role="status">
                {isFa ? 'در حال دریافت دسته‌بندی‌ها...' : 'Loading categories...'}
              </p>
            ) : (
              <CategoryCarousel
                count={nonEmptyCategories.length}
                onViewAllCategories={() => setShowAllCategoriesModal(true)}
              >
                {nonEmptyCategories.map((cat) => {
                  const sources = images.category(cat.slug);
                  const baseTypeInfo = BASE_TYPE_LABELS.find((b) => b.id === cat.baseType);
                  const fallbackDesc = isFa ? (baseTypeInfo?.fa || '') : (baseTypeInfo?.en || baseTypeInfo?.fa || '');
                  const desc = isFa ? (cat.descriptionFa || fallbackDesc) : (cat.descriptionEn || fallbackDesc);
                  const catName = getCategoryTitle(cat);
                  return (
                    <button
                      type="button"
                      key={cat.slug}
                      onClick={() => onSelectCategory(cat.slug)}
                      className="group flex flex-col w-full snap-start overflow-hidden rounded-[20px] border border-[#e6e9e2] bg-white text-start transition sm:w-[calc(33.333%-11px)] sm:shrink-0 lg:w-[calc(25%-12px)] hover:-translate-y-1 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8a7651] cursor-pointer"
                    >
                      <span className="relative block h-28 w-full shrink-0 overflow-hidden bg-[#e9eee7] sm:h-48">
                        <span className="flex h-full w-full items-center justify-center">
                          <PreviewImage sources={sources} fallback="category" label={catName} />
                        </span>
                        <span className="absolute end-2.5 top-2.5 rounded-full bg-white/90 p-1.5 sm:p-2 text-[#40574b]">
                          <CornerArrow size={14} aria-hidden="true" />
                        </span>
                      </span>
                      <span className="block w-full shrink-0 p-3 sm:p-5 bg-white">
                        <span className="block text-xs font-black sm:text-base leading-snug text-[#1e2a24]">{catName}</span>
                        <span className="mt-1 sm:mt-2 block text-[11px] sm:text-xs leading-5 sm:leading-6 text-[#8a978f] line-clamp-2">
                          {desc}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </CategoryCarousel>
            )}
          </section>
        )}

        {/* 2. STORES SECTION (Mobile 4 items 2x2, Desktop 8 items 2x4 + centered View All Stores button) */}
        {showBrandsSection && (
          <section id="brands" className="scroll-mt-24 pt-16 sm:pt-20">
            <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
              <div>
                <span className="text-xs font-bold text-[#a18b67]">
                  {isFa ? 'گردشی در پاساژ' : 'Walk the Mall'}
                </span>
                <h2 className="mt-3 text-2xl font-black sm:text-3xl">
                  {isFa ? 'از فروشگاه‌ها دیدن کنید' : 'Explore Partner Stores'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[#78877e]">
                  {isFa
                    ? 'غرفه‌ها و محصولات برندهای همکار را از نزدیک بشناسید.'
                    : 'Discover verified ateliers, workshops, and curated showrooms.'}
                </p>
              </div>
              <label className="relative block w-full sm:w-64">
                <span className="sr-only">{isFa ? 'جست‌وجوی فروشگاه' : 'Search stores'}</span>
                <Search
                  size={17}
                  className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-[#8b9a91]"
                  aria-hidden="true"
                />
                <input
                  value={search}
                  maxLength={INPUT_LIMITS.search}
                  onChange={(event) => {
                    setSearch(sanitizeTypedInput(event.target.value, { maxLength: INPUT_LIMITS.search }));
                    setBrandPage(0);
                  }}
                  placeholder={isFa ? 'جست‌وجوی فروشگاه' : 'Search stores'}
                  className="w-full rounded-full border border-[#dfe5dd] bg-white py-3 ps-11 pe-4 text-sm outline-none focus:border-[#708f7c]"
                />
              </label>
            </div>

            {loading ? (
              <p className="mt-7 rounded-2xl bg-white p-6 text-sm text-[#78877e]" role="status">
                {isFa ? 'در حال دریافت فروشگاه‌ها...' : 'Loading stores...'}
              </p>
            ) : brands.length === 0 ? (
              <p
                className="mt-7 rounded-2xl border border-dashed border-[#d9e1d8] bg-white p-6 text-sm leading-7 text-[#78877e]"
                role="status"
              >
                {isFa ? 'فروشگاهی با این نام پیدا نشد.' : 'No stores matched that search.'}
              </p>
            ) : (
              <div
                onMouseEnter={() => setBrandsInteracting(true)}
                onMouseLeave={() => setBrandsInteracting(false)}
                onFocus={() => setBrandsInteracting(true)}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setBrandsInteracting(false);
                }}
                onTouchStart={(event) => {
                  const touch = event.touches[0];
                  touchStart.current = { x: touch.clientX, y: touch.clientY };
                  setBrandsPaused(true);
                }}
                onTouchEnd={(event) => {
                  const touch = event.changedTouches[0];
                  if (
                    touchStart.current &&
                    Math.abs(touch.clientX - touchStart.current.x) > 50 &&
                    Math.abs(touch.clientX - touchStart.current.x) >
                      Math.abs(touch.clientY - touchStart.current.y)
                  ) {
                    const swipeStep = isFa
                      ? (touch.clientX > touchStart.current.x ? 1 : -1)
                      : (touch.clientX < touchStart.current.x ? 1 : -1);
                    setBrandPage((currentBrandPage + swipeStep + brandPages) % brandPages);
                  }
                  touchStart.current = null;
                }}
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`${currentBrandPage}-${brandsPerPage}`}
                    initial={{ opacity: 0, x: reducedMotion ? 0 : (isFa ? -12 : 12) }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: reducedMotion ? 0 : (isFa ? 12 : -12) }}
                    transition={{ duration: reducedMotion ? 0 : 0.2 }}
                    className="mt-7 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
                  >
                    {brands
                      .slice(currentBrandPage * brandsPerPage, currentBrandPage * brandsPerPage + brandsPerPage)
                      .map((brand) => {
                        const brandLabel = getBrandTitle(brand);
                        const sources = images.seller(brand.uid, brand.displayName);
                        return (
                          <button
                            type="button"
                            key={brand.uid}
                            onClick={() => onSelectBrand(brand.displayName)}
                            className="group overflow-hidden rounded-[22px] border border-[#e6e9e2] bg-white text-start transition hover:-translate-y-1 hover:shadow-lg cursor-pointer"
                          >
                            <span className="relative flex h-32 items-center justify-center overflow-hidden bg-[#e9eee7] sm:h-44">
                              <PreviewImage sources={sources} fallback="store" label={brandLabel} />
                            </span>
                            <span className="flex items-center gap-2.5 sm:gap-3 p-3 sm:p-4">
                              <span className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#f2f5ef]">
                                {brand.companyLogo ? (
                                  <ResponsiveImage
                                    src={brand.companyLogo}
                                    alt=""
                                    widths={[160, 320]}
                                    defaultWidth={160}
                                    sizes="40px"
                                    onError={(event) => {
                                      logImageError(brand.companyLogo || '', 'logo', brandLabel);
                                      event.currentTarget.style.visibility = 'hidden';
                                    }}
                                    className="h-full w-full object-contain p-1"
                                  />
                                ) : (
                                  <Store size={18} className="text-[#829989]" aria-hidden="true" />
                                )}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-xs sm:text-sm font-black">
                                  {brandLabel}
                                </span>
                                <span className="mt-0.5 sm:mt-1 block truncate text-[11px] sm:text-xs text-[#91a096]">
                                  {brand.companySlogan || (isFa ? 'مشاهده غرفه' : 'Visit showroom')}
                                </span>
                              </span>
                              <DirectionalArrow size={15} className="shrink-0 text-[#9aada0]" aria-hidden="true" />
                            </span>
                          </button>
                        );
                      })}
                  </motion.div>
                </AnimatePresence>

                <div className="mt-5 space-y-3">
                  {brandPages > 1 && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-[#78877e] tabular-nums" aria-live="polite">
                        {isFa
                          ? `صفحه ${formatLocalizedNumber(currentBrandPage + 1, language)} از ${formatLocalizedNumber(brandPages, language)}`
                          : `Page ${formatLocalizedNumber(currentBrandPage + 1, language)} of ${formatLocalizedNumber(brandPages, language)}`}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setBrandsPaused((value) => !value)}
                          aria-label={
                            brandsPaused
                              ? (isFa ? 'پخش خودکار فروشگاه‌ها' : 'Resume store rotation')
                              : (isFa ? 'توقف چرخش فروشگاه‌ها' : 'Pause store rotation')
                          }
                          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#d7ded7] bg-white text-[#304b3d] hover:bg-[#edf2ea] transition cursor-pointer"
                        >
                          {brandsPaused ? <Play size={15} /> : <Pause size={15} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setBrandsPaused(true);
                            setBrandPage((currentBrandPage - 1 + brandPages) % brandPages);
                          }}
                          aria-label={isFa ? 'صفحه قبلی فروشگاه‌ها' : 'Previous stores page'}
                          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#d7ded7] bg-white text-[#304b3d] hover:bg-[#edf2ea] transition cursor-pointer"
                        >
                          <PrevChevron size={18} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setBrandsPaused(true);
                            setBrandPage((currentBrandPage + 1) % brandPages);
                          }}
                          aria-label={isFa ? 'صفحه بعدی فروشگاه‌ها' : 'Next stores page'}
                          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#d7ded7] bg-white text-[#304b3d] hover:bg-[#edf2ea] transition cursor-pointer"
                        >
                          <NextChevron size={18} />
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAllStoresModal(true)}
                      className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#304b3d] bg-white px-6 py-2 text-xs font-black text-[#304b3d] shadow-xs hover:bg-[#304b3d] hover:text-white transition cursor-pointer"
                    >
                      <Store size={15} />
                      <span>
                        {isFa
                          ? `مشاهده همه فروشگاه‌ها (${formatLocalizedNumber(allActiveBrands.length, language)})`
                          : `View All Stores (${formatLocalizedNumber(allActiveBrands.length, language)})`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* 3. FEATURED / TOP PRODUCTS GRID (Desktop 2 rows of 4 just like Stores; Mobile 2x2) */}
        <section id="best-products" className="scroll-mt-24 pt-16 sm:pt-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-bold text-[#a18b67]">
                {isFa ? 'از غرفه‌های همکار' : 'From Partner Showrooms'}
              </span>
              <h2 className="mt-3 text-2xl font-black sm:text-3xl">
                {isFa ? 'محصولات با بالاترین امتیاز' : 'Top-Rated Products'}
              </h2>
              <p className="mt-2 text-sm leading-7 text-[#78877e]">
                {isFa
                  ? 'منتخب محبوب‌ترین طرح‌ها برای مشاهده مشخصات و پرو در فضای واقعی.'
                  : 'Curated community favorites ready for specs inspection and live room preview.'}
              </p>
            </div>
          </div>

          {displayedHomepageProducts.length > 0 ? (
            <div className="mt-7 space-y-5">
              <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                {displayedHomepageProducts.map((product) => {
                  const disc = resolveEffectiveDiscount(product, storeCollections);
                  const rules = resolveProductOrderingRules(product, categories);
                  const catDef = resolveCategoryDef(getEffectiveProductCategorySlug(product, categories), categories);
                  const hasPrice =
                    product.price != null && Number.isFinite(Number(product.price)) && Number(product.price) > 0;
                  const pTitle = getProductTitle(product);
                  const pDesc = getProductDesc(product);
                  const catLabel = catDef ? (isFa ? (catDef.nameFa || catDef.nameEn) : (catDef.nameEn || catDef.nameFa)) : '';
                  return (
                    <button
                      type="button"
                      key={product.id}
                      onClick={() => onOpenProduct(product)}
                      className="group relative flex flex-col overflow-hidden rounded-[22px] border border-[#e6e9e2] bg-white text-start transition hover:-translate-y-1 hover:shadow-lg cursor-pointer"
                    >
                      {!rules.priceInquiryOnly && disc.hasDiscount && (
                        <span className="absolute start-2.5 top-2.5 z-10 rounded-lg bg-rose-600 px-2 py-0.5 text-[10px] font-black text-white shadow-sm tabular-nums">
                          {isFa
                            ? `${formatLocalizedNumber(disc.discountPercent, language)}٪ تخفیف`
                            : `${formatLocalizedNumber(disc.discountPercent, language)}% OFF`}
                        </span>
                      )}
                      {catLabel && (
                        <span className="absolute end-2.5 top-2.5 z-10 rounded-lg border border-[#dce4db] bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#304b3d] backdrop-blur-xs">
                          {catLabel}
                        </span>
                      )}
                      <span className="relative flex aspect-square w-full items-center justify-center overflow-hidden bg-[#e9eee7]">
                        <PreviewImage sources={[product.imageUrl]} fallback="category" label={pTitle} />
                      </span>
                      <span className="flex flex-1 flex-col justify-between p-3.5 sm:p-4">
                        <span>
                          <span className="block truncate text-[11px] font-medium text-[#78877e]">
                            {product.sellerName ||
                              (isFa
                                ? `غرفه همکار ${siteSettings.brandNameFa || 'dotVisionX'}`
                                : `Partner Showroom · ${siteSettings.brandNameEn || 'dotVisionX'}`)}
                          </span>
                          <span className="mt-1 block truncate text-xs sm:text-sm font-black text-[#1e2a24]">
                            {pTitle}
                          </span>
                          {pDesc && (
                            <span className="mt-1.5 block text-[11px] leading-5 text-[#697870] line-clamp-2">
                              {pDesc}
                            </span>
                          )}
                        </span>
                        {rules.priceInquiryOnly || !hasPrice ? (
                          <span className="mt-2 inline-block self-start rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                            {isFa ? 'استعلام قیمت' : 'Price on inquiry'}
                          </span>
                        ) : disc.hasDiscount && disc.finalPrice != null ? (
                          <span className="mt-2 block text-xs font-black text-rose-700 tabular-nums">
                            {formatLocalizedPrice(disc.finalPrice, language)}
                          </span>
                        ) : (
                          <span className="mt-2 block text-xs font-bold text-[#304b3d] tabular-nums">
                            {formatLocalizedPrice(Number(product.price), language)}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={onOpenBestProducts}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#304b3d] bg-white px-6 py-2 text-xs font-black text-[#304b3d] shadow-xs hover:bg-[#304b3d] hover:text-white transition cursor-pointer"
                >
                  <span>{isFa ? 'مشاهده همه محصولات برتر' : 'View All Top-Rated Products'}</span>
                  <DirectionalArrow size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-5 text-sm text-[#78877e]">
              {loading
                ? (isFa ? 'در حال دریافت محصولات…' : 'Loading products…')
                : (isFa ? 'در حال حاضر تصویری برای نمایش وجود ندارد.' : 'No featured products available yet.')}
            </p>
          )}
        </section>

        {/* 4. RECENTLY VIEWED PRODUCTS (Persisted locally per shopper) */}
        {recentProducts.length > 0 && (
          <section id="recently-viewed" className="scroll-mt-24 pt-14 sm:pt-16">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <span className="text-xs font-bold text-[#a18b67]">
                  {isFa ? 'ادامه بررسی انتخاب‌های شما' : 'Continue Browsing'}
                </span>
                <h2 className="mt-2 text-2xl font-black sm:text-3xl">
                  {isFa ? 'بازدیدهای اخیر شما' : 'Recently Viewed'}
                </h2>
                <p className="mt-2 text-sm leading-7 text-[#78877e]">
                  {isFa
                    ? 'طرح‌ها و محصولاتی که اخیراً مشاهده کرده‌اید برای دسترسی سریع و مقایسه آسان‌تر.'
                    : 'Designs and pieces you recently inspected for quick access and easy comparison.'}
                </p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {recentProducts.map((product) => {
                const disc = resolveEffectiveDiscount(product, storeCollections);
                const rules = resolveProductOrderingRules(product, categories);
                const catDef = resolveCategoryDef(getEffectiveProductCategorySlug(product, categories), categories);
                const hasPrice =
                  product.price != null && Number.isFinite(Number(product.price)) && Number(product.price) > 0;
                const pTitle = getProductTitle(product);
                const pDesc = getProductDesc(product);
                const catLabel = catDef ? (isFa ? (catDef.nameFa || catDef.nameEn) : (catDef.nameEn || catDef.nameFa)) : '';
                return (
                  <button
                    type="button"
                    key={product.id}
                    onClick={() => onOpenProduct(product)}
                    className="group relative flex flex-col overflow-hidden rounded-[22px] border border-[#e6e9e2] bg-white text-start transition hover:-translate-y-1 hover:shadow-lg cursor-pointer"
                  >
                    {catLabel && (
                      <span className="absolute end-2.5 top-2.5 z-10 rounded-lg border border-[#dce4db] bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#304b3d]">
                        {catLabel}
                      </span>
                    )}
                    <span className="relative flex aspect-square w-full items-center justify-center overflow-hidden bg-[#e9eee7]">
                      <PreviewImage sources={[product.imageUrl]} fallback="category" label={pTitle} />
                    </span>
                    <span className="flex flex-1 flex-col justify-between p-3.5 sm:p-4">
                      <span>
                        <span className="block truncate text-[11px] font-medium text-[#78877e]">
                          {product.sellerName ||
                            (isFa ? (siteSettings.brandNameFa || 'dotVisionX') : (siteSettings.brandNameEn || 'dotVisionX'))}
                        </span>
                        <span className="mt-1 block truncate text-xs sm:text-sm font-black text-[#1e2a24]">
                          {pTitle}
                        </span>
                        {pDesc && (
                          <span className="mt-1.5 block text-[11px] leading-5 text-[#697870] line-clamp-2">
                            {pDesc}
                          </span>
                        )}
                      </span>
                      {rules.priceInquiryOnly || !hasPrice ? (
                        <span className="mt-2 inline-block self-start rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                          {isFa ? 'استعلام قیمت' : 'Price on inquiry'}
                        </span>
                      ) : disc.hasDiscount && disc.finalPrice != null ? (
                        <span className="mt-2 block text-xs font-black text-rose-700 tabular-nums">
                          {formatLocalizedPrice(disc.finalPrice, language)}
                        </span>
                      ) : (
                        <span className="mt-2 block text-xs font-bold text-[#304b3d] tabular-nums">
                          {formatLocalizedPrice(Number(product.price), language)}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Modal: View All Categories */}
      {showAllCategoriesModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setShowAllCategoriesModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label={isFa ? 'همه دسته‌بندی‌ها' : 'All categories'}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-[26px] border border-[#dce4db] bg-[#f7f6f2] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e7df] bg-white px-5 py-4">
              <div>
                <h3 className="text-base font-black text-[#1e2a24]">
                  {isFa ? 'تمام دسته‌بندی‌های پاساژ' : 'All Mall Categories'}
                </h3>
                <p className="mt-0.5 text-xs text-[#78877e] tabular-nums">
                  {isFa
                    ? `${formatLocalizedNumber(modalFilteredCategories.length, language)} از ${formatLocalizedNumber(sortedAlphabeticalCategories.length, language)} دسته‌بندی (مرتب‌سازی الفبایی)`
                    : `${formatLocalizedNumber(modalFilteredCategories.length, language)} of ${formatLocalizedNumber(sortedAlphabeticalCategories.length, language)} categories (alphabetical)`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search
                    size={15}
                    className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-[#8b9a91]"
                  />
                  <input
                    value={allCategoriesSearch}
                    maxLength={INPUT_LIMITS.search}
                    onChange={(e) =>
                      setAllCategoriesSearch(sanitizeTypedInput(e.target.value, { maxLength: INPUT_LIMITS.search }))
                    }
                    placeholder={isFa ? 'جستجوی دسته، محصول یا هشتگ...' : 'Search categories, products, tags...'}
                    className="h-10 w-44 sm:w-60 rounded-full border border-[#dce4db] bg-[#f7f6f2] ps-9 pe-3 text-xs outline-none focus:border-[#304b3d]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllCategoriesModal(false)}
                  aria-label={isFa ? 'بستن' : 'Close'}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[#dce4db] bg-[#f7f6f2] text-[#304b3d] hover:bg-[#edf2ea] cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {modalFilteredCategories.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#78877e]">
                {isFa
                  ? 'دسته‌بندی یا محصولی مطابق عبارت جستجو پیدا نشد.'
                  : 'No category or product matched your search.'}
              </div>
            ) : (
              <div className="grid grid-cols-2 auto-rows-max gap-3 overflow-y-auto flex-1 min-h-0 content-start p-4 sm:p-5 sm:grid-cols-3">
                {modalFilteredCategories.map((cat) => {
                  const sources = images.category(cat.slug);
                  const baseTypeInfo = BASE_TYPE_LABELS.find((b) => b.id === cat.baseType);
                  const fallbackDesc = isFa ? (baseTypeInfo?.fa || '') : (baseTypeInfo?.en || baseTypeInfo?.fa || '');
                  const desc = isFa ? (cat.descriptionFa || fallbackDesc) : (cat.descriptionEn || fallbackDesc);
                  const title = getCategoryTitle(cat);
                  return (
                    <button
                      type="button"
                      key={cat.slug}
                      onClick={() => {
                        setShowAllCategoriesModal(false);
                        onSelectCategory(cat.slug);
                      }}
                      className="group flex w-full flex-col overflow-hidden rounded-2xl border border-[#e3e9e1] bg-white text-start transition hover:border-[#304b3d] hover:shadow-md cursor-pointer"
                    >
                      <span className="block h-24 sm:h-28 w-full shrink-0 overflow-hidden bg-[#e9eee7]">
                        <span className="flex h-full w-full items-center justify-center">
                          <PreviewImage sources={sources} fallback="category" label={title} />
                        </span>
                      </span>
                      <span className="block w-full shrink-0 px-3 py-2.5 sm:px-3.5 sm:py-3 bg-white">
                        <span className="block text-xs sm:text-sm font-black leading-snug text-[#1e2a24]">{title}</span>
                        {desc && (
                          <span className="mt-1 block text-[11px] leading-4 text-[#78877e] line-clamp-2">{desc}</span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: View All Stores */}
      {showAllStoresModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setShowAllStoresModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label={isFa ? 'همه فروشگاه‌ها' : 'All stores'}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-[26px] border border-[#dce4db] bg-[#f7f6f2] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="border-b border-[#e2e7df] bg-white px-5 py-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-[#1e2a24]">
                    {isFa ? 'تمام فروشگاه‌ها و برندهای همکار' : 'All Partner Stores & Brands'}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#78877e] tabular-nums">
                    {isFa
                      ? `${formatLocalizedNumber(modalFilteredBrands.length, language)} از ${formatLocalizedNumber(allActiveBrands.length, language)} غرفه فعال`
                      : `${formatLocalizedNumber(modalFilteredBrands.length, language)} of ${formatLocalizedNumber(allActiveBrands.length, language)} active stores`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search
                      size={15}
                      className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-[#8b9a91]"
                    />
                    <input
                      value={allStoresSearch}
                      maxLength={INPUT_LIMITS.search}
                      onChange={(e) =>
                        setAllStoresSearch(sanitizeTypedInput(e.target.value, { maxLength: INPUT_LIMITS.search }))
                      }
                      placeholder={isFa ? 'جستجوی فروشگاه، کالا، دسته یا هشتگ...' : 'Search stores, products, categories...'}
                      className="h-10 w-48 sm:w-64 rounded-full border border-[#dce4db] bg-[#f7f6f2] ps-9 pe-3 text-xs outline-none focus:border-[#304b3d]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAllStoresModal(false)}
                    aria-label={isFa ? 'بستن' : 'Close'}
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-[#dce4db] bg-[#f7f6f2] text-[#304b3d] hover:bg-[#edf2ea] cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Category Filter Strip inside View All Stores */}
              {sortedAlphabeticalCategories.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
                  <button
                    type="button"
                    onClick={() => setSelectedModalStoreCat(null)}
                    className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                      !selectedModalStoreCat
                        ? 'border-[#304b3d] bg-[#304b3d] text-white'
                        : 'border-[#dce4db] bg-[#f7f6f2] text-[#4c5e56] hover:border-[#304b3d]'
                    }`}
                  >
                    {isFa ? 'همه دسته‌ها' : 'All categories'}
                  </button>
                  {sortedAlphabeticalCategories.map((cat) => {
                    const active = selectedModalStoreCat === cat.slug;
                    return (
                      <button
                        type="button"
                        key={cat.slug}
                        onClick={() => setSelectedModalStoreCat(active ? null : cat.slug)}
                        className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                          active
                            ? 'border-[#304b3d] bg-[#304b3d] text-white'
                            : 'border-[#dce4db] bg-[#f7f6f2] text-[#4c5e56] hover:border-[#304b3d]'
                        }`}
                      >
                        {getCategoryTitle(cat)}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {modalFilteredBrands.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#78877e]">
                {isFa
                  ? 'فروشگاهی با این دسته‌بندی یا عبارت جستجو یافت نشد.'
                  : 'No stores matched that category or search term.'}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 overflow-y-auto p-5 sm:grid-cols-3 lg:grid-cols-4">
                {modalFilteredBrands.map((brand) => {
                  const brandLabel = getBrandTitle(brand);
                  return (
                    <button
                      type="button"
                      key={brand.uid}
                      onClick={() => {
                        setShowAllStoresModal(false);
                        onSelectBrand(brand.displayName);
                      }}
                      className="group overflow-hidden rounded-2xl border border-[#e3e9e1] bg-white text-center transition hover:border-[#304b3d] hover:shadow-md cursor-pointer flex flex-col"
                    >
                      <span className="flex h-28 w-full items-center justify-center overflow-hidden border-b border-[#edf1eb] bg-white p-3">
                        {brand.companyLogo ? (
                          <ResponsiveImage
                            src={brand.companyLogo}
                            alt={brandLabel}
                            widths={[160, 320]}
                            defaultWidth={320}
                            sizes="160px"
                            className="h-full w-full object-contain transition duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f2f5ef] text-[#6f8577]">
                            <Store size={26} strokeWidth={1.5} />
                          </div>
                        )}
                      </span>
                      <span className="block p-3 text-start w-full">
                        <span className="block truncate text-xs font-black text-[#1e2a24]">
                          {brandLabel}
                        </span>
                        <span className="mt-0.5 block truncate text-[10px] text-[#78877e]">
                          {brand.companySlogan || (isFa ? 'مشاهده غرفه و محصولات' : 'Visit showroom & catalog')}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <SiteFooter
        language={language}
        onNavigate={(path) => {
          if (onNavigate) onNavigate(path);
          else window.location.href = path;
        }}
      />
    </main>
  );
}
