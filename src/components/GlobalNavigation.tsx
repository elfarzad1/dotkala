import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpLeft,
  ArrowUpRight,
  BookOpen,
  Camera,
  Compass,
  Grid2X2,
  Home,
  Images,
  Info,
  Layers3,
  Menu,
  MessageSquare,
  Phone,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  Trophy,
  UserRound,
  X,
} from 'lucide-react';
import { useAuthModal, useAuthSession, useCatalog } from '../contexts/AuthContext';
import { useContactMessages } from '../contexts/ContactMessagesContext';
import { useLanguage } from '../contexts/LanguageContext';
import { CategoryDefinition } from '../types/database';
import { productPath, storePath } from '../utils/productPath';
import { isProductPubliclyVisible } from '../utils/productVisibility';
import { useDebouncedValue } from '../utils/useDebouncedValue';
import {
  subscribeMobileDockAction,
  subscribeStickyCartDockAction,
  type MobileDockAction,
  type StickyCartDockAction,
} from '../utils/mobileBottomDock';
import LanguageSwitcher from './common/LanguageSwitcher';

const MAIN_LINKS = [
  { path: '/', labelFa: 'صفحه نخست dotVisionX', labelEn: 'dotVisionX Home', icon: Home },
  { path: '/dotkala', labelFa: 'دات‌کالا · پاساژ دکوراسیون', labelEn: 'DotKala · Decor Mall', icon: Store },
  { path: '/dotkala/best-products', labelFa: 'محصولات برتر', labelEn: 'Top Rated Products', icon: Trophy },
  { path: '/dotkala/studio', labelFa: 'استودیو نمایش سه‌بعدی', labelEn: '3D Display Studio', icon: Compass },
];

const EXPERIENCE_LINKS = [
  { path: '/final-selection-test', labelFa: 'مقایسه انتخاب نهایی', labelEn: 'Side-by-Side Compare', icon: Layers3 },
  { path: '/premade-decor', labelFa: 'پرو در دکور آماده', labelEn: 'Try in Room Scene', icon: Images },
  { path: '/rug-expo', labelFa: 'نمایشگاه مجازی ۳بعدی', labelEn: '3D Virtual Expo', icon: Grid2X2 },
];

const INFO_LINKS = [
  { path: '/about', labelFa: 'درباره dotVisionX', labelEn: 'About Us', icon: Info },
  { path: '/contact', labelFa: 'تماس با ما', labelEn: 'Contact', icon: Phone },
  { path: '/blog', labelFa: 'مجله تخصصی', labelEn: 'Magazine', icon: BookOpen },
];

function getCurrentRouteLabel(
  pathname: string,
  categories: CategoryDefinition[],
  isFa: boolean
): string {
  if (pathname === '/about' || pathname === '/about/') return isFa ? 'درباره ما' : 'About Us';
  if (pathname === '/contact' || pathname === '/contact/') return isFa ? 'تماس با ما' : 'Contact';
  if (pathname === '/blog' || pathname === '/blog/' || pathname.startsWith('/blog/')) return isFa ? 'مجله تخصصی' : 'Magazine';
  if (pathname === '/dotkala' || pathname === '/dotkala/' || pathname === '/decor' || pathname === '/decor/') {
    return isFa ? 'دات‌کالا · دکوراسیون' : 'DotKala Mall';
  }
  if (pathname.startsWith('/dotkala/best-products') || pathname.startsWith('/decor/best-products')) {
    return isFa ? 'محصولات برتر' : 'Top Rated';
  }
  if (pathname === '/dotkala/studio' || pathname === '/decor/studio') return isFa ? 'استودیو نمایش' : '3D Studio';
  if (pathname.startsWith('/cart')) return isFa ? 'سبد خرید' : 'Cart';
  if (pathname.includes('/rug-expo')) return isFa ? 'نمایشگاه ۳بعدی' : '3D Expo';
  if (pathname.includes('/premade-decor')) return isFa ? 'دکور آماده' : 'Room Scene';
  if (pathname.includes('/final-selection-test')) return isFa ? 'انتخاب نهایی' : 'Compare';
  const matchedCategory = categories.find(
    (c) =>
      pathname === `/dotkala/dotvisionx/${c.slug}` ||
      pathname === `/decor/dotvisionx/${c.slug}` ||
      pathname === `/dotkala/npv/${c.slug}` ||
      pathname === `/decor/npv/${c.slug}` ||
      pathname.endsWith(`/${c.slug}`) ||
      pathname.includes(`/${c.slug}/`)
  );
  if (matchedCategory) return isFa ? matchedCategory.nameFa : matchedCategory.nameEn || matchedCategory.nameFa;
  if (pathname.includes('/table-rug')) return isFa ? 'تابلوفرش' : 'Tableau Rugs';
  if (pathname.includes('/floor-covering')) return isFa ? 'کف‌پوش' : 'Flooring';
  if (pathname.includes('/wall-covering')) return isFa ? 'دیوارپوش' : 'Wall Coverings';
  if (pathname.includes('/rug')) return isFa ? 'فرش و قالیچه' : 'Rugs';
  if (pathname.startsWith('/store/') || pathname.startsWith('/dotkala/') || pathname.startsWith('/decor/')) {
    return isFa ? 'غرفه و محصول' : 'Store & Product';
  }
  return isFa ? 'دسترسی سریع' : 'Quick Nav';
}

