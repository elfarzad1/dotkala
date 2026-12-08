import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Grid2X2,
  Heart,
  ImageOff,
  Layers,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Store,
  X,
} from 'lucide-react';
import { useAuthSession, useCatalog } from '../contexts/AuthContext';
import { getEffectiveStockStatus, isProductPubliclyVisible } from '../utils/productVisibility';
import { storePath } from '../utils/productPath';
import { useDebouncedValue } from '../utils/useDebouncedValue';
import { Category, Language } from '../types';
import { CategoryFilterKey, ProductItem, UserProfile } from '../types/database';
import {
  DEFAULT_CATEGORY_FILTERS,
  doesProductMatchCategory,
  getEffectiveProductCategorySlug,
  resolveCategoryDef,
  resolveProductOrderingRules,
} from '../utils/productCategories';
import { getMaterialsForCategory } from '../utils/hashtagHelper';
import { resolveEffectiveDiscount, isDiscountWindowActive, normalizeDiscountPercent } from '../utils/discount';
import ProductReviewsModal from './ProductReviewsModal';
import TopHeaderTools from './TopHeaderTools';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import SEO from './SEO';
import ResponsiveImage from './common/ResponsiveImage';
import { INPUT_LIMITS, sanitizeTypedInput } from '../utils/inputSanitizer';
import {
  COLOR_FILTER_OPTIONS,
  computeCatalogFacetCounts,
  computeCatalogPriceBounds,
  filterAndSortCatalogProducts,
} from '../utils/catalogFilters';
import { searchStorefrontCatalog } from '../utils/searchEngine';

interface MarketplaceCatalogProps {
  category: Category;
  language: Language;
  products: ProductItem[];
  onBack: () => void;
  onSelectCategory?: (category: Category) => void;
  onOpenProduct: (product: ProductItem) => void;
  onOpenAccount: () => void;
  onOpenCart?: () => void;
  selection?: { products: ProductItem[]; onToggle: (product: ProductItem) => void; onFinish: () => void };
  storefront?: UserProfile;
  onOpenTool?: (category: Category) => void;
}

const PAGE_SIZE = 12;

function CatalogImage({ product }: { product: ProductItem }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [product.imageUrl]);

  if (!product.imageUrl || failed) {
    return <ImageOff size={30} className="text-[#a4b2a7]" aria-hidden="true" />;
  }

  return (
    <ResponsiveImage
      src={product.imageUrl}
      alt={product.titleFa || product.titleEn || ''}
      widths={[320, 480, 640]}
      defaultWidth={480}
      sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
      proxyFallback
      referrerPolicy="no-referrer"
      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
      onAllFailed={() => {
        console.warn('[dotVisionX image] Catalog product image failed', { productId: product.id });
        setFailed(true);
      }}
    />
  );
}

interface CollectionInfo {
  title: string;
  productIds: string[];
  count: number;
  previewImages: string[];
  minPrice?: number;
  maxPrice?: number;
  materials: string[];
  activeDiscountPercent?: number;
}

