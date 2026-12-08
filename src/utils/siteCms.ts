import dotVisionXLogo from '../assets/images/dotvisionx_logo_1795531797318.jpg';
import { SiteCmsSettings } from '../types/database';

export const DEFAULT_SITE_CMS_SETTINGS: SiteCmsSettings = {
  brandNameFa: 'dotVisionX',
  brandNameEn: 'dotVisionX',
  brandSloganFa: 'پاساژ هوشمند دکوراسیون با پیش‌نمایش سه‌بعدی و زنده',
  brandSloganEn: 'Interactive 3D & Live View Decor Marketplace',
  logoUrl: '',
  aboutHeroEyebrowFa: 'داستان شکل‌گیری پلتفرم dotVisionX',
  aboutHeroEyebrowEn: 'The Story of dotVisionX',
  aboutHeroTitleFa: 'تصمیم‌گیری مطمئن در دکوراسیون داخلی، پیش از خرید نهایی.',
  aboutHeroTitleEn: 'Confident interior design decisions before you commit to purchase.',
  aboutHeroDescriptionFa:
    'مجموعه تخصصی dotVisionX با هدف از میان برداشتن فاصله میان تصاویر کاتالوگی و واقعیت فضای زندگی شما شکل گرفته است. ما با ترکیب موتور شبیه‌ساز سه‌بعدی تحت وب و نمایش زنده در محیط واقعی بدون نیاز به نصب اپلیکیشن، امکان تست دقیق فرش، تابلوفرش، کف‌پوش و دیوارپوش را با ابعاد واقعی در منزل یا محل کار فراهم کرده‌ایم.',
  aboutHeroDescriptionEn:
    'dotVisionX bridges the gap between static catalog images and your real living space using browser-based 3D simulation and instant mobile live preview with true physical dimensions.',
  aboutPartnerTitleFa: 'آماده راه‌اندازی غرفه هوشمند برند خود هستید؟',
  aboutPartnerTitleEn: 'Ready to launch your brand storefront on dotVisionX?',
  aboutPartnerDescriptionFa:
    'تولیدکنندگان و گالری‌های فرش، تابلوفرش، کاغذدیواری، سنگ و پارکت می‌توانند کاتالوگ محصولات خود را با ابزارهای مقایسه آتلیه‌ای، چیدمان دکور آماده و گزارش بازدید لحظه‌ای در اختیار خریداران سراسر کشور قرار دهند.',
  aboutPartnerDescriptionEn:
    'Manufacturers and showrooms can showcase catalogs with interactive atelier comparisons, premade room previews, and live analytics.',
  contactHeroEyebrowFa: 'ارتباط مستقیم و پشتیبانی فنی',
  contactHeroEyebrowEn: 'Direct Support & Inquiries',
  contactHeroTitleFa: 'با تیم dotVisionX در تماس باشید',
  contactHeroTitleEn: 'Get in Touch with dotVisionX',
  contactHeroDescriptionFa:
    'برای راهنمایی خرید، درخواست همکاری غرفه‌داران یا پیگیری سفارش‌ها می‌توانید از راه‌های زیر یا فرم آنلاین با ما ارتباط بگیرید.',
  contactHeroDescriptionEn:
    'Reach out for product guidance, seller onboarding, or technical assistance.',
  contactAddressFa: 'پارک علم و فناوری البرز، ساختمان شهدای دانشگاهی، طبقه ۴، مجموعه dotVisionX',
  contactAddressEn: 'Alborz Science & Technology Park, Shohada Bldg, 4th Floor, dotVisionX',
  contactPhones: '09120630266 · 09124991451',
  contactEmail: 'neginpardisvira@gmail.com',
  contactHoursFa: 'شنبه تا چهارشنبه ۹:۰۰ تا ۱۸:۰۰ · پنجشنبه ۹:۰۰ تا ۱۳:۰۰',
  contactHoursEn: 'Sat – Wed 09:00–18:00 · Thu 09:00–13:00',
  footerSummaryFa: 'dotVisionX بستری هوشمند برای شبیه‌سازی سه‌بعدی و خرید مستقیم از برندهای معتبر دکوراسیون است.',
  footerSummaryEn: 'dotVisionX connects verified interior decor boutiques with interactive 3D & live view visualization.',
  footerTrustNoteFa: 'ثبت سفارش اختصاصی با تایید هویت، ثبت آدرس روی نقشه و پیگیری مرحله‌به‌مرحله',
  footerTrustNoteEn: 'Verified account checkout, map-pinned delivery, and transparent order tracking',
  updatedAt: 0,
};

