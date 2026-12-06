import React, { useMemo } from 'react';
import {
  ArrowLeft,
  ArrowUpLeft,
  BookOpen,
  Compass,
  Eye,
  Layers,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  Store,
} from 'lucide-react';
import { Language } from '../types';
import { useCatalog } from '../contexts/AuthContext';
import { isProductPubliclyVisible } from '../utils/productVisibility';
import dotVisionXLogo from '../assets/images/dotvisionx_logo_1795531797318.jpg';
import SEO from './SEO';
import TopHeaderTools from './TopHeaderTools';
import SiteFooter from './common/SiteFooter';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';

interface AboutPageProps {
  language: Language;
  onNavigate: (path: string) => void;
  onOpenCart?: () => void;
}

export default function AboutPage({ language, onNavigate, onOpenCart }: AboutPageProps) {
  const isFa = language === 'fa';
  const isHeaderVisible = useScrollHeaderVisible();
  const { allUserProfiles, allProducts, activeCategories } = useCatalog();

  const stats = useMemo(() => {
    const activeSellers = allUserProfiles.filter(
      (p) => p.role === 'seller' && !p.isSuspended
    );
    const suspendedIds = new Set<string>(
      allUserProfiles.filter((p) => p.role === 'seller' && p.isSuspended).map((p) => String(p.uid))
    );
    const visibleProducts = allProducts.filter((p) =>
      isProductPubliclyVisible(p, suspendedIds)
    );
    return {
      storesCount: activeSellers.length,
      productsCount: visibleProducts.length,
      categoriesCount: activeCategories.length,
    };
  }, [allUserProfiles, allProducts, activeCategories]);

  const handleLinkClick = (path: string, e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="min-h-screen flex flex-col bg-[#f7f6f2] text-[#25332d]">
      <SEO
        title={isFa ? 'درباره ما | پلتفرم شبیه‌ساز سه‌بعدی و واقعیت افزوده dotVisionX' : 'About Us | dotVisionX 3D & AR Visualizer'}
        description={
          isFa
            ? 'آشنایی با پلتفرم هوشمند dotVisionX؛ پیشگام شبیه‌سازی سه‌بعدی و واقعیت افزوده (AR) فرش، تابلوفرش، کف‌پوش و دیوارپوش برای خریداران و فروشگاه‌های همکار.'
            : 'Discover dotVisionX — interactive 3D and Mobile Augmented Reality simulation platform for rugs, floor coverings, and wall panels.'
        }
        keywords={
          isFa
            ? ['درباره dotVisionX', 'شبیه‌ساز دکوراسیون داخلی', 'واقعیت افزوده فرش', 'همکاری با غرفه‌ها']
            : ['About dotVisionX', '3D decor platform', 'AR rug visualizer', 'partner boutiques']
        }
        language={language}
        url={typeof window !== 'undefined' ? window.location.href : undefined}
        breadcrumbs={[
          { name: isFa ? 'صفحه اصلی' : 'Home', url: '/' },
          { name: isFa ? 'درباره ما' : 'About Us', url: '/about' },
        ]}
      />

      {/* Sticky Editorial Header */}
      <header className={`sticky top-0 z-20 border-b border-[#e6e9e2] bg-[#f7f6f2]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <a
            href="/"
            onClick={(e) => handleLinkClick('/', e)}
            className="flex shrink-0 items-center gap-2.5 text-sm font-black"
          >
            <img
              src={dotVisionXLogo}
              alt="لوگوی dotVisionX"
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-full object-cover border border-[#dce4db] shrink-0"
            />
            <span>
              dotVisionX
            </span>
          </a>

          <nav className="hidden lg:flex items-center gap-6 text-xs font-bold text-[#617068]">
            <a href="/dotkala" onClick={(e) => handleLinkClick('/dotkala', e)} className="hover:text-[#25332d]">
              {isFa ? 'دات‌کالا' : 'Dotkala'}
            </a>
            <a href="/contact" onClick={(e) => handleLinkClick('/contact', e)} className="hover:text-[#25332d]">
              {isFa ? 'تماس' : 'Contact'}
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <TopHeaderTools language={language} onOpenCart={onOpenCart} />
            <a
              href="/dotkala"
              onClick={(e) => handleLinkClick('/dotkala', e)}
              className="hidden sm:inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#304b3d] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#243b2f]"
            >
              <span>{isFa ? 'دات‌کالا' : 'Dotkala'}</span>
              <ArrowLeft size={15} />
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full flex-1 max-w-6xl px-5 pt-10 pb-12 sm:px-8 sm:pt-14 space-y-12">
        {/* Hero Overview */}
        <section className="rounded-[28px] border border-[#dce4db] bg-white p-7 sm:p-11">
          <div className="max-w-3xl space-y-5">
            <p className="text-xs font-bold tracking-wide text-[#8a6f42] flex items-center gap-2">
              <Sparkles size={15} />
              <span>{isFa ? 'داستان شکل‌گیری پلتفرم dotVisionX' : 'The Story of dotVisionX'}</span>
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-black leading-[1.4] text-[#1f2d27]">
              {isFa
                ? 'تصمیم‌گیری مطمئن در دکوراسیون داخلی، پیش از خرید نهایی.'
                : 'Confident interior design decisions before you commit to purchase.'}
            </h1>
            <p className="text-sm sm:text-base leading-8 text-[#596960]">
              {isFa
                ? 'مجموعه تخصصی dotVisionX با هدف از میان برداشتن فاصله میان تصاویر کاتالوگی و واقعیت فضای زندگی شما شکل گرفته است. ما با ترکیب موتور شبیه‌ساز سه‌بعدی تحت وب و واقعیت افزوده (AR) بدون نیاز به نصب اپلیکیشن، امکان تست دقیق فرش، تابلوفرش، کف‌پوش و دیوارپوش را با ابعاد واقعی در منزل یا محل کار فراهم کرده‌ایم.'
                : 'dotVisionX bridges the gap between static catalog images and your real living space using browser-based 3D simulation and instant mobile AR with physical centimeter accuracy.'}
            </p>
          </div>

          {/* Unboxed Metrics Row */}
          <dl className="mt-10 grid grid-cols-1 gap-6 border-t border-[#eceee9] pt-8 sm:grid-cols-3 tabular-nums">
            <div>
              <dt className="text-xs font-bold text-[#6e7e75]">
                {isFa ? 'فروشگاه‌ها و غرفه‌های فعال همکار' : 'Active Partner Boutiques'}
              </dt>
              <dd className="mt-2 text-3xl font-black text-[#25332d]">
                {stats.storesCount.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-[#6e7e75]">
                {isFa ? 'محصولات آماده پرو در آرشیو' : 'Publicly Visualizable Products'}
              </dt>
              <dd className="mt-2 text-3xl font-black text-[#25332d]">
                {stats.productsCount.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-bold text-[#6e7e75]">
                {isFa ? 'دسته‌بندی‌های تخصصی و موتورهای AR' : 'Specialized AR Categories'}
              </dt>
              <dd className="mt-2 text-3xl font-black text-[#25332d]">
                {stats.categoriesCount.toLocaleString(isFa ? 'fa-IR' : 'en-US')}
              </dd>
            </div>
          </dl>
        </section>

        {/* Core Capabilities */}
        <section className="space-y-5">
          <div>
            <p className="text-xs font-bold text-[#8a6f42]">
              {isFa ? 'توانمندی‌های فنی پلتفرم' : 'Platform Capabilities'}
            </p>
            <h2 className="mt-2 text-2xl font-black text-[#1f2d27]">
              {isFa ? 'چرا طراحان و خریداران dotVisionX را انتخاب می‌کنند؟' : 'Why Designers & Buyers Choose dotVisionX'}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <article className="rounded-[22px] border border-[#dce4db] bg-white p-6 space-y-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#edf3ed] text-[#304b3d]">
                <Layers size={21} />
              </div>
              <h3 className="text-base font-black text-[#25332d]">
                {isFa ? 'دقت فیزیکی و مقیاس سانتی‌متری' : 'Centimeter Physical Precision'}
              </h3>
              <p className="text-xs leading-7 text-[#5d6e65]">
                {isFa
                  ? 'تنظیم ابعاد واقعی محصول به سانتی‌متر، ضخامت بندکشی، چیدمان پترن‌های پارکت و کاغذدیواری و بررسی جلوه بافت در نورپردازی روز، غروب و شب.'
                  : 'True centimeter scaling, custom grout widths, repeatable surface patterns, and real-time day, sunset, and night lighting simulation.'}
              </p>
            </article>

            <article className="rounded-[22px] border border-[#dce4db] bg-white p-6 space-y-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#edf3ed] text-[#304b3d]">
                <Eye size={21} />
              </div>
              <h3 className="text-base font-black text-[#25332d]">
                {isFa ? 'واقعیت افزوده مستقیم در مرورگر (AR)' : 'Instant Browser Augmented Reality'}
              </h3>
              <p className="text-xs leading-7 text-[#5d6e65]">
                {isFa
                  ? 'بدون نصب هیچ نرم‌افزار جانبی، دوربین گوشی را روشن کنید و فرش یا پوشش مورد نظر را مستقیماً روی کف و دیوار منزل خود قرار دهید.'
                  : 'Launch your phone camera straight from the browser to project rugs, wall panels, and tiles onto your real room.'}
              </p>
            </article>

            <article className="rounded-[22px] border border-[#dce4db] bg-white p-6 space-y-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#edf3ed] text-[#304b3d]">
                <ShieldCheck size={21} />
              </div>
              <h3 className="text-base font-black text-[#25332d]">
                {isFa ? 'پاساژ یکپارچه و غرفه‌های تاییدشده' : 'Verified Boutique Marketplace'}
              </h3>
              <p className="text-xs leading-7 text-[#5d6e65]">
                {isFa
                  ? 'هر فروشنده همکار دارای غرفه اختصاصی، کالکشن‌های موضوعی، آدرس سئومحور و کنترل کیفیت تصویر پیش از انتشار عمومی است.'
                  : 'Partner boutiques receive branded storefronts, curated collections, SEO-ready URLs, and moderated catalog quality.'}
              </p>
            </article>
          </div>
        </section>

        {/* Partner Boutiques & Ecosystem */}
        <section className="rounded-[24px] border border-[#dce4db] bg-[#edf2ea] p-7 sm:p-9 grid grid-cols-1 gap-8 lg:grid-cols-12 items-center">
          <div className="lg:col-span-8 space-y-3">
            <h2 className="text-xl sm:text-2xl font-black text-[#1f2d27]">
              {isFa
                ? 'آماده راه‌اندازی غرفه هوشمند برند خود هستید؟'
                : 'Ready to launch your brand storefront on dotVisionX?'}
            </h2>
            <p className="text-xs sm:text-sm leading-7 text-[#52635a]">
              {isFa
                ? 'تولیدکنندگان و گالری‌های فرش، تابلوفرش، کاغذدیواری، سنگ و پارکت می‌توانند کاتالوگ محصولات خود را با ابزارهای مقایسه آتلیه‌ای، چیدمان دکور آماده و گزارش بازدید لحظه‌ای در اختیار خریداران سراسر کشور قرار دهند.'
                : 'Manufacturers and showrooms can showcase catalogs with interactive atelier comparisons, premade room previews, and live analytics.'}
            </p>
          </div>

          <div className="lg:col-span-4 flex flex-wrap lg:justify-end gap-3">
            <a
              href="/contact"
              onClick={(e) => handleLinkClick('/contact', e)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#304b3d] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#243b2f]"
            >
              <Phone size={15} />
              <span>{isFa ? 'ارتباط با تیم همکاری' : 'Contact Partnership'}</span>
            </a>
            <a
              href="/dotkala/studio"
              onClick={(e) => handleLinkClick('/dotkala/studio', e)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#c7d3c6] bg-white px-5 py-2.5 text-xs font-bold text-[#25332d] transition hover:border-[#304b3d]"
            >
              <Compass size={15} />
              <span>{isFa ? 'ورود به استودیو' : 'Open Studio'}</span>
            </a>
          </div>
        </section>

        {/* Quick Links Row */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <a
            href="/dotkala"
            onClick={(e) => handleLinkClick('/dotkala', e)}
            className="flex items-center justify-between rounded-2xl border border-[#dce4db] bg-white p-5 transition hover:border-[#304b3d]"
          >
            <div className="flex items-center gap-3">
              <Store size={19} className="text-[#304b3d]" />
              <div>
                <p className="text-sm font-black">{isFa ? 'پاساژ دکوراسیون' : 'Decor Mall'}</p>
                <p className="text-[11px] text-[#6e7e75] mt-0.5">{isFa ? 'گشت‌وگذار در دسته‌ها و برندها' : 'Browse categories & stores'}</p>
              </div>
            </div>
            <ArrowUpLeft size={16} className="text-[#6e7e75]" />
          </a>

          <a
            href="/blog"
            onClick={(e) => handleLinkClick('/blog', e)}
            className="flex items-center justify-between rounded-2xl border border-[#dce4db] bg-white p-5 transition hover:border-[#304b3d]"
          >
            <div className="flex items-center gap-3">
              <BookOpen size={19} className="text-[#304b3d]" />
              <div>
                <p className="text-sm font-black">{isFa ? 'مجله راهنمای چیدمان' : 'dotVisionX Magazine'}</p>
                <p className="text-[11px] text-[#6e7e75] mt-0.5">{isFa ? 'مقالات تخصصی خرید و دکوراسیون' : 'Buyer guides & interior tips'}</p>
              </div>
            </div>
            <ArrowUpLeft size={16} className="text-[#6e7e75]" />
          </a>

          <a
            href="/contact"
            onClick={(e) => handleLinkClick('/contact', e)}
            className="flex items-center justify-between rounded-2xl border border-[#dce4db] bg-white p-5 transition hover:border-[#304b3d]"
          >
            <div className="flex items-center gap-3">
              <Mail size={19} className="text-[#304b3d]" />
              <div>
                <p className="text-sm font-black">{isFa ? 'تماس و پشتیبانی' : 'Contact & Support'}</p>
                <p className="text-[11px] text-[#6e7e75] mt-0.5">{isFa ? 'ثبت پیام مستقیم و آدرس دفتر' : 'Direct inquiry & office info'}</p>
              </div>
            </div>
            <ArrowUpLeft size={16} className="text-[#6e7e75]" />
          </a>
        </section>
      </main>
      <SiteFooter language={language} onNavigate={onNavigate} />
    </div>
  );
}
