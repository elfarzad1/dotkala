import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ArrowLeft, 
  ChevronRight, 
  ChevronLeft,
  Sparkles, 
  Maximize2, 
  Sliders, 
  Check, 
  Grid, 
  Info, 
  X, 
  Building, 
  Hash, 
  Ruler,
  HelpCircle,
  Clock,
  Heart,
  Loader2,
  Star,
  MessageSquare,
} from 'lucide-react';
import { Category, Language, FlooringMaterial } from '../types';
import { ProductItem } from '../types/database';
import { useAuth } from '../contexts/AuthContext';
import { useReviews } from '../contexts/ReviewsContext';
import ProductReviewsModal from './ProductReviewsModal';
import MarketplaceCatalog from './MarketplaceCatalog';
import { RUG_MATERIALS, TABLO_RUG_MATERIALS, WALL_MATERIALS, FLOOR_MATERIALS } from '../data';
import { preloadImage } from '../utils/imageCompressor';
import { resolveCategoryDef, resolveBaseType, doesProductMatchCategory } from '../utils/productCategories';
import { isProductPubliclyVisible } from '../utils/productVisibility';
import TopHeaderTools from './TopHeaderTools';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import ResponsiveImage from './common/ResponsiveImage';

interface ProductSelectScreenProps {
  category: Category;
  onBack: () => void;
  onSelectCategory?: (category: Category) => void;
  onLaunchSim: (productId: string, width: number, height: number, expoId?: string) => void;
  onOpenProductModal?: (product: any) => void;
  onOpenAccount: () => void;
  onOpenCart?: () => void;
  language: Language;
  theme: 'light' | 'dark';
  selection?: { products: ProductItem[]; onToggle: (product: ProductItem) => void; onFinish: () => void };
}

interface SmartExhibition {
  id: string;
  nameFa: string;
  nameEn: string;
  descriptionFa: string;
  descriptionEn: string;
  coverUrl: string;
  glbUrl: string;
  usdzUrl: string;
  includedRugs: string[];
}

const DEFAULT_EXHIBITIONS: SmartExhibition[] = [
  {
    id: 'expo_golden',
    nameFa: 'نمایشگاه طلایی',
    nameEn: 'Golden Expo',
    descriptionFa: 'نمایشگاه طلایی مجلل با جلوه سه‌بعدی و شبیه‌سازی واقعیت افزوده فرش آریا.',
    descriptionEn: 'Curated Golden Expo showcasing the exquisite design of the premium rug in high-fidelity 3D and standalone mobile AR.',
    coverUrl: 'https://images.unsplash.com/photo-1600121848594-d8644e57abab?auto=format&fit=crop&w=600&q=80',
    glbUrl: '/ar-expo-rug.glb',
    usdzUrl: '/ar-expo-rug.usdz',
    includedRugs: ['rug_tabriz_silk', 'rug_isfahan_azure', 'rug_qashqai_tribal']
  }
];