export function mergeSiteCmsSettings(raw?: Partial<SiteCmsSettings> | null): SiteCmsSettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_SITE_CMS_SETTINGS;
  return {
    brandNameFa: raw.brandNameFa?.trim() || DEFAULT_SITE_CMS_SETTINGS.brandNameFa,
    brandNameEn: raw.brandNameEn?.trim() || DEFAULT_SITE_CMS_SETTINGS.brandNameEn,
    brandSloganFa: raw.brandSloganFa?.trim() || DEFAULT_SITE_CMS_SETTINGS.brandSloganFa,
    brandSloganEn: raw.brandSloganEn?.trim() || DEFAULT_SITE_CMS_SETTINGS.brandSloganEn,
    logoUrl: raw.logoUrl?.trim() || '',
    aboutHeroEyebrowFa: raw.aboutHeroEyebrowFa?.trim() || DEFAULT_SITE_CMS_SETTINGS.aboutHeroEyebrowFa,
    aboutHeroEyebrowEn: raw.aboutHeroEyebrowEn?.trim() || DEFAULT_SITE_CMS_SETTINGS.aboutHeroEyebrowEn,
    aboutHeroTitleFa: raw.aboutHeroTitleFa?.trim() || DEFAULT_SITE_CMS_SETTINGS.aboutHeroTitleFa,
    aboutHeroTitleEn: raw.aboutHeroTitleEn?.trim() || DEFAULT_SITE_CMS_SETTINGS.aboutHeroTitleEn,
    aboutHeroDescriptionFa: raw.aboutHeroDescriptionFa?.trim() || DEFAULT_SITE_CMS_SETTINGS.aboutHeroDescriptionFa,
    aboutHeroDescriptionEn: raw.aboutHeroDescriptionEn?.trim() || DEFAULT_SITE_CMS_SETTINGS.aboutHeroDescriptionEn,
    aboutPartnerTitleFa: raw.aboutPartnerTitleFa?.trim() || DEFAULT_SITE_CMS_SETTINGS.aboutPartnerTitleFa,
    aboutPartnerTitleEn: raw.aboutPartnerTitleEn?.trim() || DEFAULT_SITE_CMS_SETTINGS.aboutPartnerTitleEn,
    aboutPartnerDescriptionFa: raw.aboutPartnerDescriptionFa?.trim() || DEFAULT_SITE_CMS_SETTINGS.aboutPartnerDescriptionFa,
    aboutPartnerDescriptionEn: raw.aboutPartnerDescriptionEn?.trim() || DEFAULT_SITE_CMS_SETTINGS.aboutPartnerDescriptionEn,
    contactHeroEyebrowFa: raw.contactHeroEyebrowFa?.trim() || DEFAULT_SITE_CMS_SETTINGS.contactHeroEyebrowFa,
    contactHeroEyebrowEn: raw.contactHeroEyebrowEn?.trim() || DEFAULT_SITE_CMS_SETTINGS.contactHeroEyebrowEn,
    contactHeroTitleFa: raw.contactHeroTitleFa?.trim() || DEFAULT_SITE_CMS_SETTINGS.contactHeroTitleFa,
    contactHeroTitleEn: raw.contactHeroTitleEn?.trim() || DEFAULT_SITE_CMS_SETTINGS.contactHeroTitleEn,
    contactHeroDescriptionFa: raw.contactHeroDescriptionFa?.trim() || DEFAULT_SITE_CMS_SETTINGS.contactHeroDescriptionFa,
    contactHeroDescriptionEn: raw.contactHeroDescriptionEn?.trim() || DEFAULT_SITE_CMS_SETTINGS.contactHeroDescriptionEn,
    contactAddressFa: raw.contactAddressFa?.trim() || DEFAULT_SITE_CMS_SETTINGS.contactAddressFa,
    contactAddressEn: raw.contactAddressEn?.trim() || DEFAULT_SITE_CMS_SETTINGS.contactAddressEn,
    contactPhones: raw.contactPhones?.trim() || DEFAULT_SITE_CMS_SETTINGS.contactPhones,
    contactEmail: raw.contactEmail?.trim() || DEFAULT_SITE_CMS_SETTINGS.contactEmail,
    contactHoursFa: raw.contactHoursFa?.trim() || DEFAULT_SITE_CMS_SETTINGS.contactHoursFa,
    contactHoursEn: raw.contactHoursEn?.trim() || DEFAULT_SITE_CMS_SETTINGS.contactHoursEn,
    footerSummaryFa: raw.footerSummaryFa?.trim() || DEFAULT_SITE_CMS_SETTINGS.footerSummaryFa,
    footerSummaryEn: raw.footerSummaryEn?.trim() || DEFAULT_SITE_CMS_SETTINGS.footerSummaryEn,
    footerTrustNoteFa: raw.footerTrustNoteFa?.trim() || DEFAULT_SITE_CMS_SETTINGS.footerTrustNoteFa,
    footerTrustNoteEn: raw.footerTrustNoteEn?.trim() || DEFAULT_SITE_CMS_SETTINGS.footerTrustNoteEn,
    updatedAt: Number(raw.updatedAt || 0),
  };
}

export function resolveSiteBrandLogo(settings?: Partial<SiteCmsSettings> | null): string {
  const custom = settings?.logoUrl?.trim();
  return custom || dotVisionXLogo;
}
