import React from 'react';
import { ArrowLeft, FileText, Lock, RotateCcw, ShieldCheck } from 'lucide-react';
import { Language } from '../types';
import { useCatalog } from '../contexts/AuthContext';
import { resolveSiteBrandLogo } from '../utils/siteCms';
import SEO from './SEO';
import TopHeaderTools from './TopHeaderTools';
import SiteFooter from './common/SiteFooter';
import { getScrollHeaderClass, useScrollHeaderVisible } from '../utils/useScrollHeaderVisible';

export type LegalPageKind = 'terms' | 'privacy' | 'return-policy';

interface LegalPagesProps {
  page: LegalPageKind;
  language: Language;
  onNavigate: (path: string) => void;
  onOpenCart?: () => void;
}

export default function LegalPages({ page, language, onNavigate, onOpenCart }: LegalPagesProps) {
  const isFa = language === 'fa';
  const isHeaderVisible = useScrollHeaderVisible();
  const { siteSettings } = useCatalog();
  const brandLogoSrc = resolveSiteBrandLogo(siteSettings);
  const brandName = isFa ? siteSettings.brandNameFa : siteSettings.brandNameEn;

  const handleLinkClick = (path: string, e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const contentMap: Record<
    LegalPageKind,
    {
      titleFa: string;
      titleEn: string;
      descFa: string;
      descEn: string;
      icon: typeof FileText;
      updatedFa: string;
      sections: Array<{ headingFa: string; headingEn: string; bodyFa: string; bodyEn: string }>;
    }
  > = {
    terms: {
      titleFa: 'قوانین و مقررات استفاده از dotVisionX',
      titleEn: 'Terms & Conditions of Use',
      descFa: 'شرایط ثبت سفارش، احراز هویت خریداران، ثبت آدرس روی نقشه و نحوه تسویه در پاساژ دکوراسیون dotVisionX.',
      descEn: 'Rules governing account verification, map-pinned shipping, payment verification, and marketplace purchases.',
      icon: FileText,
      updatedFa: 'آخرین بروزرسانی: آذر ۱۴۰۵',
      sections: [
        {
          headingFa: '۱. احراز هویت خریدار و ثبت سفارش',
          headingEn: '1. Buyer Authentication & Order Placement',
          bodyFa:
            'ثبت سفارش در پلتفرم dotVisionX صرفاً از طریق حساب کاربری احرازشده (شماره موبایل یا ایمیل تاییدشده) امکان‌پذیر است. برای جلوگیری از خطاهای ارسال، درج آدرس پستی کامل، کد پستی ۱۰ رقمی معتبر و مشخص کردن نقطه دقیق تحویل روی نقشه پیش از نهایی‌سازی سفارش الزامی است.',
          bodyEn:
            'Orders on dotVisionX require an authenticated user session. Every checkout must reference a complete postal address, a valid 10-digit postal code, and verified map coordinates.',
        },
        {
          headingFa: '۲. اعتبار قیمت‌گذاری و کالاهای استعلامی',
          headingEn: '2. Pricing Integrity & Quote Items',
          bodyFa:
            'مبلغ نهایی تمامی کالاها و تخفیف‌های کوپن به‌صورت لحظه‌ای در سمت سرور بررسی و محاسبه می‌شود. در صورت تغییر قیمت یا موجودی محصول هم‌زمان با ثبت سفارش، فاکتور متوقف شده و قیمت بروزشده به شما اطلاع داده می‌شود. کالاهای دسته‌بندی «استعلام قیمت» پیش از ثبت نیاز به استعلام مستقیم دارند.',
          bodyEn:
            'Prices, discounts, and coupon rules are re-validated atomically on the server during order submission. If catalog pricing changes mid-checkout, your cart refreshes automatically for confirmation.',
        },
        {
          headingFa: '۳. پرداخت کارت‌به‌کارت و تایید رسید',
          headingEn: '3. Card-to-Card Transfers & Receipt Verification',
          bodyFa:
            'در روش پرداخت کارت‌به‌کارت، ثبت شماره پیگیری یکتا و معتبر الزامی است. سفارش‌های کارت‌به‌کارت ابتدا با وضعیت «در انتظار تایید پرداخت» ثبت می‌شوند و پس از بررسی و تایید واحد مالی وارد چرخه آماده‌سازی و ارسال خواهند شد. ثبت یک شماره رسید تکراری برای چند سفارش مجاز نیست.',
          bodyEn:
            'Card-to-card orders require a unique payment reference number and enter Pending Payment Review until verified by finance.',
        },
        {
          headingFa: '۴. مسئولیت غرفه‌داران و اصالت کالا',
          headingEn: '4. Merchant Responsibility & Authenticity',
          bodyFa:
            'تمامی غرفه‌های فعال در دات‌کالا پس از بررسی هویت و مجوز فعالیت، محصولات خود را عرضه می‌کنند. مشخصات ابعاد، جنس بافت و تصاویر سه‌بعدی باید منطبق با کالای ارسالی باشد.',
          bodyEn:
            'All verified boutiques must ensure physical goods match catalog dimensions, material specifications, and 3D/AR previews.',
        },
      ],
    },
    privacy: {
      titleFa: 'حریم خصوصی و امنیت داده‌های کاربران',
      titleEn: 'Privacy Policy & Data Protection',
      descFa: 'نحوه نگهداری امن اطلاعات حساب، کد پستی، مختصات نقشه و تصاویر آپلودشده در استودیوی سه‌بعدی dotVisionX.',
      descEn: 'How dotVisionX safeguards your account credentials, location coordinates, order history, and room photos.',
      icon: Lock,
      updatedFa: 'آخرین بروزرسانی: آذر ۱۴۰۵',
      sections: [
        {
          headingFa: '۱. اطلاعات هویتی و نشست‌های امن',
          headingEn: '1. Identity & Session Security',
          bodyFa:
            'شماره موبایل، آدرس ایمیل و نشست‌های ورود کاربران با توکن‌های رمزنگاری‌شده HttpOnly و هش‌شده نگهداری می‌شوند. اطلاعات پرداخت کارت‌به‌کارت خریداران صرفاً برای تیم مالی و پشتیبانی قابل رویت است و در اختیار غرفه‌های دیگر قرار نمی‌گیرد.',
          bodyEn:
            'User sessions rely on HttpOnly secure tokens and hashed credentials. Sensitive payment references are restricted to finance administrators.',
        },
        {
          headingFa: '۲. مختصات نقشه و کد پستی ارسال',
          headingEn: '2. Map Coordinates & Shipping Addresses',
          bodyFa:
            'مختصات جغرافیایی انتخاب‌شده روی نقشه و کد پستی ۱۰ رقمی تنها برای هماهنگی دقیق تحویل سفارش با خریدار و ارسال مرسوله استفاده می‌شوند و به اشخاص ثالث تبلیغاتی فروخته یا واگذار نمی‌گردند.',
          bodyEn:
            'Saved coordinates and postal codes are stored strictly for accurate order fulfillment and shipping coordination.',
        },
        {
          headingFa: '۳. تصاویر فضای اتاق در آتلیه و واقعیت افزوده',
          headingEn: '3. Studio Room Photos & AR Previews',
          bodyFa:
            'تصاویر آپلودشده توسط کاربران در ابزارهای تست دکور و انتخاب نهایی برای رندرینگ و پیش‌نمایش سه‌بعدی پردازش می‌شوند و کاربران می‌توانند در هر زمان تصاویر گفت‌وگو یا درخواست‌های خود را مدیریت کنند.',
          bodyEn:
            'Uploaded room photographs are processed strictly for interactive 3D/AR rendering and design visualization.',
        },
      ],
    },
    'return-policy': {
      titleFa: 'رویه لغو سفارش، مرجوعی کالا و بازگشت وجه',
      titleEn: 'Cancellation & Return Policy',
      descFa: 'ضوابط ثبت درخواست لغو پیش از ارسال، شرایط مرجوعی کالا تا ۷ روز پس از تحویل و بازگشت کد تخفیف.',
      descEn: 'Guidelines for cancelling active orders, submitting return requests after delivery, and coupon restoration.',
      icon: RotateCcw,
      updatedFa: 'آخرین بروزرسانی: آذر ۱۴۰۵',
      sections: [
        {
          headingFa: '۱. لغو سفارش پیش از ارسال',
          headingEn: '1. Order Cancellation Before Dispatch',
          bodyFa:
            'تا زمانی که سفارش در وضعیت «در انتظار تایید پرداخت»، «ثبت‌شده» یا «در حال بررسی و آماده‌سازی» قرار دارد، خریدار می‌تواند از بخش «سفارش‌های من» درخواست لغو ثبت کند. با تایید لغو سفارش، محدودیت مصرف کوپن تخفیف استفاده‌شده در همان سفارش نیز به‌صورت خودکار آزاد می‌شود.',
          bodyEn:
            'Active orders prior to completion can be cancelled via the buyer orders panel. When cancelled, any single-use coupon applied to that order is automatically restored to your account.',
        },
        {
          headingFa: '۲. شرایط ثبت درخواست مرجوعی پس از تحویل',
          headingEn: '2. Post-Delivery Return Conditions',
          bodyFa:
            'در صورت وجود مغایرت در ابعاد، رنگ یا طرح نسبت به مشخصات ثبت‌شده در صفحه محصول یا آسیب فیزیکی هنگام ارسال، خریدار می‌تواند برای سفارش‌های «تکمیل و تحویل‌شده» درخواست مرجوعی را با ذکر دلیل در پنل کاربری ثبت نماید.',
          bodyEn:
            'Completed orders exhibiting dimensional discrepancies, visual mismatch, or transit damage qualify for return review in your buyer dashboard.',
        },
        {
          headingFa: '۳. بررسی کارشناسی و زمان‌بندی بازگشت وجه',
          headingEn: '3. Inspection & Refund Timeline',
          bodyFa:
            'درخواست‌های لغو و مرجوعی ظرف ۲۴ تا ۴۸ ساعت کاری توسط تیم پشتیبانی بررسی و نتیجه همراه با یادداشت کارشناس در پنل «سفارش‌های من» و از طریق پیامک یا ایمیل اطلاع‌رسانی می‌شود.',
          bodyEn:
            'Cancellation and return requests are reviewed within 24-48 business hours, with status notifications sent via SMS and email.',
        },
      ],
    },
  };

  const active = contentMap[page];
  const PageIcon = active.icon;

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="min-h-screen bg-[#f7f6f2] text-[#25332d] flex flex-col">
      <SEO
        title={`${isFa ? active.titleFa : active.titleEn} | dotVisionX`}
        description={isFa ? active.descFa : active.descEn}
        language={language}
        url={typeof window !== 'undefined' ? window.location.href : undefined}
        breadcrumbs={[
          { name: isFa ? 'صفحه اصلی' : 'Home', url: '/' },
          { name: isFa ? active.titleFa : active.titleEn, url: `/${page}` },
        ]}
      />

      <header className={`sticky top-0 z-20 border-b border-[#e6e9e2] bg-[#f7f6f2]/95 backdrop-blur-md ${getScrollHeaderClass(isHeaderVisible)}`}>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <a
            href="/"
            onClick={(e) => handleLinkClick('/', e)}
            className="flex shrink-0 items-center gap-2.5 text-sm font-black"
          >
            <img
              src={brandLogoSrc}
              alt={brandName}
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-full object-cover border border-[#dce4db] shrink-0"
            />
            <span>{brandName}</span>
          </a>

          <nav className="hidden lg:flex items-center gap-6 text-xs font-bold text-[#617068]">
            <a href="/dotkala" onClick={(e) => handleLinkClick('/dotkala', e)} className="hover:text-[#25332d]">
              {isFa ? 'دات‌کالا' : 'Dotkala'}
            </a>
            <a href="/terms" onClick={(e) => handleLinkClick('/terms', e)} className={page === 'terms' ? 'text-[#304b3d] font-black' : 'hover:text-[#25332d]'}>
              {isFa ? 'قوانین' : 'Terms'}
            </a>
            <a href="/privacy" onClick={(e) => handleLinkClick('/privacy', e)} className={page === 'privacy' ? 'text-[#304b3d] font-black' : 'hover:text-[#25332d]'}>
              {isFa ? 'حریم خصوصی' : 'Privacy'}
            </a>
            <a href="/return-policy" onClick={(e) => handleLinkClick('/return-policy', e)} className={page === 'return-policy' ? 'text-[#304b3d] font-black' : 'hover:text-[#25332d]'}>
              {isFa ? 'رویه مرجوعی' : 'Returns'}
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <TopHeaderTools language={language} onOpenCart={onOpenCart} />
            <a
              href="/dotkala"
              onClick={(e) => handleLinkClick('/dotkala', e)}
              className="hidden sm:inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#304b3d] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#243b2f]"
            >
              <span>{isFa ? 'ورود به فروشگاه' : 'Explore Mall'}</span>
              <ArrowLeft size={15} />
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-10 sm:px-8 sm:py-14 space-y-7">
        {/* Quick Policy Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'terms', fa: 'قوانین و مقررات', en: 'Terms of Use' },
              { id: 'privacy', fa: 'حریم خصوصی', en: 'Privacy Policy' },
              { id: 'return-policy', fa: 'رویه مرجوعی و لغو سفارش', en: 'Return & Cancellation Policy' },
            ] as const
          ).map((tab) => (
            <a
              key={tab.id}
              href={`/${tab.id}`}
              onClick={(e) => handleLinkClick(`/${tab.id}`, e)}
              className={`min-h-9 inline-flex items-center rounded-xl border px-3.5 py-1.5 text-xs font-bold transition ${
                page === tab.id
                  ? 'border-[#304b3d] bg-[#304b3d] text-white'
                  : 'border-[#dce4db] bg-white text-[#4c5e56] hover:border-[#304b3d]'
              }`}
            >
              {isFa ? tab.fa : tab.en}
            </a>
          ))}
        </div>

        <section className="rounded-[26px] border border-[#dce4db] bg-white p-6 sm:p-9 space-y-6 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#eceee9] pb-5">
            <div className="flex items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#edf2ea] text-[#304b3d]">
                <PageIcon size={22} />
              </div>
              <div className="space-y-1">
                <h1 className="text-xl sm:text-2xl font-black text-[#1f2d27]">
                  {isFa ? active.titleFa : active.titleEn}
                </h1>
                <p className="text-xs sm:text-sm text-[#5d6e65] leading-6">
                  {isFa ? active.descFa : active.descEn}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#f4f7f3] border border-[#dce4db] px-3 py-1 text-[11px] font-bold text-[#304b3d]">
              <ShieldCheck size={14} />
              <span>{isFa ? active.updatedFa : 'Updated Dec 2026'}</span>
            </span>
          </div>

          <div className="space-y-6">
            {active.sections.map((sec) => (
              <div key={sec.headingFa} className="space-y-2 rounded-2xl border border-[#edf1eb] bg-[#fafbf9] p-4 sm:p-5">
                <h2 className="text-sm sm:text-base font-black text-[#25332d]">
                  {isFa ? sec.headingFa : sec.headingEn}
                </h2>
                <p className="text-xs sm:text-[13px] leading-7 text-[#4c5e56]">
                  {isFa ? sec.bodyFa : sec.bodyEn}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <SiteFooter language={language} onNavigate={onNavigate} />
    </div>
  );
}
