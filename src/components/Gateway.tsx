import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Compass,
  Dumbbell,
  Gem,
  House,
  Layers,
  Palette,
  Smartphone,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useCatalog } from '../contexts/AuthContext';
import {
  DEFAULT_HERO_SLIDES,
  resolveHeroSlideImage,
} from '../utils/heroSlides';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';
import SEO from './SEO';
import ResponsiveImage from './common/ResponsiveImage';
import { buildMediaSrcSet, buildMediaWidthUrl } from '../utils/responsiveImage';

interface GatewayProps {
  onEnterStore: () => void;
  onNavigate?: (path: string) => void;
}

type VerticalId =
  | 'dotkala'
  | 'sport'
  | 'mobile'
  | 'mobile-service'
  | 'ar-jewelry'
  | 'art-gallery';

interface DotkalaSubCategory {
  slug: string;
  title: string;
  subtitle: string;
  path: string;
}

interface DepartmentSpec {
  id: Exclude<VerticalId, 'dotkala'>;
  name: string;
  english: string;
  icon: typeof Dumbbell;
  neonHex: string;
  glowRgba: string;
  borderGlowRgba: string;
  surfaceGradient: string;
  tagline: string;
  summary: string;
  subPages: {
    title: string;
    detail: string;
  }[];
  architectureNote: string;
}

const SLIDE_ACCENT_HEXES = ['#8b5cf6', '#6366f1', '#3b82f6', '#a855f7'];

const DOTKALA_SUBCATEGORIES: DotkalaSubCategory[] = [
  {
    slug: 'rug',
    title: 'فرش و قالیچه',
    subtitle: 'دستباف، ماشینی و مدرن',
    path: '/dotkala/dotvisionx/rug',
  },
  {
    slug: 'floor-covering',
    title: 'کف‌پوش',
    subtitle: 'پارکت، لمینت و سرامیک',
    path: '/dotkala/dotvisionx/floor-covering',
  },
  {
    slug: 'wall-covering',
    title: 'دیوارپوش',
    subtitle: 'کاغذدیواری، سنگ و پنل',
    path: '/dotkala/dotvisionx/wall-covering',
  },
  {
    slug: 'table-rug',
    title: 'تابلوفرش و دیوارکوب',
    subtitle: 'آثار یکپارچه و قابی',
    path: '/dotkala/dotvisionx/table-rug',
  },
];