export default function MarketplaceCatalog({
  category,
  language,
  products,
  onBack,
  onSelectCategory,
  onOpenProduct,
  onOpenCart,
  selection,
  storefront,
  onOpenTool,
}: MarketplaceCatalogProps) {
  const { favorites, favoriteIdSet, toggleFavorite } = useAuthSession();
  const {
    allUserProfiles,
    suspendedSellerIdsSet,
    brandFilter,
    clearBrandFilter,
    categories,
    activeCategories,
    storeCollections: authStoreCollections,
  } = useCatalog();
  const isFa = language === 'fa';
  const isHeaderVisible = useScrollHeaderVisible(storefront?.uid || category);
  const approvedProducts = useMemo(
    () => products.filter(p => isProductPubliclyVisible(p, suspendedSellerIdsSet)),
    [products, suspendedSellerIdsSet]
  );

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 160);
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [reviewProduct, setReviewProduct] = useState<ProductItem | null>(null);
  const categoryFromPath = (): Category | null => {
    if (!storefront) return null;
    const cleanPath = window.location.pathname.replace(/\/+$/, '');
    const lastSeg = cleanPath.split('/').pop()?.toLowerCase() || '';
    const matched = categories.find(c => c.slug.toLowerCase() === lastSeg);
    return matched ? matched.slug : null;
  };
  const [storeCategory, setStoreCategory] = useState<Category | null>(categoryFromPath);
  useEffect(() => {
    const sync = () => setStoreCategory(categoryFromPath());
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, [storefront?.uid, categories]);
  const [collection, setCollection] = useState('');
  const [showAllProducts, setShowAllProducts] = useState(false);
  const [selectedSellers, setSelectedSellers] = useState<string[]>([]);
  const [weave, setWeave] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedMaterial, setSelectedMaterial] = useState('');
  const [selectedHashtag, setSelectedHashtag] = useState('');
  const [minWidth, setMinWidth] = useState('');
  const [minHeight, setMinHeight] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [minPriceFilter, setMinPriceFilter] = useState<number | null>(null);
  const [maxPriceFilter, setMaxPriceFilter] = useState<number | null>(null);
  const [isFiltersExpanded, setIsFiltersExpanded] = useState<boolean>(false);

  const catalogSectionRef = useRef<HTMLDivElement | null>(null);
  const collectionsSectionRef = useRef<HTMLDivElement | null>(null);

  // Extract collections from official store_collections + legacy tags fallback in O(N + C)
  const storeCollections = useMemo<CollectionInfo[]>(() => {
    const map = new Map<string, CollectionInfo>();

    const sellerOfficialCollections = storefront
      ? authStoreCollections
          .filter(c => c.sellerId === storefront.uid)
          .sort((a, b) => a.sortOrder - b.sortOrder)
      : authStoreCollections;

    const officialById = new Set(sellerOfficialCollections.map(c => c.id));
    const officialNamesLower = new Set(
      sellerOfficialCollections.flatMap(c => [c.nameFa.toLowerCase(), (c.nameEn || '').toLowerCase()].filter(Boolean))
    );

    const byCollectionId = new Map<string, ProductItem[]>();
    const byCollectionTag = new Map<string, ProductItem[]>();
    const effectivePriceById = new Map<string, number>();

    for (const p of approvedProducts) {
      effectivePriceById.set(p.id, resolveEffectiveDiscount(p, authStoreCollections).finalPrice || 0);
      if (p.collectionId) {
        const list = byCollectionId.get(p.collectionId) || [];
        list.push(p);
        byCollectionId.set(p.collectionId, list);
      }
      if (Array.isArray(p.tags)) {
        for (const tag of p.tags) {
          if (tag.toLowerCase().startsWith('collection:')) {
            const key = tag.slice('collection:'.length).trim().toLowerCase();
            if (!key) continue;
            const list = byCollectionTag.get(key) || [];
            list.push(p);
            byCollectionTag.set(key, list);
          }
        }
      }
    }

    for (const col of sellerOfficialCollections) {
      const seen = new Set<string>();
      const colProducts: ProductItem[] = [];
      for (const p of byCollectionId.get(col.id) || []) {
        if (!seen.has(p.id)) {
          seen.add(p.id);
          colProducts.push(p);
        }
      }
      for (const p of byCollectionTag.get(col.nameFa.toLowerCase()) || []) {
        if (!seen.has(p.id)) {
          seen.add(p.id);
          colProducts.push(p);
        }
      }
      if (col.nameEn) {
        for (const p of byCollectionTag.get(col.nameEn.toLowerCase()) || []) {
          if (!seen.has(p.id)) {
            seen.add(p.id);
            colProducts.push(p);
          }
        }
      }

      if (colProducts.length > 0 || storefront) {
        const title = isFa ? col.nameFa : col.nameEn || col.nameFa;
        const prices: number[] = [];
        const previewImages: string[] = [];
        const materialsSet = new Set<string>();
        const productIds: string[] = [];
        for (const item of colProducts) {
          productIds.push(item.id);
          const pr = effectivePriceById.get(item.id) || 0;
          if (pr > 0) prices.push(pr);
          if (item.imageUrl && previewImages.length < 3) previewImages.push(item.imageUrl);
          if (item.material) materialsSet.add(item.material);
        }
        const colPct = normalizeDiscountPercent(col.discountPercent);
        const colActive = colPct > 0 && isDiscountWindowActive(colPct, col.discountStartsAt, col.discountEndsAt);
        map.set(title, {
          title,
          productIds,
          count: colProducts.length,
          previewImages,
          materials: Array.from(materialsSet),
          minPrice: prices.length > 0 ? Math.min(...prices) : undefined,
          maxPrice: prices.length > 0 ? Math.max(...prices) : undefined,
          activeDiscountPercent: colActive ? colPct : undefined,
        });
      }
    }

    for (const product of approvedProducts) {
      if (product.collectionId && officialById.has(product.collectionId)) {
        continue;
      }
      const colTags = (product.tags || [])
        .filter(tag => tag.startsWith('collection:'))
        .map(tag => tag.slice('collection:'.length).trim())
        .filter(col => Boolean(col) && !officialNamesLower.has(col.toLowerCase()));

      const effectiveItemPrice = effectivePriceById.get(product.id) || 0;

      for (const col of colTags) {
        const existing: CollectionInfo = map.get(col) || {
          title: col,
          productIds: [],
          count: 0,
          previewImages: [],
          materials: [],
        };
        existing.count++;
        existing.productIds.push(product.id);
        if (product.imageUrl && existing.previewImages.length < 3 && !existing.previewImages.includes(product.imageUrl)) {
          existing.previewImages.push(product.imageUrl);
        }
        if (product.material && !existing.materials.includes(product.material)) {
          existing.materials.push(product.material);
        }
        if (effectiveItemPrice > 0) {
          existing.minPrice = existing.minPrice ? Math.min(existing.minPrice, effectiveItemPrice) : effectiveItemPrice;
          existing.maxPrice = existing.maxPrice ? Math.max(existing.maxPrice, effectiveItemPrice) : effectiveItemPrice;
        }
        map.set(col, existing);
      }
    }

    // If seller has no explicit official collections or 'collection:' tags, derive thematic collections from materials
    if (storefront && map.size === 0 && approvedProducts.length > 0) {
      const byMaterial = new Map<string, ProductItem[]>();
      for (const p of approvedProducts) {
        const key = p.material || (p.tags && p.tags[0]) || 'محصولات اصلی';
        const list = byMaterial.get(key) || [];
        list.push(p);
        byMaterial.set(key, list);
      }
      for (const [matName, items] of byMaterial.entries()) {
        const title = isFa ? `کالکشن آثار ${matName}` : `${matName} Collection`;
        const prices = items
          .map(i => effectivePriceById.get(i.id) || 0)
          .filter(p => p > 0);
        map.set(title, {
          title,
          productIds: items.map(item => item.id),
          count: items.length,
          previewImages: items.slice(0, 3).map(i => i.imageUrl).filter(Boolean),
          materials: [matName],
          minPrice: prices.length > 0 ? Math.min(...prices) : undefined,
          maxPrice: prices.length > 0 ? Math.max(...prices) : undefined,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [approvedProducts, isFa, storefront, authStoreCollections]);

  // Calculate live item counts per dynamic category
  const categoryStats = useMemo(() => {
    const counts: Record<string, { count: number; sampleImage?: string }> = {};
    for (const c of activeCategories) {
      counts[c.slug] = { count: 0 };
    }

    for (const p of approvedProducts) {
      const slug = getEffectiveProductCategorySlug(p, categories);
      if (!counts[slug]) counts[slug] = { count: 0 };
      counts[slug].count++;
      if (!counts[slug].sampleImage && p.imageUrl) {
        counts[slug].sampleImage = p.imageUrl;
      }
    }
    return counts;
  }, [approvedProducts, categories, activeCategories]);

  const activeCategorySlug = storefront ? storeCategory : category;
  const currentCategory = useMemo(
    () => (activeCategorySlug ? resolveCategoryDef(String(activeCategorySlug), categories) : undefined),
    [activeCategorySlug, categories]
  );
  const activeFilters: CategoryFilterKey[] = useMemo(
    () => (currentCategory?.filtersConfig ?? DEFAULT_CATEGORY_FILTERS),
    [currentCategory]
  );
  const categoryMaterials = useMemo(
    () => (activeCategorySlug ? getMaterialsForCategory(String(activeCategorySlug), categories) : []),
    [activeCategorySlug, categories]
  );
  const categoryHashtags = useMemo(() => currentCategory?.hashtags || [], [currentCategory]);

  const sellers = useMemo(() => allUserProfiles.filter(profile => profile.role === 'seller' && !profile.isSuspended), [allUserProfiles]);

  // Featured 4-6 products for the curated preview
  const featuredProducts = useMemo(() => {
    if (approvedProducts.length <= 6) return approvedProducts;
    return [...approvedProducts]
      .sort((a, b) => {
        const pa = resolveEffectiveDiscount(a, authStoreCollections).finalPrice ?? (a.price || 0);
        const pb = resolveEffectiveDiscount(b, authStoreCollections).finalPrice ?? (b.price || 0);
        return pb - pa;
      })
      .slice(0, 6);
  }, [approvedProducts, authStoreCollections]);

  const selectedSellerIdSet = useMemo(() => new Set(selectedSellers), [selectedSellers]);
  const selectedCollectionProductIdSet = useMemo(() => {
    if (!collection) return null;
    const matched = storeCollections.find(item => item.title === collection);
    return new Set(matched?.productIds || []);
  }, [collection, storeCollections]);
  const selectionIdSet = useMemo(
    () => new Set((selection?.products || []).map(item => item.id)),
    [selection?.products]
  );

  const categoryScopedProducts = useMemo(
    () =>
      approvedProducts.filter((product) =>
        storefront && !storeCategory
          ? true
          : doesProductMatchCategory(product, String(storeCategory || category), categories)
      ),
    [approvedProducts, storefront, storeCategory, category, categories]
  );

  const facetCounts = useMemo(
    () => computeCatalogFacetCounts(categoryScopedProducts),
    [categoryScopedProducts]
  );

  const priceBounds = useMemo(
    () => computeCatalogPriceBounds(categoryScopedProducts, authStoreCollections),
    [categoryScopedProducts, authStoreCollections]
  );

  // Filtered products list
  const filtered = useMemo(
    () =>
      filterAndSortCatalogProducts(
        categoryScopedProducts,
        {
          search: debouncedSearch,
          sellerIds: storefront ? undefined : selectedSellerIdSet,
          weave,
          color: selectedColor,
          material: selectedMaterial,
          hashtag: selectedHashtag,
          minWidth: minWidth ? Number(minWidth) : null,
          minHeight: minHeight ? Number(minHeight) : null,
          minPrice: minPriceFilter,
          maxPrice: maxPriceFilter,
          inStockOnly,
          collectionProductIds: selectedCollectionProductIdSet,
          sort,
        },
        authStoreCollections
      ),
    [
      categoryScopedProducts,
      storefront,
      selectedSellerIdSet,
      weave,
      selectedColor,
      selectedMaterial,
      selectedHashtag,
      minWidth,
      minHeight,
      minPriceFilter,
      maxPriceFilter,
      inStockOnly,
      selectedCollectionProductIdSet,
      debouncedSearch,
      sort,
      authStoreCollections,
    ]
  );

  const catalogFallbackProducts = useMemo(() => {
    if (filtered.length > 0 || categoryScopedProducts.length === 0) return [];
    const res = searchStorefrontCatalog({
      query: debouncedSearch || selectedColor || selectedMaterial || selectedHashtag || 'محصول',
      products: categoryScopedProducts,
      categories,
      sellers: allUserProfiles,
      articles: [],
      suspendedSellerIdsSet,
      maxProducts: 4,
    });
    if (res.matchingProducts.length > 0) return res.matchingProducts.slice(0, 4);
    if (res.closestFallbackProducts.length > 0) return res.closestFallbackProducts.slice(0, 4);
    return categoryScopedProducts.slice(0, 4);
  }, [
    filtered.length,
    categoryScopedProducts,
    debouncedSearch,
    selectedColor,
    selectedMaterial,
    selectedHashtag,
    categories,
    allUserProfiles,
    suspendedSellerIdsSet,
  ]);

  useEffect(() => {
    setPage(1);
  }, [
    category,
    selectedSellers,
    weave,
    selectedColor,
    selectedMaterial,
    selectedHashtag,
    minWidth,
    minHeight,
    minPriceFilter,
    maxPriceFilter,
    inStockOnly,
    collection,
    storefront?.uid,
    storeCategory,
    debouncedSearch,
    sort,
  ]);

  useEffect(() => {
    setSelectedColor('');
    setSelectedMaterial('');
    setSelectedHashtag('');
    setMinPriceFilter(null);
    setMaxPriceFilter(null);
  }, [category, storeCategory]);

  // If a filter is applied, automatically switch to full catalog view
  useEffect(() => {
    if (
      search ||
      collection ||
      storeCategory ||
      weave ||
      selectedColor ||
      selectedMaterial ||
      selectedHashtag ||
      minWidth ||
      minHeight ||
      inStockOnly ||
      minPriceFilter != null ||
      maxPriceFilter != null
    ) {
      setShowAllProducts(true);
    }
  }, [
    search,
    collection,
    storeCategory,
    weave,
    selectedColor,
    selectedMaterial,
    selectedHashtag,
    minWidth,
    minHeight,
    inStockOnly,
    minPriceFilter,
    maxPriceFilter,
  ]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageStartIndex = (currentPage - 1) * PAGE_SIZE;
  const visible = filtered.slice(pageStartIndex, pageStartIndex + PAGE_SIZE);
  const paginationNumbers = useMemo(() => {
    if (pageCount <= 7) {
      return Array.from({ length: pageCount }, (_, i) => i + 1);
    }
    const pages: Array<number | 'ellipsis'> = [1];
    const start = Math.max(2, currentPage - 1);
    const end = Math.min(pageCount - 1, currentPage + 1);
    if (start > 2) pages.push('ellipsis');
    for (let p = start; p <= end; p++) pages.push(p);
    if (end < pageCount - 1) pages.push('ellipsis');
    pages.push(pageCount);
    return pages;
  }, [pageCount, currentPage]);

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.max(1, Math.min(pageCount, nextPage));
    if (clamped === currentPage) return;
    setPage(clamped);
    setTimeout(() => {
      catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const handleSelectCollection = (colTitle: string) => {
    if (collection === colTitle) {
      setCollection('');
    } else {
      setCollection(colTitle);
      setStoreCategory(null);
      if (storefront) window.history.replaceState({ npvNavigation: true, storeId: storefront.uid }, '', storePath(storefront, allUserProfiles));
      setShowAllProducts(true);
      setTimeout(() => {
        catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 50);
    }
  };

  const handleSelectCategory = (catId: Category | null) => {
    setStoreCategory(catId);
    if (storefront) {
      const path = storePath(storefront, allUserProfiles) + (catId ? `/${catId}` : '');
      if (window.location.pathname !== path) window.history.pushState({ npvNavigation: true, storeId: storefront.uid }, '', path);
    }
    setShowAllProducts(true);
    setTimeout(() => {
      catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const clearAllFilters = () => {
    setSearch('');
    setSelectedSellers([]);
    setWeave('');
    setSelectedColor('');
    setSelectedMaterial('');
    setSelectedHashtag('');
    setMinWidth('');
    setMinHeight('');
    setMinPriceFilter(null);
    setMaxPriceFilter(null);
    setInStockOnly(false);
    setCollection('');
    setStoreCategory(null);
  };

  const brandDisplayName = storefront ? (isFa ? storefront.displayName : storefront.displayNameEn || storefront.displayName) : '';
  const isViewingCuratedSubset = storefront && !showAllProducts && !search && !collection && !storeCategory;
  const activeFilterCount =
    (search.trim() ? 1 : 0) +
    selectedSellers.length +
    (weave ? 1 : 0) +
    (selectedColor ? 1 : 0) +
    (selectedMaterial ? 1 : 0) +
    (selectedHashtag ? 1 : 0) +
    (minWidth ? 1 : 0) +
    (minHeight ? 1 : 0) +
    (minPriceFilter != null || maxPriceFilter != null ? 1 : 0) +
    (inStockOnly ? 1 : 0) +
    (collection ? 1 : 0) +
    (storeCategory ? 1 : 0);

  return (
    <main dir={isFa ? 'rtl' : 'ltr'} className="min-h-[100dvh] bg-[#f7f6f2] pb-28 text-[#25332d]">
      <SEO
        category={storefront ? (storeCategory || undefined) : category}
        categoryDef={storefront && !storeCategory ? null : currentCategory}
        title={
          storefront
            ? isFa
              ? `${brandDisplayName}${currentCategory ? ` | ${currentCategory.nameFa}` : ''} | فروشگاه dotVisionX`
              : `${brandDisplayName}${currentCategory ? ` | ${currentCategory.nameEn || currentCategory.nameFa}` : ''} | dotVisionX Store`
            : undefined
        }
        description={
          storefront
            ? (storefront.companySlogan ||
                (isFa
                  ? `مشاهده و بررسی سه‌بعدی و واقعیت افزوده محصولات ${brandDisplayName} در dotVisionX.`
                  : `Explore and preview ${brandDisplayName} products in 3D and AR on dotVisionX.`))
            : undefined
        }
        image={storefront?.companyLogo}
        sellerName={storefront ? brandDisplayName : undefined}
        language={language}
        noIndex={activeFilterCount > 0 || sort !== 'newest'}
        seoEntityType={storefront ? 'store' : 'category'}
        seoEntityKey={storefront ? storefront.uid : (currentCategory?.slug || String(category))}
      />
      {/* Top Header Navigation */}
      <header className={`sticky top-0 z-20 border-b border-[#e3e9e1] bg-[#f7f6f2]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-8">
          <button
            type="button"
            onClick={onBack}
            aria-label={isFa ? 'بازگشت به پاساژ' : 'Back to marketplace'}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#dce4db] bg-white transition hover:bg-[#edf2eb]"
          >
            {isFa ? <ArrowRight size={18} /> : <ArrowLeft size={18} />}
          </button>

          <div className="min-w-0">
            <p className="text-xs text-[#809086]">{isFa ? 'پاساژ دکوراسیون dotVisionX' : 'dotVisionX Decor Marketplace'}</p>
            <h1 className="mt-0.5 truncate text-base font-black sm:text-lg">
              {storefront ? brandDisplayName : (isFa ? currentCategory?.nameFa : currentCategory?.nameEn) || category}
            </h1>
          </div>

          {/* Store Jump Navigation on Large Screens */}
          {storefront && (
            <nav aria-label={isFa ? 'بخش‌های فروشگاه' : 'Store sections'} className="hidden lg:flex items-center gap-5 ms-6 text-xs font-bold text-[#627569]">
              {storeCollections.length > 0 && (
                <button
                  type="button"
                  onClick={() => collectionsSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                  className="hover:text-[#304b3d] transition whitespace-nowrap"
                >
                  {isFa ? 'کالکشن‌ها' : 'Collections'}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setStoreCategory(null);
                  setShowAllProducts(true);
                  catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="hover:text-[#304b3d] transition whitespace-nowrap"
              >
                {isFa ? 'محصولات' : 'Products'}
              </button>
              {onOpenTool && (
                <button
                  type="button"
                  onClick={() => onOpenTool('rug-expo')}
                  className="hover:text-[#304b3d] transition whitespace-nowrap"
                >
                  {isFa ? 'نمایشگاه' : 'Expo'}
                </button>
              )}
            </nav>
          )}

          <TopHeaderTools
            language={language}
            onOpenCart={onOpenCart}
            className="ms-auto"
          />
        </div>
      </header>

      <div className={`mx-auto max-w-7xl px-4 sm:px-8 ${selection ? 'pb-28' : ''}`}>
        {/* ============================================================== */}
        {/* 1. STOREFRONT BRAND HERO (MICROSITE WEBSITE EXPERIENCE)        */}
        {/* ============================================================== */}
        {storefront ? (
          <section className="pt-6 sm:pt-10">
            <div className="relative overflow-hidden rounded-[28px] border border-[#e3e9e1] bg-gradient-to-b from-white via-white to-[#f4f7f1] p-6 sm:p-10 shadow-xs">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div className="flex items-start sm:items-center gap-5">
                  <div className="flex h-20 w-20 sm:h-24 sm:w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#dce4db] bg-[#f9faf7] p-2 shadow-xs">
                    {storefront.companyLogo ? (
                      <ResponsiveImage
                        src={storefront.companyLogo}
                        alt={storefront.displayName || ''}
                        widths={[160, 320]}
                        defaultWidth={320}
                        sizes="96px"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <Store size={36} className="text-[#829989]" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#304b3d]">
                        <ShieldCheck size={15} className="text-[#304b3d]" />
                        <span>{isFa ? 'فروشگاه رسمی و تاییدشده dotVisionX' : 'Official Verified Store'}</span>
                      </span>
                      {storefront.displayNameEn && (
                        <span className="text-xs text-[#8b9b91] font-mono">/ {storefront.displayNameEn}</span>
                      )}
                    </div>

                    <h2 className="mt-1 text-2xl font-black sm:text-3xl tracking-tight text-[#1e2a24]">
                      {isFa ? storefront.displayName : storefront.displayNameEn || storefront.displayName}
                    </h2>

                    {storefront.companySlogan && (
                      <p className="mt-1 text-sm font-medium text-[#5c6e63]">
                        {storefront.companySlogan}
                      </p>
                    )}
                  </div>
                </div>

                {/* Brand Trust Metrics Strip */}
                <div className="grid grid-cols-3 gap-3 w-full md:w-auto shrink-0 border-t md:border-t-0 md:border-s border-[#e3e9e1] pt-4 md:pt-0 md:ps-6 text-center">
                  <div className="px-2">
                    <span className="block text-xl font-black text-[#304b3d] tabular-nums">
                      {approvedProducts.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                    </span>
                    <span className="mt-0.5 block text-[11px] font-bold text-[#78877e]">
                      {isFa ? 'محصول فعال' : 'Active items'}
                    </span>
                  </div>
                  <div className="px-2 border-s border-[#e3e9e1]">
                    <span className="block text-xl font-black text-[#304b3d] tabular-nums">
                      {storeCollections.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                    </span>
                    <span className="mt-0.5 block text-[11px] font-bold text-[#78877e]">
                      {isFa ? 'کالکشن اختصاصی' : 'Collections'}
                    </span>
                  </div>
                  <div className="px-2 border-s border-[#e3e9e1]">
                    <span className="block text-xl font-black text-[#304b3d] tabular-nums">
                      {Object.values(categoryStats).filter((c: { count: number }) => c.count > 0).length.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                    </span>
                    <span className="mt-0.5 block text-[11px] font-bold text-[#78877e]">
                      {isFa ? 'دسته‌بندی' : 'Categories'}
                    </span>
                  </div>
                </div>
              </div>

              {storefront.companyDescription && (
                <p className="mt-5 border-t border-[#edf2ea] pt-4 text-xs leading-6 text-[#6c7c73] max-w-4xl">
                  {storefront.companyDescription}
                </p>
              )}

              {/* Direct Virtual Suite Tools Shortcuts */}
              {onOpenTool && (
                <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-[#edf2ea] pt-5">
                  <span className="me-2 text-xs font-bold text-[#78877e] flex items-center gap-1.5">
                    <Sparkles size={14} className="text-[#a18b67]" />
                    <span>{isFa ? 'امکانات مجازی این برند:' : 'Brand 3D Suite:'}</span>
                  </span>
                  {(
                    [
                      { key: 'expo', route: 'rug-expo', fa: 'نمایشگاه سه‌بعدی ۳D Expo', en: '3D Expo Showroom' },
                      { key: 'final-test', route: 'final-selection-test', fa: 'آتلیه و تست انتخاب نهایی', en: 'Comparison Atelier' },
                      { key: 'premade-decor', route: 'premade-decor', fa: 'پرو در دکوراسیون آماده', en: 'Room Scene Fitting' },
                    ] as const
                  ).map(tool => (
                    <button
                      key={tool.key}
                      type="button"
                      onClick={() => onOpenTool(tool.route)}
                      className="min-h-10 rounded-full border border-[#c8d7c9] bg-white px-4 text-xs font-bold text-[#304b3d] hover:bg-[#edf4eb] transition"
                    >
                      {isFa ? tool.fa : tool.en}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>
        ) : (
          /* Generic Marketplace Header (When browsing /decor/npv/:slug) */
          <section className="pt-8 sm:pt-12">
            <p className="text-xs font-bold text-[#a18b67]">{isFa ? 'از فروشگاه‌های همکار' : 'From our partner stores'}</p>
            <h2 className="mt-2 text-2xl font-black sm:text-3xl">
              {isFa ? `دنیای ${currentCategory?.nameFa || category}` : `Explore ${currentCategory?.nameEn || category}`}
            </h2>
            <p className="mt-2 text-sm leading-7 text-[#78877e]">
              {(isFa ? currentCategory?.descriptionFa : currentCategory?.descriptionEn) ||
                (isFa
                  ? 'طرح‌ها را کشف کنید، با هم مقایسه کنید و پیش از انتخاب در فضای دلخواهتان ببینید.'
                  : 'Discover designs, compare your choices and visualize them in your space.')}
            </p>
          </section>
        )}

        {/* ============================================================== */}
        {/* 2. BOLD COLLECTIONS SHOWCASE (MOST PROMINENT AT TOP)           */}
        {/* ============================================================== */}
        {storefront && storeCollections.length > 0 && (
          <section ref={collectionsSectionRef} className="mt-8 sm:mt-10" aria-label={isFa ? 'کالکشن‌های اختصاصی فروشگاه' : 'Curated Brand Collections'}>
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <p className="text-xs font-bold text-[#a18b67] uppercase tracking-wider">
                  {isFa ? 'کالکشن‌های ویژه این برند' : 'Exclusive Curated Collections'}
                </p>
                <h3 className="mt-1 text-xl font-black text-[#1e2a24] sm:text-2xl flex items-center gap-2">
                  <Layers size={22} className="text-[#304b3d]" />
                  <span>{isFa ? 'مجموعه‌ها و کالکشن‌های اختصاصی' : 'Brand Collections'}</span>
                </h3>
              </div>
              {collection && (
                <button
                  type="button"
                  onClick={() => setCollection('')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#dce4db] bg-white px-3.5 py-1.5 text-xs font-bold text-[#5a7164] hover:bg-[#edf2ea] transition"
                >
                  <X size={14} />
                  <span>{isFa ? 'مشاهده همه کالکشن‌ها' : 'Clear collection filter'}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {storeCollections.map(col => {
                const isActive = collection === col.title;
                return (
                  <article
                    key={col.title}
                    onClick={() => handleSelectCollection(col.title)}
                    className={`group cursor-pointer relative overflow-hidden rounded-[22px] border transition-all duration-300 p-5 ${
                      isActive
                        ? 'border-[#304b3d] bg-white ring-2 ring-[#304b3d]/15 shadow-md'
                        : 'border-[#e3e9e1] bg-white hover:border-[#829989] hover:shadow-md'
                    }`}
                  >
                    {/* Visual Preview Image Banner */}
                    <div className="flex h-36 w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-[#eef3ec] p-2">
                      {col.previewImages.length > 0 ? (
                        col.previewImages.map((imgUrl, i) => (
                          <div
                            key={i}
                            className={`h-full overflow-hidden rounded-lg bg-white shadow-xs transition duration-500 group-hover:scale-105 ${
                              col.previewImages.length === 1 ? 'w-full' : col.previewImages.length === 2 ? 'w-1/2' : 'w-1/3'
                            }`}
                          >
                            <ResponsiveImage
                              src={imgUrl}
                              alt=""
                              widths={[160, 320, 480]}
                              defaultWidth={320}
                              sizes="(max-width: 640px) 50vw, 200px"
                              className="h-full w-full object-cover"
                            />
                          </div>
                        ))
                      ) : (
                        <div className="flex items-center justify-center text-[#9bb0a0]">
                          <Layers size={32} />
                        </div>
                      )}
                    </div>

                    {/* Collection Metadata */}
                    <div className="mt-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#78877e] tabular-nums">
                          {col.count.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'اثر در این مجموعه' : 'items'}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {col.activeDiscountPercent && (
                            <span className="inline-flex items-center rounded-lg bg-rose-600 px-2 py-0.5 text-[11px] font-black text-white tabular-nums">
                              {isFa
                                ? `${col.activeDiscountPercent.toLocaleString('fa-IR')}٪ تخفیف`
                                : `${col.activeDiscountPercent}% OFF`}
                            </span>
                          )}
                          {isActive && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#304b3d] px-2.5 py-0.5 text-[11px] font-bold text-white">
                              <Check size={12} />
                              <span>{isFa ? 'انتخاب شده' : 'Active'}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <h4 className="mt-2 text-base font-black text-[#1e2a24] group-hover:text-[#304b3d] transition">
                        {col.title}
                      </h4>

                      {col.materials.length > 0 && (
                        <p className="mt-1 truncate text-xs text-[#809086]">
                          {col.materials.slice(0, 3).join(' · ')}
                        </p>
                      )}

                      {col.minPrice && (
                        <p className="mt-3 text-xs font-bold text-[#304b3d] tabular-nums">
                          {isFa
                            ? `از ${col.minPrice.toLocaleString('fa-IR')} تومان`
                            : `From ${col.minPrice.toLocaleString('en-US')} T`}
                        </p>
                      )}

                      <div className="mt-4 flex items-center justify-between border-t border-[#f0f4ef] pt-3 text-xs font-bold text-[#304b3d]">
                        <span>{isActive ? (isFa ? 'فیلتر شده روی این کالکشن' : 'Filtered to collection') : (isFa ? 'مشاهده کالکشن' : 'Explore collection')}</span>
                        {isFa ? <ArrowLeft size={14} className="group-hover:-translate-x-1 transition transform" /> : <ArrowRight size={14} className="group-hover:translate-x-1 transition transform" />}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* ============================================================== */}
        {/* 3. PRODUCT CATEGORY GROUPINGS BAR                              */}
        {/* ============================================================== */}
        <section className="mt-8 sm:mt-10" aria-label={isFa ? 'دسته‌بندی‌های محصولات' : 'Product Category Groupings'}>
          <div className="flex items-center justify-between gap-3 mb-3">
            <div>
              <p className="text-xs font-bold text-[#a18b67]">
                {storefront ? (isFa ? 'تفکیک دسته‌ها' : 'Categories') : (isFa ? 'دسته‌بندی‌ها' : 'Categories')}
              </p>
              <h3 className="mt-0.5 text-lg font-black text-[#1e2a24]">
                {storefront ? (isFa ? 'گروه‌بندی محصولات این فروشگاه' : 'Store Product Categories') : (isFa ? 'انتخاب دسته‌بندی' : 'Select Category')}
              </h3>
            </div>
            {storefront && storeCategory && (
              <button
                type="button"
                onClick={() => handleSelectCategory(null)}
                className="text-xs font-bold text-[#304b3d] underline"
              >
                {isFa ? 'نمایش همه دسته‌ها' : 'View all categories'}
              </button>
            )}
          </div>

          <div className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0 scrollbar-none">
            {storefront && (
              <button
                type="button"
                onClick={() => handleSelectCategory(null)}
                className={`flex min-h-12 shrink-0 items-center gap-2.5 rounded-2xl border px-5 text-xs font-bold transition ${
                  !storeCategory
                    ? 'border-[#304b3d] bg-[#304b3d] text-white shadow-xs'
                    : 'border-[#dce4db] bg-white text-[#52655a] hover:border-[#829989]'
                }`}
              >
                <Grid2X2 size={16} />
                <span>{isFa ? 'همه محصولات فروشگاه' : 'All store products'}</span>
                <span className={`ms-1 rounded-full px-2 py-0.5 text-[10px] tabular-nums font-black ${!storeCategory ? 'bg-white/20 text-white' : 'bg-[#eef3ec] text-[#304b3d]'}`}>
                  {approvedProducts.length.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                </span>
              </button>
            )}

            {activeCategories.map(item => {
              const count = storefront ? categoryStats[item.slug]?.count || 0 : undefined;
              const isSelected = item.slug === (storefront ? storeCategory : category);

              return (
                <button
                  type="button"
                  key={item.slug}
                  disabled={!!selection && item.slug !== category}
                  onClick={() => (storefront ? handleSelectCategory(item.slug) : onSelectCategory?.(item.slug))}
                  className={`flex min-h-12 shrink-0 items-center gap-2 rounded-2xl border px-5 text-xs font-bold transition disabled:opacity-40 ${
                    isSelected
                      ? 'border-[#304b3d] bg-[#304b3d] text-white shadow-xs'
                      : 'border-[#dce4db] bg-white text-[#52655a] hover:border-[#829989]'
                  }`}
                >
                  <span>{isFa ? item.nameFa : item.nameEn}</span>
                  {count !== undefined && (
                    <span className={`rounded-full px-2 py-0.5 text-[10px] tabular-nums font-black ${isSelected ? 'bg-white/20 text-white' : 'bg-[#eef3ec] text-[#304b3d]'}`}>
                      {count.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* ============================================================== */}
        {/* 4. CURATED PREVIEW (FEATURING 4-6 ITEMS) WITH "VIEW ALL"       */}
        {/* ============================================================== */}
        {isViewingCuratedSubset ? (
          <section className="mt-10" aria-label={isFa ? 'محصولات برگزیده' : 'Featured Products'}>
            <div className="flex items-center justify-between gap-3 mb-5">
              <div>
                <p className="text-xs font-bold text-[#a18b67] uppercase tracking-wider">
                  {isFa ? 'منتخب و برجسته' : 'Curated Highlights'}
                </p>
                <h3 className="mt-1 text-xl font-black text-[#1e2a24] sm:text-2xl">
                  {isFa ? 'محصولات برگزیده این برند' : 'Featured Store Highlights'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAllProducts(true)}
                className="inline-flex items-center gap-2 text-xs font-black text-[#304b3d] hover:underline"
              >
                <span>{isFa ? `دیدن همه (${approvedProducts.length.toLocaleString('fa-IR')})` : `View all (${approvedProducts.length})`}</span>
                {isFa ? <ArrowLeft size={14} /> : <ArrowRight size={14} />}
              </button>
            </div>

            {/* Featured Grid */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-3">
              {featuredProducts.map(product => {
                const disc = resolveEffectiveDiscount(product, authStoreCollections);
                const cardRules = resolveProductOrderingRules(product, categories);
                return (
                <article
                  key={product.id}
                  className="group relative overflow-hidden rounded-[22px] border border-[#e3e9e1] bg-white transition-all duration-300 hover:shadow-lg hover:border-[#829989]"
                >
                  {!cardRules.priceInquiryOnly && disc.hasDiscount && (
                    <span className="absolute start-3 top-3 z-10 rounded-xl bg-rose-600 px-2.5 py-1 text-[11px] font-black text-white shadow-sm tabular-nums">
                      {isFa ? `${disc.discountPercent.toLocaleString('fa-IR')}٪ تخفیف` : `${disc.discountPercent}% OFF`}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => (selection ? selection.onToggle(product) : onOpenProduct(product))}
                    className="block w-full text-start"
                  >
                    <span className="flex aspect-square items-center justify-center overflow-hidden bg-[#e9eee7]">
                      <CatalogImage product={product} />
                    </span>

                    <span className="block p-4">
                      <span className="block truncate text-xs text-[#829188]">{product.sellerName}</span>
                      <span className="mt-1.5 block min-h-10 text-sm font-black leading-5 line-clamp-2 text-[#1e2a24]">
                        {isFa ? product.titleFa : product.titleEn || product.titleFa}
                      </span>
                      {(isFa ? product.descriptionFa : product.descriptionEn || product.descriptionFa)?.trim() && (
                        <span className="mt-1 block text-xs leading-5 text-[#66756d] line-clamp-2">
                          {(isFa ? product.descriptionFa : product.descriptionEn || product.descriptionFa)?.trim()}
                        </span>
                      )}

                      {cardRules.priceInquiryOnly || product.price == null ? (
                        <span className="mt-2 inline-block rounded-lg bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                          {isFa ? 'استعلام قیمت' : 'Price Inquiry'}
                        </span>
                      ) : (
                        disc.hasDiscount && disc.originalPrice != null && disc.finalPrice != null ? (
                          <span className="mt-2 flex flex-wrap items-center gap-2 tabular-nums">
                            <span className="text-[11px] font-bold text-[#8a998e] line-through">
                              {disc.originalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                            </span>
                            <span className="text-xs font-black text-rose-700">
                              {disc.finalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                            </span>
                          </span>
                        ) : (
                          <span className="mt-2 block text-xs font-bold text-[#304b3d] tabular-nums">
                            {Number(product.price).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                          </span>
                        )
                      )}

                      <span className="mt-3 flex items-center justify-between text-xs font-bold text-[#526e5c]">
                        <span>{isFa ? 'مشاهده و شبیه‌سازی سه‌بعدی' : 'View & 3D AR'}</span>
                        {isFa ? <ArrowLeft size={14} /> : <ArrowRight size={14} />}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={event => toggleFavorite(product.id, event)}
                    aria-label={isFa ? 'تغییر علاقه‌مندی' : 'Toggle favorite'}
                    aria-pressed={favoriteIdSet.has(product.id)}
                    className="absolute end-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[#516b59] shadow-sm hover:scale-105 transition"
                  >
                    <Heart size={18} className={favoriteIdSet.has(product.id) ? 'fill-rose-500 text-rose-500' : ''} />
                  </button>
                </article>
                );
              })}
            </div>

            {/* BOLD CTA BANNER: VIEW ALL PRODUCTS */}
            <div className="mt-8 flex flex-col items-center justify-center rounded-[24px] border border-[#dce4db] bg-gradient-to-b from-white to-[#f4f7f2] p-8 text-center sm:p-10 shadow-xs">
              <span className="text-xs font-bold text-[#537060]">
                {isFa ? 'کاتالوگ جامع این فروشگاه' : 'Complete Brand Archive'}
              </span>
              <h4 className="mt-2 text-xl font-black text-[#25332d] sm:text-2xl">
                {isFa
                  ? `مشاهده تمام محصولات (${approvedProducts.length.toLocaleString('fa-IR')} اثر)`
                  : `Browse All Products (${approvedProducts.length} items)`}
              </h4>
              <p className="mt-2 max-w-lg text-xs leading-6 text-[#78877e]">
                {isFa
                  ? 'جست‌وجوی پیشرفته، فیلتر ابعاد، نوع بافت، مرتب‌سازی قیمتی و مشاهده تمامی کالاهای این برند.'
                  : 'Search, filter by size, weave material, sort by price and explore every item from this brand.'}
              </p>
              <button
                type="button"
                onClick={() => setShowAllProducts(true)}
                className="mt-6 inline-flex items-center gap-3 rounded-full bg-[#304b3d] px-8 py-3.5 text-sm font-black text-white hover:bg-[#253b30] shadow-sm transition transform hover:-translate-y-0.5"
              >
                <span>{isFa ? `دیدن همه محصولات (${approvedProducts.length.toLocaleString('fa-IR')} کالا)` : `View All Products (${approvedProducts.length} items)`}</span>
                {isFa ? <ArrowLeft size={16} /> : <ArrowRight size={16} />}
              </button>
            </div>
          </section>
        ) : (
          /* ============================================================== */
          /* 5. FULL CATALOG SECTION (WITH SEARCH, FILTERS & PAGINATION)    */
          /* ============================================================== */
          <div ref={catalogSectionRef} className="mt-8">
            {/* Search & Collapsible Filters Bar */}
            <section aria-label={isFa ? 'جست‌وجو و فیلتر محصولات' : 'Search and filter products'} className="rounded-[24px] border border-[#e3e9e1] bg-white p-4 sm:p-6 shadow-xs space-y-3">
              {/* Standalone Always-Visible Search + In-Stock Toggle + Sort + Filter Toggle */}
              <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_190px_auto]">
                <label className="relative block">
                  <span className="sr-only">{isFa ? 'جست‌وجوی محصول' : 'Search products'}</span>
                  <Search size={18} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-[#829589]" />
                  <input
                    type="text"
                    maxLength={INPUT_LIMITS.search}
                    value={search}
                    onChange={event => setSearch(sanitizeTypedInput(event.target.value, INPUT_LIMITS.search))}
                    placeholder={storefront ? (isFa ? `جست‌وجو در محصولات ${storefront.displayName}` : `Search in ${storefront.displayName}`) : (isFa ? 'جست‌وجوی محصول، طرح یا فروشگاه' : 'Search products or stores')}
                    className="h-12 w-full rounded-xl border border-[#e3e9e1] bg-[#f9faf7] pe-4 ps-11 text-sm outline-none focus:border-[#304b3d] focus:ring-2 focus:ring-[#304b3d]/15"
                  />
                </label>

                <button
                  type="button"
                  role="switch"
                  aria-checked={inStockOnly}
                  onClick={() => setInStockOnly(prev => !prev)}
                  className={`flex h-12 items-center justify-between gap-2.5 rounded-xl border px-3.5 text-xs font-bold transition cursor-pointer ${
                    inStockOnly
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                      : 'border-[#e3e9e1] bg-[#f9faf7] text-[#4c5e56] hover:border-[#829989]'
                  }`}
                >
                  <span className="flex items-center gap-1.5 whitespace-nowrap">
                    <span>{isFa ? 'فقط کالاهای موجود' : 'In Stock Only'}</span>
                    <span className="text-[10px] opacity-75 tabular-nums">
                      ({facetCounts.inStockCount.toLocaleString(isFa ? 'fa-IR' : 'en-US')})
                    </span>
                  </span>
                  <span
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                      inStockOnly ? 'bg-emerald-600' : 'bg-[#cbd5cd]'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                        inStockOnly
                          ? isFa ? '-translate-x-4' : 'translate-x-4'
                          : isFa ? '-translate-x-1' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>

                <label className="relative block">
                  <span className="sr-only">{isFa ? 'مرتب‌سازی' : 'Sort'}</span>
                  <SlidersHorizontal size={17} className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-[#829589]" />
                  <select
                    value={sort}
                    onChange={event => setSort(event.target.value)}
                    className="h-12 w-full rounded-xl border border-[#e3e9e1] bg-[#f9faf7] pe-4 ps-11 text-sm outline-none focus:border-[#708f7c]"
                  >
                    <option value="newest">{isFa ? 'جدیدترین' : 'Newest'}</option>
                    <option value="best-selling">{isFa ? 'پرفروش‌ترین' : 'Best Selling'}</option>
                    <option value="popular">{isFa ? 'محبوب‌ترین' : 'Highest Rated'}</option>
                    <option value="oldest">{isFa ? 'قدیمی‌ترین' : 'Oldest'}</option>
                    {activeFilters.includes('price') && (
                      <>
                        <option value="price-low">{isFa ? 'ارزان‌ترین' : 'Lowest price'}</option>
                        <option value="price-high">{isFa ? 'گران‌ترین' : 'Highest price'}</option>
                      </>
                    )}
                  </select>
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsFiltersExpanded(prev => !prev)}
                    aria-expanded={isFiltersExpanded}
                    className={`flex h-12 flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl border px-4 text-xs font-bold transition cursor-pointer ${
                      isFiltersExpanded
                        ? 'border-[#304b3d] bg-[#304b3d] text-white'
                        : 'border-[#dce4db] bg-[#f7f6f2] text-[#304b3d] hover:border-[#304b3d]'
                    }`}
                  >
                    <SlidersHorizontal size={15} />
                    <span>{isFa ? 'فیلترها' : 'Filters'}</span>
                    {activeFilterCount > 0 && (
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-black tabular-nums ${isFiltersExpanded ? 'bg-white text-[#304b3d]' : 'bg-[#304b3d] text-white'}`}>
                        {activeFilterCount.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                      </span>
                    )}
                    {isFiltersExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>

                  {storefront && (
                    <button
                      type="button"
                      onClick={() => {
                        clearAllFilters();
                        setShowAllProducts(false);
                      }}
                      className="text-xs font-bold text-[#5c7263] hover:underline whitespace-nowrap"
                    >
                      {isFa ? '← برگزیده' : '← Featured'}
                    </button>
                  )}
                </div>
              </div>

              {/* Active Filter Badges (visible even when collapsible filters drawer is closed) */}
              {(collection || storeCategory || search || weave || selectedColor || selectedMaterial || selectedHashtag || minWidth || minHeight || inStockOnly || minPriceFilter != null || maxPriceFilter != null) && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[11px] font-bold text-[#78877e]">{isFa ? 'فیلترهای فعال:' : 'Active filters:'}</span>
                  {inStockOnly && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-800">
                      <span>{isFa ? 'فقط کالاهای موجود' : 'In stock only'}</span>
                      <button type="button" onClick={() => setInStockOnly(false)} aria-label="حذف فیلتر موجودی"><X size={13} /></button>
                    </span>
                  )}
                  {(minPriceFilter != null || maxPriceFilter != null) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#eef3ec] px-3 py-1 text-xs font-bold text-[#304b3d] tabular-nums">
                      <span>
                        {isFa
                          ? `قیمت: ${(minPriceFilter ?? priceBounds.min).toLocaleString('fa-IR')} تا ${(maxPriceFilter ?? priceBounds.max).toLocaleString('fa-IR')} تومان`
                          : `Price: ${(minPriceFilter ?? priceBounds.min).toLocaleString('en-US')} – ${(maxPriceFilter ?? priceBounds.max).toLocaleString('en-US')}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setMinPriceFilter(null);
                          setMaxPriceFilter(null);
                        }}
                        aria-label="حذف فیلتر قیمت"
                      >
                        <X size={13} />
                      </button>
                    </span>
                  )}
                  {collection && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#eef3ec] px-3 py-1 text-xs font-bold text-[#304b3d]">
                      <span>{isFa ? `کالکشن: ${collection}` : `Collection: ${collection}`}</span>
                      <button type="button" onClick={() => setCollection('')} aria-label="حذف فیلتر کالکشن"><X size={13} /></button>
                    </span>
                  )}
                  {storeCategory && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#eef3ec] px-3 py-1 text-xs font-bold text-[#304b3d]">
                      <span>{isFa ? `دسته: ${resolveCategoryDef(storeCategory, categories)?.nameFa || storeCategory}` : `Category: ${resolveCategoryDef(storeCategory, categories)?.nameEn || storeCategory}`}</span>
                      <button type="button" onClick={() => setStoreCategory(null)} aria-label="حذف فیلتر دسته"><X size={13} /></button>
                    </span>
                  )}
                  {selectedColor && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#eef3ec] px-3 py-1 text-xs font-bold text-[#304b3d]">
                      <span>{isFa ? `رنگ: ${COLOR_FILTER_OPTIONS.find(c => c.value === selectedColor)?.fa || selectedColor}` : `Color: ${selectedColor}`}</span>
                      <button type="button" onClick={() => setSelectedColor('')} aria-label="حذف فیلتر رنگ"><X size={13} /></button>
                    </span>
                  )}
                  {selectedMaterial && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#eef3ec] px-3 py-1 text-xs font-bold text-[#304b3d]">
                      <span>{isFa ? `متریال: ${categoryMaterials.find(m => m.value === selectedMaterial)?.labelFa || selectedMaterial}` : `Material: ${selectedMaterial}`}</span>
                      <button type="button" onClick={() => setSelectedMaterial('')} aria-label="حذف فیلتر متریال"><X size={13} /></button>
                    </span>
                  )}
                  {selectedHashtag && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#eef3ec] px-3 py-1 text-xs font-bold text-[#304b3d]">
                      <span>#{selectedHashtag}</span>
                      <button type="button" onClick={() => setSelectedHashtag('')} aria-label="حذف فیلتر هشتگ"><X size={13} /></button>
                    </span>
                  )}
                  {search && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#eef3ec] px-3 py-1 text-xs font-bold text-[#304b3d]">
                      <span>{isFa ? `جستجو: "${search}"` : `Query: "${search}"`}</span>
                      <button type="button" onClick={() => setSearch('')} aria-label="حذف فیلتر جستجو"><X size={13} /></button>
                    </span>
                  )}
                  {weave && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#eef3ec] px-3 py-1 text-xs font-bold text-[#304b3d]">
                      <span>{weave === 'hand' ? (isFa ? 'دستباف' : 'Handmade') : (isFa ? 'ماشینی' : 'Machine')}</span>
                      <button type="button" onClick={() => setWeave('')} aria-label="حذف فیلتر بافت"><X size={13} /></button>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="ms-auto text-xs font-bold text-rose-600 hover:underline"
                  >
                    {isFa ? 'پاک کردن همه' : 'Clear all'}
                  </button>
                </div>
              )}

              {isFiltersExpanded && (
                <div className="border-t border-[#edf2eb] pt-4 space-y-4">
                  {/* Visual Color Swatch Circles with Live Counts */}
                  {activeFilters.includes('color') && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#25332d]">
                          {isFa ? 'انتخاب بر اساس طیف رنگی' : 'Filter by Color Swatch'}
                        </span>
                        {selectedColor && (
                          <button
                            type="button"
                            onClick={() => setSelectedColor('')}
                            className="text-[11px] font-bold text-[#304b3d] hover:underline cursor-pointer"
                          >
                            {isFa ? 'همه رنگ‌ها' : 'All colors'}
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {COLOR_FILTER_OPTIONS.map(c => {
                          const count = facetCounts.color[c.value] || 0;
                          const isSelected = selectedColor === c.value;
                          const isLightSwatch = c.value === 'white' || c.value === 'cream';
                          return (
                            <button
                              key={c.value}
                              type="button"
                              onClick={() => setSelectedColor(isSelected ? '' : c.value)}
                              aria-pressed={isSelected}
                              className={`inline-flex min-h-10 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                                isSelected
                                  ? 'border-[#304b3d] bg-[#304b3d] text-white shadow-xs'
                                  : 'border-[#dce4db] bg-[#f9faf7] text-[#3b4d43] hover:border-[#829989]'
                              }`}
                            >
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                                  isLightSwatch ? 'border-[#cbd5cd]' : 'border-black/15'
                                }`}
                                style={{ backgroundColor: c.hex }}
                              >
                                {isSelected && (
                                  <Check
                                    size={12}
                                    className={isLightSwatch ? 'text-[#25332d]' : 'text-white'}
                                  />
                                )}
                              </span>
                              <span>{isFa ? c.fa : c.en}</span>
                              <span className={`text-[10px] tabular-nums ${isSelected ? 'text-white/80' : 'text-[#78877e]'}`}>
                                ({count.toLocaleString(isFa ? 'fa-IR' : 'en-US')})
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Price Range Slider + Numeric Inputs */}
                  {activeFilters.includes('price') && priceBounds.hasPrices && priceBounds.max > priceBounds.min && (
                    <div className="rounded-xl border border-[#e3e9e1] bg-[#f9faf7] p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#25332d]">
                          {isFa ? 'بازه قیمت (تومان)' : 'Price Range'}
                        </span>
                        <span className="text-xs font-extrabold text-[#304b3d] tabular-nums">
                          {(minPriceFilter ?? priceBounds.min).toLocaleString(isFa ? 'fa-IR' : 'en-US')} — {(maxPriceFilter ?? priceBounds.max).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'T'}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="text-[11px] font-semibold text-[#5a6d62] space-y-1">
                          <span>{isFa ? 'حداقل قیمت:' : 'Min price:'}</span>
                          <input
                            type="range"
                            min={priceBounds.min}
                            max={priceBounds.max}
                            step={Math.max(1000, Math.round((priceBounds.max - priceBounds.min) / 100))}
                            value={minPriceFilter ?? priceBounds.min}
                            onChange={e => {
                              const next = Number(e.target.value);
                              const ceiling = maxPriceFilter ?? priceBounds.max;
                              setMinPriceFilter(next >= priceBounds.min ? Math.min(next, ceiling) : null);
                            }}
                            className="w-full accent-[#304b3d]"
                          />
                        </label>
                        <label className="text-[11px] font-semibold text-[#5a6d62] space-y-1">
                          <span>{isFa ? 'حداکثر قیمت:' : 'Max price:'}</span>
                          <input
                            type="range"
                            min={priceBounds.min}
                            max={priceBounds.max}
                            step={Math.max(1000, Math.round((priceBounds.max - priceBounds.min) / 100))}
                            value={maxPriceFilter ?? priceBounds.max}
                            onChange={e => {
                              const next = Number(e.target.value);
                              const floor = minPriceFilter ?? priceBounds.min;
                              setMaxPriceFilter(next <= priceBounds.max ? Math.max(next, floor) : null);
                            }}
                            className="w-full accent-[#304b3d]"
                          />
                        </label>
                      </div>
                    </div>
                  )}

                  {!storefront && (
                    <details className="relative rounded-xl border border-[#e3e9e1] bg-[#f9faf7] text-xs w-full sm:w-fit">
                      <summary className="flex h-11 cursor-pointer items-center gap-2 px-3.5 font-bold tabular-nums">
                        <Store size={17} className="shrink-0" />
                        <span className="truncate">
                          {isFa
                            ? `تعداد فروشگاه فیلتر شده (${selectedSellers.length.toLocaleString('fa-IR')} از ${sellers.length.toLocaleString('fa-IR')})`
                            : `Filtered stores (${selectedSellers.length} of ${sellers.length})`}
                        </span>
                      </summary>
                      <div className="absolute z-20 max-h-60 w-72 overflow-y-auto rounded-xl border border-[#e3e9e1] bg-white p-3 shadow-lg">
                        {sellers.map(seller => {
                          const sCount = facetCounts.seller[seller.uid] || 0;
                          return (
                            <label key={seller.uid} className="flex min-h-10 items-center justify-between gap-2 cursor-pointer">
                              <span className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={selectedSellerIdSet.has(seller.uid)}
                                  onChange={() =>
                                    setSelectedSellers(current =>
                                      current.includes(seller.uid) ? current.filter(id => id !== seller.uid) : [...current, seller.uid]
                                    )
                                  }
                                />
                                <span className="truncate">{seller.displayName}</span>
                              </span>
                              <span className="text-[11px] text-[#78877e] tabular-nums">
                                ({sCount.toLocaleString(isFa ? 'fa-IR' : 'en-US')})
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </details>
                  )}

                  {/* Dynamic Per-Category Extra Filters with Counts */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {activeFilters.includes('material') && categoryMaterials.length > 0 && (
                      <label className="block text-xs font-bold text-[#4c5e56]">
                        <span>{isFa ? 'جنس / متریال' : 'Material'}</span>
                        <select
                          value={selectedMaterial}
                          onChange={e => setSelectedMaterial(e.target.value)}
                          className="mt-1 h-11 w-full rounded-xl border border-[#e3e9e1] bg-white px-3 font-medium text-[#25332d]"
                        >
                          <option value="">
                            {isFa
                              ? `همه متریال‌ها (${facetCounts.totalCount.toLocaleString('fa-IR')})`
                              : `All materials (${facetCounts.totalCount})`}
                          </option>
                          {categoryMaterials.map(m => {
                            const mCount = facetCounts.material[m.value.toLowerCase()] || 0;
                            return (
                              <option key={m.value} value={m.value}>
                                {isFa ? m.labelFa : m.labelEn} ({mCount.toLocaleString(isFa ? 'fa-IR' : 'en-US')})
                              </option>
                            );
                          })}
                        </select>
                      </label>
                    )}

                    {activeFilters.includes('weave') && (
                      <label className="block text-xs font-bold text-[#4c5e56]">
                        <span>{isFa ? 'نوع بافت' : 'Weave'}</span>
                        <select
                          value={weave}
                          onChange={e => setWeave(e.target.value)}
                          className="mt-1 h-11 w-full rounded-xl border border-[#e3e9e1] bg-white px-3 font-medium text-[#25332d]"
                        >
                          <option value="">{isFa ? 'همه بافت‌ها' : 'All'}</option>
                          <option value="hand">
                            {isFa
                              ? `دستباف (${facetCounts.weave.hand.toLocaleString('fa-IR')})`
                              : `Handmade (${facetCounts.weave.hand})`}
                          </option>
                          <option value="machine">
                            {isFa
                              ? `ماشینی (${facetCounts.weave.machine.toLocaleString('fa-IR')})`
                              : `Machine-made (${facetCounts.weave.machine})`}
                          </option>
                        </select>
                      </label>
                    )}

                    {activeFilters.includes('collection') && storeCollections.length > 0 && (
                      <label className="block text-xs font-bold text-[#4c5e56]">
                        <span>{isFa ? 'کالکشن غرفه' : 'Collection'}</span>
                        <select
                          value={collection}
                          onChange={e => setCollection(e.target.value)}
                          className="mt-1 h-11 w-full rounded-xl border border-[#e3e9e1] bg-white px-3 font-medium text-[#25332d]"
                        >
                          <option value="">{isFa ? 'همه کالکشن‌ها' : 'All collections'}</option>
                          {storeCollections.map(col => (
                            <option key={col.title} value={col.title}>
                              {col.title} ({col.count.toLocaleString(isFa ? 'fa-IR' : 'en-US')})
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {activeFilters.includes('size') && (
                      <>
                        <label className="block text-xs font-bold text-[#4c5e56]">
                          <span>{isFa ? 'حداقل عرض (سانتی‌متر)' : 'Minimum width (cm)'}</span>
                          <input
                            type="number"
                            min="0"
                            value={minWidth}
                            onChange={e => setMinWidth(e.target.value)}
                            className="mt-1 h-11 w-full rounded-xl border border-[#e3e9e1] bg-white px-3 font-medium text-[#25332d]"
                          />
                        </label>

                        <label className="block text-xs font-bold text-[#4c5e56]">
                          <span>{isFa ? 'حداقل طول (سانتی‌متر)' : 'Minimum length (cm)'}</span>
                          <input
                            type="number"
                            min="0"
                            value={minHeight}
                            onChange={e => setMinHeight(e.target.value)}
                            className="mt-1 h-11 w-full rounded-xl border border-[#e3e9e1] bg-white px-3 font-medium text-[#25332d]"
                          />
                        </label>
                      </>
                    )}
                  </div>

                  {/* Per-Category Curated Hashtags Filter */}
                  {activeFilters.includes('hashtags') && categoryHashtags.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[#edf2eb] pt-3">
                      <span className="text-[11px] font-bold text-[#78877e] me-1">
                        {isFa ? 'هشتگ‌های تخصصی دسته:' : 'Category Hashtags:'}
                      </span>
                      {categoryHashtags.map(tag => {
                        const tagVal = isFa ? tag.fa : tag.en || tag.fa;
                        const isActive = selectedHashtag === tagVal;
                        return (
                          <button
                            key={tag.fa}
                            type="button"
                            onClick={() => setSelectedHashtag(isActive ? '' : tagVal)}
                            className={`rounded-xl border px-3 py-1 text-xs font-bold transition cursor-pointer ${
                              isActive
                                ? 'border-[#304b3d] bg-[#304b3d] text-white'
                                : 'border-[#dce4db] bg-[#f9faf7] text-[#4c5e56] hover:border-[#304b3d]'
                            }`}
                          >
                            #{tagVal}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Catalog Products Grid Header */}
            <div className="mb-4 mt-8 flex items-center justify-between gap-3">
              <h3 className="text-base font-black text-[#1e2a24]">
                {storefront ? (isFa ? 'تمام محصولات کاتالوگ' : 'Catalog Products') : (isFa ? 'محصولات' : 'Products')}
              </h3>
              {collection && <button type="button" onClick={() => setCollection('')} className="rounded-xl border border-[#304b3d] bg-white px-3 py-2 text-xs font-bold text-[#304b3d]">{isFa ? 'مشاهده همه محصولات' : 'View all products'}</button>}
              <p className="text-xs text-[#78877e] tabular-nums" aria-live="polite">
                {isFa ? `${filtered.length.toLocaleString('fa-IR')} محصول` : `${filtered.length} products`}
              </p>
            </div>

            {/* Grid */}
            {visible.length ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
                {visible.map(product => {
                  const disc = resolveEffectiveDiscount(product, authStoreCollections);
                  const cardRules = resolveProductOrderingRules(product, categories);
                  const isSelectedForTool = selectionIdSet.has(product.id);
                  const isFav = favoriteIdSet.has(product.id);
                  return (
                    <article
                      key={product.id}
                      className={`group relative overflow-hidden rounded-[20px] border bg-white transition hover:shadow-lg ${isSelectedForTool ? 'border-emerald-400 ring-4 ring-emerald-400 shadow-[0_0_18px_rgba(16,185,129,0.8)]' : 'border-[#e3e9e1]'}`}
                    >
                      {!cardRules.priceInquiryOnly && disc.hasDiscount && (
                        <span className="absolute start-2.5 top-2.5 z-10 rounded-xl bg-rose-600 px-2.5 py-1 text-[11px] font-black text-white shadow-sm tabular-nums">
                          {isFa ? `${disc.discountPercent.toLocaleString('fa-IR')}٪ تخفیف` : `${disc.discountPercent}% OFF`}
                        </span>
                      )}
                      {getEffectiveStockStatus(product) !== 'in_stock' && (
                        <span className="absolute start-2.5 bottom-44 z-10 rounded-lg bg-[#25332d]/85 px-2 py-0.5 text-[10px] font-bold text-white">
                          {isFa ? 'ناموجود موقت' : 'Temporarily Out of Stock'}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => (selection ? selection.onToggle(product) : onOpenProduct(product))}
                        aria-pressed={selection ? isSelectedForTool : undefined}
                        className="block w-full text-start"
                      >
                        <span className="flex aspect-square items-center justify-center overflow-hidden bg-[#e9eee7]">
                          <CatalogImage product={product} />
                        </span>

                        <span className="block p-3 sm:p-4">
                          <span className="flex items-center justify-between gap-2 text-xs text-[#829188]">
                            <span className="truncate">{product.sellerName}</span>
                            {Number(product.reviewCount || 0) > 0 && (
                              <span className="inline-flex items-center gap-0.5 shrink-0 font-bold text-amber-600 tabular-nums">
                                <Star size={11} className="fill-amber-400 text-amber-400" />
                                {Number(product.avgRating || 5).toFixed(1)}
                              </span>
                            )}
                          </span>
                          <span className="mt-2 block min-h-10 text-sm font-black leading-5 line-clamp-2 text-[#1e2a24]">
                            {isFa ? product.titleFa : product.titleEn || product.titleFa}
                          </span>
                          {(isFa ? product.descriptionFa : product.descriptionEn || product.descriptionFa)?.trim() && (
                            <span className="mt-1 block text-[11px] leading-5 text-[#66756d] line-clamp-2">
                              {(isFa ? product.descriptionFa : product.descriptionEn || product.descriptionFa)?.trim()}
                            </span>
                          )}

                          {cardRules.priceInquiryOnly || product.price == null ? (
                            <span className="mt-2 inline-block rounded-lg bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                              {isFa ? 'استعلام قیمت' : 'Price Inquiry'}
                            </span>
                          ) : (
                            disc.hasDiscount && disc.originalPrice != null && disc.finalPrice != null ? (
                              <span className="mt-2 flex flex-wrap items-center gap-2 tabular-nums">
                                <span className="text-[11px] font-bold text-[#8a998e] line-through">
                                  {disc.originalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                                </span>
                                <span className="text-xs font-black text-rose-700">
                                  {disc.finalPrice.toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                                </span>
                              </span>
                            ) : (
                              <span className="mt-2 block text-xs font-bold text-[#304b3d] tabular-nums">
                                {Number(product.price).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'tomans'}
                              </span>
                            )
                          )}

                          <span className="mt-3 flex items-center gap-2 text-xs font-bold text-[#526e5c]">
                            {selection ? (
                              isSelectedForTool ? (
                                isFa ? 'انتخاب شده ✓' : 'Selected ✓'
                              ) : (
                                isFa ? 'افزودن به انتخاب' : 'Add to selection'
                              )
                            ) : (
                              isFa ? 'مشاهده و بررسی' : 'View details'
                            )}
                            {!selection && (isFa ? <ArrowLeft size={14} /> : <ArrowRight size={14} />)}
                          </span>
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={event => toggleFavorite(product.id, event)}
                        aria-label={isFa ? 'تغییر علاقه‌مندی' : 'Toggle favorite'}
                        aria-pressed={isFav}
                        className="absolute end-2 top-2 flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[#516b59] shadow-sm hover:scale-105 transition"
                      >
                        <Heart size={18} className={isFav ? 'fill-rose-500 text-rose-500' : ''} />
                      </button>

                      <button
                        type="button"
                        onClick={() => setReviewProduct(product)}
                        className="mx-3 mb-3 rounded-lg px-1 py-1 text-xs text-[#78877e] underline underline-offset-4 sm:mx-4"
                      >
                        {isFa ? 'نظرات' : 'Reviews'}
                      </button>
                    </article>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="rounded-[24px] border border-dashed border-[#d9e1d8] bg-white px-6 py-10 text-center">
                    <Search size={24} className="mx-auto text-[#9aae9e]" />
                    <p className="mt-4 text-sm font-bold text-[#1e2a24]">
                      {isFa ? 'دقیقاً محصولی مطابق همه فیلترها یافت نشد.' : 'No exact product matched all selected filters.'}
                    </p>
                    <p className="mt-2 text-xs leading-6 text-[#78877e]">
                      {isFa ? 'می‌توانید فیلترها را پاک کنید یا نزدیک‌ترین محصولات پیشنهادی زیر را ببینید.' : 'Clear filters or browse the closest suggested products below.'}
                    </p>
                    {(search || brandFilter || collection || storeCategory || weave || selectedColor || selectedMaterial || selectedHashtag || minWidth || minHeight || inStockOnly || minPriceFilter != null || maxPriceFilter != null) && (
                      <button
                        type="button"
                        onClick={clearAllFilters}
                        className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#dce4db] px-4 py-2 text-xs font-bold text-[#304b3d] hover:bg-[#edf2ea] transition cursor-pointer"
                      >
                        <X size={14} />
                        {isFa ? 'پاک کردن همه فیلترها' : 'Clear filters'}
                      </button>
                    )}
                  </div>

                  {catalogFallbackProducts.length > 0 && (
                    <div className="space-y-3">
                      <h4 className="text-sm font-black text-[#25332d]">
                        {isFa ? 'نزدیک‌ترین محصولات پیشنهادی در این دسته' : 'Closest Suggested Products'}
                      </h4>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
                        {catalogFallbackProducts.map(fb => (
                          <button
                            key={fb.id}
                            type="button"
                            onClick={() => (selection ? selection.onToggle(fb) : onOpenProduct(fb))}
                            className="group overflow-hidden rounded-2xl border border-[#e3e9e1] bg-white text-start transition hover:shadow-md cursor-pointer"
                          >
                            <div className="aspect-square overflow-hidden bg-[#e9eee7]">
                              <CatalogImage product={fb} />
                            </div>
                            <div className="p-3">
                              <p className="truncate text-[10px] text-[#829188]">{fb.sellerName}</p>
                              <p className="mt-1 line-clamp-1 text-xs font-black text-[#1e2a24]">
                                {isFa ? fb.titleFa : fb.titleEn || fb.titleFa}
                              </p>
                              {fb.price != null && (
                                <p className="mt-1.5 text-xs font-bold text-[#304b3d] tabular-nums">
                                  {Number(fb.price).toLocaleString(isFa ? 'fa-IR' : 'en-US')} {isFa ? 'تومان' : 'T'}
                                </p>
                              )}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

            {/* Windowed Pagination */}
            {filtered.length > 0 && (
              <div className="mt-8 flex flex-col items-center gap-3">
                <span className="text-xs text-[#78877e] tabular-nums" aria-live="polite">
                  {isFa
                    ? `نمایش ${(pageStartIndex + 1).toLocaleString('fa-IR')} تا ${(pageStartIndex + visible.length).toLocaleString('fa-IR')} از ${filtered.length.toLocaleString('fa-IR')} محصول`
                    : `Showing ${pageStartIndex + 1}–${pageStartIndex + visible.length} of ${filtered.length} products`}
                </span>
                {pageCount > 1 && (
                  <nav aria-label={isFa ? 'صفحه‌بندی محصولات' : 'Catalog pagination'} className="flex flex-wrap items-center justify-center gap-1.5">
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => handlePageChange(currentPage - 1)}
                      className="min-h-10 rounded-xl border border-[#dce4db] bg-white px-3.5 text-xs font-bold text-[#304b3d] transition hover:bg-[#edf2ea] disabled:opacity-40 cursor-pointer"
                    >
                      {isFa ? 'قبلی' : 'Prev'}
                    </button>
                    {paginationNumbers.map((entry, idx) =>
                      entry === 'ellipsis' ? (
                        <span key={`e-${idx}`} className="px-1.5 text-xs text-[#78877e]">
                          …
                        </span>
                      ) : (
                        <button
                          key={entry}
                          type="button"
                          aria-current={entry === currentPage ? 'page' : undefined}
                          onClick={() => handlePageChange(entry)}
                          className={`flex h-10 min-w-10 items-center justify-center rounded-xl border px-2.5 text-xs font-black tabular-nums transition cursor-pointer ${
                            entry === currentPage
                              ? 'border-[#304b3d] bg-[#304b3d] text-white shadow-xs'
                              : 'border-[#dce4db] bg-white text-[#304b3d] hover:bg-[#edf2ea]'
                          }`}
                        >
                          {entry.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      disabled={currentPage >= pageCount}
                      onClick={() => handlePageChange(currentPage + 1)}
                      className="min-h-10 rounded-xl border border-[#dce4db] bg-white px-3.5 text-xs font-bold text-[#304b3d] transition hover:bg-[#edf2ea] disabled:opacity-40 cursor-pointer"
                    >
                      {isFa ? 'بعدی' : 'Next'}
                    </button>
                  </nav>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Floating Bottom Selection Bar (For 5-rug fitting / comparison) */}
      {selection && (
        <div className="fixed inset-x-0 bottom-[52px] sm:bottom-[58px] md:bottom-20 md:left-1/2 md:right-auto md:-translate-x-1/2 md:w-auto md:min-w-[440px] md:rounded-2xl z-[60] border-t md:border border-[#dce4db] bg-white/95 backdrop-blur-md px-4 py-2.5 shadow-xl">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
            <span className="text-xs font-bold text-[#1e2a24] tabular-nums">
              {isFa
                ? `${selection.products.length.toLocaleString('fa-IR')} از ۵ محصول انتخاب شده`
                : `${selection.products.length} of 5 selected`}
            </span>
            <button
              type="button"
              disabled={!selection.products.length}
              onClick={selection.onFinish}
              className="min-h-10 rounded-full bg-[#304b3d] px-5 text-xs font-bold text-white disabled:opacity-40 cursor-pointer"
            >
              {isFa ? 'ادامه بررسی' : 'Continue'}
            </button>
          </div>
        </div>
      )}

      {/* Reviews Modal */}
      {reviewProduct && (
        <ProductReviewsModal
          isOpen
          onClose={() => setReviewProduct(null)}
          productId={reviewProduct.id}
          productTitle={isFa ? reviewProduct.titleFa : reviewProduct.titleEn || reviewProduct.titleFa}
          sellerId={reviewProduct.sellerId}
          sellerName={reviewProduct.sellerName}
          language={language}
        />
      )}
    </main>
  );
}