export default function ProductSelectScreen({
  category,
  onBack,
  onSelectCategory,
  onLaunchSim,
  onOpenProductModal,
  onOpenAccount,
  onOpenCart,
  language,
  theme,
  selection
}: ProductSelectScreenProps) {
  const isFa = language === 'fa';
  const isLight = theme === 'light';
  const isHeaderVisible = useScrollHeaderVisible(category);

  const { products, allProducts, brandFilter, allUserProfiles, clearBrandFilter, selectBrand, favorites, toggleFavorite, categories, activeCategories } = useAuth();

  // Find currently active brand details
  const activeBrand = useMemo(() => {
    if (!brandFilter || !allUserProfiles) return null;
    const normFilter = brandFilter.toLowerCase().trim().replace(/[\s_-]+/g, '');
    return allUserProfiles.find(u => {
      const dFa = (u.displayName || '').toLowerCase().trim().replace(/[\s_-]+/g, '');
      const dEn = (u.displayNameEn || '').toLowerCase().trim().replace(/[\s_-]+/g, '');
      return (dFa && (dFa.includes(normFilter) || normFilter.includes(dFa))) ||
             (dEn && (dEn.includes(normFilter) || normFilter.includes(dEn)));
    });
  }, [brandFilter, allUserProfiles]);

  // Load exhibitions from localStorage or defaults
  const exhibitions = useMemo<SmartExhibition[]>(() => {
    let list = DEFAULT_EXHIBITIONS;
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('npv_smart_exhibitions');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            list = parsed.map((e: SmartExhibition) => ({
              ...e,
              glbUrl: e.glbUrl === '/AR%20Expo%20Rug.glb' || e.glbUrl === '/AR Expo Rug.glb' ? '/ar-expo-rug.glb' : e.glbUrl,
              usdzUrl: e.usdzUrl === '/AR%20Expo%20Rug.usdz' || e.usdzUrl === '/AR Expo Rug.usdz' ? '/ar-expo-rug.usdz' : e.usdzUrl,
            }));
          }
        } catch {
          // parse error fallback
        }
      }
    }

    // Filter products by brand if brand filter is active
    let brandProducts = products;
    if (brandFilter) {
      const normFilter = brandFilter.toLowerCase().trim().replace(/[\s_-]+/g, '');
      const matched = products.filter(p => {
        const sFa = (p.sellerName || p.seller_name || '').toLowerCase().trim().replace(/[\s_-]+/g, '');
        const sEn = (p.sellerNameEn || p.seller_name_en || '').toLowerCase().trim().replace(/[\s_-]+/g, '');
        return (sFa && (sFa.includes(normFilter) || normFilter.includes(sFa))) ||
               (sEn && (sEn.includes(normFilter) || normFilter.includes(sEn)));
      });
      if (matched.length > 0) brandProducts = matched;
    }

    const firstProductImage = brandProducts.find(p => p.imageUrl && p.imageUrl.trim().length > 0)?.imageUrl;
    if (firstProductImage) {
      return list.map(expo => ({
        ...expo,
        coverUrl: firstProductImage
      }));
    }

    return list;
  }, [products, brandFilter]);

  // Filter products by category
  const categoryProducts = useMemo(() => {
    // For normal categories
    if (category === 'rug-expo' || category === 'final-selection-test') {
      return []; // Handled separately
    }

    const suspendedIds = new Set<string>(
      (allUserProfiles || []).filter(profile => profile.role === 'seller' && profile.isSuspended).map(profile => String(profile.uid))
    );
    const rawList = ((allProducts && allProducts.length > 0) ? allProducts : products).filter(
      p => isProductPubliclyVisible(p, suspendedIds)
    );
    let items = rawList.filter(p => doesProductMatchCategory(p, String(category), categories));

    // If context products are empty, use fallback presets
    if (items.length === 0) {
      const baseType = resolveBaseType(String(category), categories);
      const fallbackMap: Record<string, FlooringMaterial[]> = {
        'rug': RUG_MATERIALS,
        'table-rug': TABLO_RUG_MATERIALS,
        'wall-covering': WALL_MATERIALS,
        'floor-covering': FLOOR_MATERIALS,
      };
      const fallbacks = fallbackMap[baseType] || [];
      items = fallbacks.map(f => ({
        id: f.id,
        sellerId: 'system-preset',
        sellerName: (f as any).sellerName || 'dotVisionX Prime',
        titleFa: f.nameFa,
        titleEn: f.nameEn,
        descriptionFa: f.descriptionFa,
        descriptionEn: f.descriptionEn,
        imageUrl: f.imageUrl || '',
        category: baseType,
        categorySlug: String(category),
        tags: [isFa ? '#لوکس' : '#Luxury', isFa ? '#بافت_اصیل' : '#Authentic'],
        color: f.baseColor,
        material: f.type,
        createdAt: Date.now()
      }));
    }

    // Apply brand filter if active
    if (brandFilter) {
      const normFilter = brandFilter.toLowerCase().trim().replace(/[\s_-]+/g, '');
      const brandMatched = items.filter(item => {
        const sFa = (item.sellerName || (item as any).seller_name || '').toLowerCase().trim().replace(/[\s_-]+/g, '');
        const sEn = (item.sellerNameEn || (item as any).seller_name_en || '').toLowerCase().trim().replace(/[\s_-]+/g, '');
        return (sFa && (sFa.includes(normFilter) || normFilter.includes(sFa))) ||
               (sEn && (sEn.includes(normFilter) || normFilter.includes(sEn)));
      });

      if (brandMatched.length > 0) {
        items = brandMatched;
      }
    }

    return items;
  }, [category, products, allProducts, allUserProfiles, brandFilter, isFa, categories]);

  // Selected item state
  const [selectedItemId, setSelectedItemId] = useState<string>('');

  // Dimensions state (for Rug and Table-Rug categories only)
  const [width, setWidth] = useState<number>(() => {
    return resolveBaseType(String(category), categories) === 'table-rug' ? 100 : 150; // default width in cm
  });
  const [height, setHeight] = useState<number>(() => {
    return resolveBaseType(String(category), categories) === 'table-rug' ? 150 : 220; // default height in cm
  });

  const handleDimensionPreset = (w: number, h: number) => {
    setWidth(w);
    setHeight(h);
  };

  // Hashtags filtering
  const [activeTag, setActiveTag] = useState<string>('All');

  // Pagination state (10 items per page)
  const ITEMS_PER_PAGE = 10;
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [jumpPageInput, setJumpPageInput] = useState<string>('');

  // Review Modal State
  const [reviewModalTarget, setReviewModalTarget] = useState<{
    productId: string;
    title: string;
    sellerId: string;
    sellerName?: string;
  } | null>(null);

  // Collect all available tags dynamically
  const availableTags = useMemo(() => {
    if (category === 'rug-expo') {
      return [isFa ? 'نمایشگاه' : 'Exhibitions'];
    }
    const tagsSet = new Set<string>();
    categoryProducts.forEach(p => {
      if (p.tags) {
        p.tags.forEach(t => {
          if (t.startsWith('#')) {
            tagsSet.add(t);
          } else {
            tagsSet.add('#' + t);
          }
        });
      }
    });
    return ['All', ...Array.from(tagsSet)];
  }, [categoryProducts, category, isFa]);

  // Filtered designs/products based on hashtag selection
  const filteredProducts = useMemo(() => {
    if (category === 'rug-expo') return [];
    if (activeTag === 'All') return categoryProducts;
    return categoryProducts.filter(p => {
      const formattedTags = p.tags?.map(t => t.startsWith('#') ? t : '#' + t) || [];
      return formattedTags.includes(activeTag);
    });
  }, [categoryProducts, activeTag, category]);

  // Reset pagination page when tag, category or brand filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [category, activeTag, brandFilter]);

  // Calculate total items & pages
  const totalItemsList = useMemo(() => {
    return category === 'rug-expo' ? exhibitions : filteredProducts;
  }, [category, exhibitions, filteredProducts]);

  const totalPages = useMemo(() => {
    return Math.ceil(totalItemsList.length / ITEMS_PER_PAGE) || 1;
  }, [totalItemsList.length]);

  // Paginated items
  const paginatedProducts = useMemo(() => {
    if (category === 'rug-expo') return [];
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredProducts.slice(start, start + ITEMS_PER_PAGE);
  }, [category, filteredProducts, currentPage]);

  const paginatedExhibitions = useMemo(() => {
    if (category !== 'rug-expo') return [];
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return exhibitions.slice(start, start + ITEMS_PER_PAGE);
  }, [category, exhibitions, currentPage]);

  const handleJumpPage = useCallback(() => {
    const pNum = parseInt(jumpPageInput, 10);
    if (!isNaN(pNum)) {
      const clamped = Math.max(1, Math.min(totalPages, pNum));
      setCurrentPage(clamped);
    }
    setJumpPageInput('');
  }, [jumpPageInput, totalPages]);

  // Set initial selected item when filtered products change
  useEffect(() => {
    if (category === 'rug-expo') {
      if (exhibitions.length > 0) {
        setSelectedItemId(exhibitions[0].id);
      }
    } else if (filteredProducts.length > 0) {
      const exists = filteredProducts.some(p => p.id === selectedItemId);
      if (!exists) {
        setSelectedItemId(filteredProducts[0].id);
      }
    } else {
      setSelectedItemId('');
    }
  }, [filteredProducts, exhibitions, category]);

  // Details of the currently selected design
  const selectedProduct = useMemo(() => {
    if (category === 'rug-expo') {
      return exhibitions.find(e => e.id === selectedItemId);
    }
    return categoryProducts.find(p => p.id === selectedItemId);
  }, [categoryProducts, exhibitions, selectedItemId, category]);

  // Category Info block
  const categoryInfo = useMemo(() => {
    const toolMap: Record<string, { titleFa: string; titleEn: string; descFa: string; descEn: string }> = {
      'rug-expo': {
        titleFa: 'نمایشگاه هوشمند مجازی',
        titleEn: 'dotVisionX Smart Virtual Exhibition',
        descFa: 'ورود به غرفه‌های سه‌بعدی و نمایشگاه‌های مجلل آماده حاوی قالی‌های بیک‌شده برند dotVisionX.',
        descEn: 'Step into pre-baked animated premium virtual showrooms featuring luxury collection sets.'
      },
      'final-selection-test': {
        titleFa: 'آتلیه و تست انتخاب نهایی',
        titleEn: 'Bespoke Multi-Rug Studio',
        descFa: 'مقایسه همزمان، رندر سه‌بعدی متحرک و مشاهده در حالت واقعیت افزوده چرخشی.',
        descEn: 'Conduct real-time comparison, customized active layout transitions and standalone quick-look exports.'
      },
      'premade-decor': {
        titleFa: 'دیدن فرش در دکور آماده',
        titleEn: 'See Rug in Premade Decor',
        descFa: 'تست فرش در محیط‌های چیدمان‌شده واقعی با امکان تغییر رنگ مبل و نگاشت پرسپکتیو زمین.',
        descEn: 'Test rugs in premade real interior layouts with sofa color switching and perspective floor mapping.'
      },
      'cart': {
        titleFa: 'سبد انتخاب و مقایسه طرح‌ها',
        titleEn: 'Curated Design Selection Cart',
        descFa: 'بررسی، مدیریت و شبیه‌سازی گروهی محصولات منتخب در فضاهای سه‌بعدی و دکوراسیون.',
        descEn: 'Review, manage and simulate your shortlisted interior coverings in 3D and AR spaces.'
      }
    };
    if (toolMap[String(category)]) return toolMap[String(category)];

    const def = resolveCategoryDef(String(category), categories);
    if (def) {
      return {
        titleFa: def.nameFa,
        titleEn: def.nameEn,
        descFa: def.descriptionFa || '',
        descEn: def.descriptionEn || '',
      };
    }
    return { titleFa: String(category), titleEn: String(category), descFa: '', descEn: '' };
  }, [category, categories]);

  const [loadingImageId, setLoadingImageId] = useState<string | null>(null);

  const handleLaunchWithPreload = useCallback(async (pId: string, imgUrl?: string, itemWidth?: number, itemHeight?: number) => {
    if (!pId) return;
    setLoadingImageId(pId);
    try {
      if (imgUrl) {
        await preloadImage(imgUrl);
      }
    } catch (err) {
      console.warn('Image preload notice:', err);
    } finally {
      setLoadingImageId(null);
    }

    if (category === 'rug-expo') {
      onLaunchSim('', 0, 0, pId);
    } else {
      const pObj = filteredProducts.find(p => p.id === pId);
      const isTapestry = resolveBaseType(String(category), categories) === 'table-rug';
      const w = itemWidth ?? pObj?.width ?? (isTapestry ? 100 : 150);
      const h = itemHeight ?? pObj?.height ?? (isTapestry ? 150 : 220);
      localStorage.setItem('npv_active_preset_id', pId);
      onLaunchSim(pId, w, h);
    }
  }, [category, categories, onLaunchSim, filteredProducts]);

  const handleLaunch = useCallback(() => {
    if (!selectedItemId) return;
    const itemObj = (category === 'rug-expo' ? exhibitions : filteredProducts).find(i => i.id === selectedItemId);
    const imgUrl = itemObj ? ('imageUrl' in itemObj ? itemObj.imageUrl : itemObj.coverUrl) : undefined;
    const w = itemObj && 'width' in itemObj ? itemObj.width : undefined;
    const h = itemObj && 'height' in itemObj ? itemObj.height : undefined;
    handleLaunchWithPreload(selectedItemId, imgUrl, w, h);
  }, [selectedItemId, category, exhibitions, filteredProducts, handleLaunchWithPreload]);

  const isCatalogCategory =
    !['rug-expo', 'final-selection-test', 'premade-decor', 'cart'].includes(String(category)) &&
    Boolean(resolveCategoryDef(String(category), categories));

  if (onOpenProductModal && isCatalogCategory) {
    const publicList = (products && products.length > 0 ? products : allProducts.filter(p => isProductPubliclyVisible(p)));
    return <MarketplaceCatalog category={category} language={language} products={publicList.length ? publicList : categoryProducts} onBack={onBack} onSelectCategory={onSelectCategory} onOpenProduct={onOpenProductModal} onOpenAccount={onOpenAccount} onOpenCart={onOpenCart} selection={selection} />;
  }

  if (String(category) === 'rug-expo') {
    return (
      <div dir={isFa ? 'rtl' : 'ltr'} className={`min-h-[100dvh] ${isLight ? 'bg-[#f7f9f5] text-[#243b30]' : 'bg-[#111c16] text-[#f0f5ef]'}`}>
        <header className={`sticky top-0 z-30 border-b px-4 py-3 backdrop-blur ${getScrollHeaderClass(isHeaderVisible)} ${isLight ? 'border-[#e0e9df] bg-[#f7f9f5]/95' : 'border-white/10 bg-[#111c16]/95'}`}>
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <button type="button" onClick={onBack} className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-current/20 px-3 sm:px-4 text-xs font-bold">{isFa ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}<span className="hidden sm:inline">{isFa ? 'بازگشت به استودیو' : 'Back to studio'}</span><span className="sm:hidden">{isFa ? 'بازگشت' : 'Back'}</span></button>
            <TopHeaderTools language={language} variant={isLight ? 'light' : 'dark'} onOpenCart={onOpenCart} />
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
          <div className={`rounded-[28px] p-6 sm:p-9 ${isLight ? 'bg-[#e8efe6]' : 'bg-[#20382a]'}`}>
            <p className="text-xs font-bold opacity-70">{isFa ? 'استودیو نمایش فرش' : 'RUG STUDIO'}</p>
            <h1 className="mt-3 text-2xl font-black sm:text-3xl">{isFa ? 'نمایشگاه فرش' : 'Rug exhibitions'}</h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 opacity-75">{isFa ? 'یک نمایشگاه انتخاب کنید و مجموعه فرش‌ها را به صورت سه‌بعدی ببینید.' : 'Choose an exhibition to explore its rug collection in 3D.'}</p>
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-black">{isFa ? 'نمایشگاه‌های در دسترس' : 'Available exhibitions'}</h2>
            <div className="flex items-center gap-3">
              <span className="text-xs opacity-70">{isFa ? `${exhibitions.length} نمایشگاه` : `${exhibitions.length} exhibitions`}</span>
              <select aria-label={isFa ? 'انتخاب فروشگاه' : 'Select store'} value={brandFilter || ''} onChange={event => event.target.value ? selectBrand(event.target.value) : clearBrandFilter()} className={`min-h-11 max-w-44 rounded-xl border px-3 text-xs ${isLight ? 'border-[#dce7dc] bg-white' : 'border-white/20 bg-[#20382a]'}`}>
                <option value="">{isFa ? 'همه فروشگاه‌ها' : 'All stores'}</option>
                {allUserProfiles?.filter(profile => profile.role === 'seller' || profile.companyLogo).map(profile => <option key={profile.uid} value={profile.displayName}>{profile.displayName}</option>)}
              </select>
            </div>
          </div>
          {brandFilter && <div className="mt-4 flex items-center gap-3 text-xs"><span>{isFa ? `فروشگاه: ${brandFilter}` : `Store: ${brandFilter}`}</span><button type="button" onClick={clearBrandFilter} className="min-h-11 underline">{isFa ? 'حذف فیلتر' : 'Clear filter'}</button></div>}
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {paginatedExhibitions.map(expo => (
              <article key={expo.id} className={`overflow-hidden rounded-[24px] border ${isLight ? 'border-[#e0e9df] bg-white' : 'border-white/10 bg-white/5'}`}>
                <div className="relative aspect-[16/10] overflow-hidden bg-[#e8efe6]">
                  <ResponsiveImage
                    src={expo.coverUrl}
                    alt={isFa ? expo.nameFa : expo.nameEn}
                    widths={[320, 480, 640]}
                    defaultWidth={480}
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="h-full w-full object-cover"
                  />
                  <button type="button" onClick={event => toggleFavorite(expo.id, event)} aria-label={isFa ? 'تغییر وضعیت علاقه‌مندی' : 'Toggle favorite'} aria-pressed={favorites.includes(expo.id)} className="absolute left-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white"><Heart size={18} className={favorites.includes(expo.id) ? 'fill-red-500 text-red-500' : ''} /></button>
                </div>
                <div className="p-5"><h3 className="font-black">{isFa ? expo.nameFa : expo.nameEn}</h3><p className="mt-2 min-h-12 text-xs leading-6 opacity-70">{isFa ? expo.descriptionFa : expo.descriptionEn}</p><button type="button" onClick={() => onLaunchSim(expo.id, width, height, expo.id)} className="mt-5 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#304b3d] px-4 text-sm font-bold text-white hover:bg-[#405f4d]">{isFa ? 'ورود به نمایشگاه' : 'Enter exhibition'} {isFa ? <ArrowLeft size={16} /> : <ChevronRight size={16} />}</button></div>
              </article>
            ))}
          </div>
          {exhibitions.length === 0 && <p className="mt-8 text-sm opacity-70">{isFa ? 'در حال حاضر نمایشگاهی موجود نیست.' : 'No exhibitions are currently available.'}</p>}
          {totalPages > 1 && <nav aria-label={isFa ? 'صفحات نمایشگاه‌ها' : 'Exhibition pages'} className="mt-7 flex items-center justify-center gap-4"><button type="button" disabled={currentPage === 1} onClick={() => setCurrentPage(page => page - 1)} className="min-h-11 rounded-xl border border-current/20 px-4 text-xs disabled:opacity-40">{isFa ? 'قبلی' : 'Previous'}</button><span className="text-xs">{currentPage} / {totalPages}</span><button type="button" disabled={currentPage === totalPages} onClick={() => setCurrentPage(page => page + 1)} className="min-h-11 rounded-xl border border-current/20 px-4 text-xs disabled:opacity-40">{isFa ? 'بعدی' : 'Next'}</button></nav>}
        </main>
      </div>
    );
  }

  return (
    <div className={`w-full min-h-[100dvh] flex flex-col ${isLight ? 'bg-slate-50 text-slate-900' : 'bg-[#060608] text-white'} font-sans relative pb-10`}>
      
      {/* Background ambient gold aura */}
      <div className="absolute top-0 left-1/4 right-1/4 h-[350px] bg-amber-500/5 blur-[120px] rounded-full pointer-events-none" />

      {/* 1. BRAND OR CATEGORY HEADER BANNER */}
      <div className={`w-full border-b backdrop-blur-md sticky top-0 z-40 ${getScrollHeaderClass(isHeaderVisible)} ${
        isLight ? 'bg-white/80 border-slate-200/60 shadow-sm' : 'bg-black/60 border-white/5'
      }`}>
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          
          <div className="flex items-center gap-4 w-full sm:w-auto">
            {/* Back button */}
            <button
              onClick={onBack}
              className={`p-2.5 rounded-full border transition active:scale-95 flex items-center justify-center cursor-pointer ${
                isLight ? 'bg-slate-100 border-slate-200 hover:bg-slate-200 text-slate-800' : 'bg-white/5 border-white/10 hover:bg-white/10 text-gray-300'
              }`}
            >
              {isFa ? <ChevronRight className="w-5 h-5 text-amber-500" /> : <ChevronLeft className="w-5 h-5 text-amber-500" />}
            </button>

            {/* Seller profile or Standard Category branding */}
            {activeBrand ? (
              <div className="flex items-center gap-3">
                {activeBrand.companyLogo ? (
                  <div className="h-12 min-w-[48px] max-w-[140px] px-2 py-1 rounded-2xl border border-amber-500/20 bg-white dark:bg-slate-900 shadow-md shrink-0 flex items-center justify-center">
                    <ResponsiveImage 
                      src={activeBrand.companyLogo} 
                      alt={activeBrand.displayName} 
                      widths={[160, 320]}
                      defaultWidth={160}
                      sizes="140px"
                      className="max-h-full max-w-full w-auto h-auto object-contain"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-2xl border border-amber-500/20 bg-gradient-to-tr from-amber-500/20 to-yellow-500/10 flex items-center justify-center text-amber-500 font-bold uppercase shrink-0">
                    <Building className="w-6 h-6" />
                  </div>
                )}
                <div className="text-right">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-black tracking-widest text-amber-500 uppercase">
                      {isFa ? 'شیلد شووروم شرکتی' : 'OFFICIAL SELLER HUB'}
                    </span>
                  </div>
                  <h1 className="text-sm font-black tracking-tight">{activeBrand.displayName}</h1>
                  {activeBrand.companySlogan && (
                    <p className="text-[9px] text-gray-400 font-medium italic mt-0.5">{activeBrand.companySlogan}</p>
                  )}
                </div>
              </div>
            ) : (
              <div>
                <span className="text-[9px] font-black tracking-widest text-amber-500 uppercase flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  {isFa ? 'کاتالوگ دکور هوشمند dotVisionX' : 'dotVisionX PREMIUM SHOWCASE'}
                </span>
                <h1 className="text-base font-black tracking-tight mt-0.5">
                  {isFa ? categoryInfo.titleFa : categoryInfo.titleEn}
                </h1>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
            <TopHeaderTools language={language} variant={isLight ? 'light' : 'dark'} onOpenCart={onOpenCart} />
            {/* Quick exit brand profile if filtered */}
            {brandFilter && (
              <button
                onClick={clearBrandFilter}
                className="px-3.5 py-1.5 rounded-full border border-red-500/20 bg-red-500/5 hover:bg-red-500/10 text-red-400 text-[10px] font-black transition active:scale-95 flex items-center gap-1.5 cursor-pointer self-end sm:self-auto"
              >
                <X className="w-3.5 h-3.5" />
                <span>{isFa ? 'حذف فیلتر برند و نمایش تمام محصولات' : 'Show All Brands'}</span>
              </button>
            )}
          </div>

        </div>

        {/* TOP CATEGORY & BRAND FILTER NAV BAR */}
        <div className={`w-full border-t border-dashed px-4 py-2.5 flex items-center justify-between gap-3 overflow-x-auto scrollbar-none ${
          isLight ? 'border-slate-200/80 bg-slate-50/70' : 'border-white/5 bg-black/40'
        }`}>
          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 shrink-0">
            {[
              ...activeCategories.map(c => ({ id: c.slug, labelFa: c.nameFa, labelEn: c.nameEn })),
              { id: 'final-selection-test', labelFa: 'آتلیه انتخاب نهایی (چندتایی)', labelEn: 'Final Atelier' },
              { id: 'premade-decor', labelFa: 'دکور آماده', labelEn: 'Premade Decor' },
            ].map(catItem => {
              const isActive = category === catItem.id;
              return (
                <button
                  key={catItem.id}
                  onClick={() => onSelectCategory && onSelectCategory(catItem.id as Category)}
                  className={`px-3 py-1.5 rounded-xl text-[10.5px] font-black transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
                    isActive
                      ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20 scale-[1.02]'
                      : isLight 
                      ? 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200/80' 
                      : 'bg-white/5 hover:bg-white/10 text-gray-300 border border-white/5'
                  }`}
                >
                  <span>{isFa ? catItem.labelFa : catItem.labelEn}</span>
                </button>
              );
            })}
          </div>

          {/* Brand Quick Selector */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[10px] text-gray-400 font-bold hidden sm:inline">
              {isFa ? 'فیلتر فروشگاه:' : 'Store:'}
            </span>
            <select
              value={brandFilter || ''}
              onChange={(e) => {
                const val = e.target.value;
                if (!val) {
                  clearBrandFilter();
                } else if (selectBrand) {
                  selectBrand(val);
                }
              }}
              className={`text-[10.5px] font-black py-1.5 px-3 rounded-xl border outline-none cursor-pointer transition ${
                isLight ? 'bg-white border-slate-200 text-slate-800' : 'bg-[#121218] border-white/10 text-amber-300'
              }`}
            >
              <option value="">{isFa ? '🏬 همه فروشگاه‌ها (پاساژ)' : '🏬 All Stores'}</option>
              {allUserProfiles?.filter(u => u.role === 'seller' || u.companyLogo).map(seller => (
                <option key={seller.uid} value={seller.displayName}>
                  {seller.displayName}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Brand Bio Section if active */}
      {activeBrand?.companyDescription && (
        <div className={`w-full max-w-7xl mx-auto px-4 mt-6`}>
          <div className={`p-4 rounded-3xl border transition-all duration-300 ${
            isLight ? 'bg-amber-50/50 border-amber-300/40 text-amber-900' : 'bg-amber-950/5 border-amber-500/10 text-amber-200'
          }`}>
            <h3 className="text-xs font-black flex items-center gap-1.5 mb-1 text-amber-500">
              <Info className="w-4 h-4" />
              <span>{isFa ? 'درباره این شرکت:' : 'Company Profile:'}</span>
            </h3>
            <p className="text-[11px] leading-relaxed font-bold">
              {activeBrand.companyDescription}
            </p>
          </div>
        </div>
      )}

      {/* 2. BOUTIQUE STORY STRIP: ALL BRANDS & REGISTERED SELLERS */}
      <div className="w-full max-w-7xl mx-auto px-4 mt-5">
        <div className="flex items-center justify-between mb-2.5">
          <span className="text-[10px] font-black uppercase text-amber-500 tracking-wider flex items-center gap-1.5">
            <Building className="w-3.5 h-3.5" />
            <span>{isFa ? 'غرفه‌ها و برندهای مستقر در پاساژ:' : 'Marketplace Boutiques:'}</span>
          </span>
          {brandFilter && (
            <button
              onClick={clearBrandFilter}
              className="text-[9.5px] font-black text-amber-500 hover:underline cursor-pointer"
            >
              {isFa ? 'مشاهده همه برندها' : 'View All'}
            </button>
          )}
        </div>

        {/* Story Carousel */}
        <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none">
          {/* Card 1: All Brands */}
          <button
            onClick={clearBrandFilter}
            className={`flex flex-col items-center gap-1.5 p-2 rounded-2xl border transition-all cursor-pointer shrink-0 min-w-[80px] active:scale-95 ${
              !brandFilter 
                ? 'bg-amber-500/15 border-amber-500 shadow-md shadow-amber-500/10 ring-2 ring-amber-500/30' 
                : isLight ? 'bg-white border-slate-200 hover:border-slate-300' : 'bg-white/5 border-white/5 hover:border-white/15'
            }`}
          >
            <div className={`w-13 h-13 rounded-2xl flex items-center justify-center font-black text-lg transition-transform ${
              !brandFilter ? 'bg-amber-500 text-slate-950 scale-105' : isLight ? 'bg-slate-100 text-slate-700' : 'bg-white/10 text-gray-200'
            }`}>
              🏬
            </div>
            <span className={`text-[10px] font-black tracking-tight ${!brandFilter ? 'text-amber-500' : 'text-gray-400'}`}>
              {isFa ? 'همه برندها' : 'All Stores'}
            </span>
          </button>

          {/* Cards 2...N: Registered Sellers */}
          {allUserProfiles?.filter(u => u.role === 'seller' || u.companyLogo).map((seller) => {
            const isSellerActive = brandFilter && (
              brandFilter.toLowerCase().trim() === (seller.displayName || '').toLowerCase().trim() ||
              brandFilter.toLowerCase().trim() === (seller.displayNameEn || '').toLowerCase().trim()
            );

            // Count products in this category for this seller
            const sellerProdsCount = categoryProducts.filter(
              p => (p.sellerName || p.seller_name || '').toLowerCase().trim() === (seller.displayName || '').toLowerCase().trim()
            ).length;

            return (
              <button
                key={seller.uid}
                onClick={() => selectBrand?.(seller.displayName)}
                className={`flex flex-col items-center gap-1.5 p-2 rounded-2xl border transition-all cursor-pointer shrink-0 min-w-[88px] max-w-[110px] active:scale-95 ${
                  isSellerActive
                    ? 'bg-amber-500/15 border-amber-500 shadow-md shadow-amber-500/10 ring-2 ring-amber-500/30'
                    : isLight ? 'bg-white border-slate-200 hover:border-slate-300' : 'bg-white/5 border-white/5 hover:border-white/15'
                }`}
              >
                <div className={`w-13 h-13 rounded-2xl p-1 bg-white border flex items-center justify-center overflow-hidden transition-transform shadow-sm relative ${
                  isSellerActive ? 'border-amber-500 ring-2 ring-amber-500/40 scale-105' : 'border-slate-200'
                }`}>
                  {seller.companyLogo ? (
                    <ResponsiveImage 
                      src={seller.companyLogo} 
                      alt={seller.displayName} 
                      widths={[160, 320]}
                      defaultWidth={160}
                      sizes="56px"
                      className="max-h-full max-w-full w-auto h-auto object-contain" 
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <Building className="w-6 h-6 text-amber-500" />
                  )}
                  {isSellerActive && (
                    <span className="absolute bottom-0 right-0 w-3 h-3 bg-amber-500 rounded-full border border-white" />
                  )}
                </div>
                <span className={`text-[10px] font-black tracking-tight text-center truncate max-w-[95px] ${
                  isSellerActive ? 'text-amber-500 font-extrabold' : isLight ? 'text-slate-800' : 'text-gray-300'
                }`}>
                  {seller.displayName}
                </span>
                {sellerProdsCount > 0 && (
                  <span className="text-[8px] font-bold text-gray-400">
                    {sellerProdsCount} {isFa ? 'محصول' : 'items'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. DYNAMIC HASHTAG FILTERS */}
      {availableTags.length > 1 && (
        <div className="w-full max-w-7xl mx-auto px-4 mt-6">
          <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
            <span className={`text-[10px] font-extrabold flex items-center gap-1 shrink-0 ${isLight ? 'text-slate-500' : 'text-gray-400'}`}>
              <Hash className="w-3.5 h-3.5 text-amber-500" />
              <span>{isFa ? 'فیلتر هشتگ‌ها:' : 'Hashtags:'}</span>
            </span>
            {availableTags.map((tag) => {
              const isActive = activeTag === tag;
              return (
                <button
                  key={tag}
                  onClick={() => setActiveTag(tag)}
                  className={`px-3.5 py-1.5 rounded-full text-[10px] font-bold transition duration-300 cursor-pointer active:scale-95 shrink-0 ${
                    isActive 
                      ? 'bg-amber-500 text-black font-black shadow-md shadow-amber-500/20 border-amber-400' 
                      : isLight 
                        ? 'bg-white border border-slate-200 hover:border-slate-300 text-slate-700' 
                        : 'bg-white/5 border border-white/5 hover:border-white/10 text-gray-300'
                  }`}
                >
                  {tag === 'All' ? (isFa ? 'همه طرح‌ها' : 'All Designs') : tag}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. MAIN INTERACTIVE CONTENT GRID */}
      <div className="max-w-7xl mx-auto px-4 mt-6 flex-1 flex flex-col space-y-6 w-full">
        
        {/* Product Catalog Grid Header */}
        <div className="flex justify-between items-center">
          <h2 className="text-xs font-black tracking-wider text-amber-500 uppercase flex items-center gap-1.5">
            <Grid className="w-4 h-4" />
            <span>
              {category === 'rug-expo' 
                ? (isFa ? 'لیست شووروم‌های چندبعدی' : 'Smart Animated Showrooms')
                : (isFa ? 'طرح‌های نفیس قابل انتخاب' : 'Select Premium Design')
              }
            </span>
          </h2>
          <span className="text-[10px] text-gray-400 font-black">
            {category === 'rug-expo' 
              ? (isFa ? `${exhibitions.length} شووروم` : `${exhibitions.length} Showrooms`)
              : (isFa ? `${filteredProducts.length} طرح یافت شد (صفحه ${currentPage} از ${totalPages})` : `${filteredProducts.length} designs (Page ${currentPage} of ${totalPages})`)
            }
          </span>
        </div>

        {/* Catalog grid */}
        {category === 'rug-expo' ? (
          // Expositions Catalog
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {paginatedExhibitions.map((expo) => {
              const isSelected = selectedItemId === expo.id;
              return (
                <motion.div
                  key={expo.id}
                  layout
                  onClick={() => setSelectedItemId(expo.id)}
                  className={`group relative flex flex-col p-3 rounded-2xl border transition-all duration-300 cursor-pointer ${
                    isSelected 
                      ? 'bg-amber-500/5 border-amber-400/80 shadow-[0_0_20px_rgba(245,158,11,0.12)] ring-1 ring-amber-500/50'
                      : isLight 
                        ? 'bg-white border-slate-200 hover:border-slate-300 shadow-sm' 
                        : 'bg-white/5 border-white/5 hover:border-white/10'
                  }`}
                >
                  <div className="w-full aspect-[4/3] rounded-xl overflow-hidden relative">
                    <ResponsiveImage
                      src={expo.coverUrl}
                      alt={expo.nameEn}
                      widths={[320, 480, 640]}
                      defaultWidth={480}
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 33vw, 25vw"
                      className="w-full h-full object-cover transition duration-500 group-hover:scale-105"
                    />
                    <div className="absolute top-2.5 right-2.5 bg-black/70 backdrop-blur-md text-amber-400 text-[8px] font-black px-2.5 py-0.5 rounded-full border border-amber-500/25">
                      {isFa ? 'بیک شده بلندر' : '3D Animated'}
                    </div>
                    
                    {/* Favorite Button */}
                    <button
                      onClick={(e) => toggleFavorite(expo.id, e)}
                      className="absolute top-2.5 left-2.5 p-1.5 rounded-full bg-black/55 hover:bg-black/85 transition z-10"
                      title={isFa ? 'افزودن به علاقه‌مندی‌ها' : 'Add to Favorites'}
                    >
                      <Heart className={`w-3.5 h-3.5 ${favorites.includes(expo.id) ? 'fill-red-500 text-red-500' : 'text-slate-300'}`} />
                    </button>

                    {isSelected && (
                      <div className="absolute inset-0 bg-amber-500/10 flex items-center justify-center">
                        <div className="w-8 h-8 rounded-full bg-amber-500 text-black flex items-center justify-center shadow-lg">
                          <Check className="w-5 h-5 stroke-[3]" />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 text-right flex-1 flex flex-col justify-between">
                    <div>
                      <h4 className="text-xs font-black text-amber-400">{isFa ? expo.nameFa : expo.nameEn}</h4>
                      <p className={`text-[10px] text-gray-300 mt-1 leading-relaxed ${isSelected ? '' : 'line-clamp-2'}`}>
                        {isFa ? expo.descriptionFa : expo.descriptionEn}
                      </p>
                    </div>

                    {/* Direct AR Launch Button under tapped item */}
                    {isSelected && (
                      <motion.div 
                        initial={{ opacity: 0, height: 0, marginTop: 0 }}
                        animate={{ opacity: 1, height: 'auto', marginTop: 12 }}
                        exit={{ opacity: 0, height: 0, marginTop: 0 }}
                        className="pt-2 border-t border-amber-500/25 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onLaunchSim(expo.id, width, height, expo.id);
                          }}
                          className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-slate-950 font-black text-xs shadow-md hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer border border-amber-300/50"
                        >
                          <Sparkles className="w-4 h-4 fill-slate-950 stroke-none animate-pulse" />
                          <span>{isFa ? 'نمایش AR' : 'Launch AR View'}</span>
                          <Maximize2 className="w-3.5 h-3.5" />
                        </button>
                      </motion.div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        ) : (
          // Standard Products Catalog
          paginatedProducts.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {paginatedProducts.map((p, pIdx) => {
                const isSelected = selectedItemId === p.id;
                return (
                  <motion.div
                    key={`${p.id}-${pIdx}`}
                    layout
                    onClick={() => {
                      if (onOpenProductModal) {
                        onOpenProductModal(p);
                      } else {
                        setSelectedItemId(p.id);
                      }
                    }}
                    className={`group relative flex flex-col p-3 rounded-2xl border transition-all duration-300 cursor-pointer ${
                      isSelected 
                        ? 'bg-amber-500/5 border-amber-400/80 shadow-[0_0_20px_rgba(245,158,11,0.12)] ring-1 ring-amber-500/50'
                        : isLight 
                          ? 'bg-white border-slate-200 hover:border-slate-300 shadow-sm' 
                          : 'bg-white/5 border-white/5 hover:border-white/10'
                    }`}
                  >
                    {/* Product Image Cover */}
                    <div className={`w-full aspect-[4/3] rounded-xl overflow-hidden relative border shrink-0 ${isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-800 border-white/5'}`}>
                      {p.imageUrl ? (
                        <ResponsiveImage 
                          src={p.imageUrl} 
                          alt={p.titleEn || p.titleFa} 
                          widths={[320, 480, 640]}
                          defaultWidth={480}
                          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 33vw, 25vw"
                          proxyFallback
                          className="w-full h-full object-cover transition duration-500 group-hover:scale-105" 
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className={`w-full h-full flex items-center justify-center text-xs ${isLight ? 'bg-slate-200 text-slate-600' : 'bg-slate-700 text-slate-400'}`}>
                          {isFa ? 'بدون تصویر' : 'No Image'}
                        </div>
                      )}
                      
                      {/* Tags Badges overlay */}
                      <div className="absolute top-2 right-2 flex flex-wrap gap-1">
                        {p.tags?.slice(0, 2).map((t, idx) => (
                          <span key={idx} className="bg-black/70 backdrop-blur-md text-[8px] font-black text-gray-300 px-2 py-0.5 rounded-full border border-white/5">
                            {t}
                          </span>
                        ))}
                      </div>

                      {/* Favorite Button */}
                      <button
                        onClick={(e) => toggleFavorite(p.id, e)}
                        className="absolute top-2 left-2 p-1.5 rounded-full bg-black/55 hover:bg-black/85 transition z-10"
                        title={isFa ? 'افزودن به علاقه‌مندی‌ها' : 'Add to Favorites'}
                      >
                        <Heart className={`w-3.5 h-3.5 ${favorites.includes(p.id) ? 'fill-red-500 text-red-500' : 'text-slate-300'}`} />
                      </button>

                      {isSelected && (
                        <div className="absolute inset-0 bg-amber-500/10 flex items-center justify-center">
                          <div className="w-8 h-8 rounded-full bg-amber-500 text-black flex items-center justify-center shadow-lg">
                            <Check className="w-5 h-5 stroke-[3]" />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Info lines & Registered Description */}
                    <div className="mt-3 text-right flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex justify-between items-center mb-1">
                          <span className="text-[8px] font-extrabold uppercase text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full">
                            {p.material || 'Premium'}
                          </span>
                          <span className={`text-[9px] font-medium ${isLight ? 'text-slate-500' : 'text-gray-400'}`}>
                            {p.sellerName || 'dotVisionX Prime'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-1">
                          <h4 className={`text-xs font-black mt-1 ${isLight ? 'text-slate-900' : 'text-amber-400'}`}>{isFa ? (p.titleFa || p.nameFa) : (p.titleEn || p.nameEn)}</h4>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setReviewModalTarget({
                                productId: p.id,
                                title: isFa ? (p.titleFa || p.nameFa) : (p.titleEn || p.nameEn),
                                sellerId: p.sellerId || 'system-preset',
                                sellerName: p.sellerName || 'dotVisionX Prime',
                              });
                            }}
                            className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[9px] font-bold transition-all shrink-0"
                            title={isFa ? 'مشاهده و ثبت نظرات خریداران (Rich Snippets)' : 'Customer Reviews'}
                          >
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                            <span>۵.۰</span>
                          </button>
                        </div>
                        
                        {/* REGISTERED DESCRIPTION: displayed prominently when tapped between photo and AR button */}
                        <p className={`text-[10px] mt-1.5 leading-relaxed ${
                          isLight 
                            ? (isSelected ? 'font-medium bg-amber-50/90 p-2 rounded-xl border border-amber-200/80 text-slate-800' : 'text-slate-600 line-clamp-2') 
                            : (isSelected ? 'font-medium bg-black/20 p-2 rounded-xl border border-white/5 text-gray-300' : 'text-gray-300 line-clamp-2')
                        }`}>
                          {isFa ? p.descriptionFa : p.descriptionEn}
                        </p>
                      </div>

                      {/* Direct AR Launch & Dimension controls when selected */}
                      {isSelected && (
                        <motion.div 
                          initial={{ opacity: 0, height: 0, marginTop: 0 }}
                          animate={{ opacity: 1, height: 'auto', marginTop: 12 }}
                          exit={{ opacity: 0, height: 0, marginTop: 0 }}
                          className={`pt-2 border-t space-y-3 ${isLight ? 'border-amber-300' : 'border-amber-500/25'}`}
                        >
                          {/* Registered Product Dimensions Badge */}
                          {(() => {
                            const itemWidth = p.width || (category === 'table-rug' ? 100 : (category === 'wall-covering' || category === 'floor-covering' ? 60 : 150));
                            const itemHeight = p.height || (category === 'table-rug' ? 150 : (category === 'wall-covering' || category === 'floor-covering' ? 60 : 220));
                            return (
                              <div className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                                isLight ? 'bg-amber-50/60 border-amber-200 text-slate-800' : 'bg-black/40 border-white/10 text-gray-200'
                              }`}>
                                <div className="flex items-center gap-1.5 text-[10px] font-extrabold text-amber-500">
                                  <Ruler className="w-3.5 h-3.5" />
                                  <span>{isFa ? 'ابعاد ثبت شده کالا:' : 'Registered Dimensions:'}</span>
                                </div>
                                <div className="text-[11px] font-mono font-black text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-lg border border-amber-500/20 dir-ltr">
                                  {isFa ? `${itemWidth} × ${itemHeight} سانتیمتر` : `${itemWidth} × ${itemHeight} cm`}
                                </div>
                              </div>
                            );
                          })()}

                          <button
                            type="button"
                            disabled={loadingImageId === p.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              const itemWidth = p.width || (category === 'table-rug' ? 100 : (category === 'wall-covering' || category === 'floor-covering' ? 60 : 150));
                              const itemHeight = p.height || (category === 'table-rug' ? 150 : (category === 'wall-covering' || category === 'floor-covering' ? 60 : 220));
                              handleLaunchWithPreload(p.id, p.imageUrl, itemWidth, itemHeight);
                            }}
                            className={`w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-slate-950 font-black text-xs shadow-md hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer border border-amber-300/50 ${
                              loadingImageId === p.id ? 'opacity-80 cursor-wait' : ''
                            }`}
                          >
                            {loadingImageId === p.id ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin text-slate-950" />
                                <span>{isFa ? 'در حال دریافت تصویر باکیفیت...' : 'Loading HD Image...'}</span>
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-4 h-4 fill-slate-950 stroke-none animate-pulse" />
                                <span>{isFa ? 'نمایش AR' : 'Launch AR View'}</span>
                                <Maximize2 className="w-3.5 h-3.5" />
                              </>
                            )}
                          </button>
                        </motion.div>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-12 border border-dashed border-gray-500/10 rounded-3xl p-6">
              <div className="w-12 h-12 bg-amber-500/10 border border-amber-500/20 text-amber-500 flex items-center justify-center rounded-full mx-auto mb-3">
                <X className="w-6 h-6 animate-pulse" />
              </div>
              <h3 className="text-xs font-black">{isFa ? 'هیچ طرحی در این هشتگ یافت نشد' : 'No designs found under this hashtag'}</h3>
              <p className="text-[10px] text-gray-400 mt-1">{isFa ? 'لطفاً هشتگ دیگری را انتخاب کنید یا فیلتر برند را بردارید.' : 'Please try a different tag or clear the brand filter.'}</p>
            </div>
          )
        )}

        {/* PAGINATION BAR (10 items per page with Jump to Page control) */}
        {totalPages > 1 && (
          <div className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-4 mt-4 ${
            isLight ? 'bg-white border-slate-200 shadow-sm' : 'bg-black/30 border-white/10'
          }`}>
            {/* Page number buttons & prev/next */}
            <div className="flex items-center gap-2">
              <button
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                className={`p-2 rounded-xl border transition text-xs font-bold flex items-center gap-1 ${
                  currentPage <= 1
                    ? 'opacity-30 cursor-not-allowed'
                    : isLight ? 'bg-slate-100 hover:bg-slate-200 border-slate-300' : 'bg-white/5 border-white/10 hover:bg-white/10'
                }`}
              >
                <ChevronRight className="w-4 h-4" />
                <span>{isFa ? 'صفحه قبلی' : 'Previous'}</span>
              </button>

              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar max-w-[220px] sm:max-w-none">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((pg) => (
                  <button
                    key={pg}
                    onClick={() => setCurrentPage(pg)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition ${
                      currentPage === pg
                        ? 'bg-amber-500 text-slate-950 shadow-md'
                        : isLight ? 'bg-slate-100 border border-slate-200 text-slate-700' : 'bg-white/5 text-gray-300 border border-white/5'
                    }`}
                  >
                    {pg}
                  </button>
                ))}
              </div>

              <button
                disabled={currentPage >= totalPages}
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                className={`p-2 rounded-xl border transition text-xs font-bold flex items-center gap-1 ${
                  currentPage >= totalPages
                    ? 'opacity-30 cursor-not-allowed'
                    : isLight ? 'bg-slate-100 hover:bg-slate-200 border-slate-300' : 'bg-white/5 border-white/10 hover:bg-white/10'
                }`}
              >
                <span>{isFa ? 'صفحه بعدی' : 'Next'}</span>
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            {/* Jump to Page Control */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-gray-400">
                {isFa ? 'پرش به صفحه:' : 'Jump to page:'}
              </span>
              <input
                type="number"
                min={1}
                max={totalPages}
                value={jumpPageInput}
                onChange={(e) => setJumpPageInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleJumpPage();
                }}
                placeholder={currentPage.toString()}
                className={`w-14 text-center text-xs py-1.5 px-2 rounded-xl border font-mono focus:outline-none focus:border-amber-500 ${
                  isLight ? 'bg-slate-50 border-slate-300 text-slate-800' : 'bg-black/40 border-white/15 text-amber-400'
                }`}
              />
              <button
                type="button"
                onClick={handleJumpPage}
                className="px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition active:scale-95 cursor-pointer shadow-sm"
              >
                {isFa ? 'پرش' : 'Go'}
              </button>
            </div>
          </div>
        )}

      </div>

      {reviewModalTarget && (
        <ProductReviewsModal
          isOpen={!!reviewModalTarget}
          onClose={() => setReviewModalTarget(null)}
          productId={reviewModalTarget.productId}
          productTitle={reviewModalTarget.title}
          sellerId={reviewModalTarget.sellerId}
          sellerName={reviewModalTarget.sellerName}
          language={language}
        />
      )}

    </div>
  );
}