const UPCOMING_DEPARTMENTS: DepartmentSpec[] = [
  {
    id: 'sport',
    name: 'دنیای ورزش',
    english: 'SPORT',
    icon: Dumbbell,
    neonHex: '#10b981',
    glowRgba: 'rgba(16, 185, 129, 0.24)',
    borderGlowRgba: 'rgba(52, 211, 153, 0.42)',
    surfaceGradient:
      'linear-gradient(105deg, rgba(16, 185, 129, 0.22) 0%, rgba(6, 78, 59, 0.28) 42%, rgba(9, 14, 32, 0.88) 100%)',
    tagline: 'تجهیزات باشگاهی، کف‌پوش تخصصی و چیدمان فضای تمرین',
    summary:
      'بررسی دقیق ابعاد تجهیزات بدنسازی و هوازی در متراژ اتاق یا باشگاه به همراه انتخاب کف‌پوش ضربه‌گیر.',
    subPages: [
      { title: 'دستگاه‌های تمرینی ۳D', detail: 'جانمایی ابعاد واقعی در پلان اتاق' },
      { title: 'کف‌پوش و تاتامی ورزشی', detail: 'مقایسه متریال، ضخامت و رنگ‌بندی' },
      { title: 'ست‌های تمرین خانگی', detail: 'پکیج‌های متناسب با فضاهای کوچک' },
      { title: 'مشاوره تجهیز باشگاه', detail: 'کاتالوگ مستقیم و مشخصات فنی' },
    ],
    architectureNote: 'دپارتمان مستقل · پایگاه‌داده مجزا',
  },
  {
    id: 'mobile',
    name: 'دنیای موبایل',
    english: 'MOBILE',
    icon: Smartphone,
    neonHex: '#f59e0b',
    glowRgba: 'rgba(245, 158, 11, 0.22)',
    borderGlowRgba: 'rgba(251, 191, 36, 0.42)',
    surfaceGradient:
      'linear-gradient(105deg, rgba(245, 158, 11, 0.22) 0%, rgba(120, 53, 15, 0.28) 42%, rgba(9, 14, 32, 0.88) 100%)',
    tagline: 'مقایسه ابعادی پرچم‌داران، رنگ واقعی بدنه و لوازم جانبی',
    summary:
      'مشاهده ظرافت فریم، ماژول دوربین و مقایسه هم‌زمان ابعاد گوشی‌ها پیش از خرید با گارانتی معتبر.',
    subPages: [
      { title: 'مقایسه ابعادی کنار هم', detail: 'بررسی تفاوت اندازه و ضخامت واقعی' },
      { title: 'گالری رنگ و متریال بدنه', detail: 'نمایش بازتاب تیتانیوم و شیشه مات' },
      { title: 'پرو قاب و محافظ صفحه', detail: 'پیش‌نمایش اکسسوری روی مدل دستگاه' },
      { title: 'فروشگاه‌های تخصصی موبایل', detail: 'کاتالوگ فنی و استعلام قیمت لحظه‌ای' },
    ],
    architectureNote: 'دپارتمان مستقل · کاتالوگ تخصصی',
  },
  {
    id: 'mobile-service',
    name: 'تعمیرات موبایل',
    english: 'MOBILE SERVICE',
    icon: Wrench,
    neonHex: '#0ea5e9',
    glowRgba: 'rgba(14, 165, 233, 0.24)',
    borderGlowRgba: 'rgba(56, 189, 248, 0.45)',
    surfaceGradient:
      'linear-gradient(105deg, rgba(14, 165, 233, 0.24) 0%, rgba(12, 74, 110, 0.30) 42%, rgba(9, 14, 32, 0.88) 100%)',
    tagline: 'عیب‌یابی تصویری قطعات، برآورد شفاف اجرت و پیگیری تعمیر',
    summary:
      'انتخاب دقیق قطعه معیوب روی نمای شماتیک دستگاه، مشاهده تعرفه شفاف و ثبت پذیرش غیرحضوری.',
    subPages: [
      { title: 'نقشه قطعات و نمای انفجاری', detail: 'انتخاب دقیق نمایشگر، باتری یا برد' },
      { title: 'استعلام آنلاین هزینه تعمیر', detail: 'تفکیک قیمت قطعه اصلی و اجرت' },
      { title: 'ثبت درخواست و پیک ایمن', detail: 'زمان‌بندی دریافت و ارسال دستگاه' },
      { title: 'پیگیری مرحله‌ای پذیرش', detail: 'گزارش وضعیت تست و کنترل کیفیت' },
    ],
    architectureNote: 'دپارتمان مستقل · پنل متخصص تعمیرات',
  },
  {
    id: 'ar-jewelry',
    name: 'جواهرات AR',
    english: 'AR JEWELRY',
    icon: Gem,
    neonHex: '#ec4899',
    glowRgba: 'rgba(236, 72, 153, 0.24)',
    borderGlowRgba: 'rgba(244, 114, 182, 0.44)',
    surfaceGradient:
      'linear-gradient(105deg, rgba(236, 72, 153, 0.22) 0%, rgba(131, 24, 67, 0.30) 42%, rgba(9, 14, 32, 0.88) 100%)',
    tagline: 'پرو واقعیت افزوده زیورآلات با شبیه‌سازی نور فلز و سنگ',
    summary:
      'آزمایش آنلاین انگشتر، دستبند و ساعت روی دست، تغییر آلیاژ طلا و محاسبه دقیق سایز.',
    subPages: [
      { title: 'پرو واقعیت افزوده روی دست', detail: 'تطبیق مقیاس واقعی با دوربین' },
      { title: 'تغییر آلیاژ طلا و سنگ', detail: 'طلای زرد، سفید، رزگلد و برلیان' },
      { title: 'سایزیاب دقیق انگشتر', detail: 'کالیبراسیون آنلاین پیش از سفارش' },
      { title: 'گالری‌های تاییدشده جواهر', detail: 'شناسنامه اصالت و فاکتور معتبر' },
    ],
    architectureNote: 'دپارتمان مستقل · غرفه‌های تاییدشده',
  },
];

const EXTRA_ART_DEPARTMENT: DepartmentSpec = {
  id: 'art-gallery',
  name: 'گالری هنر',
  english: 'ART GALLERY',
  icon: Palette,
  neonHex: '#a855f7',
  glowRgba: 'rgba(168, 85, 247, 0.24)',
  borderGlowRgba: 'rgba(192, 132, 252, 0.45)',
  surfaceGradient:
    'linear-gradient(105deg, rgba(168, 85, 247, 0.22) 0%, rgba(88, 28, 135, 0.28) 42%, rgba(9, 14, 32, 0.88) 100%)',
  tagline: 'نمایش آثار نقاشی، مجسمه و کلکسیون با شبیه‌ساز نور گالری',
  summary:
    'بررسی مقیاس واقعی اثر روی دیوار منزل، انتخاب قاب و پاسپارتو و خرید مستقیم از گالری هنرمندان.',
  subPages: [
    { title: 'پرو تابلو روی دیوار خانه', detail: 'تنظیم فاصله، ارتفاع و تناسب مبل' },
    { title: 'شبیه‌ساز قاب و پاسپارتو', detail: 'انواع قاب چوبی، فلزی و مینیمال' },
    { title: 'آثار حجمی و مجسمه‌ها', detail: 'نمایش زاویه‌دار در نورپردازی گالری' },
    { title: 'غرفه‌های اختصاصی هنرمندان', detail: 'گواهی اصالت دیجیتال هر اثر' },
  ],
  architectureNote: 'دپارتمان مستقل · پنل نمایشگاه‌دار',
};

