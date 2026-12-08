import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpLeft,
  ArrowUpRight,
  BookOpen,
  Clock,
  Grid2X2,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  TrendingUp,
  X,
} from 'lucide-react';
import LanguageSwitcher from './common/LanguageSwitcher';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuthModal, useAuthSession, useCatalog, useEngagement } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { productPath, storePath } from '../utils/productPath';
import { buildMediaWidthUrl } from '../utils/responsiveImage';
import { useDebouncedValue } from '../utils/useDebouncedValue';
import { showAppToast } from './common/Toast';
import { sanitizeTypedInput } from '../utils/inputSanitizer';
import {
  clearRecentSearches,
  loadRecentSearches,
  recordRecentSearch,
  removeRecentSearch,
  searchStorefrontCatalog,
  TRENDING_SEARCH_SUGGESTIONS,
} from '../utils/searchEngine';

interface TopHeaderToolsProps {
  language?: 'fa' | 'en';
  variant?: 'light' | 'dark';
  onOpenCart?: () => void;
  showCart?: boolean;
  onAfterNavigate?: () => void;
  className?: string;
}

export default function TopHeaderTools({
  language: propLanguage,
  variant = 'light',
  onOpenCart,
  showCart = true,
  onAfterNavigate,
  className = '',
}: TopHeaderToolsProps) {
  const { language: ctxLanguage } = useLanguage();
  const language = propLanguage ?? ctxLanguage;
  const { allProducts, allUserProfiles, activeCategories, suspendedSellerIdsSet } = useCatalog();
  const { magazineArticles } = useEngagement();
  const { user } = useAuthSession();
  const { openAuthModal } = useAuthModal();
  const { lines } = useCart();

  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 150);
  const [desktopFocused, setDesktopFocused] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());

  const wrapperRef = useRef<HTMLDivElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  const isFa = language !== 'en';
  const isLight = variant !== 'dark';
  const DirectionArrow = isFa ? ArrowUpLeft : ArrowUpRight;

  const count = useMemo(
    () => lines.reduce((total, line) => total + line.quantity, 0),
    [lines]
  );

  const trimmedQuery = debouncedQuery.trim();

  const searchResult = useMemo(
    () =>
      searchStorefrontCatalog({
        query: trimmedQuery,
        products: allProducts,
        categories: activeCategories,
        sellers: allUserProfiles,
        articles: magazineArticles,
        suspendedSellerIdsSet,
        maxProducts: 6,
      }),
    [trimmedQuery, allProducts, activeCategories, allUserProfiles, magazineArticles, suspendedSellerIdsSet]
  );

  useEffect(() => {
    if (!desktopFocused && !mobileSearchOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setDesktopFocused(false);
        setMobileSearchOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDesktopFocused(false);
        setMobileSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [desktopFocused, mobileSearchOpen]);

  useEffect(() => {
    if (mobileSearchOpen) {
      requestAnimationFrame(() => mobileInputRef.current?.focus());
    }
  }, [mobileSearchOpen]);

  const persistQueryHistory = (term: string) => {
    if (!term.trim()) return;
    setRecentSearches((prev) => recordRecentSearch(term, prev));
  };

  const navigateTo = (path: string, e?: React.MouseEvent, termToSave?: string) => {
    if (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
    }
    if (termToSave || query.trim()) {
      persistQueryHistory(termToSave || query.trim());
    }
    setDesktopFocused(false);
    setMobileSearchOpen(false);
    setQuery('');
    if (window.location.pathname + window.location.search !== path) {
      window.history.pushState({ npvNavigation: true }, '', path);
    }
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    onAfterNavigate?.();
  };

  const handleCartClick = () => {
    if (!user) {
      openAuthModal(
        isFa
          ? 'لطفاً برای استفاده از سبد خرید وارد حساب کاربری خود شوید.'
          : 'Please sign in to access your cart.'
      );
      return;
    }

    if (count === 0) {
      showAppToast({
        type: 'info',
        title: isFa ? 'سبد خرید شما خالیست' : 'Your cart is empty',
        message: isFa
          ? 'از میان دسته‌بندی‌ها یا فروشگاه‌ها، محصولات دلخواه خود را به سبد خرید اضافه کنید.'
          : 'Browse categories or partner stores and add products to your cart.',
      });
      return;
    }

    if (onOpenCart) {
      onOpenCart();
    } else {
      navigateTo('/cart');
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    persistQueryHistory(query.trim());
    if (searchResult.matchingProducts[0]) {
      const target = productPath(searchResult.matchingProducts[0], allUserProfiles, allProducts);
      navigateTo(target, undefined, query.trim());
    } else if (searchResult.matchingCategories[0]) {
      navigateTo(`/dotkala/dotvisionx/${searchResult.matchingCategories[0].slug}`, undefined, query.trim());
    } else if (searchResult.matchingHelpAndArticles[0]) {
      navigateTo(searchResult.matchingHelpAndArticles[0].path, undefined, query.trim());
    } else if (searchResult.closestFallbackProducts[0]) {
      const target = productPath(searchResult.closestFallbackProducts[0], allUserProfiles, allProducts);
      navigateTo(target, undefined, query.trim());
    }
  };

  const renderEmptyStatePopover = () => (
    <div className="max-h-[65dvh] overflow-y-auto p-3.5 space-y-4 text-[#25332d]">
      {recentSearches.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="flex items-center gap-1.5 text-[11px] font-black text-[#4c5e56]">
              <Clock size={12} className="text-[#304b3d]" />
              {isFa ? 'جستجوهای اخیر شما' : 'Recent Searches'}
            </span>
            <button
              type="button"
              onClick={() => setRecentSearches(clearRecentSearches())}
              className="text-[10px] font-bold text-[#78877e] hover:text-rose-600 cursor-pointer"
            >
              {isFa ? 'پاک کردن همه' : 'Clear all'}
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {recentSearches.map((term) => (
              <div
                key={term}
                className="inline-flex items-center gap-1 rounded-full border border-[#dce4db] bg-[#f7f6f2] pr-2.5 pl-1.5 py-1 text-[11px] font-semibold text-[#25332d]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setQuery(term);
                    setDesktopFocused(true);
                  }}
                  className="hover:text-[#304b3d] cursor-pointer"
                >
                  {term}
                </button>
                <button
                  type="button"
                  onClick={() => setRecentSearches((prev) => removeRecentSearch(term, prev))}
                  aria-label={isFa ? `حذف ${term}` : `Remove ${term}`}
                  className="flex h-4 w-4 items-center justify-center rounded-full text-[#78877e] hover:bg-[#dce4db] hover:text-[#25332d] cursor-pointer"
                >
                  <X size={10} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <p className="flex items-center gap-1.5 px-1 text-[11px] font-black text-[#4c5e56]">
          <TrendingUp size={12} className="text-[#304b3d]" />
          {isFa ? 'جستجوهای پرکاربرد و راهنما' : 'Popular & Help Topics'}
        </p>
        <div className="flex flex-wrap gap-1.5">
          {TRENDING_SEARCH_SUGGESTIONS.map((item) => {
            const label = isFa ? item.fa : item.en;
            return (
              <button
                key={item.en}
                type="button"
                onClick={() => {
                  setQuery(label);
                  setDesktopFocused(true);
                }}
                className="rounded-full border border-[#dce4db] bg-white px-3 py-1.5 text-[11px] font-bold text-[#304b3d] hover:border-[#304b3d] hover:bg-[#edf2eb] transition cursor-pointer"
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  const renderProductRow = (prod: (typeof allProducts)[number]) => {
    const target = productPath(prod, allUserProfiles, allProducts);
    return (
      <a
        key={prod.id}
        href={target}
        onClick={(e) => navigateTo(target, e, trimmedQuery)}
        className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 hover:bg-[#f4f7f4] transition"
      >
        {prod.imageUrl ? (
          <img
            src={buildMediaWidthUrl(prod.imageUrl, 320)}
            alt=""
            className="h-9 w-9 shrink-0 rounded-lg object-cover border border-[#e3e9e1]"
          />
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#eef3ee] text-[#6d7f74]">
            <Sparkles size={14} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold text-[#25332d]">
            {isFa ? prod.titleFa : prod.titleEn || prod.titleFa}
          </p>
          <p className="truncate text-[10px] text-[#78877e] tabular-nums">
            {(isFa ? prod.sellerName : prod.sellerNameEn || prod.sellerName) || 'dotVisionX'}
            {prod.price != null
              ? ` · ${Number(prod.price).toLocaleString(isFa ? 'fa-IR' : 'en-US')} ${isFa ? 'تومان' : 'Toman'}`
              : ''}
          </p>
        </div>
        <DirectionArrow size={14} className="shrink-0 text-[#78877e]" />
      </a>
    );
  };

  const renderResultsList = () => {
    if (!trimmedQuery) {
      return renderEmptyStatePopover();
    }

    const {
      matchingCategories,
      matchingStores,
      matchingHelpAndArticles,
      matchingProducts,
      closestFallbackProducts,
    } = searchResult;

    return (
      <div className="max-h-[65dvh] overflow-y-auto divide-y divide-[#eef1ec] text-[#25332d]">
        {matchingCategories.length > 0 && (
          <div className="p-2.5 space-y-1">
            <p className="px-2 text-[10px] font-black text-[#78877e]">
              {isFa ? 'دسته‌بندی‌ها' : 'Categories'}
            </p>
            {matchingCategories.map((cat) => {
              const target = `/dotkala/dotvisionx/${cat.slug}`;
              return (
                <a
                  key={cat.slug}
                  href={target}
                  onClick={(e) => navigateTo(target, e, trimmedQuery)}
                  className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-bold hover:bg-[#f4f7f4] transition"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Grid2X2 size={14} className="shrink-0 text-[#304b3d]" />
                    <span className="truncate">{isFa ? cat.nameFa : cat.nameEn}</span>
                  </span>
                  <DirectionArrow size={14} className="shrink-0 text-[#78877e]" />
                </a>
              );
            })}
          </div>
        )}

        {matchingStores.length > 0 && (
          <div className="p-2.5 space-y-1">
            <p className="px-2 text-[10px] font-black text-[#78877e]">
              {isFa ? 'فروشگاه‌ها' : 'Stores'}
            </p>
            {matchingStores.map((seller) => {
              const target = storePath(seller, allUserProfiles);
              return (
                <a
                  key={seller.uid}
                  href={target}
                  onClick={(e) => navigateTo(target, e, trimmedQuery)}
                  className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-bold hover:bg-[#f4f7f4] transition"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {seller.companyLogo ? (
                      <img
                        src={buildMediaWidthUrl(seller.companyLogo, 320)}
                        alt=""
                        className="h-7 w-7 shrink-0 rounded-lg border border-[#e3e9e1] object-contain bg-white"
                      />
                    ) : (
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#eef3ee] text-[#304b3d]">
                        <Store size={13} />
                      </span>
                    )}
                    <span className="truncate">
                      {isFa ? seller.displayName : seller.displayNameEn || seller.displayName}
                    </span>
                  </span>
                  <DirectionArrow size={14} className="shrink-0 text-[#78877e]" />
                </a>
              );
            })}
          </div>
        )}

        {matchingHelpAndArticles.length > 0 && (
          <div className="p-2.5 space-y-1">
            <p className="px-2 text-[10px] font-black text-[#78877e]">
              {isFa ? 'صفحات راهنما و مقالات' : 'Help Pages & Magazine'}
            </p>
            {matchingHelpAndArticles.map((hit) => (
              <a
                key={hit.id}
                href={hit.path}
                onClick={(e) => navigateTo(hit.path, e, trimmedQuery)}
                className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-bold hover:bg-[#f4f7f4] transition"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#edf2eb] text-[#304b3d]">
                    <BookOpen size={13} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate">{isFa ? hit.titleFa : hit.titleEn}</span>
                    <span className="block truncate text-[10px] font-normal text-[#78877e]">
                      {isFa ? hit.subtitleFa : hit.subtitleEn}
                    </span>
                  </span>
                </span>
                <DirectionArrow size={14} className="shrink-0 text-[#78877e]" />
              </a>
            ))}
          </div>
        )}

        {matchingProducts.length > 0 && (
          <div className="p-2.5 space-y-1">
            <p className="px-2 text-[10px] font-black text-[#78877e]">
              {isFa ? 'محصولات' : 'Products'}
            </p>
            {matchingProducts.map(renderProductRow)}
          </div>
        )}

        {/* Never-Empty Guarantee: closest/suggested products whenever no exact product matched */}
        {matchingProducts.length === 0 && closestFallbackProducts.length > 0 && (
          <div className="p-2.5 space-y-1 bg-[#fafbf8]">
            <p className="px-2 text-[10px] font-black text-[#304b3d]">
              {isFa
                ? 'نزدیک‌ترین محصولات مرتبط با جستجوی شما'
                : 'Closest Matching & Suggested Products'}
            </p>
            {closestFallbackProducts.map(renderProductRow)}
          </div>
        )}
      </div>
    );
  };

  const isSearchPopoverOpen = desktopFocused || mobileSearchOpen;

  return (
    <div ref={wrapperRef} className={`relative flex items-center gap-1.5 sm:gap-2 shrink-0 ${className}`}>
      {/* Unified Always-Visible Search Bar (Mobile + Desktop) */}
      <form onSubmit={handleSearchSubmit} className="relative">
        <div
          className={`flex h-9 sm:h-10 w-36 min-[390px]:w-44 sm:w-52 md:w-60 lg:w-64 items-center gap-1.5 sm:gap-2 rounded-full border px-2.5 sm:px-3 transition focus-within:ring-2 ${
            isLight
              ? 'border-[#dce4db] bg-white text-[#25332d] focus-within:border-[#304b3d] focus-within:ring-[#304b3d]/15'
              : 'border-white/15 bg-white/10 text-white focus-within:border-amber-400 focus-within:ring-amber-400/20'
          }`}
        >
          <Search size={14} className={isLight ? 'text-[#6c7d73] shrink-0' : 'text-slate-300 shrink-0'} />
          <input
            ref={mobileInputRef}
            type="search"
            value={query}
            maxLength={60}
            onFocus={() => setDesktopFocused(true)}
            onChange={(e) => {
              setQuery(sanitizeTypedInput(e.target.value, 60));
              setDesktopFocused(true);
            }}
            placeholder={isFa ? 'جستجو در محصولات و راهنما...' : 'Search products & guides...'}
            aria-label={isFa ? 'جستجو در محصولات، فروشگاه‌ها و راهنما' : 'Search products, stores, and guides'}
            className={`min-w-0 flex-1 bg-transparent text-[11px] sm:text-xs font-medium outline-none ${
              isLight ? 'placeholder:text-[#86948c]' : 'placeholder:text-slate-400'
            }`}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={isFa ? 'پاک کردن جستجو' : 'Clear search'}
              className="text-[#78877e] hover:text-[#25332d] cursor-pointer shrink-0"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {isSearchPopoverOpen && (
          <>
            <div
              onClick={() => {
                setDesktopFocused(false);
                setMobileSearchOpen(false);
              }}
              className="fixed inset-0 z-[70] bg-black/25 backdrop-blur-[1px] md:hidden"
              aria-hidden="true"
            />
            <div className="fixed inset-x-3 top-16 z-[75] md:inset-x-auto md:absolute md:end-0 md:top-full md:mt-2 md:w-80 overflow-hidden rounded-2xl border border-[#dce4db] bg-white shadow-2xl">
              {renderResultsList()}
            </div>
          </>
        )}
      </form>

      <LanguageSwitcher variant={variant} compact />

      {/* Top Header Shopping Cart Button */}
      {showCart && (
        <button
          type="button"
          onClick={handleCartClick}
          aria-label={
            !user
              ? isFa
                ? 'سبد خرید (نیازمند ورود)'
                : 'Cart (Sign in required)'
              : count === 0
              ? isFa
                ? 'سبد خرید شما خالیست'
                : 'Cart is empty'
              : isFa
              ? `سبد خرید، ${count} کالا`
              : `Cart, ${count} items`
          }
          className={`relative flex h-9 sm:h-10 shrink-0 items-center gap-1 sm:gap-1.5 rounded-full border px-2.5 sm:px-3 text-xs font-bold transition active:scale-95 cursor-pointer ${
            isLight
              ? 'border-[#dce4db] bg-white text-[#304b3d] hover:bg-[#edf2eb]'
              : 'border-white/15 bg-white/10 text-white hover:bg-white/20'
          }`}
        >
          <ShoppingBag size={15} className="shrink-0" />
          <span className="hidden sm:inline whitespace-nowrap">{isFa ? 'سبد خرید' : 'Cart'}</span>
          {user && count > 0 && (
            <span className="flex h-4.5 min-w-4.5 sm:h-5 sm:min-w-5 items-center justify-center rounded-full bg-[#8a6f42] px-1 sm:px-1.5 text-[10px] font-black text-white tabular-nums">
              {count.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
            </span>
          )}
        </button>
      )}
    </div>
  );
}
