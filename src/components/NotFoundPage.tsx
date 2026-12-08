import React from 'react';
import { ArrowLeft, BookOpen, Compass, Home, Store } from 'lucide-react';
import { Language } from '../types';
import { useCatalog } from '../contexts/AuthContext';
import { resolveSiteBrandLogo } from '../utils/siteCms';
import SEO from './SEO';

export type NotFoundReason = 'page' | 'product' | 'store' | 'category' | 'article';

interface NotFoundPageProps {
  language: Language;
  reason?: NotFoundReason;
  onNavigate: (path: string) => void;
}

export default function NotFoundPage({
  language,
  reason = 'page',
  onNavigate,
}: NotFoundPageProps) {
  const isFa = language === 'fa';
  const { siteSettings } = useCatalog();
  const brandLogoSrc = resolveSiteBrandLogo(siteSettings);
  const brandName = isFa ? siteSettings.brandNameFa : siteSettings.brandNameEn;

  const copyMap: Record<NotFoundReason, { titleFa: string; descFa: string; titleEn: string; descEn: string }> = {
    page: {
      titleFa: '۴۰۴ — صفحه یا مسیر مورد نظر یافت نشد',
      descFa: 'آدرس واردشده در وب‌سایت dotVisionX وجود ندارد یا جابجا شده است. می‌توانید از مسیرهای زیر به صفحه اصلی یا پاساژ دکوراسیون برگردید.',
      titleEn: '404 — Page Not Found',
      descEn: 'The requested URL does not exist on dotVisionX or may have moved.',
    },
    product: {
      titleFa: '۴۰۴ — محصول مورد نظر یافت نشد',
      descFa: 'این محصول ممکن است حذف شده، هنوز تایید نهایی نشده یا غرفه عرضه‌کننده آن در حال حاضر غیرفعال باشد.',
      titleEn: '404 — Product Not Available',
      descEn: 'This product was removed, is awaiting approval, or its storefront is currently unavailable.',
    },
    store: {
      titleFa: '۴۰۴ — غرفه یا فروشگاه یافت نشد',
      descFa: 'غرفه مورد نظر نامعتبر است یا فعالیت آن موقتاً معلق شده است.',
      titleEn: '404 — Storefront Not Found',
      descEn: 'This partner storefront could not be found or is currently suspended.',
    },
    category: {
      titleFa: '۴۰۴ — دسته‌بندی مورد نظر یافت نشد',
      descFa: 'شناسه دسته‌بندی واردشده معتبر نیست یا غیرفعال شده است.',
      titleEn: '404 — Category Not Found',
      descEn: 'The requested category does not exist or is inactive.',
    },
    article: {
      titleFa: '۴۰۴ — مقاله مورد نظر یافت نشد',
      descFa: 'این مقاله در مجله تخصصی dotVisionX یافت نشد یا حذف شده است.',
      titleEn: '404 — Article Not Found',
      descEn: 'The requested magazine article could not be found.',
    },
  };

  const copy = copyMap[reason] || copyMap.page;

  const handleLinkClick = (path: string, e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div dir={isFa ? 'rtl' : 'ltr'} className="min-h-screen bg-[#f7f6f2] text-[#25332d] flex flex-col pb-28">
      <SEO
        title={`${isFa ? copy.titleFa : copy.titleEn} | dotVisionX`}
        description={isFa ? copy.descFa : copy.descEn}
        noIndex={true}
        language={language}
      />

      <header className="border-b border-[#e6e9e2] bg-[#f7f6f2]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4 sm:px-8">
          <a
            href="/"
            onClick={(e) => handleLinkClick('/', e)}
            className="flex items-center gap-2.5 text-sm font-black"
          >
            <img
              src={brandLogoSrc}
              alt={`لوگوی ${brandName}`}
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-full object-cover border border-[#dce4db]"
            />
            <span>{brandName}</span>
          </a>

          <a
            href="/dotkala"
            onClick={(e) => handleLinkClick('/dotkala', e)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#304b3d] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#243b2f]"
          >
            <span>{isFa ? 'ورود به دات‌کالا' : 'Dotkala Mall'}</span>
            <ArrowLeft size={15} />
          </a>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-5 py-14">
        <div className="w-full max-w-xl rounded-[28px] border border-[#dce4db] bg-white p-8 sm:p-11 text-center space-y-6">
          <p className="text-5xl sm:text-6xl font-black tracking-tight text-[#304b3d] tabular-nums" dir="ltr">
            404
          </p>
          <div className="space-y-2.5">
            <h1 className="text-xl sm:text-2xl font-black text-[#1f2d27]">
              {isFa ? copy.titleFa : copy.titleEn}
            </h1>
            <p className="text-xs sm:text-sm leading-7 text-[#5d6e65]">
              {isFa ? copy.descFa : copy.descEn}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <a
              href="/dotkala"
              onClick={(e) => handleLinkClick('/dotkala', e)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#304b3d] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#243b2f]"
            >
              <Store size={15} />
              <span>{isFa ? 'دات‌کالا · پاساژ دکوراسیون' : 'Dotkala Mall'}</span>
            </a>

            <a
              href="/"
              onClick={(e) => handleLinkClick('/', e)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#dce4db] bg-[#f7f6f2] px-5 py-2.5 text-xs font-bold text-[#25332d] transition hover:border-[#304b3d]"
            >
              <Home size={15} />
              <span>{isFa ? 'صفحه اصلی' : 'Home'}</span>
            </a>

            <a
              href="/blog"
              onClick={(e) => handleLinkClick('/blog', e)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#dce4db] bg-white px-5 py-2.5 text-xs font-bold text-[#25332d] transition hover:border-[#304b3d]"
            >
              <BookOpen size={15} />
              <span>{isFa ? 'مجله dotVisionX' : 'Blog'}</span>
            </a>

            <a
              href="/dotkala/studio"
              onClick={(e) => handleLinkClick('/dotkala/studio', e)}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#dce4db] bg-white px-5 py-2.5 text-xs font-bold text-[#25332d] transition hover:border-[#304b3d]"
            >
              <Compass size={15} />
              <span>{isFa ? 'استودیو ۳بعدی' : '3D Studio'}</span>
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