function BrandEmblemMark({ className = 'h-10 w-10' }: { className?: string }) {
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
        stroke="#8b5cf6"
        strokeWidth="34"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points="314.09 461.93 461.97 376.56 461.97 154.3 333.11 81.11"
        fill="none"
        stroke="#f8fafc"
        strokeWidth="40"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points="251.3 46.55 71.03 150.63 71.03 309.85"
        fill="none"
        stroke="#f8fafc"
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
        stroke="#60a5fa"
        strokeWidth="32"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Gateway({ onEnterStore, onNavigate }: GatewayProps) {
  const { activeHeroSlides } = useCatalog();
  const isHeaderVisible = useScrollHeaderVisible();
  const reducedMotion = useReducedMotion();

  const slides = activeHeroSlides.length > 0 ? activeHeroSlides : DEFAULT_HERO_SLIDES;

  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [dotkalaExpanded, setDotkalaExpanded] = useState(true);
  const [expandedDepartments, setExpandedDepartments] = useState<Record<string, boolean>>({});
  const [showMoreDepartments, setShowMoreDepartments] = useState(false);

  const safeIdx = slides.length > 0 ? heroSlideIdx % slides.length : 0;

  useEffect(() => {
    if (reducedMotion || slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroSlideIdx((current) => (current + 1) % slides.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [reducedMotion, slides.length]);

  const currentSlide = slides[safeIdx] || DEFAULT_HERO_SLIDES[0];
  const leftSlide = slides[(safeIdx + 1) % slides.length] || currentSlide;
  const rightSlide = slides[(safeIdx + 2) % slides.length] || leftSlide;

  const currentImageSrc = resolveHeroSlideImage(currentSlide.imageUrl);
  const leftImageSrc = resolveHeroSlideImage(leftSlide.imageUrl);
  const rightImageSrc = resolveHeroSlideImage(rightSlide.imageUrl);
  const dotkalaThumbSrc = resolveHeroSlideImage(slides[0]?.imageUrl);
  const activeAccentHex = SLIDE_ACCENT_HEXES[safeIdx % SLIDE_ACCENT_HEXES.length];

  const handleLinkClick = (path: string, e: React.MouseEvent) => {
    if (!onNavigate) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const toggleDepartment = (id: string) => {
    setExpandedDepartments((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const openCount =
    (dotkalaExpanded ? 1 : 0) +
    UPCOMING_DEPARTMENTS.filter((d) => expandedDepartments[d.id]).length +
    (showMoreDepartments && expandedDepartments[EXTRA_ART_DEPARTMENT.id] ? 1 : 0);

  const renderDepartmentRow = (dept: DepartmentSpec) => {
    const Icon = dept.icon;
    const isOpen = Boolean(expandedDepartments[dept.id]);

    return (
      <article
        key={dept.id}
        className="group relative overflow-hidden rounded-3xl border backdrop-blur-2xl transition-all duration-300"
        style={{
          background: dept.surfaceGradient,
          borderColor: isOpen ? dept.borderGlowRgba : 'rgba(255, 255, 255, 0.14)',
          boxShadow: isOpen
            ? `0 20px 50px -20px ${dept.glowRgba}, inset 0 1px 0 rgba(255, 255, 255, 0.18)`
            : `0 12px 32px -22px ${dept.glowRgba}, inset 0 1px 0 rgba(255, 255, 255, 0.12)`,
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 top-1/2 h-40 w-64 -translate-y-1/2 rounded-full opacity-55 blur-3xl transition-opacity duration-300 group-hover:opacity-85"
          style={{ backgroundColor: dept.neonHex }}
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-72 opacity-30"
          style={{
            background: `radial-gradient(circle at 18% 50%, ${dept.neonHex} 0%, transparent 68%)`,
          }}
        />

        <button
          type="button"
          onClick={() => toggleDepartment(dept.id)}
          aria-expanded={isOpen}
          className="relative z-10 flex w-full items-center justify-between gap-4 px-5 py-4 sm:px-7 sm:py-5 text-right cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
        >
          <div className="flex min-w-0 items-center gap-4 sm:gap-5">
            <div
              className="relative flex h-13 w-13 sm:h-15 sm:w-15 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/[0.06] backdrop-blur-xl shadow-inner transition-transform duration-300 group-hover:scale-105"
              style={{
                boxShadow: `0 0 28px -6px ${dept.glowRgba}, inset 0 1px 0 rgba(255,255,255,0.28)`,
                color: '#ffffff',
              }}
            >
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-2xl opacity-35"
                style={{
                  background: `radial-gradient(circle at 30% 25%, ${dept.neonHex}, transparent 70%)`,
                }}
              />
              <Icon className="relative h-6 w-6 sm:h-7 sm:w-7" aria-hidden="true" />
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-base sm:text-lg font-black text-white tracking-tight">
                  {dept.name}
                </h3>
                <span aria-hidden="true" className="text-white/25">
                  ·
                </span>
                <span
                  dir="ltr"
                  className="text-[11px] font-bold tracking-[0.18em] text-white/65"
                >
                  {dept.english}
                </span>
                <span aria-hidden="true" className="hidden sm:inline text-white/25">
                  ·
                </span>
                <span
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold"
                  style={{ color: dept.neonHex }}
                >
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                      backgroundColor: dept.neonHex,
                      boxShadow: `0 0 8px ${dept.neonHex}`,
                    }}
                  />
                  به‌زودی
                </span>
              </div>

              <p className="truncate text-xs sm:text-[13px] font-medium text-slate-300/85">
                {dept.tagline}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline-block text-[11px] font-bold text-white/65">
              {isOpen ? 'بستن منو' : 'باز کردن منو'}
            </span>
            <span
              className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/[0.08] text-white backdrop-blur-md transition-all duration-200 group-hover:border-white/40 group-hover:bg-white/[0.14]"
              style={
                isOpen
                  ? {
                      borderColor: dept.borderGlowRgba,
                      boxShadow: `0 0 18px -2px ${dept.glowRgba}`,
                    }
                  : undefined
              }
            >
              <ChevronDown
                size={18}
                aria-hidden="true"
                className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
              />
            </span>
          </div>
        </button>

        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 overflow-hidden"
            >
              <div className="border-t border-white/10 bg-[#050814]/55 px-5 pb-6 pt-5 sm:px-7 space-y-5 backdrop-blur-xl">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="max-w-2xl text-xs sm:text-sm leading-7 text-slate-300">
                    {dept.summary}
                  </p>
                  <span className="text-[11px] font-bold text-slate-400">
                    {dept.architectureNote}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {dept.subPages.map((sub, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl border border-white/12 bg-white/[0.04] p-4 backdrop-blur-md transition-colors hover:border-white/25 hover:bg-white/[0.07]"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{
                            backgroundColor: dept.neonHex,
                            boxShadow: `0 0 10px ${dept.neonHex}`,
                          }}
                        />
                        <h4 className="text-xs font-black text-white">{sub.title}</h4>
                      </div>
                      <p className="mt-1.5 text-[11px] leading-6 text-slate-300/85">
                        {sub.detail}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </article>
    );
  };

  return (
    <main
      dir="rtl"
      className="lang-fa relative min-h-screen flex flex-col overflow-x-hidden bg-[#040712] text-slate-100 selection:bg-[#7c3aed]/40 selection:text-white"
    >
      <SEO language="fa" seoEntityType="page" seoEntityKey="/" />
      {/* Cosmic Neon Ambient Background Layer */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div
          className="absolute -top-44 right-[-10%] h-[520px] w-[520px] rounded-full opacity-35 blur-[130px]"
          style={{ background: 'radial-gradient(circle, #6d28d9 0%, transparent 70%)' }}
        />
        <div
          className="absolute top-28 left-[-8%] h-[460px] w-[460px] rounded-full opacity-30 blur-[130px]"
          style={{ background: 'radial-gradient(circle, #2563eb 0%, transparent 70%)' }}
        />
        <div
          className="absolute bottom-[-12%] left-1/2 h-[420px] w-[680px] -translate-x-1/2 rounded-full opacity-20 blur-[140px]"
          style={{ background: 'radial-gradient(circle, #7c3aed 0%, transparent 72%)' }}
        />
        <div
          className="absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(148,163,184,0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.35) 1px, transparent 1px)',
            backgroundSize: '64px 64px',
            maskImage: 'radial-gradient(ellipse at 50% 25%, black 15%, transparent 78%)',
          }}
        />
      </div>

      {/* Top Frosted Glass Navigation Bar — Strictly No Login/Account Controls or Button Clutter */}
      <header
        className={`sticky top-0 z-30 w-full border-b border-white/10 bg-[#050814]/80 backdrop-blur-2xl ${getScrollHeaderClass(isHeaderVisible)}`}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-8">
          <a
            href="/"
            onClick={(e) => handleLinkClick('/', e)}
            aria-label="صفحه اصلی DOTVISIONX"
            className="flex items-center gap-2.5 shrink-0"
          >
            <BrandEmblemMark className="h-9 w-9 shrink-0" />
            <span
              dir="ltr"
              className="text-sm sm:text-base font-bold tracking-wider text-white"
              style={{ fontFamily: "'Anta', sans-serif" }}
            >
              <span className="text-[#a855f7]">DOT</span>VISIONX
            </span>
          </a>

          <p className="hidden md:flex items-center gap-2 text-xs font-medium text-slate-300">
            <Compass className="h-4 w-4 text-[#8b5cf6]" aria-hidden="true" />
            <span>پلتفرم چنددپارتمانی نمایش و تجربه واقعی پیش از خرید</span>
          </p>

          <nav aria-label="لینک‌های اصلی" className="flex items-center gap-5 text-xs font-bold text-slate-300">
            <a
              href="/blog"
              onClick={(e) => handleLinkClick('/blog', e)}
              className="min-h-9 inline-flex items-center hover:text-white transition-colors whitespace-nowrap"
            >
              مجله
            </a>
            <a
              href="/about"
              onClick={(e) => handleLinkClick('/about', e)}
              className="hidden sm:inline-flex min-h-9 items-center hover:text-white transition-colors whitespace-nowrap"
            >
              درباره ما
            </a>
            <a
              href="/contact"
              onClick={(e) => handleLinkClick('/contact', e)}
              className="min-h-9 inline-flex items-center hover:text-white transition-colors whitespace-nowrap"
            >
              تماس
            </a>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <div className="relative z-10 flex-1 mx-auto w-full max-w-6xl px-4 py-7 sm:px-8 sm:py-10 space-y-8">
        {/* Section 1: Frosted Glass & Neon Showcase Hero — Only "ورود به دات‌کالا" Button */}
        <section
          aria-label="پورتال اصلی DOTKALA و DOTVISIONX"
          className="relative overflow-hidden rounded-[32px] border border-white/15 bg-white/[0.03] backdrop-blur-2xl shadow-[0_32px_90px_-30px_rgba(109,40,217,0.55),inset_0_1px_0_rgba(255,255,255,0.16)]"
        >
          {/* Neon Horizon Glows */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-12 h-72 w-72 rounded-full opacity-35 blur-3xl transition-colors duration-500"
            style={{ backgroundColor: activeAccentHex }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 right-8 h-64 w-64 rounded-full bg-[#3b82f6]/25 blur-3xl"
          />

          <div className="relative z-10 grid grid-cols-1 items-center gap-8 px-6 py-8 sm:px-10 sm:py-10 lg:grid-cols-12">
            {/* Right Column in RTL: Brand Typography & Single Primary CTA Button */}
            <div className="space-y-6 lg:col-span-5">
              <div>
                <div
                  dir="ltr"
                  className="inline-flex items-baseline gap-1 text-3xl sm:text-4xl font-black tracking-tight"
                  style={{ fontFamily: "'Anta', sans-serif" }}
                >
                  <span className="text-white">DOT</span>
                  <span className="bg-gradient-to-r from-[#a855f7] via-[#8b5cf6] to-[#60a5fa] bg-clip-text text-transparent">
                    KALA
                  </span>
                </div>
                <span
                  dir="ltr"
                  className="mt-1 block text-[11px] font-bold tracking-[0.28em] text-slate-400"
                >
                  HOME &amp; DECOR · DOTVISIONX
                </span>
              </div>

              <h1 className="text-2xl sm:text-[32px] font-black leading-[1.45] text-white [text-wrap:balance]">
                انتخاب هوشمندانه، پیش‌نمایش واقعی در فضای شما
              </h1>

              <p className="text-sm leading-7 text-slate-300/90">
                دپارتمان <strong className="font-black text-white">دات‌کالا</strong> هم‌اکنون فعال است؛ منوی هر زیرشاخه در پایین صفحه باز می‌شود تا بخش‌ها و امکانات آن را پیش از ورود ببینید.
              </p>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={onEnterStore}
                  className="min-h-12 inline-flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-l from-[#7c3aed] via-[#6366f1] to-[#3b82f6] px-7 py-3 text-sm font-black text-white shadow-[0_12px_32px_-8px_rgba(124,58,237,0.85)] transition-all hover:brightness-110 active:scale-[0.99] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>ورود به دات‌کالا</span>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Left Column in RTL: Non-Interactive Layered Glass Showcase Powered by Admin DotKala Hero Images */}
            <div className="lg:col-span-7">
              <div className="relative mx-auto max-w-2xl">
                {/* Glowing neon podium ellipse under the showcase */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-4 left-1/2 h-14 w-[88%] -translate-x-1/2 rounded-full opacity-75 blur-xl transition-colors duration-500"
                  style={{
                    background: `radial-gradient(ellipse at center, ${activeAccentHex} 0%, rgba(56, 189, 248, 0.35) 55%, transparent 75%)`,
                  }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-2 left-1/2 h-6 w-[84%] -translate-x-1/2 rounded-full border border-white/25 opacity-60"
                  style={{
                    boxShadow: `0 0 28px 2px ${activeAccentHex}`,
                  }}
                />

                {/* Flanking Visual Glass Cards + Central Main Glass Frame (Non-Interactive Showcase) */}
                <div className="relative grid grid-cols-12 items-center gap-3 py-3">
                  {/* Side Glass Visual Frame 1 */}
                  <div className="relative col-span-3 hidden sm:block overflow-hidden rounded-2xl border border-white/15 bg-white/[0.04] p-1.5 backdrop-blur-xl shadow-lg">
                    <div className="aspect-[3/4] overflow-hidden rounded-xl">
                      <ResponsiveImage
                        src={leftImageSrc}
                        alt={leftSlide.label || leftSlide.title || 'پیش‌نمایش دات‌کالا'}
                        widths={[320, 480, 640]}
                        defaultWidth={480}
                        sizes="25vw"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </div>

                  {/* Center Main Neon-Glass Visual Frame */}
                  <div className="col-span-12 sm:col-span-6">
                    <div
                      className="relative overflow-hidden rounded-[24px] border border-white/25 bg-[#080d20]/75 p-2 backdrop-blur-2xl"
                      style={{
                        boxShadow: `0 22px 60px -18px ${activeAccentHex}, inset 0 1px 0 rgba(255,255,255,0.28)`,
                      }}
                    >
                      <div className="relative aspect-[16/11] overflow-hidden rounded-[18px]">
                        <AnimatePresence mode="wait">
                          <motion.img
                            key={currentSlide.id + currentImageSrc}
                            src={buildMediaWidthUrl(currentImageSrc, 800)}
                            srcSet={buildMediaSrcSet(currentImageSrc, [480, 800, 1200])}
                            sizes="(max-width: 640px) 100vw, 50vw"
                            loading="eager"
                            decoding="async"
                            fetchPriority="high"
                            alt={currentSlide.title || currentSlide.label || 'نمای دات‌کالا'}
                            initial={reducedMotion ? { opacity: 1 } : { opacity: 0.35, scale: 1.03 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={reducedMotion ? { opacity: 1 } : { opacity: 0.35 }}
                            transition={{ duration: reducedMotion ? 0 : 0.35 }}
                            className="h-full w-full object-cover"
                          />
                        </AnimatePresence>

                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-gradient-to-t from-[#040712]/90 via-[#040712]/20 to-transparent"
                        />

                        <div className="absolute inset-x-3 bottom-3 min-w-0">
                          <span className="block truncate text-xs sm:text-sm font-black text-white">
                            {currentSlide.title || currentSlide.label}
                          </span>
                          {currentSlide.description && (
                            <span className="mt-0.5 block truncate text-[11px] text-slate-300">
                              {currentSlide.description}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Side Glass Visual Frame 2 */}
                  <div className="relative col-span-3 hidden sm:block overflow-hidden rounded-2xl border border-white/15 bg-white/[0.04] p-1.5 backdrop-blur-xl shadow-lg">
                    <div className="aspect-[3/4] overflow-hidden rounded-xl">
                      <ResponsiveImage
                        src={rightImageSrc}
                        alt={rightSlide.label || rightSlide.title || 'پیش‌نمایش دات‌کالا'}
                        widths={[320, 480, 640]}
                        defaultWidth={480}
                        sizes="25vw"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  </div>
                </div>

                {/* Passive Slide Progress Indicators (Non-Buttons) */}
                {slides.length > 1 && (
                  <div className="mt-3 flex items-center justify-center gap-2" aria-hidden="true">
                    {slides.map((slide, idx) => {
                      const isActive = idx === safeIdx;
                      return (
                        <span
                          key={slide.id}
                          className={`h-2 rounded-full transition-all duration-300 ${
                            isActive
                              ? 'w-7 bg-gradient-to-l from-[#a855f7] to-[#60a5fa] shadow-[0_0_12px_rgba(168,85,247,0.85)]'
                              : 'w-2 bg-white/25'
                          }`}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Stacked Glass & Neon Expandable Department Portals */}
        <section aria-labelledby="departments-portal-heading" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <div>
              <h2 id="departments-portal-heading" className="text-sm font-black text-white">
                دپارتمان‌ها و منوی بازدید صفحات
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                روی هر ردیف کلیک کنید تا منوی اختصاصی و مسیرهای بازدید آن صفحه باز شود ({openCount} بخش باز)
              </p>
            </div>
          </div>

          {/* Row 1 (Primary Active Portal): DotKala — Home & Decor */}
          <article
            className="relative overflow-hidden rounded-3xl border backdrop-blur-2xl transition-all duration-300"
            style={{
              background:
                'linear-gradient(105deg, rgba(124, 58, 237, 0.28) 0%, rgba(49, 46, 129, 0.34) 45%, rgba(9, 14, 32, 0.90) 100%)',
              borderColor: dotkalaExpanded
                ? 'rgba(167, 139, 250, 0.55)'
                : 'rgba(255, 255, 255, 0.16)',
              boxShadow: dotkalaExpanded
                ? '0 24px 64px -22px rgba(124, 58, 237, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.22)'
                : '0 14px 36px -22px rgba(124, 58, 237, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.14)',
            }}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-14 top-0 h-52 w-80 rounded-full bg-[#8b5cf6]/30 blur-3xl"
            />

            {/* Header Bar of DotKala Row */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-7 sm:py-5">
              <button
                type="button"
                onClick={() => setDotkalaExpanded((v) => !v)}
                aria-expanded={dotkalaExpanded}
                className="flex min-w-0 flex-1 items-center gap-4 text-right cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a855f7]"
              >
                <div className="relative h-14 w-14 sm:h-16 sm:w-20 shrink-0 overflow-hidden rounded-2xl border border-white/25 shadow-[0_0_26px_-6px_rgba(139,92,246,0.75)]">
                  <ResponsiveImage
                    src={dotkalaThumbSrc}
                    alt="دات‌کالا"
                    widths={[160, 320]}
                    defaultWidth={160}
                    sizes="80px"
                    className="h-full w-full object-cover"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#040712]/65 via-transparent to-transparent"
                  />
                  <House
                    className="absolute bottom-1.5 right-1.5 h-4 w-4 text-white drop-shadow"
                    aria-hidden="true"
                  />
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h3 className="text-base sm:text-xl font-black text-white">
                      دات‌کالا · پاساژ دکوراسیون داخلی
                    </h3>
                    <span aria-hidden="true" className="text-white/25">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#34d399]">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full bg-[#34d399]"
                        style={{ boxShadow: '0 0 10px #34d399' }}
                      />
                      فعال · آماده بازدید
                    </span>
                  </div>
                  <p className="text-xs sm:text-[13px] font-medium text-slate-200/85">
                    مشاهده و مقایسه صدها طرح فرش، کف‌پوش و دیوارپوش با آزمایش زنده در فضای شما
                  </p>
                </div>
              </button>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={onEnterStore}
                  className="min-h-10 inline-flex items-center gap-2 rounded-xl bg-gradient-to-l from-[#7c3aed] to-[#4f46e5] px-4 py-2 text-xs font-black text-white shadow-[0_8px_24px_-6px_rgba(124,58,237,0.85)] transition-all hover:brightness-110 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>ورود</span>
                  <ArrowLeft size={14} aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setDotkalaExpanded((v) => !v)}
                  aria-expanded={dotkalaExpanded}
                  aria-label={dotkalaExpanded ? 'بستن منوی دات‌کالا' : 'باز کردن منوی دات‌کالا'}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[#a855f7]/50 bg-[#7c3aed]/25 text-white backdrop-blur-md shadow-[0_0_20px_-4px_rgba(139,92,246,0.7)] transition-colors hover:bg-[#7c3aed]/45 cursor-pointer"
                >
                  <ChevronDown
                    size={18}
                    aria-hidden="true"
                    className={`transition-transform duration-200 ${dotkalaExpanded ? 'rotate-180' : ''}`}
                  />
                </button>
              </div>
            </div>

            {/* Expandable Sub-Menu of DotKala using Admin Hero Slide Images */}
            <AnimatePresence initial={false}>
              {dotkalaExpanded && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: reducedMotion ? 0 : 0.28, ease: [0.16, 1, 0.3, 1] }}
                  className="relative z-10 overflow-hidden"
                >
                  <div className="border-t border-white/12 bg-[#050816]/55 px-5 pb-6 pt-5 sm:px-7 backdrop-blur-xl">
                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-center">
                      {/* 4 Visual Category Portals with Admin Header Images */}
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-8">
                        {DOTKALA_SUBCATEGORIES.map((cat, idx) => {
                          const slideForTile = slides[idx % slides.length] || currentSlide;
                          const tileImageSrc = resolveHeroSlideImage(slideForTile.imageUrl);
                          return (
                            <a
                              key={cat.slug}
                              href={cat.path}
                              onClick={(e) => handleLinkClick(cat.path, e)}
                              className="group relative overflow-hidden rounded-2xl border border-white/15 bg-white/[0.05] p-2 text-right backdrop-blur-lg transition-all duration-200 hover:-translate-y-0.5 hover:border-[#a855f7]/65 hover:bg-white/[0.1] hover:shadow-[0_14px_30px_-14px_rgba(168,85,247,0.7)]"
                            >
                              <div className="relative aspect-[4/3] overflow-hidden rounded-xl">
                                <ResponsiveImage
                                  src={tileImageSrc}
                                  alt={cat.title}
                                  widths={[320, 480, 640]}
                                  defaultWidth={320}
                                  sizes="(max-width: 640px) 50vw, 25vw"
                                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                                />
                                <div
                                  aria-hidden="true"
                                  className="absolute inset-0 bg-gradient-to-t from-[#040712]/70 via-transparent to-transparent"
                                />
                              </div>
                              <div className="px-1 pb-1 pt-2.5">
                                <span className="block text-xs font-black text-white">
                                  {cat.title}
                                </span>
                                <span className="mt-0.5 block truncate text-[11px] text-slate-300/80">
                                  {cat.subtitle}
                                </span>
                              </div>
                            </a>
                          );
                        })}
                      </div>

                      {/* Feature Showcase Panel (Non-Button Static Cards Keeping Their Exact Visual Shape) */}
                      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/12 bg-white/[0.04] p-4 lg:col-span-4">
                        <div className="space-y-1.5">
                          <span className="flex items-center gap-1.5 text-xs font-black text-[#c4b5fd]">
                            <Layers size={14} aria-hidden="true" />
                            امکانات فعال دات‌کالا
                          </span>
                          <p className="text-xs leading-6 text-slate-300">
                            پس از ورود به دات‌کالا می‌توانید طرح‌ها را در فضای واقعی و دکور آماده امتحان کنید.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                          <div className="min-h-10 inline-flex items-center justify-between gap-2 rounded-xl border border-[#8b5cf6]/40 bg-[#7c3aed]/20 px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap">
                            <span>آتلیه پرو روی عکس اتاق</span>
                            <Sparkles size={14} className="text-[#c4b5fd] shrink-0" aria-hidden="true" />
                          </div>
                          <div className="min-h-10 inline-flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-bold text-slate-200 whitespace-nowrap">
                            <span>برترین‌های دکوراسیون</span>
                            <Layers size={14} className="text-slate-300 shrink-0" aria-hidden="true" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </article>

          {/* Rows 2–5: Full-Width Neon-Glass Upcoming Department Bars */}
          <div className="space-y-3.5">
            {UPCOMING_DEPARTMENTS.map((dept) => renderDepartmentRow(dept))}
          </div>

          {/* Expandable Extra Departments Drawer */}
          <AnimatePresence initial={false}>
            {showMoreDepartments && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: reducedMotion ? 0 : 0.26, ease: [0.16, 1, 0.3, 1] }}
                className="overflow-hidden space-y-3.5"
              >
                {renderDepartmentRow(EXTRA_ART_DEPARTMENT)}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-3xl border border-white/12 bg-white/[0.03] p-4 backdrop-blur-xl">
                  <a
                    href="/about"
                    onClick={(e) => handleLinkClick('/about', e)}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-xs font-bold text-slate-200 transition-colors hover:border-[#8b5cf6]/50 hover:text-white"
                  >
                    <span>درباره پلتفرم DOTVISIONX</span>
                    <ArrowLeft size={14} aria-hidden="true" />
                  </a>
                  <a
                    href="/blog"
                    onClick={(e) => handleLinkClick('/blog', e)}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-xs font-bold text-slate-200 transition-colors hover:border-[#3b82f6]/50 hover:text-white"
                  >
                    <span>مجله و راهنمای انتخاب دکور</span>
                    <ArrowLeft size={14} aria-hidden="true" />
                  </a>
                  <a
                    href="/contact"
                    onClick={(e) => handleLinkClick('/contact', e)}
                    className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-xs font-bold text-slate-200 transition-colors hover:border-[#10b981]/50 hover:text-white"
                  >
                    <span>ارتباط و همکاری برندها</span>
                    <ArrowLeft size={14} aria-hidden="true" />
                  </a>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Bottom Centered Toggle Bar */}
          <div className="relative flex items-center justify-center pt-3">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-6 top-1/2 h-px -translate-y-1/2 bg-gradient-to-r from-transparent via-[#6366f1]/45 to-transparent"
            />
            <button
              type="button"
              onClick={() => setShowMoreDepartments((v) => !v)}
              aria-expanded={showMoreDepartments}
              className="relative z-10 inline-flex min-h-10 items-center gap-2 rounded-full border border-white/18 bg-[#080d20]/90 px-6 py-2 text-xs font-bold text-slate-200 backdrop-blur-xl shadow-[0_0_28px_-8px_rgba(99,102,241,0.55)] transition-all hover:border-[#8b5cf6]/60 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>
                {showMoreDepartments ? 'بستن بخش‌های بیشتر' : 'و دپارتمان‌های بیشتر...'}
              </span>
              {showMoreDepartments ? (
                <ChevronUp size={15} aria-hidden="true" />
              ) : (
                <ChevronDown size={15} aria-hidden="true" />
              )}
            </button>
          </div>
        </section>
      </div>

      {/* Frosted Dark Footer */}
      <footer className="relative z-10 border-t border-white/10 bg-[#050814]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-slate-400 sm:px-8">
          <span className="font-bold text-slate-200" dir="ltr">
            DOTVISIONX · Multi-Vertical Experience Platform
          </span>
          <nav className="flex flex-wrap items-center gap-5 font-bold">
            <a
              href="/dotkala"
              onClick={(e) => {
                e.preventDefault();
                onEnterStore();
              }}
              className="text-[#a855f7] hover:text-[#c084fc] transition-colors"
            >
              دات‌کالا (پاساژ دکوراسیون)
            </a>
            <a
              href="/about"
              onClick={(e) => handleLinkClick('/about', e)}
              className="hover:text-white transition-colors"
            >
              درباره ما
            </a>
            <a
              href="/blog"
              onClick={(e) => handleLinkClick('/blog', e)}
              className="hover:text-white transition-colors"
            >
              مجله و راهنمای خرید
            </a>
            <a
              href="/contact"
              onClick={(e) => handleLinkClick('/contact', e)}
              className="hover:text-white transition-colors"
            >
              تماس با ما
            </a>
            <a
              href="/terms"
              onClick={(e) => handleLinkClick('/terms', e)}
              className="hover:text-white transition-colors"
            >
              قوانین
            </a>
            <a
              href="/privacy"
              onClick={(e) => handleLinkClick('/privacy', e)}
              className="hover:text-white transition-colors"
            >
              حریم خصوصی
            </a>
            <a
              href="/return-policy"
              onClick={(e) => handleLinkClick('/return-policy', e)}
              className="hover:text-white transition-colors"
            >
              مرجوعی
            </a>
          </nav>
        </div>
      </footer>
    </main>
  );
}