function getRoleLabel(role: string | undefined, isFa: boolean): string {
  if (role === 'admin') return isFa ? 'مدیر کل' : 'Admin';
  if (role === 'seller') return isFa ? 'فروشنده' : 'Seller';
  return isFa ? 'کاربر' : 'Member';
}

export default function GlobalNavigation() {
  const { isFa, dir } = useLanguage();
  const { allProducts, allUserProfiles, categories, activeCategories, suspendedSellerIdsSet } = useCatalog();
  const { user } = useAuthSession();
  const { openAuthModal } = useAuthModal();
  const {
    unreadUserChatCount,
    unreadBroadcastCount,
    unreadAdminChatCount,
    unreadSellerChatCount,
  } = useContactMessages();

  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [search, setSearch] = useState(() =>
    typeof window !== 'undefined' ? window.location.search : ''
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuTab, setMenuTab] = useState<'categories' | 'stores'>('categories');
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 150);
  const [dockAction, setDockAction] = useState<MobileDockAction | null>(null);
  const [stickyCartAction, setStickyCartAction] = useState<StickyCartDockAction | null>(null);
  const [isSimActive, setIsSimActive] = useState(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return params.get('view') === 'sim' || !!window.history.state?.npvSim;
  });

  useEffect(() => subscribeMobileDockAction(setDockAction), []);
  useEffect(() => subscribeStickyCartDockAction(setStickyCartAction), []);

  const syncLocationState = useCallback(() => {
    const params = new URLSearchParams(window.location.search);
    setPathname(window.location.pathname);
    setSearch(window.location.search);
    setIsSimActive(params.get('view') === 'sim' || !!window.history.state?.npvSim);
  }, []);

  useEffect(() => {
    window.addEventListener('popstate', syncLocationState);

    const origPushState = window.history.pushState.bind(window.history);
    const origReplaceState = window.history.replaceState.bind(window.history);

    window.history.pushState = function (...args) {
      origPushState(...args);
      queueMicrotask(syncLocationState);
    };
    window.history.replaceState = function (...args) {
      origReplaceState(...args);
      queueMicrotask(syncLocationState);
    };

    return () => {
      window.removeEventListener('popstate', syncLocationState);
      window.history.pushState = origPushState;
      window.history.replaceState = origReplaceState;
    };
  }, [syncLocationState]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const navigateTo = useCallback((path: string, e?: React.MouseEvent) => {
    if (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
    }
    setMenuOpen(false);
    if (window.location.pathname + window.location.search !== path) {
      window.history.pushState({ npvNavigation: true }, '', path);
    }
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const normalizedQuery = debouncedQuery.trim().toLowerCase();

  const matchingSellers = useMemo(() => {
    return allUserProfiles
      .filter(
        (p) =>
          p.role === 'seller' &&
          !p.isSuspended &&
          (!normalizedQuery ||
            [p.displayName, p.displayNameEn, p.companySlogan].some((val) =>
              val?.toLowerCase().includes(normalizedQuery)
            ))
      )
      .slice(0, normalizedQuery ? 12 : 24);
  }, [allUserProfiles, normalizedQuery]);

  const activeCountBySellerId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of allProducts) {
      if (!isProductPubliclyVisible(p, suspendedSellerIdsSet) || !p.sellerId) continue;
      counts.set(p.sellerId, (counts.get(p.sellerId) || 0) + 1);
    }
    return counts;
  }, [allProducts, suspendedSellerIdsSet]);

  const matchingProducts = useMemo(() => {
    if (!normalizedQuery) return [];
    return allProducts
      .filter(
        (p) =>
          isProductPubliclyVisible(p, suspendedSellerIdsSet) &&
          [p.titleFa, p.titleEn, p.sellerName, p.sellerNameEn, p.material, ...(p.tags || [])].some((val) =>
            val?.toLowerCase().includes(normalizedQuery)
          )
      )
      .slice(0, 6);
  }, [allProducts, normalizedQuery, suspendedSellerIdsSet]);

  const cleanSearchParams = useMemo(() => {
    const params = new URLSearchParams(search);
    params.delete('lang');
    return params.toString();
  }, [search]);

  const isRootGateway = (pathname === '/' || pathname === '/index.html') && !cleanSearchParams;
  if (isSimActive || isRootGateway) return null;

  const DirectionArrow = isFa ? ArrowUpLeft : ArrowUpRight;
  const routeLabel = getCurrentRouteLabel(pathname, categories, isFa);
  const localeStr = isFa ? 'fa-IR' : 'en-US';
  const chatUnreadBadge = !user
    ? 0
    : user.role === 'admin'
    ? unreadAdminChatCount
    : user.role === 'seller'
    ? unreadSellerChatCount
    : unreadUserChatCount + unreadBroadcastCount;

  const handleChatButtonClick = () => {
    if (!user) {
      openAuthModal(
        isFa
          ? 'برای استفاده از چت و پشتیبانی آنلاین، ابتدا وارد حساب کاربری خود شوید.'
          : 'Please sign in to access live chat and support.'
      );
      return;
    }
    window.dispatchEvent(new Event('npv-open-chat'));
  };

  return (
    <div dir={dir} className={isFa ? 'lang-fa' : 'lang-en'}>
      {/* Persistent Bottom App Dock (Mobile full-width bar + Desktop floating rounded pill) */}
      <div
        className={`fixed bottom-0 inset-x-0 border-t border-[#dce4db] bg-white/95 backdrop-blur-md shadow-[0_-6px_22px_rgba(24,38,31,0.10)] pb-[env(safe-area-inset-bottom)] transition-colors md:bottom-4 md:left-1/2 md:right-auto md:inset-x-auto md:-translate-x-1/2 md:w-auto md:max-w-[95vw] md:rounded-full md:border md:border-[#dce4db] md:pb-0 md:shadow-[0_14px_38px_rgba(24,38,31,0.16)] ${
          dockAction || stickyCartAction ? 'z-[65]' : 'z-[45]'
        }`}
      >
        <div
          className={`mx-auto flex max-w-4xl items-center justify-between md:gap-2 md:px-3 md:py-2 ${
            dockAction ? 'gap-1 px-1.5 py-1.5 sm:gap-2 sm:px-3 sm:py-2' : 'gap-1.5 px-2 py-1.5 sm:gap-2.5 sm:px-3.5 sm:py-2'
          }`}
        >
          {/* Start cluster: Menu, Chat, Account & contextual Live-Room button */}
          <div className={`flex items-center min-w-0 ${dockAction ? 'gap-1 sm:gap-1.5 md:gap-2' : 'gap-1.5 sm:gap-2'}`}>
            {/* 1. Menu Toggle */}
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-label={isFa ? 'باز کردن منوی دسته‌بندی‌ها و فروشگاه‌ها' : 'Open categories and stores menu'}
              className={`flex h-8 sm:h-9 md:h-10 shrink-0 items-center justify-center rounded-full bg-[#304b3d] font-bold text-white shadow-sm transition hover:bg-[#243b2f] active:scale-95 cursor-pointer ${
                dockAction
                  ? 'gap-1 px-2 text-[10.5px] min-[400px]:px-2.5 sm:px-3 sm:text-xs'
                  : 'gap-1 px-2.5 text-[11px] sm:gap-1.5 sm:px-3.5 sm:text-xs'
              }`}
            >
              <Menu size={13} className="shrink-0 sm:w-[15px] sm:h-[15px]" />
              <span className="inline whitespace-nowrap">{isFa ? 'منو' : 'Menu'}</span>
            </button>

            {/* 2. Chat Button */}
            <button
              type="button"
              onClick={handleChatButtonClick}
              aria-label={
                !user
                  ? isFa
                    ? 'گفت‌وگوی آنلاین (نیازمند ورود)'
                    : 'Live chat (Sign in required)'
                  : isFa
                  ? 'گفت‌وگوی آنلاین و پیام‌ها'
                  : 'Live chat & messages'
              }
              className={`relative flex h-8 sm:h-9 md:h-10 shrink-0 items-center justify-center rounded-full bg-[#f4f7f4] font-bold text-[#304b3d] transition hover:bg-[#e5ede5] active:scale-95 cursor-pointer ${
                dockAction
                  ? 'gap-1 px-2 text-[10.5px] min-[400px]:px-2.5 sm:px-3 sm:text-xs'
                  : 'gap-1 px-2.5 text-[11px] sm:gap-1.5 sm:px-3.5 sm:text-xs'
              }`}
            >
              <MessageSquare size={13} className="shrink-0 sm:w-[15px] sm:h-[15px]" />
              <span className="inline whitespace-nowrap">{isFa ? 'چت' : 'Chat'}</span>
              {user && chatUnreadBadge > 0 && (
                <span className="flex h-4 min-w-4 sm:h-5 sm:min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[9.5px] sm:text-[10px] font-black text-white tabular-nums">
                  {chatUnreadBadge.toLocaleString(localeStr)}
                </span>
              )}
            </button>

            {/* 3. Account Button */}
            <button
              type="button"
              onClick={() => {
                if (user) {
                  window.dispatchEvent(new Event('npv-open-account'));
                } else {
                  openAuthModal();
                }
              }}
              className={`flex h-8 sm:h-9 md:h-10 shrink-0 items-center justify-center rounded-full bg-[#f4f7f4] font-bold text-[#304b3d] transition hover:bg-[#e5ede5] active:scale-95 cursor-pointer ${
                dockAction
                  ? 'gap-1 px-2 text-[10.5px] min-[400px]:px-2.5 sm:px-3 sm:text-xs'
                  : 'gap-1 px-2.5 text-[11px] sm:gap-1.5 sm:px-3.5 sm:text-xs'
              }`}
            >
              <UserRound size={13} className="shrink-0 sm:w-[15px] sm:h-[15px]" />
              <span className="inline whitespace-nowrap">
                {user ? (isFa ? 'پنل من' : 'Account') : isFa ? 'ورود' : 'Sign In'}
              </span>
            </button>

            {/* 4. Contextual Product Live Room View Button */}
            {dockAction && (
              <button
                type="button"
                onClick={dockAction.onClick}
                disabled={dockAction.disabled || dockAction.loading}
                className={`flex h-8 sm:h-9 md:h-10 shrink-0 items-center gap-1 rounded-full px-2 min-[400px]:px-2.5 sm:px-3.5 text-[10.5px] sm:text-xs font-black text-white shadow-sm transition active:scale-95 disabled:opacity-55 cursor-pointer ${
                  dockAction.loading
                    ? 'bg-cyan-700'
                    : 'bg-gradient-to-r from-[#243b2f] via-[#304b3d] to-[#8a6f42] ring-1 ring-[#8a6f42]/40 hover:brightness-110'
                }`}
              >
                {dockAction.loading ? (
                  <span className="h-3 w-3 sm:h-3.5 sm:w-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin shrink-0" />
                ) : (
                  <Camera size={13} className="shrink-0 text-amber-200 sm:w-[14px] sm:h-[14px]" />
                )}
                {dockAction.id === 'product-live-ar' && !dockAction.loading ? (
                  <>
                    <span className="min-[410px]:hidden whitespace-nowrap">{isFa ? 'نمایش زنده' : 'Live AR'}</span>
                    <span className="hidden min-[410px]:inline whitespace-nowrap">{dockAction.label}</span>
                  </>
                ) : (
                  <span className="whitespace-nowrap">{dockAction.label}</span>
                )}
              </button>
            )}
          </div>

          {/* 5. End Slot: Active Page Indicator -> Transforms into Glowy Add-to-Cart CTA on Product Scroll */}
          <div className="flex shrink-0 items-center ms-1 sm:ms-2">
            {stickyCartAction?.active ? (
              <button
                type="button"
                onClick={stickyCartAction.onClick}
                disabled={stickyCartAction.disabled || stickyCartAction.loading}
                className={`flex h-8 sm:h-9 md:h-10 shrink-0 items-center justify-center gap-1 sm:gap-1.5 rounded-full px-2.5 sm:px-4 text-[10.5px] sm:text-xs font-black text-white transition-all duration-300 active:scale-95 cursor-pointer ${
                  stickyCartAction.disabled
                    ? 'bg-slate-400 cursor-not-allowed opacity-80'
                    : stickyCartAction.inCart
                    ? 'bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 ring-2 ring-emerald-300/70 npv-glow-cta'
                    : stickyCartAction.variant === 'inquiry'
                    ? 'bg-gradient-to-r from-amber-500 via-[#a18b67] to-amber-600 ring-2 ring-amber-300/70 npv-glow-cta'
                    : 'bg-gradient-to-r from-emerald-500 via-[#10b981] to-teal-600 ring-2 ring-emerald-200/80 npv-glow-cta hover:brightness-110'
                }`}
              >
                <ShoppingBag size={13} className="shrink-0 sm:w-[14px] sm:h-[14px]" />
                <span className="whitespace-nowrap">{stickyCartAction.label}</span>
              </button>
            ) : (
              <span
                className={`inline-flex h-8 sm:h-9 md:h-10 shrink-0 items-center rounded-full bg-[#f4f7f4] px-2 min-[400px]:px-2.5 sm:px-3.5 text-[10px] sm:text-[11px] font-bold text-[#52635a] border border-[#e3e9e1] transition-all duration-300 ${
                  dockAction
                    ? 'max-w-[96px] min-[400px]:max-w-[120px] md:max-w-[175px]'
                    : 'max-w-[120px] min-[400px]:max-w-[145px] sm:max-w-[175px]'
                }`}
                title={routeLabel}
              >
                <span className="truncate">{routeLabel}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Animated Viewport Slide-Out Side Menu */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            key="global-nav-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[95] bg-black/55 backdrop-blur-[2px]"
            onClick={() => setMenuOpen(false)}
          >
            <motion.aside
              key="global-nav-drawer"
              role="dialog"
              aria-modal="true"
              aria-label={isFa ? 'منوی دسته‌بندی‌ها و فروشگاه‌ها' : 'Categories & Stores Menu'}
              initial={{ x: isFa ? '100%' : '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: isFa ? '100%' : '-100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className={`fixed inset-y-0 flex h-[100dvh] w-[min(92vw,420px)] flex-col overflow-hidden bg-[#f7f6f2] text-[#25332d] shadow-2xl ${
                isFa ? 'right-0 border-l border-[#dce4db]' : 'left-0 border-r border-[#dce4db]'
              }`}
            >
              <header className="flex items-center justify-between gap-2 border-b border-[#dce4db] bg-white px-5 py-4 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#edf2eb] border border-[#dce4db] text-[#304b3d]">
                    <Store size={18} />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm font-black text-[#25332d] truncate">
                      {isFa ? 'منوی دسته‌بندی‌ها و فروشگاه‌ها' : 'Categories & Stores'}
                    </h2>
                    <p className="mt-0.5 truncate text-[11px] font-medium text-[#64756d]">
                      {isFa ? `مسیر فعلی: ${routeLabel}` : `Current: ${routeLabel}`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <LanguageSwitcher compact />
                  <button
                    type="button"
                    onClick={() => setMenuOpen(false)}
                    aria-label={isFa ? 'بستن منو' : 'Close menu'}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#dce4db] bg-[#f7f6f2] text-[#304b3d] transition hover:border-[#304b3d] hover:bg-[#edf2eb] cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>
              </header>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {/* Quick Account Card */}
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  if (!user) openAuthModal();
                  else window.dispatchEvent(new Event('npv-open-account'));
                }}
                className="flex w-full items-center justify-between gap-3 rounded-2xl bg-[#304b3d] p-4 text-start text-white shadow-sm transition hover:bg-[#243b2f] cursor-pointer"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                    <UserRound size={19} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-black">
                      {user
                        ? (isFa ? user.displayName : user.displayNameEn || user.displayName) || user.email
                        : isFa
                        ? 'ورود یا ثبت‌نام در حساب'
                        : 'Sign In or Register'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-white/80">
                      {user
                        ? isFa
                          ? `نقش: ${getRoleLabel(user.role, true)} · باز کردن پنل`
                          : `Role: ${getRoleLabel(user.role, false)} · Open Dashboard`
                        : isFa
                        ? 'ورود برای سبد خرید و پنل اختصاصی'
                        : 'Sign in for cart & dashboard'}
                    </p>
                  </div>
                </div>
                <DirectionArrow size={17} className="shrink-0 opacity-80" />
              </button>

              {/* Unified Search */}
              <div className="space-y-2">
                <span className="flex items-center gap-2 rounded-xl border border-[#dce4db] bg-white px-3 focus-within:border-[#304b3d]">
                  <Search size={16} className="text-[#78877e]" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      isFa
                        ? 'جست‌وجوی نام محصول، دسته‌بندی یا فروشگاه...'
                        : 'Search product, category or store...'
                    }
                    className="h-11 min-w-0 flex-1 bg-transparent text-xs font-medium outline-none"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label={isFa ? 'پاک کردن جست‌وجو' : 'Clear search'}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#78877e] hover:bg-[#eef2ec] hover:text-[#25332d] cursor-pointer"
                    >
                      <X size={15} />
                    </button>
                  )}
                </span>

                {normalizedQuery && matchingProducts.length > 0 && (
                  <div className="space-y-1.5 rounded-2xl border border-[#dce4db] bg-white p-2.5">
                    <p className="px-1 text-[11px] font-bold text-[#78877e]">
                      {isFa ? 'محصولات مرتبط' : 'Matching Products'}
                    </p>
                    {matchingProducts.map((prod) => {
                      const target = productPath(prod, allUserProfiles, allProducts);
                      return (
                        <a
                          key={prod.id}
                          href={target}
                          onClick={(e) => navigateTo(target, e)}
                          className="flex items-center gap-2.5 rounded-xl p-2 transition hover:bg-[#f4f7f4]"
                        >
                          {prod.imageUrl ? (
                            <img
                              src={prod.imageUrl}
                              alt=""
                              className="h-10 w-10 shrink-0 rounded-lg object-cover"
                            />
                          ) : (
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#eef3ee] text-[#6d7f74]">
                              <Sparkles size={15} />
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-[#25332d]">
                              {isFa ? prod.titleFa || prod.titleEn : prod.titleEn || prod.titleFa}
                            </p>
                            <p className="truncate text-[10px] text-[#78877e] tabular-nums">
                              {(isFa ? prod.sellerName : prod.sellerNameEn || prod.sellerName) || 'dotVisionX Prime'}
                              {prod.price != null
                                ? ` · ${prod.price.toLocaleString(localeStr)} ${isFa ? 'تومان' : 'Toman'}`
                                : ''}
                            </p>
                          </div>
                          <DirectionArrow size={14} className="shrink-0 text-[#78877e]" />
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Segmented Switcher: Categories vs Stores */}
              <div
                role="tablist"
                aria-label={isFa ? 'جابجایی سریع بین دسته‌بندی‌ها و فروشگاه‌ها' : 'Switch between categories and stores'}
                className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#dce4db] bg-[#eef2ec] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={menuTab === 'categories'}
                  onClick={() => setMenuTab('categories')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-black transition cursor-pointer ${
                    menuTab === 'categories'
                      ? 'bg-white text-[#25332d] shadow-sm'
                      : 'text-[#617368] hover:text-[#25332d]'
                  }`}
                >
                  <Grid2X2 size={14} />
                  <span>{isFa ? 'دسته‌بندی‌ها' : 'Categories'}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={menuTab === 'stores'}
                  onClick={() => setMenuTab('stores')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-black transition cursor-pointer ${
                    menuTab === 'stores'
                      ? 'bg-white text-[#25332d] shadow-sm'
                      : 'text-[#617368] hover:text-[#25332d]'
                  }`}
                >
                  <Store size={14} />
                  <span className="tabular-nums">
                    {isFa
                      ? `فروشگاه‌ها (${matchingSellers.length.toLocaleString('fa-IR')})`
                      : `Stores (${matchingSellers.length.toLocaleString('en-US')})`}
                  </span>
                </button>
              </div>

              {menuTab === 'categories' ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <p className="text-[11px] font-black text-[#6d7f74]">
                      {isFa ? 'دسته‌بندی محصولات' : 'Product Categories'}
                    </p>
                    <div className="grid grid-cols-1 gap-2 text-xs font-bold">
                      <a
                        href="/"
                        onClick={(e) => navigateTo('/', e)}
                        className={`flex items-center justify-between rounded-xl border px-4 py-3 transition ${
                          pathname === '/'
                            ? 'border-[#304b3d] bg-[#e9f0eb] text-[#243b2f]'
                            : 'border-[#c8d8cd] bg-[#f4f8f5] text-[#243b2f] hover:border-[#304b3d]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#304b3d] text-white">
                            <Home size={15} />
                          </span>
                          <div className="min-w-0">
                            <span className="block font-black truncate">{isFa ? 'خانه' : 'Home'}</span>
                            <span className="mt-0.5 block text-[10px] font-normal text-[#64756d] truncate">
                              {isFa ? 'بازگشت به صفحه اصلی dotVisionX' : 'Back to dotVisionX Portal'}
                            </span>
                          </div>
                        </div>
                        <DirectionArrow size={15} className="shrink-0 text-[#304b3d]" />
                      </a>
                      {activeCategories.map((cat) => {
                        const catPath = `/dotkala/dotvisionx/${cat.slug}`;
                        const isActive = pathname === catPath || pathname === `/dotkala/npv/${cat.slug}` || pathname === `/${cat.slug}`;
                        return (
                          <a
                            key={cat.slug}
                            href={catPath}
                            onClick={(e) => navigateTo(catPath, e)}
                            className={`flex items-center justify-between rounded-xl border px-4 py-3 transition ${
                              isActive
                                ? 'border-[#304b3d] bg-[#e9f0eb] text-[#243b2f]'
                                : 'border-[#e4eae2] bg-white text-[#25332d] hover:border-[#b7c8bc]'
                            }`}
                          >
                            <div className="min-w-0">
                              <span className="block font-black truncate">
                                {isFa ? cat.nameFa : cat.nameEn || cat.nameFa}
                              </span>
                              <span className="mt-0.5 block text-[10px] font-normal text-[#78877e] truncate">
                                {isFa
                                  ? cat.descriptionFa || cat.nameEn
                                  : cat.descriptionEn || cat.nameEn}
                              </span>
                            </div>
                            <DirectionArrow size={15} className="shrink-0 text-[#78877e]" />
                          </a>
                        );
                      })}
                    </div>
                  </div>

                  {/* Main Pages */}
                  <div className="space-y-2">
                    <p className="text-[11px] font-black text-[#6d7f74]">
                      {isFa ? 'بخش‌های اصلی سایت' : 'Main Sections'}
                    </p>
                    <nav className="grid grid-cols-2 gap-2 text-xs font-bold">
                      {MAIN_LINKS.map((item) => {
                        const Icon = item.icon;
                        const isActive =
                          item.path === '/'
                            ? pathname === '/'
                            : pathname === item.path ||
                              (item.path !== '/dotkala' && pathname.startsWith(item.path));
                        return (
                          <a
                            key={item.path}
                            href={item.path}
                            onClick={(e) => navigateTo(item.path, e)}
                            className={`flex items-center gap-2 rounded-xl border p-3 transition ${
                              isActive
                                ? 'border-[#304b3d] bg-[#e9f0eb] text-[#243b2f]'
                                : 'border-[#e4eae2] bg-white text-[#25332d] hover:border-[#b7c8bc]'
                            }`}
                          >
                            <Icon size={15} className="shrink-0 text-[#304b3d]" />
                            <span className="truncate">{isFa ? item.labelFa : item.labelEn}</span>
                          </a>
                        );
                      })}
                    </nav>
                  </div>

                  {/* Smart Experiences */}
                  <div className="space-y-2">
                    <p className="text-[11px] font-black text-[#6d7f74]">
                      {isFa ? 'ابزارهای پرو و شبیه‌سازی' : '3D & Room Visualization'}
                    </p>
                    <div className="grid gap-1.5 text-xs font-bold">
                      {EXPERIENCE_LINKS.map((exp) => {
                        const Icon = exp.icon;
                        const isActive = pathname.startsWith(exp.path);
                        return (
                          <a
                            key={exp.path}
                            href={exp.path}
                            onClick={(e) => navigateTo(exp.path, e)}
                            className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 transition ${
                              isActive
                                ? 'border-[#304b3d] bg-[#e9f0eb] text-[#243b2f]'
                                : 'border-[#e4eae2] bg-white text-[#25332d] hover:border-[#b7c8bc]'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <Icon size={15} className="text-[#6e8b76]" />
                              {isFa ? exp.labelFa : exp.labelEn}
                            </span>
                            <DirectionArrow size={14} className="text-[#78877e]" />
                          </a>
                        );
                      })}
                    </div>
                  </div>

                  {/* Website Info Pages */}
                  <div className="space-y-2">
                    <p className="text-[11px] font-black text-[#6d7f74]">
                      {isFa ? 'آشنایی و پشتیبانی' : 'About & Support'}
                    </p>
                    <nav className="grid grid-cols-3 gap-2 text-xs font-bold">
                      {INFO_LINKS.map((item) => {
                        const Icon = item.icon;
                        const isActive =
                          item.path === '/blog'
                            ? pathname === '/blog' || pathname.startsWith('/blog/')
                            : pathname === item.path;
                        return (
                          <a
                            key={item.path}
                            href={item.path}
                            onClick={(e) => navigateTo(item.path, e)}
                            className={`flex items-center justify-center gap-1.5 rounded-xl border p-2.5 text-[11px] transition ${
                              isActive
                                ? 'border-[#304b3d] bg-[#e9f0eb] text-[#243b2f]'
                                : 'border-[#e4eae2] bg-white text-[#25332d] hover:border-[#b7c8bc]'
                            }`}
                          >
                            <Icon size={14} className="shrink-0 text-[#304b3d]" />
                            <span className="truncate">{isFa ? item.labelFa : item.labelEn}</span>
                          </a>
                        );
                      })}
                    </nav>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-black text-[#6d7f74]">
                      {isFa ? 'لیست فروشگاه‌ها و غرفه‌های همکار' : 'Partner Boutiques & Showrooms'}
                    </span>
                    <span className="font-bold text-[#78877e] tabular-nums">
                      {matchingSellers.length.toLocaleString(localeStr)} {isFa ? 'غرفه' : 'stores'}
                    </span>
                  </div>
                  {matchingSellers.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[#dce4db] bg-white p-4 text-center text-xs text-[#78877e]">
                      {isFa ? 'فروشگاهی با این نام یافت نشد.' : 'No matching stores found.'}
                    </p>
                  ) : (
                    <div className="grid gap-1.5">
                      {matchingSellers.map((seller) => {
                        const path = storePath(seller, allUserProfiles);
                        const activeCount = activeCountBySellerId.get(seller.uid) || 0;
                        return (
                          <a
                            key={seller.uid}
                            href={path}
                            onClick={(e) => navigateTo(path, e)}
                            className="flex items-center justify-between gap-3 rounded-xl border border-[#e4eae2] bg-white px-3.5 py-3 text-xs font-bold text-[#25332d] transition hover:border-[#304b3d]"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              {seller.companyLogo &&
                              (seller.companyLogo.startsWith('http') ||
                                seller.companyLogo.startsWith('/') ||
                                seller.companyLogo.startsWith('data:')) ? (
                                <img
                                  src={seller.companyLogo}
                                  alt=""
                                  className="h-9 w-9 shrink-0 rounded-lg border border-[#e4eae2] object-contain bg-[#fafbfa]"
                                />
                              ) : (
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#eef3ee] text-[#304b3d]">
                                  <Store size={15} />
                                </span>
                              )}
                              <div className="min-w-0">
                                <span className="block truncate font-black text-[#25332d]">
                                  {isFa ? seller.displayName : seller.displayNameEn || seller.displayName}
                                </span>
                                <span className="block truncate text-[10px] font-normal text-[#78877e] tabular-nums">
                                  {activeCount.toLocaleString(localeStr)}{' '}
                                  {isFa ? 'محصول فعال' : 'active products'}
                                  {seller.companySlogan ? ` · ${seller.companySlogan}` : ''}
                                </span>
                              </div>
                            </div>
                            <DirectionArrow size={14} className="shrink-0 text-[#78877e]" />
                          </a>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
