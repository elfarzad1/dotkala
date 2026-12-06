import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Heart } from 'lucide-react';
import { Language } from '../types';
import { useAuthSession, useCatalog } from '../contexts/AuthContext';
import TopHeaderTools from './TopHeaderTools';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import ResponsiveImage from './common/ResponsiveImage';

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
    includedRugs: ['rug_tabriz_silk', 'rug_isfahan_azure', 'rug_qashqai_tribal'],
  },
];

interface RugExpoSelectScreenProps {
  onBack: () => void;
  onLaunchExpo: (expoId: string, width: number, height: number) => void;
  language: Language;
  theme: 'light' | 'dark';
  onOpenCart?: () => void;
}

const ITEMS_PER_PAGE = 10;

export default function RugExpoSelectScreen({
  onBack,
  onLaunchExpo,
  language,
  theme,
  onOpenCart,
}: RugExpoSelectScreenProps) {
  const isFa = language === 'fa';
  const isLight = theme === 'light';
  const { products, brandFilter, selectBrand, clearBrandFilter, allUserProfiles } = useCatalog();
  const { favorites, toggleFavorite } = useAuthSession();
  const isHeaderVisible = useScrollHeaderVisible(brandFilter);
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [brandFilter]);

  const exhibitions = useMemo(() => {
    let list: SmartExhibition[] = DEFAULT_EXHIBITIONS;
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
          // fallback to built-in exhibitions
        }
      }
    }

    let brandProducts = products;
    if (brandFilter) {
      const normFilter = brandFilter.toLowerCase().trim().replace(/[\s_-]+/g, '');
      const matched = products.filter((p) => {
        const sFa = (p.sellerName || p.seller_name || '').toLowerCase().trim().replace(/[\s_-]+/g, '');
        const sEn = (p.sellerNameEn || p.seller_name_en || '').toLowerCase().trim().replace(/[\s_-]+/g, '');
        return (
          (sFa && (sFa.includes(normFilter) || normFilter.includes(sFa))) ||
          (sEn && (sEn.includes(normFilter) || normFilter.includes(sEn)))
        );
      });
      if (matched.length > 0) brandProducts = matched;
    }

    const firstProductImage = brandProducts.find((p) => p.imageUrl && p.imageUrl.trim().length > 0)?.imageUrl;
    if (firstProductImage) {
      return list.map((expo) => ({ ...expo, coverUrl: firstProductImage }));
    }
    return list;
  }, [products, brandFilter]);

  const totalPages = Math.ceil(exhibitions.length / ITEMS_PER_PAGE) || 1;
  const paginatedExhibitions = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return exhibitions.slice(start, start + ITEMS_PER_PAGE);
  }, [exhibitions, currentPage]);

  return (
    <div
      dir={isFa ? 'rtl' : 'ltr'}
      className={`min-h-[100dvh] pb-24 ${isLight ? 'bg-[#f7f9f5] text-[#243b30]' : 'bg-[#111c16] text-[#f0f5ef]'}`}
    >
      <header
        className={`sticky top-0 z-30 border-b px-4 py-3 backdrop-blur ${getScrollHeaderClass(isHeaderVisible)} ${
          isLight ? 'border-[#e0e9df] bg-[#f7f9f5]/95' : 'border-white/10 bg-[#111c16]/95'
        }`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-current/20 px-3 sm:px-4 text-xs font-bold cursor-pointer"
          >
            {isFa ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}
            <span className="hidden sm:inline">{isFa ? 'بازگشت به استودیو' : 'Back to studio'}</span>
            <span className="sm:hidden">{isFa ? 'بازگشت' : 'Back'}</span>
          </button>
          <TopHeaderTools language={language} variant={isLight ? 'light' : 'dark'} onOpenCart={onOpenCart} />
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
        <div className={`rounded-[28px] p-6 sm:p-9 ${isLight ? 'bg-[#e8efe6]' : 'bg-[#20382a]'}`}>
          <p className="text-xs font-bold opacity-70">{isFa ? 'استودیو نمایش فرش' : 'RUG STUDIO'}</p>
          <h1 className="mt-3 text-2xl font-black sm:text-3xl">{isFa ? 'نمایشگاه فرش' : 'Rug exhibitions'}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 opacity-75">
            {isFa
              ? 'یک نمایشگاه انتخاب کنید و مجموعه فرش‌ها را به صورت سه‌بعدی ببینید.'
              : 'Choose an exhibition to explore its rug collection in 3D.'}
          </p>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-black">{isFa ? 'نمایشگاه‌های در دسترس' : 'Available exhibitions'}</h2>
          <div className="flex items-center gap-3">
            <span className="text-xs opacity-70">
              {isFa ? `${exhibitions.length} نمایشگاه` : `${exhibitions.length} exhibitions`}
            </span>
            <select
              aria-label={isFa ? 'انتخاب فروشگاه' : 'Select store'}
              value={brandFilter || ''}
              onChange={(event) => (event.target.value ? selectBrand(event.target.value) : clearBrandFilter())}
              className={`min-h-11 max-w-44 rounded-xl border px-3 text-xs ${
                isLight ? 'border-[#dce7dc] bg-white' : 'border-white/20 bg-[#20382a]'
              }`}
            >
              <option value="">{isFa ? 'همه فروشگاه‌ها' : 'All stores'}</option>
              {allUserProfiles
                ?.filter((profile) => profile.role === 'seller' || profile.companyLogo)
                .map((profile) => (
                  <option key={profile.uid} value={profile.displayName}>
                    {profile.displayName}
                  </option>
                ))}
            </select>
          </div>
        </div>

        {brandFilter && (
          <div className="mt-4 flex items-center gap-3 text-xs">
            <span>{isFa ? `فروشگاه: ${brandFilter}` : `Store: ${brandFilter}`}</span>
            <button type="button" onClick={clearBrandFilter} className="min-h-11 underline cursor-pointer">
              {isFa ? 'حذف فیلتر' : 'Clear filter'}
            </button>
          </div>
        )}

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {paginatedExhibitions.map((expo) => (
            <article
              key={expo.id}
              className={`overflow-hidden rounded-[24px] border ${
                isLight ? 'border-[#e0e9df] bg-white' : 'border-white/10 bg-white/5'
              }`}
            >
              <div className="relative aspect-[16/10] overflow-hidden bg-[#e8efe6]">
                <ResponsiveImage
                  src={expo.coverUrl}
                  alt={isFa ? expo.nameFa : expo.nameEn}
                  widths={[320, 480, 640]}
                  defaultWidth={480}
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={(event) => toggleFavorite(expo.id, event)}
                  aria-label={isFa ? 'تغییر وضعیت علاقه‌مندی' : 'Toggle favorite'}
                  aria-pressed={favorites.includes(expo.id)}
                  className="absolute left-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white cursor-pointer"
                >
                  <Heart size={18} className={favorites.includes(expo.id) ? 'fill-red-500 text-red-500' : ''} />
                </button>
              </div>
              <div className="p-5">
                <h3 className="font-black">{isFa ? expo.nameFa : expo.nameEn}</h3>
                <p className="mt-2 min-h-12 text-xs leading-6 opacity-70">
                  {isFa ? expo.descriptionFa : expo.descriptionEn}
                </p>
                <button
                  type="button"
                  onClick={() => onLaunchExpo(expo.id, 150, 220)}
                  className="mt-5 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#304b3d] px-4 text-sm font-bold text-white hover:bg-[#405f4d] cursor-pointer"
                >
                  {isFa ? 'ورود به نمایشگاه' : 'Enter exhibition'}{' '}
                  {isFa ? <ArrowLeft size={16} /> : <ChevronRight size={16} />}
                </button>
              </div>
            </article>
          ))}
        </div>

        {exhibitions.length === 0 && (
          <p className="mt-8 text-sm opacity-70">
            {isFa ? 'در حال حاضر نمایشگاهی موجود نیست.' : 'No exhibitions are currently available.'}
          </p>
        )}

        {totalPages > 1 && (
          <nav aria-label={isFa ? 'صفحات نمایشگاه‌ها' : 'Exhibition pages'} className="mt-7 flex items-center justify-center gap-4">
            <button
              type="button"
              disabled={currentPage === 1}
              onClick={() => setCurrentPage((page) => page - 1)}
              className="min-h-11 rounded-xl border border-current/20 px-4 text-xs disabled:opacity-40 cursor-pointer"
            >
              {isFa ? 'قبلی' : 'Previous'}
            </button>
            <span className="text-xs">
              {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage === totalPages}
              onClick={() => setCurrentPage((page) => page + 1)}
              className="min-h-11 rounded-xl border border-current/20 px-4 text-xs disabled:opacity-40 cursor-pointer"
            >
              {isFa ? 'بعدی' : 'Next'}
            </button>
          </nav>
        )}
      </main>
    </div>
  );
}
