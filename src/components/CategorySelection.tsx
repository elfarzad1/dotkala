/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Sparkles, 
  Image as ImageIcon, 
  Wallpaper, 
  Layers, 
  Globe, 
  Sun, 
  Moon, 
  ChevronRight, 
  ChevronLeft,
  Cpu,
  User,
  Menu,
  X,
  Building,
  Building2,
  Ruler,
  Heart,
  ArrowLeft,
  ArrowRight
} from 'lucide-react';
import { Language, Category } from '../types';
import { useAuth } from '../contexts/AuthContext';
import DashboardPanels from './DashboardPanels';
import { TouchScrollContainer } from './common/TouchScrollContainer';
import { createSlug } from '../utils/seo';
import { RUG_MATERIALS, TABLO_RUG_MATERIALS, WALL_MATERIALS, FLOOR_MATERIALS } from '../data';
import { doesProductMatchCategory, resolveBaseType } from '../utils/productCategories';
import { isProductPubliclyVisible } from '../utils/productVisibility';
import TopHeaderTools from './TopHeaderTools';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import ResponsiveImage from './common/ResponsiveImage';

interface CategorySelectionProps {
  onSelectCategory: (category: Category) => void;
  language: Language;
  setLanguage: React.Dispatch<React.SetStateAction<Language>>;
  theme: 'light' | 'dark';
  setTheme: React.Dispatch<React.SetStateAction<'light' | 'dark'>>;
  onOpenProductModal?: (product: any) => void;
  onOpenAccount: () => void;
  onOpenCart?: () => void;
  onNavigate?: (path: string) => void;
}

