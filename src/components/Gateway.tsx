import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  House,
  Layers,
  Minus,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useCatalog } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { formatLocalizedNumber, formatTwoDigits } from '../utils/i18n';
import {
  DEFAULT_HERO_SLIDES,
  resolveHeroSlideImage,
} from '../utils/heroSlides';
import {
  DOTKALA_SUBCATEGORIES,
  getVisibleUpcomingDepartments,
  resolveActiveDepartmentId,
  stepSlideIndex,
  type DepartmentSpec,
  type VerticalId,
} from '../utils/gatewayDepartments';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import SEO from './SEO';
import ResponsiveImage from './common/ResponsiveImage';
import LanguageSwitcher from './common/LanguageSwitcher';
import { buildMediaSrcSet, buildMediaWidthUrl } from '../utils/responsiveImage';

interface GatewayProps {
  onEnterStore: () => void;
  onNavigate?: (path: string) => void;
}

function BrandEmblemMark({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 532.99 532.99"
      className={className}
      aria-hidden="true"
    >
      <circle
        cx="266.5"
        cy="266.23"
        r="80.24"
        fill="none"
        stroke="#c81e1e"
        strokeWidth="34"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points="314.09 461.93 461.97 376.56 461.97 154.3 333.11 81.11"
        fill="none"
        stroke="#1e2a24"
        strokeWidth="40"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points="251.3 46.55 71.03 150.63 71.03 309.85"
        fill="none"
        stroke="#304b3d"
        strokeWidth="33"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line
        x1="90.84"
        y1="390.41"
        x2="235.05"
        y2="472.81"
        fill="none"
        stroke="#c81e1e"
        strokeWidth="32"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Gateway({ onEnterStore, onNavigate }: GatewayProps) {
  const { activeHeroSlides } = useCatalog();
  const { language, isFa, dir } = useLanguage();
  const isHeaderVisible = useScrollHeaderVisible();
  const reducedMotion = useReducedMotion();

  const slides = activeHeroSlides.length > 0 ? activeHeroSlides : DEFAULT_HERO_SLIDES;

  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [slideInteractionTick, setSlideInteractionTick] = useState(0);
  const [activeDepartmentId, setActiveDepartmentId] = useState<VerticalId>('dotkala');

  const safeIdx = slides.length > 0 ? ((heroSlideIdx % slides.length) + slides.length) % slides.length : 0;
  const visibleUpcoming = getVisibleUpcomingDepartments();
  const resolvedActiveId = resolveActiveDepartmentId(activeDepartmentId);

  useEffect(() => {
    if (reducedMotion || slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroSlideIdx((current) => stepSlideIndex(current, 1, slides.length));
    }, 6000);
    return () => window.clearInterval(timer);
  }, [reducedMotion, slides.length, slideInteractionTick]);

  const currentSlide = slides[safeIdx] || DEFAULT_HERO_SLIDES[0];
  const prevSlideIdx = stepSlideIndex(safeIdx, -1, slides.length);
  const nextSlideIdx = stepSlideIndex(safeIdx, 1, slides.length);
  const prevSlide = slides[prevSlideIdx] || currentSlide;
  const nextSlide = slides[nextSlideIdx] || currentSlide;

  const getSlideTitle = (slide: typeof currentSlide) =>
    (isFa ? slide.title : (slide.titleEn || slide.title)) ||
    (isFa ? slide.label : (slide.labelEn || slide.label)) ||
    '';
  const getSlideLabel = (slide: typeof currentSlide) =>
    (isFa ? slide.label : (slide.labelEn || slide.label)) ||
    (isFa ? slide.title : (slide.titleEn || slide.title)) ||
    '';
  const getSlideDesc = (slide: typeof currentSlide) =>
    isFa ? slide.description : (slide.descriptionEn || slide.description);

  const currentImageSrc = resolveHeroSlideImage(currentSlide.imageUrl);
  const prevImageSrc = resolveHeroSlideImage(prevSlide.imageUrl);
  const nextImageSrc = resolveHeroSlideImage(nextSlide.imageUrl);
  const dotkalaThumbSrc = resolveHeroSlideImage(slides[0]?.imageUrl);

  const DirectionalArrow = isFa ? ArrowLeft : ArrowRight;
  const PrevChevron = isFa ? ChevronRight : ChevronLeft;
  const NextChevron = isFa ? ChevronLeft : ChevronRight;
  const ExpandChevron = isFa ? ChevronLeft : ChevronRight;

  const handleSelectSlide = (nextIdx: number) => {
    setHeroSlideIdx(nextIdx);
    setSlideInteractionTick((t) => t + 1);
  };

  const handleStepSlide = (delta: 1 | -1) => {
    setHeroSlideIdx((current) => stepSlideIndex(current, delta, slides.length));
    setSlideInteractionTick((t) => t + 1);
  };

  const handleLinkClick = (path: string, e: React.MouseEvent) => {
    if (!onNavigate) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const renderDotkalaExpandedContent = () => (
    <div className="flex h-full flex-col justify-between gap-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#efe6e4] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#55675e]">
            <span className="font-black text-[#c81e1e]">
              {isFa ? 'دپارتمان فعال' : 'Active Department'}
            </span>
            <span aria-hidden="true">·</span>
            <span dir="ltr" className="font-bold tracking-wider uppercase text-[#78877e]">
              DOTKALA
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-black text-[#1e2a24]">
            {isFa ? 'پاساژ دکوراسیون داخلی دات‌کالا' : 'DotKala Interior Decor Mall'}
          </h3>
          <p className="text-xs sm:text-[13px] leading-6 text-[#56675e]">
            {isFa
              ? 'انتخاب مستقیم دسته‌بندی محصول برای مشاهده کاتالوگ، ابعاد واقعی و شبیه‌سازی زنده در فضا'
              : 'Pick a product category directly to browse catalogs, true-scale dimensions, and live room simulation.'}
          </p>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-bold text-[#5e6f66]">
          <Layers size={14} className="text-[#c81e1e]" aria-hidden="true" />
          <span>
            {isFa
              ? `${formatLocalizedNumber(DOTKALA_SUBCATEGORIES.length, language)} زیرشاخه آماده بازدید`
              : `${formatLocalizedNumber(DOTKALA_SUBCATEGORIES.length, language)} live subcategories`}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {DOTKALA_SUBCATEGORIES.map((cat, idx) => {
          const slideForTile = slides[idx % slides.length] || currentSlide;
          const tileImageSrc = resolveHeroSlideImage(slideForTile.imageUrl);
          const catTitle = isFa ? cat.title : cat.titleEn;
          const catSubtitle = isFa ? cat.subtitle : cat.subtitleEn;
          return (
            <a
              key={cat.slug}
              href={cat.path}
              onClick={(e) => handleLinkClick(cat.path, e)}
              className="group flex flex-col overflow-hidden rounded-2xl border border-[#e3dcd9] bg-[#fcfbfa] p-2 text-start transition-all duration-200 hover:-translate-y-0.5 hover:border-[#c81e1e] hover:bg-white hover:shadow-sm"
            >
              <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[#e9eee7]">
                <ResponsiveImage
                  src={tileImageSrc}
                  alt={catTitle}
                  widths={[320, 480, 640]}
                  defaultWidth={320}
                  sizes="(max-width: 640px) 50vw, 22vw"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="px-1.5 pb-1 pt-2.5">
                <span className="flex items-center justify-between gap-1 text-xs font-black text-[#1e2a24] group-hover:text-[#c81e1e]">
                  <span className="truncate">{catTitle}</span>
                  <DirectionalArrow
                    size={13}
                    aria-hidden="true"
                    className={`shrink-0 opacity-60 transition-transform group-hover:opacity-100 ${
                      isFa ? 'group-hover:-translate-x-0.5' : 'group-hover:translate-x-0.5'
                    }`}
                  />
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-[#6d7e75]">
                  {catSubtitle}
                </span>
              </div>
            </a>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#f0e3e1] bg-[#fdf7f6] px-4 py-3 text-xs text-[#4b5c54]">
        <div className="flex flex-wrap items-center gap-2 font-bold">
          <span className="text-[#c81e1e]">
            {isFa ? 'آتلیه پرو روی عکس اتاق' : 'Room Photo Try-On Atelier'}
          </span>
          <span aria-hidden="true" className="text-[#d3b6b2]">·</span>
          <span>{isFa ? 'برترین‌های دکوراسیون' : 'Top Rated Decor'}</span>
          <span aria-hidden="true" className="text-[#d3b6b2]">·</span>
          <span>{isFa ? 'مقایسه تا ۵ طرح هم‌زمان' : 'Compare up to 5 designs'}</span>
        </div>
        <span className="text-[11px] font-semibold text-[#78877e]">
          {isFa ? 'روی دسته‌بندی دلخواه کلیک کنید' : 'Select any category to open'}
        </span>
      </div>
    </div>
  );

  const renderUpcomingExpandedContent = (dept: DepartmentSpec, indexNum: string) => (
    <div
      className="flex h-full flex-col justify-between gap-5 p-5 sm:p-6"
      style={{ backgroundColor: dept.tintBg }}
    >
      <div className="space-y-2 border-b border-[#dde5dc] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-black tabular-nums" style={{ color: dept.accentHex }}>
              {indexNum}
            </span>
            <span aria-hidden="true" className="text-[#b5c2b9]">·</span>
            <span dir="ltr" className="font-bold tracking-widest text-[#687870]">
              {dept.english}
            </span>
            <span aria-hidden="true" className="text-[#b5c2b9]">·</span>
            <span className="font-bold" style={{ color: dept.accentHex }}>
              {isFa ? dept.statusLabel : dept.statusLabelEn}
            </span>
          </div>

          <span className="text-[11px] font-bold text-[#6c7d74]">
            {isFa ? dept.architectureNote : dept.architectureNoteEn}
          </span>
        </div>

        <h3 className="text-lg sm:text-xl font-black text-[#1e2a24]">
          {isFa ? dept.name : dept.nameEn}
        </h3>
        <p className="max-w-2xl text-xs sm:text-[13px] leading-6 text-[#4f6058]">
          {isFa ? dept.summary : dept.summaryEn}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {dept.subPages.map((sub, idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-[#dce4db] bg-white p-4 transition-colors hover:border-[#b9c7bc]"
          >
            <div className="flex items-center gap-2">
              <span
                className="text-[11px] font-black tabular-nums"
                style={{ color: dept.accentHex }}
              >
                {formatTwoDigits(idx + 1, language)}
              </span>
              <span aria-hidden="true" className="text-[#cbd5cd]">·</span>
              <h4 className="text-xs font-black text-[#1e2a24]">
                {isFa ? sub.title : sub.titleEn}
              </h4>
            </div>
            <p className="mt-1.5 text-[11px] leading-6 text-[#5f7067]">
              {isFa ? sub.detail : sub.detailEn}
            </p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#dce4db] bg-white/85 px-4 py-2.5 text-[11px] text-[#5e6f66]">
        <span className="font-bold">{isFa ? dept.tagline : dept.taglineEn}</span>
        <span className="font-semibold" style={{ color: dept.accentHex }}>
          {dept.id === 'art-gallery'
            ? (isFa ? 'آماده اتصال نهایی' : 'Ready for final launch')
            : (isFa ? 'در حال آماده‌سازی فنی' : 'In technical preparation')}
        </span>
      </div>
    </div>
  );

  return (
    <main
      dir={dir}
      className={`${isFa ? 'lang-fa' : 'lang-en'} relative min-h-screen flex flex-col overflow-x-hidden bg-[#f7f6f2] text-[#1e2a24] selection:bg-[#c81e1e]/15 selection:text-[#1e2a24]`}
    >
      <SEO language={language} seoEntityType="page" seoEntityKey="/" />

      {/* Subtle Warm Ambient Daylight Header */}
      <header
        className={`sticky top-0 z-30 w-full border-b border-[#e4dedb] bg-[#f7f6f2]/92 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 sm:gap-6 px-3.5 py-3 sm:px-8 sm:py-3.5">
          <a
            href="/"
            onClick={(e) => handleLinkClick('/', e)}
            aria-label={isFa ? 'صفحه اصلی DOTVISIONX' : 'DOTVISIONX Home'}
            className="flex items-center gap-2 sm:gap-2.5 whitespace-nowrap shrink-0"
          >
            <BrandEmblemMark className="h-8 w-8 sm:h-9 sm:w-9 shrink-0" />
            <span
              dir="ltr"
              className="text-xs sm:text-base font-black tracking-wider text-[#1e2a24]"
              style={{ fontFamily: "'Anta', sans-serif" }}
            >
              <span className="text-[#c81e1e]">DOT</span>VISIONX
            </span>
          </a>

          <nav
            aria-label={isFa ? 'لینک‌های اصلی' : 'Main links'}
            className="flex items-center gap-3 sm:gap-7 text-[11px] sm:text-xs font-bold text-[#4e5f57]"
          >
            <a
              href="/blog"
              onClick={(e) => handleLinkClick('/blog', e)}
              className="min-h-10 inline-flex items-center whitespace-nowrap shrink-0 hover:text-[#c81e1e] hover:underline underline-offset-4 transition-colors"
            >
              {isFa ? 'مجله' : 'Journal'}
            </a>
            <a
              href="/about"
              onClick={(e) => handleLinkClick('/about', e)}
              className="min-h-10 inline-flex items-center whitespace-nowrap shrink-0 hover:text-[#c81e1e] hover:underline underline-offset-4 transition-colors"
            >
              {isFa ? 'درباره ما' : 'About'}
            </a>
            <a
              href="/contact"
              onClick={(e) => handleLinkClick('/contact', e)}
              className="min-h-10 inline-flex items-center whitespace-nowrap shrink-0 hover:text-[#c81e1e] hover:underline underline-offset-4 transition-colors"
            >
              {isFa ? 'تماس' : 'Contact'}
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <p className="hidden xl:flex items-center gap-2 text-xs font-semibold text-[#607169] whitespace-nowrap shrink-0">
              <Compass className="h-4 w-4 text-[#c81e1e]" aria-hidden="true" />
              <span>
                {isFa ? 'پلتفرم تجربه واقعی پیش از خرید' : 'Try Before You Buy in Real Space'}
              </span>
            </p>
            <LanguageSwitcher variant="crimson" compact />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="relative z-10 flex-1 mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-9 space-y-10">
        {/* Section 1: High-Energy Editorial Showcase Hero with Energetic Crimson Primary CTA */}
        <section
          aria-label={isFa ? 'پورتال اصلی DOTKALA و DOTVISIONX' : 'DOTKALA and DOTVISIONX Portal'}
          className="relative overflow-hidden rounded-[28px] border border-[#e3dcd9] bg-white shadow-[0_20px_50px_-32px_rgba(200,30,30,0.22)]"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -left-24 h-64 w-64 rounded-full bg-[#c81e1e]/[0.06] blur-3xl"
          />

          <div className="relative z-10 grid grid-cols-1 items-center gap-8 px-5 py-7 sm:px-9 sm:py-9 lg:grid-cols-12">
            {/* Brand Typography & Single Stimulating Crimson CTA Button */}
            <div className="space-y-5 lg:col-span-5">
              <div className="flex flex-col items-start">
                <div
                  dir="ltr"
                  className="inline-flex items-baseline gap-1 text-3xl sm:text-4xl font-black tracking-tight"
                  style={{ fontFamily: "'Anta', sans-serif" }}
                >
                  <span className="text-[#1e2a24]">DOT</span>
                  <span className="text-[#c81e1e]">KALA</span>
                </div>
                <div className="mt-1.5 flex items-center gap-2 text-[11px] font-bold tracking-[0.22em] text-[#7a8981]" dir="ltr">
                  <span>HOME &amp; DECOR</span>
                  <span aria-hidden="true">·</span>
                  <span>DOTVISIONX</span>
                </div>
              </div>

              <h1 className="text-2xl sm:text-[32px] font-black leading-[1.45] text-[#1e2a24] [text-wrap:balance]">
                {isFa
                  ? 'انتخاب هوشمندانه، پیش‌نمایش واقعی در فضای شما'
                  : 'Shop Smarter with True-to-Scale Space Previews'}
              </h1>

              <p className="text-sm leading-7 text-[#55665e]">
                {isFa ? (
                  <>
                    بخش <strong className="font-black text-[#1e2a24]">دات‌کالا</strong> هم‌اکنون فعال است؛ می‌توانید مستقیم وارد پاساژ دکوراسیون شوید یا زیرشاخه‌های هر بخش را در فهرست پایین صفحه بررسی کنید.
                  </>
                ) : (
                  <>
                    The <strong className="font-black text-[#1e2a24]">DotKala</strong> mall is live now — enter the interior decor storefront directly or explore every department panel below.
                  </>
                )}
              </p>

              {/* Single Unmistakable High-Impulse Crimson CTA */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onEnterStore}
                  className="min-h-12 inline-flex items-center justify-center gap-2.5 rounded-2xl bg-[#c81e1e] px-7 py-3 text-sm font-black text-white shadow-[0_12px_28px_-10px_rgba(200,30,30,0.65)] transition-all hover:bg-[#a81818] hover:-translate-y-0.5 active:scale-[0.99] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c81e1e]"
                >
                  <span>{isFa ? 'ورود به دات‌کالا' : 'Enter DotKala'}</span>
                  <DirectionalArrow className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Interactive Showcase Photos + Working Slide Buttons Below */}
            <div className="lg:col-span-7">
              <div className="relative mx-auto max-w-2xl">
                <div className="grid grid-cols-12 items-center gap-3 py-1">
                  {/* Clickable Flanking Preview Frame 1 (Previous) */}
                  <button
                    type="button"
                    onClick={() => handleSelectSlide(prevSlideIdx)}
                    aria-label={
                      isFa
                        ? `نمایش اسلاید قبلی: ${getSlideTitle(prevSlide)}`
                        : `Show previous slide: ${getSlideTitle(prevSlide)}`
                    }
                    className="group relative col-span-3 hidden sm:block overflow-hidden rounded-2xl border border-[#e3dcd9] bg-[#faf7f6] p-1.5 transition hover:border-[#c81e1e]/55 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c81e1e]"
                  >
                    <div className="aspect-[3/4] overflow-hidden rounded-xl">
                      <ResponsiveImage
                        src={prevImageSrc}
                        alt={getSlideLabel(prevSlide) || (isFa ? 'پیش‌نمایش دات‌کالا' : 'DotKala preview')}
                        widths={[320, 480, 640]}
                        defaultWidth={480}
                        sizes="20vw"
                        className="h-full w-full object-cover opacity-85 transition duration-300 group-hover:scale-105 group-hover:opacity-100"
                      />
                    </div>
                  </button>

                  {/* Center Main Showcase Frame */}
                  <div className="col-span-12 sm:col-span-6">
                    <div className="relative overflow-hidden rounded-[22px] border border-[#e3cfc9] bg-[#faf7f6] p-1.5 shadow-[0_14px_34px_-22px_rgba(200,30,30,0.28)]">
                      <div className="relative aspect-[16/11] overflow-hidden rounded-[17px] bg-[#e9eee7]">
                        <AnimatePresence mode="wait">
                          <motion.img
                            key={currentSlide.id + currentImageSrc}
                            src={buildMediaWidthUrl(currentImageSrc, 800)}
                            srcSet={buildMediaSrcSet(currentImageSrc, [480, 800, 1200])}
                            sizes="(max-width: 640px) 100vw, 45vw"
                            loading="eager"
                            decoding="async"
                            fetchPriority="high"
                            alt={getSlideTitle(currentSlide) || (isFa ? 'نمای دات‌کالا' : 'DotKala showcase')}
                            initial={reducedMotion ? { opacity: 1 } : { opacity: 0.4, scale: 1.02 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={reducedMotion ? { opacity: 1 } : { opacity: 0.4 }}
                            transition={{ duration: reducedMotion ? 0 : 0.25 }}
                            className="h-full w-full object-cover"
                          />
                        </AnimatePresence>

                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-gradient-to-t from-[#181211]/85 via-[#181211]/25 to-transparent"
                        />

                        <div className="absolute inset-x-3.5 bottom-3 min-w-0">
                          <span className="block truncate text-xs sm:text-sm font-black text-white">
                            {getSlideTitle(currentSlide)}
                          </span>
                          {getSlideDesc(currentSlide) && (
                            <span className="mt-0.5 block truncate text-[11px] text-slate-200">
                              {getSlideDesc(currentSlide)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Clickable Flanking Preview Frame 2 (Next) */}
                  <button
                    type="button"
                    onClick={() => handleSelectSlide(nextSlideIdx)}
                    aria-label={
                      isFa
                        ? `نمایش اسلاید بعدی: ${getSlideTitle(nextSlide)}`
                        : `Show next slide: ${getSlideTitle(nextSlide)}`
                    }
                    className="group relative col-span-3 hidden sm:block overflow-hidden rounded-2xl border border-[#e3dcd9] bg-[#faf7f6] p-1.5 transition hover:border-[#c81e1e]/55 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c81e1e]"
                  >
                    <div className="aspect-[3/4] overflow-hidden rounded-xl">
                      <ResponsiveImage
                        src={nextImageSrc}
                        alt={getSlideLabel(nextSlide) || (isFa ? 'پیش‌نمایش دات‌کالا' : 'DotKala preview')}
                        widths={[320, 480, 640]}
                        defaultWidth={480}
                        sizes="20vw"
                        className="h-full w-full object-cover opacity-85 transition duration-300 group-hover:scale-105 group-hover:opacity-100"
                      />
                    </div>
                  </button>
                </div>

                {/* Working Interactive Slide Navigation Controls Below Showcase Photos */}
                {slides.length > 1 && (
                  <div
                    className="mt-4 flex items-center justify-center gap-3"
                    role="group"
                    aria-label={isFa ? 'کنترل اسلایدهای نمایشگاه' : 'Showcase slide controls'}
                  >
                    <button
                      type="button"
                      onClick={() => handleStepSlide(-1)}
                      aria-label={isFa ? 'اسلاید قبلی' : 'Previous slide'}
                      className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e3dcd9] bg-[#faf7f6] text-[#25332d] transition hover:border-[#c81e1e] hover:bg-[#fdf2f2] hover:text-[#c81e1e] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c81e1e]"
                    >
                      <PrevChevron size={17} aria-hidden="true" />
                    </button>

                    <div className="flex items-center gap-1.5 rounded-full border border-[#e6dfdc] bg-[#faf7f6] px-2.5 py-1.5">
                      {slides.map((slide, idx) => {
                        const isActive = idx === safeIdx;
                        const sTitle = getSlideTitle(slide);
                        return (
                          <button
                            key={slide.id}
                            type="button"
                            onClick={() => handleSelectSlide(idx)}
                            aria-label={
                              isFa
                                ? `اسلاید ${formatTwoDigits(idx + 1, language)}${sTitle ? `: ${sTitle}` : ''}`
                                : `Slide ${formatTwoDigits(idx + 1, language)}${sTitle ? `: ${sTitle}` : ''}`
                            }
                            aria-pressed={isActive}
                            className="flex h-6 items-center justify-center rounded-full px-1 transition-all cursor-pointer hover:bg-white/80 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#c81e1e]"
                          >
                            <span
                              className={`block h-2 rounded-full transition-all duration-200 ${
                                isActive
                                  ? 'w-7 bg-[#c81e1e]'
                                  : 'w-2 bg-[#cbbebb] hover:bg-[#a67c79]'
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleStepSlide(1)}
                      aria-label={isFa ? 'اسلاید بعدی' : 'Next slide'}
                      className="flex h-10 w-10 items-center justify-center rounded-full border border-[#e3dcd9] bg-[#faf7f6] text-[#25332d] transition hover:border-[#c81e1e] hover:bg-[#fdf2f2] hover:text-[#c81e1e] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c81e1e]"
                    >
                      <NextChevron size={17} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Vertical Side-by-Side Accordion Blades */}
        <section aria-labelledby="departments-portal-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 px-1">
            <div>
              <h2 id="departments-portal-heading" className="text-base sm:text-lg font-black text-[#1e2a24]">
                {isFa ? 'دپارتمان‌ها و زیرشاخه‌های بازدید' : 'Departments & Curated Verticals'}
              </h2>
              <p className="mt-1 text-xs text-[#607169]">
                {isFa
                  ? 'روی هر ستون کلیک کنید تا منوی اختصاصی آن به‌سمت چپ باز شود و جزئیاتش را ببینید'
                  : 'Select any vertical column to expand its dedicated panel and explore available destinations'}
              </p>
            </div>
            <span className="text-[11px] font-bold text-[#78877e] tabular-nums">
              {isFa
                ? `${formatLocalizedNumber(1 + visibleUpcoming.length, language)} دپارتمان`
                : `${formatLocalizedNumber(1 + visibleUpcoming.length, language)} departments`}
            </span>
          </div>

          {/* Desktop View (lg+): Horizontal Flex Row of 4 Vertical Blades */}
          <div
            className="hidden lg:flex lg:flex-row lg:items-stretch lg:gap-3 lg:min-h-[450px]"
            aria-label={isFa ? 'منوی کرکره‌ای عمودی دپارتمان‌ها' : 'Vertical departments accordion'}
          >
            {/* Blade 01: DotKala (Active Storefront) */}
            {(() => {
              const isOpen = resolvedActiveId === 'dotkala';
              return (
                <article
                  className={`flex flex-row overflow-hidden rounded-[24px] border bg-white transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                    isOpen
                      ? 'flex-[1_1_0%] border-[#c81e1e]/40 shadow-[0_18px_40px_-28px_rgba(200,30,30,0.32)]'
                      : 'w-[92px] shrink-0 border-[#e3dcd9] hover:border-[#c81e1e]/55'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveDepartmentId('dotkala')}
                    aria-expanded={isOpen}
                    aria-label={isFa ? 'دات‌کالا · پاساژ دکوراسیون داخلی' : 'DotKala · Interior Decor Mall'}
                    className={`flex w-[92px] shrink-0 flex-col items-center justify-between px-2 py-5 text-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#c81e1e] ${
                      isOpen
                        ? 'bg-[#c81e1e] text-white'
                        : 'bg-[#faf6f5] text-[#1e2a24] hover:bg-[#f5ecea]'
                    }`}
                  >
                    <div className="flex flex-col items-center gap-2">
                      <span
                        className={`text-[11px] font-black tabular-nums ${
                          isOpen ? 'text-white/80' : 'text-[#c81e1e]'
                        }`}
                      >
                        {formatTwoDigits(1, language)}
                      </span>
                      <div
                        className={`relative h-11 w-11 overflow-hidden rounded-xl border ${
                          isOpen ? 'border-white/30' : 'border-[#e3dcd9]'
                        }`}
                      >
                        <ResponsiveImage
                          src={dotkalaThumbSrc}
                          alt=""
                          widths={[160, 320]}
                          defaultWidth={160}
                          sizes="60px"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute inset-0 bg-black/25" aria-hidden="true" />
                        <House
                          className="absolute inset-0 m-auto h-4 w-4 text-white drop-shadow"
                          aria-hidden="true"
                        />
                      </div>
                    </div>

                    <div className="my-3 flex items-center justify-center overflow-hidden">
                      <span
                        className={`text-sm font-black tracking-tight whitespace-nowrap [writing-mode:vertical-rl] ${
                          isOpen ? 'text-white' : 'text-[#1e2a24]'
                        }`}
                      >
                        {isFa ? 'دات‌کالا · دکوراسیون' : 'DotKala · Home Decor'}
                      </span>
                    </div>

                    <div className="flex flex-col items-center gap-2">
                      <span
                        className={`text-[10px] font-bold ${
                          isOpen ? 'text-amber-100' : 'text-[#c81e1e]'
                        }`}
                      >
                        {isFa ? 'فعال' : 'Live'}
                      </span>
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-full border ${
                          isOpen
                            ? 'border-white/30 bg-white/15 text-white'
                            : 'border-[#e3dcd9] bg-white text-[#c81e1e]'
                        }`}
                      >
                        {isOpen ? (
                          <Minus size={14} aria-hidden="true" />
                        ) : (
                          <ExpandChevron size={15} aria-hidden="true" />
                        )}
                      </span>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="min-w-0 flex-1 overflow-y-auto bg-white">
                      {renderDotkalaExpandedContent()}
                    </div>
                  )}
                </article>
              );
            })()}

            {/* Blades 02..04: Art Gallery (#2), Sport (#3), AR Jewelry (#4) */}
            {visibleUpcoming.map((dept, index) => {
              const Icon = dept.icon;
              const isOpen = resolvedActiveId === dept.id;
              const indexNum = formatTwoDigits(index + 2, language);
              const deptName = isFa ? dept.name : dept.nameEn;
              const deptStatus = isFa ? dept.statusLabel : dept.statusLabelEn;

              return (
                <article
                  key={dept.id}
                  className={`flex flex-row overflow-hidden rounded-[24px] border bg-white transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                    isOpen
                      ? 'flex-[1_1_0%] shadow-[0_18px_40px_-28px_rgba(30,42,36,0.22)]'
                      : 'w-[92px] shrink-0 border-[#e3dcd9] hover:border-[#b9a9a4]'
                  }`}
                  style={isOpen ? { borderColor: dept.activeBorderHex } : undefined}
                >
                  <button
                    type="button"
                    onClick={() => setActiveDepartmentId(isOpen ? 'dotkala' : dept.id)}
                    aria-expanded={isOpen}
                    aria-label={`${deptName} (${dept.english})`}
                    className={`flex w-[92px] shrink-0 flex-col items-center justify-between px-2 py-5 text-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#c81e1e] ${
                      isOpen ? `${isFa ? 'border-l' : 'border-r'} border-[#e3eae1]` : 'hover:bg-[#faf6f5]'
                    }`}
                    style={{ backgroundColor: isOpen ? dept.tintBg : '#ffffff' }}
                  >
                    <div className="flex flex-col items-center gap-2">
                      <span
                        className="text-[11px] font-black tabular-nums"
                        style={{ color: dept.accentHex }}
                      >
                        {indexNum}
                      </span>
                      <span
                        className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#e3dcd9] bg-white"
                        style={{ color: dept.accentHex }}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                    </div>

                    <div className="my-3 flex items-center justify-center overflow-hidden">
                      <span className="text-sm font-black tracking-tight text-[#1e2a24] whitespace-nowrap [writing-mode:vertical-rl]">
                        {deptName}
                      </span>
                    </div>

                    <div className="flex flex-col items-center gap-2">
                      <span
                        className="text-[10px] font-bold"
                        style={{ color: dept.accentHex }}
                      >
                        {deptStatus}
                      </span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#e3dcd9] bg-[#faf7f6] text-[#3a4b42]">
                        {isOpen ? (
                          <Minus size={14} aria-hidden="true" />
                        ) : (
                          <ExpandChevron size={15} aria-hidden="true" />
                        )}
                      </span>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="min-w-0 flex-1 overflow-y-auto">
                      {renderUpcomingExpandedContent(dept, indexNum)}
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {/* Mobile & Tablet (< lg): Clean Responsive Collapsible Cards (Zero Horizontal Overflow) */}
          <div className="space-y-3 lg:hidden" aria-label={isFa ? 'فهرست دپارتمان‌ها' : 'Departments list'}>
            {/* DotKala Mobile Accordion */}
            <article className="overflow-hidden rounded-2xl border border-[#c81e1e]/35 bg-white shadow-xs">
              <button
                type="button"
                onClick={() => setActiveDepartmentId(resolvedActiveId === 'dotkala' ? 'art-gallery' : 'dotkala')}
                aria-expanded={resolvedActiveId === 'dotkala'}
                className={`flex w-full items-center justify-between gap-3 px-4 py-3.5 text-start transition-colors cursor-pointer ${
                  resolvedActiveId === 'dotkala' ? 'bg-[#c81e1e] text-white' : 'bg-white text-[#1e2a24]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-white/25">
                    <ResponsiveImage
                      src={dotkalaThumbSrc}
                      alt={isFa ? 'دات‌کالا' : 'DotKala'}
                      widths={[160, 320]}
                      defaultWidth={160}
                      sizes="48px"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-sm font-black">
                        {isFa ? 'دات‌کالا · دکوراسیون' : 'DotKala · Home Decor'}
                      </h3>
                      <span aria-hidden="true">·</span>
                      <span className={`text-[11px] font-bold ${resolvedActiveId === 'dotkala' ? 'text-amber-100' : 'text-[#c81e1e]'}`}>
                        {isFa ? 'فعال' : 'Live'}
                      </span>
                    </div>
                    <p className={`mt-0.5 truncate text-[11px] ${resolvedActiveId === 'dotkala' ? 'text-white/85' : 'text-[#607169]'}`}>
                      {isFa
                        ? 'فرش، کف‌پوش، دیوارپوش و تابلوفرش'
                        : 'Rugs, Flooring, Wall Coverings & Wall Art'}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  size={18}
                  aria-hidden="true"
                  className={`shrink-0 transition-transform duration-200 ${resolvedActiveId === 'dotkala' ? 'rotate-180' : ''}`}
                />
              </button>

              {resolvedActiveId === 'dotkala' && (
                <div className="border-t border-[#efe6e4]">
                  {renderDotkalaExpandedContent()}
                </div>
              )}
            </article>

            {visibleUpcoming.map((dept, idx) => {
              const Icon = dept.icon;
              const isOpen = resolvedActiveId === dept.id;
              const indexNum = formatTwoDigits(idx + 2, language);

              return (
                <article
                  key={dept.id}
                  className="overflow-hidden rounded-2xl border border-[#e3dcd9] bg-white"
                  style={isOpen ? { borderColor: dept.activeBorderHex } : undefined}
                >
                  <button
                    type="button"
                    onClick={() => setActiveDepartmentId(isOpen ? 'dotkala' : dept.id)}
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-start transition-colors hover:bg-[#faf7f6] cursor-pointer"
                    style={isOpen ? { backgroundColor: dept.tintBg } : undefined}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#e3dcd9] bg-white"
                        style={{ color: dept.accentHex }}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-black text-[#1e2a24]">
                            {isFa ? dept.name : dept.nameEn}
                          </h3>
                          <span aria-hidden="true" className="text-[#c0ccc4]">·</span>
                          <span className="text-[11px] font-bold" style={{ color: dept.accentHex }}>
                            {isFa ? dept.statusLabel : dept.statusLabelEn}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-[#607169]">
                          {isFa ? dept.tagline : dept.taglineEn}
                        </p>
                      </div>
                    </div>
                    <ChevronDown
                      size={18}
                      aria-hidden="true"
                      className={`shrink-0 text-[#5d6e65] transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>

                  {isOpen && (
                    <div className="border-t border-[#e5ebe3]">
                      {renderUpcomingExpandedContent(dept, indexNum)}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      </div>

      {/* Quiet Architectural Daylight Footer */}
      <footer className="relative z-10 border-t border-[#e4dedb] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-[#607169] sm:px-8">
          <span className="font-bold text-[#25332d]" dir="ltr">
            DOTVISIONX · Multi-Vertical Experience Platform
          </span>
          <nav aria-label={isFa ? 'لینک‌های فوتر' : 'Footer links'} className="flex flex-wrap items-center gap-5 font-bold">
            <a
              href="/about"
              onClick={(e) => handleLinkClick('/about', e)}
              className="hover:text-[#c81e1e] transition-colors"
            >
              {isFa ? 'درباره ما' : 'About'}
            </a>
            <a
              href="/blog"
              onClick={(e) => handleLinkClick('/blog', e)}
              className="hover:text-[#c81e1e] transition-colors"
            >
              {isFa ? 'مجله و راهنمای خرید' : 'Journal & Guides'}
            </a>
            <a
              href="/contact"
              onClick={(e) => handleLinkClick('/contact', e)}
              className="hover:text-[#c81e1e] transition-colors"
            >
              {isFa ? 'تماس با ما' : 'Contact'}
            </a>
            <a
              href="/terms"
              onClick={(e) => handleLinkClick('/terms', e)}
              className="hover:text-[#c81e1e] transition-colors"
            >
              {isFa ? 'قوانین' : 'Terms'}
            </a>
            <a
              href="/privacy"
              onClick={(e) => handleLinkClick('/privacy', e)}
              className="hover:text-[#c81e1e] transition-colors"
            >
              {isFa ? 'حریم خصوصی' : 'Privacy'}
            </a>
            <a
              href="/return-policy"
              onClick={(e) => handleLinkClick('/return-policy', e)}
              className="hover:text-[#c81e1e] transition-colors"
            >
              {isFa ? 'مرجوعی' : 'Returns'}
            </a>
          </nav>
        </div>
      </footer>
    </main>
  );
}
