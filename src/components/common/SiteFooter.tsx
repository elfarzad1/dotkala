import React from 'react';
import { Building2, ShieldCheck } from 'lucide-react';
import { Language } from '../../types';

interface SiteFooterProps {
  language: Language;
  onNavigate: (path: string) => void;
  variant?: 'light' | 'dark';
  className?: string;
}

export default function SiteFooter({
  language,
  onNavigate,
  variant = 'light',
  className = '',
}: SiteFooterProps) {
  const isFa = language === 'fa';
  const isDark = variant === 'dark';

  const handleLinkClick = (path: string, e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  const links = [
    { path: '/about', fa: 'درباره ما', en: 'About Us' },
    { path: '/contact', fa: 'تماس با ما', en: 'Contact Us' },
    { path: '/blog', fa: 'مجله و مقالات', en: 'Magazine & Guides' },
    { path: '/terms', fa: 'قوانین و مقررات', en: 'Terms of Use' },
    { path: '/privacy', fa: 'حریم خصوصی', en: 'Privacy Policy' },
    { path: '/return-policy', fa: 'رویه مرجوعی و لغو', en: 'Return Policy' },
  ];

  return (
    <footer
      dir={isFa ? 'rtl' : 'ltr'}
      className={`border-t px-5 py-7 pb-24 text-xs leading-7 ${
        isDark
          ? 'border-white/10 bg-[#050814]/85 text-slate-300 backdrop-blur-xl'
          : 'border-[#e6e9e2] bg-[#f7f6f2] text-[#5e6e65]'
      } ${className}`}
    >
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 sm:px-8 lg:flex-row lg:px-12">
        <div className="flex flex-col items-center gap-1 text-center lg:items-start lg:text-start">
          <p className="flex items-center gap-1.5 font-bold">
            <Building2 size={15} aria-hidden="true" className={isDark ? 'text-[#91ad98]' : 'text-[#304b3d]'} />
            <span>
              {isFa
                ? 'dotVisionX بستری هوشمند برای شبیه‌سازی سه‌بعدی و خرید مستقیم از برندهای معتبر دکوراسیون است.'
                : 'dotVisionX connects verified interior decor boutiques with interactive 3D & AR visualization.'}
            </span>
          </p>
          <p className={`flex items-center gap-1.5 text-[11px] ${isDark ? 'text-slate-400' : 'text-[#78877e]'}`}>
            <ShieldCheck size={13} aria-hidden="true" className={isDark ? 'text-emerald-400' : 'text-emerald-700'} />
            <span>
              {isFa
                ? 'ثبت سفارش اختصاصی با تایید هویت، ثبت آدرس روی نقشه و پیگیری مرحله‌به‌مرحله'
                : 'Verified account checkout, map-pinned delivery, and transparent order tracking'}
            </span>
          </p>
        </div>

        <nav
          aria-label={isFa ? 'پیوندهای اطلاعاتی و قوانین' : 'Information and policy links'}
          className={`flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-bold ${
            isDark ? 'text-slate-200' : 'text-[#304b3d]'
          }`}
        >
          {links.map((item) => (
            <a
              key={item.path}
              href={item.path}
              onClick={(e) => handleLinkClick(item.path, e)}
              className="hover:underline transition-colors"
            >
              {isFa ? item.fa : item.en}
            </a>
          ))}
        </nav>
      </div>
    </footer>
  );
}