export default function CategorySelection({
  onSelectCategory,
  language,
  setLanguage,
  theme,
  setTheme,
  onOpenProductModal,
  onOpenAccount,
  onOpenCart,
  onNavigate,
}: CategorySelectionProps) {
  const isFa = language === 'fa';
  const isLight = theme === 'light';
  
  const { 
    user, 
    brandFilter, 
    clearBrandFilter, 
    selectBrand,
    allUserProfiles,
    serverStatus,
    serverLatency,
    checkServerConnection,
    products,
    allProducts,
    openAuthModal,
    favorites,
    toggleFavorite,
    categories: authCategories,
    activeCategories,
  } = useAuth();
  const [showDashboard, setShowDashboard] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [hoveredId, setHoveredId] = useState<Category | null>(null);
  const [isPinging, setIsPinging] = useState(false);
  const isHeaderVisible = useScrollHeaderVisible(brandFilter);

  const resolvedBrand = useMemo(() => {
    if (!brandFilter || !allUserProfiles) return null;
    const cleanFilter = brandFilter.toLowerCase().trim();
    const slugFilter = createSlug(cleanFilter);
    const compactFilter = cleanFilter.replace(/[\s_-]+/g, '');
    return allUserProfiles.find(u => {
      const dName = (u.displayName || '').toLowerCase().trim();
      const dNameEn = (u.displayNameEn || '').toLowerCase().trim();
      return (
        dName === cleanFilter ||
        (dNameEn && dNameEn === cleanFilter) ||
        createSlug(dName) === slugFilter ||
        (dNameEn && createSlug(dNameEn) === slugFilter) ||
        dName.replace(/[\s_-]+/g, '') === compactFilter ||
        (dNameEn && dNameEn.replace(/[\s_-]+/g, '') === compactFilter) ||
        u.uid.toLowerCase() === cleanFilter
      );
    }) || null;
  }, [brandFilter, allUserProfiles]);

  const suspendedSellerIds = useMemo(
    () => new Set((allUserProfiles || []).filter(p => p.role === 'seller' && p.isSuspended).map(p => p.uid)),
    [allUserProfiles]
  );

  // Curated 7 products for each active marketplace category
  const categoryStrips = useMemo(() => {
    const rawProductsList = ((allProducts && allProducts.length > 0) ? allProducts : products).filter(
      p => isProductPubliclyVisible(p, suspendedSellerIds)
    );
    let activeCompanyProducts = rawProductsList;
    if (brandFilter) {
      const brandMatched = rawProductsList.filter(
        p => (p.sellerName || p.seller_name || '').toLowerCase().trim() === brandFilter.toLowerCase().trim()
      );
      if (brandMatched.length > 0) {
        activeCompanyProducts = brandMatched;
      }
    }

    const presetMap = {
      rug: RUG_MATERIALS,
      'table-rug': TABLO_RUG_MATERIALS,
      'floor-covering': FLOOR_MATERIALS,
      'wall-covering': WALL_MATERIALS,
    };

    const iconMap = {
      rug: '🛋️',
      'table-rug': '🖼️',
      'floor-covering': '🪵',
      'wall-covering': '🧱',
    };

    const buildStrip = (
      catId: Category,
      presets: any[],
      titleFa: string,
      titleEn: string,
      subtitleFa: string,
      subtitleEn: string,
      icon: string,
      baseType: 'rug' | 'table-rug' | 'floor-covering' | 'wall-covering'
    ) => {
      const matched = activeCompanyProducts.filter(
        p => doesProductMatchCategory(p, catId, authCategories) && p.imageUrl
      );

      const presetItems = presets.map((item, idx) => ({
        id: item.id || `preset_${catId}_${idx}`,
        title: isFa ? item.nameFa : item.nameEn,
        titleFa: item.nameFa,
        titleEn: item.nameEn,
        descriptionFa: item.descriptionFa,
        descriptionEn: item.descriptionEn,
        imageUrl: item.imageUrl || item.customTextureUrl,
        category: catId,
        width: item.width || (baseType === 'table-rug' ? 100 : (baseType === 'rug' ? 150 : 60)),
        height: item.height || (baseType === 'table-rug' ? 150 : (baseType === 'rug' ? 220 : 60)),
        material: item.type || 'Silk',
        sellerName: 'dotVisionX Prime',
        color: item.baseColor || '#fff',
      }));

      const combined = [...matched];
      for (const pItem of presetItems) {
        if (combined.length >= 7) break;
        if (!combined.some(c => c.id === pItem.id)) {
          combined.push(pItem);
        }
      }

      return {
        catId,
        titleFa,
        titleEn,
        subtitleFa,
        subtitleEn,
        icon,
        items: combined.slice(0, 7)
      };
    };

    return activeCategories.map(cat => {
      const baseType = resolveBaseType(cat.slug, authCategories);
      return buildStrip(
        cat.slug,
        presetMap[baseType] || RUG_MATERIALS,
        cat.nameFa,
        cat.nameEn,
        cat.descriptionFa || (isFa ? 'کلکسیون برگزیده این دسته‌بندی' : 'Curated designs in this category'),
        cat.descriptionEn || 'Curated designs in this category',
        iconMap[baseType] || '🛋️',
        baseType
      );
    });
  }, [allProducts, products, suspendedSellerIds, brandFilter, isFa, activeCategories, authCategories]);

  // Curated Luxury Categories matching the requested scope
  const categories = useMemo(() => {
    const rawProductsList = ((allProducts && allProducts.length > 0) ? allProducts : products).filter(
      p => isProductPubliclyVisible(p, suspendedSellerIds)
    );

    // Filter by active brand profile if brandFilter is set (e.g. www.site.com/company_name)
    let activeCompanyProducts = rawProductsList;
    if (brandFilter) {
      const brandMatched = rawProductsList.filter(
        p => p.sellerName?.toLowerCase().trim() === brandFilter.toLowerCase().trim()
      );
      if (brandMatched.length > 0) {
        activeCompanyProducts = brandMatched;
      }
    }

    // Helper to extract the first available image in catalog or category
    const getFirstImageForCategory = (catId: Category, fallbackUnsplash: string) => {
      if (catId === 'final-selection-test' || catId === 'rug-expo') {
        // Entire Catalog / Showroom button: Take the VERY FIRST product image in this company's (or overall) catalog
        const firstInCatalog = activeCompanyProducts.find(p => p.imageUrl && p.imageUrl.trim().length > 0);
        return firstInCatalog?.imageUrl || fallbackUnsplash;
      }

      // For specific catalog categories: find the FIRST product matching this category
      const firstMatchingProduct = activeCompanyProducts.find(
        p => doesProductMatchCategory(p, catId, authCategories) && p.imageUrl && p.imageUrl.trim().length > 0
      );
      if (firstMatchingProduct?.imageUrl) {
        return firstMatchingProduct.imageUrl;
      }

      // Fallback: If no product specifically in this category exists yet for this company, use company's overall first product image or default fallback
      const firstInCompanyCatalog = activeCompanyProducts.find(p => p.imageUrl && p.imageUrl.trim().length > 0);
      return firstInCompanyCatalog?.imageUrl || fallbackUnsplash;
    };

    const metaByBaseType = {
      rug: {
        fallbackImg: 'https://images.unsplash.com/photo-1600121848594-d8644e57abab?auto=format&fit=crop&w=800&q=80',
        themeColor: '#b45309',
        badgeFa: 'کف‌پوش غیرتکرارپذیر',
        badgeEn: 'Non-Repeating Floor',
        defaultDescFa: 'شبیه‌سازی دقیق روی کف اتاق در فضای سه‌بعدی و واقعیت افزوده',
        defaultDescEn: 'Experience bespoke pieces on your floor with responsive physical depth.',
        icon: Sparkles,
      },
      'table-rug': {
        fallbackImg: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=800&q=80',
        themeColor: '#c2410c',
        badgeFa: 'دیوارکوب غیرتکرارپذیر',
        badgeEn: 'Framed Wall Art',
        defaultDescFa: 'آویختن و بررسی تابلوها و آثار دیواری در ابعاد واقعی روی دیوار',
        defaultDescEn: 'Hang museum-grade artwork virtually with real-time framing.',
        icon: ImageIcon,
      },
      'wall-covering': {
        fallbackImg: 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=800&q=80',
        themeColor: '#6d28d9',
        badgeFa: 'دیوارپوش تکرارپذیر',
        badgeEn: 'Repeating Wallpapers',
        defaultDescFa: 'بررسی و تماشای پوشش‌های تکرارپذیر دیوار با بافت واقعی',
        defaultDescEn: 'Explore tactile wallpaper textures and architectural wall backdrops.',
        icon: Wallpaper,
      },
      'floor-covering': {
        fallbackImg: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=800&q=80',
        themeColor: '#047857',
        badgeFa: 'کف‌پوش تکرارپذیر',
        badgeEn: 'Repeating Flooring',
        defaultDescFa: 'شبیه‌سازی پارکت، سرامیک، سنگ اسلب و کف‌پوش‌های مدرن یکپارچه',
        defaultDescEn: 'Preview marbles, parquets, and seamless architectural flooring.',
        icon: Layers,
      },
    };

    const dynamicCatalogCards = activeCategories.map(cat => {
      const baseType = resolveBaseType(cat.slug, authCategories);
      const meta = metaByBaseType[baseType] || metaByBaseType.rug;
      return {
        id: cat.slug as Category,
        menuKey: cat.slug,
        defaultTitleFa: cat.nameFa,
        defaultTitleEn: cat.nameEn,
        descFa: cat.descriptionFa || meta.defaultDescFa,
        descEn: cat.descriptionEn || meta.defaultDescEn,
        image: cat.coverImage || getFirstImageForCategory(cat.slug, meta.fallbackImg),
        themeColor: meta.themeColor,
        badgeFa: meta.badgeFa,
        badgeEn: meta.badgeEn,
        icon: meta.icon,
      };
    });

    const studioToolCards = [
      {
        id: 'rug-expo' as Category,
        menuKey: 'expo' as const,
        defaultTitleFa: 'نمایشگاه هوشمند مجازی',
        defaultTitleEn: 'Smart Virtual Exhibition',
        descFa: 'قدم زدن در شو‌روم‌ها و تالارهای مجلل نمایشگاهی آثار برگزیده و نایاب سال',
        descEn: 'Take an architectural walkthrough across our curated virtual museum galleries.',
        image: getFirstImageForCategory('rug-expo', 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=800&q=80'),
        themeColor: '#be185d',
        badgeFa: 'تالار برگزیدگان dotVisionX',
        badgeEn: 'Curated Hall of Craft',
        icon: Sparkles,
      },
      {
        id: 'final-selection-test' as Category,
        menuKey: 'final-test' as const,
        defaultTitleFa: 'آتلیه و تست انتخاب نهایی',
        defaultTitleEn: 'Final Selection Atelier',
        descFa: 'مقایسه همزمان مدل‌های برگزیده در کنار هم با پالت‌های رنگی و ژورنال دکوراسیون',
        descEn: 'Compare your top-tier design options side-by-side with interactive physical swatches.',
        image: getFirstImageForCategory('final-selection-test', 'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=800&q=80'),
        themeColor: '#1d4ed8',
        badgeFa: 'کارگاه طراحی شخصی',
        badgeEn: 'Bespoke Comparison Suite',
        icon: Sparkles,
      },
      {
        id: 'premade-decor' as Category,
        menuKey: 'premade-decor' as const,
        defaultTitleFa: 'دیدن فرش در دکور آماده',
        defaultTitleEn: 'See Rug in Premade Decor',
        descFa: 'تست زنده ۵ فرش منتخب روی چیدمان آماده با قابلیت تغییر پارچه مبل و پرسپکتیو floor mapping',
        descEn: 'Test 5 selected rugs live in premade decor with instant sofa fabric switching and perspective mapping.',
        image: 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=800&q=80',
        themeColor: '#059669',
        badgeFa: 'تغییر رنگ مبل و فرش',
        badgeEn: 'Interactive Decor & Sofa Fabrics',
        icon: Sparkles,
      }
    ];

    return [...dynamicCatalogCards, ...studioToolCards].map(item => ({
      ...item,
      titleFa: item.defaultTitleFa,
      titleEn: item.defaultTitleEn,
    }));
  }, [brandFilter, allProducts, products, suspendedSellerIds, activeCategories, authCategories]);

  const handleThemeToggle = useCallback(() => {
    setTheme(prev => prev === 'light' ? 'dark' : 'light');
  }, [setTheme]);

  const handleLangToggle = useCallback(() => {
    setLanguage(prev => prev === 'fa' ? 'en' : 'fa');
  }, [setLanguage]);

  const handleCloseDashboard = useCallback(() => {
    setShowDashboard(false);
  }, []);

  const handleLaunchSim = useCallback((category: Category, presetId: string) => {
    setShowDashboard(false);
    onSelectCategory(category);
    localStorage.setItem('npv_active_preset_id', presetId);
  }, [onSelectCategory]);

  const handleNavigateRoute = useCallback((path: string) => {
    if (onNavigate) {
      onNavigate(path);
    } else if (typeof window !== 'undefined') {
      window.history.pushState({ npvNavigation: true }, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  }, [onNavigate]);

  const handlePingConnection = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isPinging) return;
    setIsPinging(true);
    await checkServerConnection();
    setTimeout(() => setIsPinging(false), 800);
  }, [isPinging, checkServerConnection]);

  return (
    <div 
      className={`min-h-full w-full flex flex-col transition-colors duration-500 pb-16 relative overflow-hidden ${
        isLight 
          ? 'bg-gradient-to-b from-[#fbfcff] to-[#f4f7fc] text-slate-900' 
          : 'dark bg-gradient-to-tr from-[#020203] via-[#050508] to-[#0d0d12] text-white'
      }`}
      dir={isFa ? 'rtl' : 'ltr'}
    >
      {/* CSS Animation injection for the shiny glare sweeps */}
      <style>{`
        @keyframes shinesweep {
          0% { transform: translateX(-150%) skewX(-15deg); }
          50% { transform: translateX(250%) skewX(-15deg); }
          100% { transform: translateX(250%) skewX(-15deg); }
        }
        .shiny-btn-sweep {
          animation: shinesweep 4s infinite ease-in-out;
        }
      `}</style>

      {/* LUXURY AMBIENT PLATINUM & WHITE SHAPES */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
        <motion.div 
          animate={{
            x: [0, 40, -40, 0],
            y: [0, -40, 40, 0],
            scale: [1, 1.05, 0.95, 1]
          }}
          transition={{
            duration: 25,
            repeat: Infinity,
            ease: "easeInOut"
          }}
          className={`absolute w-[45vw] h-[45vw] rounded-full blur-[140px] ${
            isLight ? 'bg-amber-300 top-[-10%] left-[-10%] opacity-[0.06]' : 'bg-white top-[-15%] left-[-15%] opacity-[0.03]'
          }`}
        />
        <motion.div 
          animate={{
            x: [0, -30, 30, 0],
            y: [0, 30, -30, 0],
            scale: [1, 0.95, 1.05, 1]
          }}
          transition={{
            duration: 22,
            repeat: Infinity,
            ease: "easeInOut"
          }}
          className={`absolute w-[40vw] h-[40vw] rounded-full blur-[130px] ${
            isLight ? 'bg-orange-300 bottom-[-5%] right-[-5%] opacity-[0.05]' : 'bg-slate-300 bottom-[-10%] right-[-10%] opacity-[0.04]'
          }`}
        />
      </div>

      {/* LUXURY FLOATING GLASS HEADER */}
      <header 
        dir="rtl"
        className={`px-2.5 sm:px-6 py-2 sm:py-4 flex items-center justify-between border-b sticky top-0 z-50 backdrop-blur-xl gap-1.5 sm:gap-4 ${getScrollHeaderClass(isHeaderVisible || isMobileMenuOpen)} ${
          isLight 
            ? 'border-slate-200/50 bg-[#fbfcff]/85 shadow-[0_4px_30px_rgba(0,0,0,0.01)]' 
            : 'border-white/5 bg-[#050508]/90 shadow-[0_8px_32px_rgba(0,0,0,0.6)]'
        }`}
      >
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
          <a href="/" className="hidden sm:inline-flex rounded-lg border border-slate-300/70 px-2 py-1.5 text-[10px] font-bold text-slate-600 hover:bg-slate-100 dark:border-white/20 dark:text-slate-300 dark:hover:bg-white/10" aria-label={isFa ? 'بازگشت به صفحه اصلی dotVisionX' : 'Return to dotVisionX home'}>
            {isFa ? 'خانه' : 'Home'}
          </a>
          <div className="relative flex items-center justify-center shrink-0">
            <span className={`absolute inline-flex h-2 w-2 sm:h-2.5 sm:w-2.5 rounded-full opacity-75 animate-ping ${isLight ? 'bg-amber-400' : 'bg-white/50'}`} />
            <span className={`relative inline-flex rounded-full h-2 w-2 sm:h-2.5 sm:w-2.5 ${isLight ? 'bg-amber-500' : 'bg-white'}`} />
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2.5 min-w-0">
            <span className="text-[11px] sm:text-sm font-black tracking-wider text-slate-800 dark:text-white flex items-center gap-1 whitespace-nowrap truncate max-w-[115px] sm:max-w-none">
              {brandFilter ? (
                <span className="text-amber-500 font-extrabold flex items-center gap-1 truncate">
                  👑 {brandFilter}
                </span>
              ) : (
                isFa ? 'dotVisionX' : 'dotVisionX'
              )}
            </span>
            {brandFilter ? (
              <button
                onClick={clearBrandFilter}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[8px] sm:text-[9px] font-extrabold bg-amber-500 hover:bg-amber-600 text-white transition-all cursor-pointer shadow-sm active:scale-95 shrink-0"
              >
                {isFa ? 'اصلی' : 'Main'}
              </button>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 py-0.5">
          <TopHeaderTools
            language={language}
            variant={isLight ? 'light' : 'dark'}
            onOpenCart={onOpenCart}
          />

          {/* DESKTOP INTERACTIVE CONTROLS */}
          <div className="hidden md:flex items-center gap-2 shrink-0">
          {/* Dashboard (Available for all visitors/buyers & admins/sellers) */}
          <button
            onClick={() => setShowDashboard(prev => !prev)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black tracking-wide transition-all cursor-pointer active:scale-95 border shrink-0 ${
              isLight
                ? 'bg-amber-50/40 border-amber-200/50 text-amber-800 hover:bg-amber-50 shadow-sm'
                : 'bg-white/5 border-white/10 text-white hover:bg-white/10'
            }`}
            title={isFa ? 'پنل و شووروم هوشمند' : 'Showrooms & Panel'}
          >
            <Cpu className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">
              {isFa ? 'شوروم' : 'Showroom'}
            </span>
          </button>

          {/* User Profile login */}
          <button
            onClick={() => user ? onOpenAccount() : openAuthModal()}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black tracking-wide transition-all cursor-pointer active:scale-95 border shrink-0 ${
              isLight
                ? 'bg-slate-50 border-slate-200/50 text-slate-700 hover:bg-slate-100 shadow-sm'
                : 'bg-white/5 border-white/5 text-gray-300 hover:bg-white/10'
            }`}
          >
            <User className="w-3.5 h-3.5 text-amber-500 dark:text-white shrink-0" />
            <span className="whitespace-nowrap max-w-[120px] truncate">
              {user ? (user.displayName || 'پروفایل') : (isFa ? 'ورود' : 'Login')}
            </span>
          </button>

          {/* Language selection toggle */}
          <button
            onClick={handleLangToggle}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black transition-all cursor-pointer active:scale-95 border shrink-0 ${
              isLight 
                ? 'bg-white border-slate-200/50 text-slate-700 hover:bg-slate-50 shadow-sm' 
                : 'bg-white/5 border-white/5 text-gray-300 hover:bg-white/10'
            }`}
          >
            <Globe className="w-3.5 h-3.5 text-amber-500 dark:text-white shrink-0" />
            <span className="font-bold text-[9.5px]">{isFa ? 'EN' : 'FA'}</span>
          </button>

          {/* Day / Night Theme Toggle */}
          <button
            onClick={handleThemeToggle}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black transition-all cursor-pointer active:scale-95 border shrink-0 ${
              isLight 
                ? 'bg-amber-50/50 border-amber-200/40 text-amber-700 hover:bg-amber-100/40' 
                : 'bg-white/5 border-white/10 text-white hover:bg-white/10'
            }`}
            title={isFa ? 'تغییر رنگ پوسته' : 'Toggle Theme'}
          >
            {isLight ? (
              <>
                <Moon className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                <span className="text-[9px] font-black uppercase tracking-wider">{isFa ? 'تیره' : 'Noir'}</span>
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5 text-white shrink-0" />
                <span className="text-[9px] font-black uppercase tracking-wider">{isFa ? 'روشن' : 'Blanc'}</span>
              </>
            )}
          </button>
          </div>

          {/* MOBILE HAMBURGER MENU BUTTON */}
          <div className="flex md:hidden items-center gap-2 shrink-0">
            <button
              onClick={() => setIsMobileMenuOpen(prev => !prev)}
              aria-label="Toggle Navigation Menu"
              className={`p-2 rounded-xl border transition-all cursor-pointer active:scale-90 flex items-center justify-center ${
                isLight
                  ? 'bg-amber-500 text-slate-950 border-amber-400 shadow-md'
                  : 'bg-amber-500/20 border-amber-500/40 text-amber-400'
              }`}
            >
              {isMobileMenuOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* MOBILE COLLAPSIBLE HAMBURGER DRAWER MENU */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10, height: 0 }}
            animate={{ opacity: 1, y: 0, height: 'auto' }}
            exit={{ opacity: 0, y: -10, height: 0 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className={`sticky top-[52px] z-40 md:hidden border-b backdrop-blur-2xl px-4 py-3 space-y-2.5 overflow-hidden ${
              isLight
                ? 'bg-[#fbfcff]/95 border-slate-200/80 shadow-xl text-slate-900'
                : 'bg-[#08080d]/95 border-white/10 shadow-2xl text-white'
            }`}
          >
            <div className="grid grid-cols-2 gap-2">
              {/* Showroom */}
              <button
                onClick={() => {
                  setShowDashboard(prev => !prev);
                  setIsMobileMenuOpen(false);
                }}
                className={`p-2.5 rounded-xl border flex items-center gap-2 text-xs font-black transition cursor-pointer active:scale-95 ${
                  isLight
                    ? 'bg-slate-100 border-slate-200 text-slate-800'
                    : 'bg-white/5 border-white/10 text-white'
                }`}
              >
                <Cpu className="w-4 h-4 text-amber-500 shrink-0" />
                <span>{isFa ? 'شوروم' : 'Showroom'}</span>
              </button>

              {/* User Login / Profile */}
              <button
                onClick={() => {
                  if (user) onOpenAccount(); else openAuthModal();
                  setIsMobileMenuOpen(false);
                }}
                className={`p-2.5 rounded-xl border flex items-center gap-2 text-xs font-black transition cursor-pointer active:scale-95 ${
                  isLight
                    ? 'bg-slate-100 border-slate-200 text-slate-800'
                    : 'bg-white/5 border-white/10 text-white'
                }`}
              >
                <User className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="truncate">
                  {user ? (user.displayName || 'پروفایل کاربر') : (isFa ? 'ورود / حساب کاربری' : 'Login / Register')}
                </span>
              </button>

              {/* Language Switch */}
              <button
                onClick={() => {
                  handleLangToggle();
                  setIsMobileMenuOpen(false);
                }}
                className={`p-2.5 rounded-xl border flex items-center gap-2 text-xs font-black transition cursor-pointer active:scale-95 ${
                  isLight
                    ? 'bg-slate-100 border-slate-200 text-slate-800'
                    : 'bg-white/5 border-white/10 text-white'
                }`}
              >
                <Globe className="w-4 h-4 text-amber-500 shrink-0" />
                <span>{isFa ? 'زبان: English' : 'Language: فارسی'}</span>
              </button>
            </div>

            {/* Theme Toggle & Server Ping Row */}
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/40 dark:border-white/5">
              {/* Theme Toggle */}
              <button
                onClick={() => {
                  handleThemeToggle();
                  setIsMobileMenuOpen(false);
                }}
                className={`flex-1 py-2 px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-black transition cursor-pointer active:scale-95 ${
                  isLight
                    ? 'bg-slate-100 border-slate-200 text-slate-800'
                    : 'bg-white/5 border-white/10 text-white'
                }`}
              >
                {isLight ? (
                  <>
                    <Moon className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span>{isFa ? 'تغییر به تم تیره' : 'Dark Mode'}</span>
                  </>
                ) : (
                  <>
                    <Sun className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>{isFa ? 'تغییر به تم روشن' : 'Light Mode'}</span>
                  </>
                )}
              </button>

              {/* Server connection indicator */}
              <button
                onClick={async (e) => {
                  e.stopPropagation();
                  if (isPinging) return;
                  setIsPinging(true);
                  await checkServerConnection();
                  setTimeout(() => setIsPinging(false), 800);
                }}
                className={`py-2 px-3 rounded-xl border text-[10px] font-black flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer ${
                  serverStatus === 'connected'
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                    : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${serverStatus === 'connected' ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                <span>{serverStatus === 'connected' ? (isFa ? `سرور زنده (${serverLatency ?? '?'}ms)` : 'Server Live') : (isFa ? 'سرور آفلاین' : 'Offline')}</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* HERO / WELCOME HEADER */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 md:py-12 flex flex-col justify-start space-y-10 z-10 relative">

        <section aria-labelledby="studio-tools-title" className="space-y-5">
          <div className={`rounded-[28px] p-6 sm:p-9 ${isLight ? 'bg-[#e8efe6] text-[#243c30]' : 'bg-[#1c3027] text-[#f2f6ef]'}`}>
            <p className="text-xs font-bold opacity-70">{isFa ? 'استودیو نمایش' : 'VISUALIZATION STUDIO'}</p>
            <h2 id="studio-tools-title" className="mt-3 text-2xl font-black sm:text-3xl">{isFa ? 'انتخاب را با دیدن شروع کنید' : 'See your choices come to life'}</h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 opacity-80">{isFa ? 'محصولات فروشگاه‌ها را در فضای خود ببینید، فرش‌ها را مقایسه کنید یا وارد نمایشگاه سه‌بعدی شوید.' : 'Preview products in your space, compare rugs, or explore a 3D exhibition.'}</p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((category) => {
              const Icon = category.icon;
              return (
                <button key={category.id} type="button" onClick={() => onSelectCategory(category.id)} className={`group flex min-h-40 flex-col items-start rounded-[22px] border p-5 text-start transition hover:-translate-y-0.5 ${isLight ? 'border-[#dce7dc] bg-white hover:border-[#91ad98]' : 'border-white/10 bg-white/5 hover:border-[#91ad98]'}`}>
                  <span className={`flex h-11 w-11 items-center justify-center rounded-2xl ${isLight ? 'bg-[#e9f1e8] text-[#496b55]' : 'bg-white/10 text-[#b4ceb9]'}`}><Icon size={20} aria-hidden="true" /></span>
                  <span className="mt-4 text-sm font-black">{isFa ? category.titleFa : category.titleEn}</span>
                  <span className={`mt-2 flex-1 text-xs leading-6 ${isLight ? 'text-[#687c6e]' : 'text-slate-400'}`}>{isFa ? category.descFa : category.descEn}</span>
                  <span className="mt-4 flex items-center gap-2 text-xs font-bold text-[#75987e]">{isFa ? 'انتخاب و شروع' : 'Explore'} {isFa ? <ArrowLeft size={15} /> : <ArrowRight size={15} />}</span>
                </button>
              );
            })}
          </div>
        </section>
        
        {/* LUXURY TYPOGRAPHY HERO SECTION WITH SPACIOUS WHITE-SPACE */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          className="hidden"
        >
          <div className="flex flex-col items-center justify-center gap-4">
            {brandFilter && (
              <motion.div 
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.5, type: 'spring' }}
                className="h-16 sm:h-20 min-w-[72px] max-w-[220px] px-3.5 py-1.5 rounded-2xl bg-slate-900/90 border-2 border-amber-500/40 flex items-center justify-center text-3xl shadow-xl shadow-amber-500/5 mb-2 shrink-0"
              >
                {resolvedBrand?.companyLogo ? (
                  resolvedBrand.companyLogo.startsWith('data:image') || resolvedBrand.companyLogo.startsWith('http') ? (
                    <ResponsiveImage 
                      src={resolvedBrand.companyLogo} 
                      alt={brandFilter} 
                      widths={[160, 320]}
                      defaultWidth={320}
                      sizes="220px"
                      className="max-h-full max-w-full w-auto h-auto object-contain drop-shadow-sm" 
                    />
                  ) : (
                    <span>{resolvedBrand.companyLogo}</span>
                  )
                ) : (
                  <span>👑</span>
                )}
              </motion.div>
            )}

            <div className="flex justify-center items-center gap-3">
              <span className="h-[1px] w-12 bg-gradient-to-r from-transparent to-amber-500/40 dark:to-white/40" />
              <span className="text-[10px] uppercase tracking-[0.3em] text-amber-500 dark:text-white font-extrabold">
                {brandFilter ? (
                  isFa ? `آتلیه تخصصی ${brandFilter}` : `${brandFilter.toUpperCase()} PRIVATE ATELIER`
                ) : (
                  isFa ? 'آتلیه طراحی اختصاصی' : 'dotVisionX PRIVATE ATELIER'
                )}
              </span>
              <span className="h-[1px] w-12 bg-gradient-to-l from-transparent to-amber-500/40 dark:to-white/40" />
            </div>
          </div>
          
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-light tracking-tight leading-tight select-none">
            {brandFilter ? (
              isFa ? (
                <span className={`font-extrabold ${isLight ? 'bg-gradient-to-r from-slate-900 via-amber-950 to-slate-900 bg-clip-text text-transparent' : 'text-white'}`}>
                  شبیه‌ساز محصولات لوکس برند {brandFilter}
                </span>
              ) : (
                <span className={`font-serif font-light ${isLight ? 'bg-gradient-to-r from-slate-900 via-amber-950 to-slate-900 bg-clip-text text-transparent' : 'text-white'}`}>
                  Luxury Simulator for {brandFilter}
                </span>
              )
            ) : (
              isFa ? (
                <span className={`font-extrabold ${isLight ? 'bg-gradient-to-r from-slate-900 via-amber-950 to-slate-900 bg-clip-text text-transparent' : 'text-white'}`}>
                  شبیه‌ساز لوکس معماری و دکوراسیون داخلی
                </span>
              ) : (
                <span className={`font-serif font-light ${isLight ? 'bg-gradient-to-r from-slate-900 via-amber-950 to-slate-900 bg-clip-text text-transparent' : 'text-white'}`}>
                  The Luxury Architectural Simulator
                </span>
              )
            )}
          </h1>

          {brandFilter && resolvedBrand?.companySlogan && (
            <p className="text-xs sm:text-sm font-black text-amber-500 dark:text-amber-400 tracking-wider bg-amber-500/5 px-4 py-1.5 rounded-full inline-block border border-amber-500/10">
              {resolvedBrand.companySlogan}
            </p>
          )}
          
          <p className={`text-xs md:text-sm max-w-xl mx-auto leading-relaxed font-medium ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            {brandFilter ? (
              resolvedBrand?.companyDescription || (
                isFa ? (
                  `به آتلیه طراحی هوشمند برند ${brandFilter} خوش آمدید. با انتخاب کارگاه‌های زیر، محصولات برگزیده و باکیفیت ما را به صورت سه‌بعدی و در بستر واقعیت افزوده روی سطوح منزل خود جانمایی و شبیه‌سازی کنید.`
                ) : (
                  `Welcome to the custom design suite of ${brandFilter}. Step into any atelier below to dynamically simulate our luxury inventory in rich 3D and immersive AR.`
                )
              )
            ) : (
              isFa ? (
                'به پلتفرم واقعیت افزوده و شبیه‌سازی سه‌بعدی همزمان dotVisionX خوش آمدید. با انتخاب هر یک از کارگاه‌های تخصصی زیر، متریال‌ها، فرش‌ها و دستاوردهای لوکس هنری را در دکوراسیون منزل خود جانمایی کنید.'
              ) : (
                'Welcome to the dotVisionX interactive design suite. Step into any dedicated atelier below to preview hand-woven museum rugs, textured wallpapers, and premium slab flooring in high-fidelity 3D.'
              )
            )}
          </p>

          <div className="pt-2 flex justify-center">
            <div className="h-[1px] w-24 bg-gradient-to-r from-transparent via-amber-500/30 dark:via-white/30 to-transparent" />
          </div>
        </motion.div>

        {/* QUICK CATEGORY SWITCHER & STORE FILTER BAR (FRONT & CENTER) */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className={`w-full p-3.5 sm:p-4 rounded-3xl border backdrop-blur-xl shadow-lg flex flex-col md:flex-row items-center justify-between gap-4 ${
            isLight ? 'bg-white/80 border-slate-200/90 shadow-slate-200/50' : 'bg-[#0f0f14]/85 border-white/10 shadow-black/40'
          }`}
        >
          {/* Quick Categories Bar */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto w-full md:w-auto pb-1 md:pb-0 scrollbar-none">
            <span className="text-[10px] font-black uppercase text-amber-500 shrink-0 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>{isFa ? 'انتخاب سریع دسته:' : 'Categories:'}</span>
            </span>
            {[
              ...activeCategories.map(cat => ({
                id: cat.slug,
                labelFa: cat.nameFa,
                labelEn: cat.nameEn,
              })),
              { id: 'final-selection-test', labelFa: 'آتلیه انتخاب نهایی', labelEn: 'Atelier' },
              { id: 'premade-decor', labelFa: 'دکور آماده', labelEn: 'Decor' },
            ].map(catItem => (
              <button
                key={catItem.id}
                onClick={() => onSelectCategory(catItem.id as Category)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  isLight 
                    ? 'bg-slate-100 hover:bg-amber-500 hover:text-slate-950 text-slate-700 border border-slate-200/70 shadow-sm active:scale-95' 
                    : 'bg-white/5 hover:bg-amber-500 hover:text-slate-950 text-gray-200 border border-white/10 active:scale-95'
                }`}
              >
                <span>{isFa ? catItem.labelFa : catItem.labelEn}</span>
              </button>
            ))}
          </div>

          {/* Quick Store Filter Dropdown */}
          <div className="flex items-center gap-2 shrink-0 w-full md:w-auto justify-end">
            <span className="text-[10.5px] font-bold text-gray-400 shrink-0">
              {isFa ? '🏬 فیلتر غرفه:' : 'Boutique:'}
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
              className={`text-xs font-black py-2 px-3 rounded-xl border outline-none cursor-pointer transition ${
                isLight ? 'bg-slate-50 border-slate-300 text-slate-800' : 'bg-black/60 border-white/15 text-amber-300'
              }`}
            >
              <option value="">{isFa ? '🏬 همه غرفه‌های پاساژ' : '🏬 All Boutiques'}</option>
              {allUserProfiles?.filter(u => u.role === 'seller' || u.companyLogo).map(seller => (
                <option key={seller.uid} value={seller.displayName}>
                  {seller.displayName}
                </option>
              ))}
            </select>
            {brandFilter && (
              <button
                onClick={clearBrandFilter}
                className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-400 transition cursor-pointer"
                title={isFa ? 'حذف فیلتر برند' : 'Clear filter'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </motion.div>
 
        {/* 4 HORIZONTAL CATEGORY PRODUCT STRIPS (7 PRODUCTS PER STRIP + VIEW MORE) */}
        <div className="space-y-12 max-w-6xl mx-auto w-full">
          {categoryStrips.map((strip, stripIdx) => (
            <motion.div
              key={strip.catId}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: stripIdx * 0.1 }}
              className={`p-5 sm:p-6 rounded-[2rem] border transition-all ${
                isLight 
                  ? 'bg-white border-[#dce4db]' 
                  : 'bg-[#1c3027] border-white/10'
              }`}
            >
              {/* Strip Header Row */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 border-b pb-4 border-dashed border-slate-200 dark:border-white/10">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-[#e8efe6] border border-[#dce4db] flex items-center justify-center text-xl shrink-0">
                    {strip.icon}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base sm:text-lg font-black tracking-tight">
                        {isFa ? strip.titleFa : strip.titleEn}
                      </h2>
                      <span className="px-2 py-0.5 rounded-full bg-[#e8efe6] text-[#496b55] text-[10px] font-bold">
                        {strip.items.length} {isFa ? 'طرح برگزیده' : 'Designs'}
                      </span>
                    </div>
                    <p className="text-xs text-gray-400 font-medium mt-0.5">
                      {isFa ? strip.subtitleFa : strip.subtitleEn}
                    </p>
                  </div>
                </div>

                {/* View More / All in Category Button */}
                <button
                  onClick={() => onSelectCategory(strip.catId)}
                  className={`min-h-11 px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer self-start sm:self-auto active:scale-95 ${
                    isLight 
                      ? 'bg-[#304b3d] hover:bg-[#405f4d] text-white' 
                      : 'bg-[#dceade] hover:bg-white text-[#304b3d]'
                  }`}
                >
                  <span>{isFa ? 'مشاهده همه (بیشتر)' : 'View All'}</span>
                  {isFa ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                </button>
              </div>

              {/* Strip Products Carousel (Horizontal Scroll of 7 products) */}
              <div className="flex items-center gap-4 overflow-x-auto pb-3 pt-1 scrollbar-none snap-x">
                {strip.items.map((item, itemIdx) => {
                  const isItemFavorited = favorites.includes(item.id);
                  return (
                    <motion.div
                      key={item.id}
                      whileHover={{ y: -4 }}
                      onClick={() => onOpenProductModal && onOpenProductModal(item)}
                      onKeyDown={(event) => {
                        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                          event.preventDefault();
                          onOpenProductModal?.(item);
                        }
                      }}
                      role="button"
                      tabIndex={0}
                      className={`group shrink-0 w-[200px] sm:w-[220px] rounded-2xl border p-3 flex flex-col justify-between transition-all duration-300 cursor-pointer snap-start relative ${
                        isLight 
                          ? 'bg-[#f7f9f5] hover:bg-white border-[#dce4db] hover:border-[#91ad98]' 
                          : 'bg-white/5 hover:bg-white/10 border-white/10 hover:border-[#91ad98]'
                      }`}
                    >
                      {/* Product Thumbnail */}
                      <div className="w-full aspect-[4/3] rounded-xl overflow-hidden relative border border-black/5 dark:border-white/5 shrink-0 bg-slate-900/40">
                        {item.imageUrl ? (
                          <ResponsiveImage
                            src={item.imageUrl}
                            alt={item.titleFa || item.title}
                            widths={[320, 480, 640]}
                            defaultWidth={480}
                            sizes="220px"
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-gray-500">
                            {isFa ? 'بدون عکس' : 'No Image'}
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent pointer-events-none" />

                        {/* Favorite Button */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavorite(item.id);
                          }}
                          aria-label={isFa ? 'تغییر علاقه‌مندی' : 'Toggle favorite'}
                          aria-pressed={isItemFavorited}
                          className="absolute top-2 left-2 h-11 w-11 flex items-center justify-center rounded-full bg-black/60 hover:bg-black/90 text-white transition cursor-pointer z-10"
                          title={isFa ? 'افزودن به علاقه‌مندی‌ها' : 'Favorite'}
                        >
                          <Heart className={`w-3.5 h-3.5 ${isItemFavorited ? 'fill-red-500 text-red-500' : 'text-slate-200'}`} />
                        </button>

                        {/* Dimensions pill */}
                        <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-md text-[9px] font-bold text-gray-200 border border-white/10 flex items-center gap-1">
                          <Ruler className="w-2.5 h-2.5 text-amber-400" />
                          <span>{item.width || 150}×{item.height || 220}</span>
                        </div>
                      </div>

                      {/* Product Details */}
                      <div className="mt-2.5 space-y-1 text-right flex-1 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between text-[9px] font-bold text-gray-400">
                            <span className="text-[#6f8d76] truncate max-w-[110px]">{item.sellerName || 'dotVisionX Prime'}</span>
                            <span className="uppercase">{item.material || 'Silk'}</span>
                          </div>
                          <h3 className={`text-xs font-black truncate mt-0.5 ${isLight ? 'text-slate-900' : 'text-white'}`}>
                            {isFa ? (item.titleFa || item.title) : (item.titleEn || item.titleFa || item.title)}
                          </h3>
                        </div>

                        {/* Visual Action Tag */}
                        <div className="pt-2 flex items-center justify-between">
                          <span className="text-xs font-bold text-[#6f8d76] group-hover:underline flex items-center gap-1">
                            <span>{isFa ? 'مشاهده و بررسی' : 'View and explore'}</span>
                            <Sparkles className="w-3 h-3" />
                          </span>
                          <span className={`text-[8.5px] font-mono font-bold px-1.5 py-0.2 rounded ${
                            isLight ? 'bg-slate-200 text-slate-700' : 'bg-white/10 text-gray-300'
                          }`}>
                            #{itemIdx + 1}
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </motion.div>
          ))}
        </div>

        {/* MARKETPLACE BOUTIQUES & PARTNER STORES SHOWCASE */}
        <div className={`p-6 sm:p-8 rounded-[2.5rem] border space-y-6 max-w-6xl mx-auto w-full ${
          isLight 
            ? 'bg-[#edf2ea] border-[#dce4db]' 
            : 'bg-[#1c3027] border-white/10'
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4 border-dashed border-slate-200 dark:border-white/10">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-500 flex items-center justify-center font-black text-2xl shadow-md shrink-0">
                <Building className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-black tracking-tight">
                  {isFa ? 'غرفه‌ها و گالری‌های برگزیده مستقر در پاساژ دیجیتال' : 'Featured Marketplace Boutiques'}
                </h2>
                <p className="text-xs text-gray-400 font-medium mt-0.5">
                  {isFa ? 'هر فروشگاه دارای صفحه اختصاصی، کاتالوگ محصولات و آتلیه پرو سه‌بعدی است' : 'Each boutique maintains its own branded showroom and AR catalog'}
                </p>
              </div>
            </div>
          </div>

          {/* Boutiques Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {allUserProfiles?.filter(u => u.role === 'seller' || u.companyLogo).map((seller) => {
              const isSelected = brandFilter && (
                brandFilter.toLowerCase().trim() === (seller.displayName || '').toLowerCase().trim()
              );
              return (
                <div
                  key={seller.uid}
                  className={`p-4 rounded-2xl border transition-all flex flex-col justify-between space-y-3 ${
                    isSelected 
                      ? 'bg-[#e8efe6] border-[#91ad98] ring-2 ring-[#91ad98]/30' 
                      : isLight ? 'bg-white border-slate-200 hover:border-slate-300 shadow-sm' : 'bg-white/5 border-white/10 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center justify-center p-1 overflow-hidden shrink-0">
                      {seller.companyLogo ? (
                        <ResponsiveImage
                          src={seller.companyLogo}
                          alt={seller.displayName}
                          widths={[160, 320]}
                          defaultWidth={160}
                          sizes="48px"
                          className="max-h-full max-w-full object-contain"
                        />
                      ) : (
                        <Building2 className="w-5 h-5 text-amber-500" />
                      )}
                    </div>
                    <div className="overflow-hidden">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-xs font-black truncate">{seller.displayName}</h3>
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="فعال" />
                      </div>
                      {seller.companySlogan && (
                        <p className="text-[10px] text-gray-400 truncate mt-0.5">{seller.companySlogan}</p>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      selectBrand?.(seller.displayName);
                      onSelectCategory('final-selection-test');
                    }}
                    className={`w-full min-h-11 py-2 px-3 rounded-xl text-xs font-bold transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5 ${
                      isSelected 
                        ? 'bg-[#304b3d] text-white' 
                        : isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-800' : 'bg-white/10 hover:bg-white/15 text-white'
                    }`}
                  >
                    <span>{isFa ? 'ورود به غرفه اختصاصی' : 'Enter Boutique'}</span>
                    {isFa ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </main>

      {/* FOOTER */}
      <footer className="mt-auto py-8 pb-24 text-center text-[11px] font-bold text-slate-500 dark:text-slate-400 px-6 space-y-3 z-10 relative">
        <nav className="flex flex-wrap items-center justify-center gap-5 text-xs font-bold text-[#304b3d] dark:text-[#b7d1bf]">
          <a
            href="/about"
            onClick={(e) => { e.preventDefault(); handleNavigateRoute('/about'); }}
            className="hover:underline"
          >
            {isFa ? 'درباره ما' : 'About Us'}
          </a>
          <a
            href="/contact"
            onClick={(e) => { e.preventDefault(); handleNavigateRoute('/contact'); }}
            className="hover:underline"
          >
            {isFa ? 'تماس با ما' : 'Contact Us'}
          </a>
          <a
            href="/blog"
            onClick={(e) => { e.preventDefault(); handleNavigateRoute('/blog'); }}
            className="hover:underline"
          >
            {isFa ? 'مجله تخصصی dotVisionX' : 'Blog & Guides'}
          </a>
          <a
            href="/terms"
            onClick={(e) => { e.preventDefault(); handleNavigateRoute('/terms'); }}
            className="hover:underline"
          >
            {isFa ? 'قوانین و مقررات' : 'Terms'}
          </a>
          <a
            href="/privacy"
            onClick={(e) => { e.preventDefault(); handleNavigateRoute('/privacy'); }}
            className="hover:underline"
          >
            {isFa ? 'حریم خصوصی' : 'Privacy'}
          </a>
          <a
            href="/return-policy"
            onClick={(e) => { e.preventDefault(); handleNavigateRoute('/return-policy'); }}
            className="hover:underline"
          >
            {isFa ? 'رویه مرجوعی' : 'Return Policy'}
          </a>
        </nav>
        <p className="tracking-widest text-[9px] opacity-80">© 2026 dotVisionX ARCHITECTURAL STUDIOS</p>
        <p className="opacity-70 text-[10px] leading-relaxed max-w-md mx-auto">
          {isFa 
            ? 'پلتفرم واقعیت افزوده زمان واقعی dotVisionX. طراحی‌شده برای برترین طراحان داخلی و کلکسیونرهای لوکس.' 
            : 'dotVisionX Real-time Augmented Reality engine. Engineered for elite interior architects and luxury collectors.'}
        </p>
      </footer>

      {/* Modals & Portals */}
      <AnimatePresence>
        {showDashboard && (
          <DashboardPanels 
            language={language} 
            theme={theme}
            onClose={handleCloseDashboard} 
            onLaunchSim={handleLaunchSim}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
