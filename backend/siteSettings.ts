import express from 'express';
import type { Pool } from 'pg';
import { localSessionToken } from './localAuthRoutes';
import { resolveLocalSession } from './localAuth';
import { invalidatePublicBootstrapCache } from './bootstrapCache';
import { INPUT_LIMITS, sanitizePlainText, validateSafeUrl } from './inputValidation';
import { logError, sendErrorResponse } from './logger';

export interface SiteCmsSettings {
  brandNameFa: string;
  brandNameEn: string;
  brandSloganFa: string;
  brandSloganEn: string;
  logoUrl: string;
  aboutHeroEyebrowFa: string;
  aboutHeroEyebrowEn: string;
  aboutHeroTitleFa: string;
  aboutHeroTitleEn: string;
  aboutHeroDescriptionFa: string;
  aboutHeroDescriptionEn: string;
  aboutPartnerTitleFa: string;
  aboutPartnerTitleEn: string;
  aboutPartnerDescriptionFa: string;
  aboutPartnerDescriptionEn: string;
  contactHeroEyebrowFa: string;
  contactHeroEyebrowEn: string;
  contactHeroTitleFa: string;
  contactHeroTitleEn: string;
  contactHeroDescriptionFa: string;
  contactHeroDescriptionEn: string;
  contactAddressFa: string;
  contactAddressEn: string;
  contactPhones: string;
  contactEmail: string;
  contactHoursFa: string;
  contactHoursEn: string;
  footerSummaryFa: string;
  footerSummaryEn: string;
  footerTrustNoteFa: string;
  footerTrustNoteEn: string;
  updatedAt?: number;
}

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

export function normalizeSiteSettingsRow(raw: unknown, updatedAt = 0): SiteCmsSettings {
  const data = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const str = (key: keyof SiteCmsSettings, fallback: string, maxLen: number): string => {
    const val = data[key];
    if (typeof val !== 'string') return fallback;
    const trimmed = val.trim();
    return trimmed ? trimmed.slice(0, maxLen) : fallback;
  };
  return {
    brandNameFa: str('brandNameFa', DEFAULT_SITE_CMS_SETTINGS.brandNameFa, INPUT_LIMITS.brandName),
    brandNameEn: str('brandNameEn', DEFAULT_SITE_CMS_SETTINGS.brandNameEn, INPUT_LIMITS.brandName),
    brandSloganFa: str('brandSloganFa', DEFAULT_SITE_CMS_SETTINGS.brandSloganFa, INPUT_LIMITS.title),
    brandSloganEn: str('brandSloganEn', DEFAULT_SITE_CMS_SETTINGS.brandSloganEn, INPUT_LIMITS.title),
    logoUrl: typeof data.logoUrl === 'string' ? data.logoUrl.trim().slice(0, INPUT_LIMITS.url) : '',
    aboutHeroEyebrowFa: str('aboutHeroEyebrowFa', DEFAULT_SITE_CMS_SETTINGS.aboutHeroEyebrowFa, INPUT_LIMITS.shortLabel),
    aboutHeroEyebrowEn: str('aboutHeroEyebrowEn', DEFAULT_SITE_CMS_SETTINGS.aboutHeroEyebrowEn, INPUT_LIMITS.shortLabel),
    aboutHeroTitleFa: str('aboutHeroTitleFa', DEFAULT_SITE_CMS_SETTINGS.aboutHeroTitleFa, INPUT_LIMITS.title),
    aboutHeroTitleEn: str('aboutHeroTitleEn', DEFAULT_SITE_CMS_SETTINGS.aboutHeroTitleEn, INPUT_LIMITS.title),
    aboutHeroDescriptionFa: str('aboutHeroDescriptionFa', DEFAULT_SITE_CMS_SETTINGS.aboutHeroDescriptionFa, INPUT_LIMITS.description),
    aboutHeroDescriptionEn: str('aboutHeroDescriptionEn', DEFAULT_SITE_CMS_SETTINGS.aboutHeroDescriptionEn, INPUT_LIMITS.description),
    aboutPartnerTitleFa: str('aboutPartnerTitleFa', DEFAULT_SITE_CMS_SETTINGS.aboutPartnerTitleFa, INPUT_LIMITS.title),
    aboutPartnerTitleEn: str('aboutPartnerTitleEn', DEFAULT_SITE_CMS_SETTINGS.aboutPartnerTitleEn, INPUT_LIMITS.title),
    aboutPartnerDescriptionFa: str('aboutPartnerDescriptionFa', DEFAULT_SITE_CMS_SETTINGS.aboutPartnerDescriptionFa, INPUT_LIMITS.description),
    aboutPartnerDescriptionEn: str('aboutPartnerDescriptionEn', DEFAULT_SITE_CMS_SETTINGS.aboutPartnerDescriptionEn, INPUT_LIMITS.description),
    contactHeroEyebrowFa: str('contactHeroEyebrowFa', DEFAULT_SITE_CMS_SETTINGS.contactHeroEyebrowFa, INPUT_LIMITS.shortLabel),
    contactHeroEyebrowEn: str('contactHeroEyebrowEn', DEFAULT_SITE_CMS_SETTINGS.contactHeroEyebrowEn, INPUT_LIMITS.shortLabel),
    contactHeroTitleFa: str('contactHeroTitleFa', DEFAULT_SITE_CMS_SETTINGS.contactHeroTitleFa, INPUT_LIMITS.title),
    contactHeroTitleEn: str('contactHeroTitleEn', DEFAULT_SITE_CMS_SETTINGS.contactHeroTitleEn, INPUT_LIMITS.title),
    contactHeroDescriptionFa: str('contactHeroDescriptionFa', DEFAULT_SITE_CMS_SETTINGS.contactHeroDescriptionFa, INPUT_LIMITS.description),
    contactHeroDescriptionEn: str('contactHeroDescriptionEn', DEFAULT_SITE_CMS_SETTINGS.contactHeroDescriptionEn, INPUT_LIMITS.description),
    contactAddressFa: str('contactAddressFa', DEFAULT_SITE_CMS_SETTINGS.contactAddressFa, INPUT_LIMITS.address),
    contactAddressEn: str('contactAddressEn', DEFAULT_SITE_CMS_SETTINGS.contactAddressEn, INPUT_LIMITS.address),
    contactPhones: str('contactPhones', DEFAULT_SITE_CMS_SETTINGS.contactPhones, INPUT_LIMITS.title),
    contactEmail: str('contactEmail', DEFAULT_SITE_CMS_SETTINGS.contactEmail, INPUT_LIMITS.email),
    contactHoursFa: str('contactHoursFa', DEFAULT_SITE_CMS_SETTINGS.contactHoursFa, INPUT_LIMITS.title),
    contactHoursEn: str('contactHoursEn', DEFAULT_SITE_CMS_SETTINGS.contactHoursEn, INPUT_LIMITS.title),
    footerSummaryFa: str('footerSummaryFa', DEFAULT_SITE_CMS_SETTINGS.footerSummaryFa, 300),
    footerSummaryEn: str('footerSummaryEn', DEFAULT_SITE_CMS_SETTINGS.footerSummaryEn, 300),
    footerTrustNoteFa: str('footerTrustNoteFa', DEFAULT_SITE_CMS_SETTINGS.footerTrustNoteFa, 240),
    footerTrustNoteEn: str('footerTrustNoteEn', DEFAULT_SITE_CMS_SETTINGS.footerTrustNoteEn, 240),
    updatedAt: Number(updatedAt || data.updatedAt || 0),
  };
}

export async function loadSiteSettings(pool: Pool | null): Promise<SiteCmsSettings> {
  if (!pool) return DEFAULT_SITE_CMS_SETTINGS;
  try {
    const res = await pool.query(
      "SELECT settings_data, updated_at FROM public.site_settings WHERE id = 'default' LIMIT 1"
    );
    if (!res.rowCount) return DEFAULT_SITE_CMS_SETTINGS;
    return normalizeSiteSettingsRow(res.rows[0].settings_data, Number(res.rows[0].updated_at || 0));
  } catch {
    return DEFAULT_SITE_CMS_SETTINGS;
  }
}

export function validateAndSanitizeSiteSettingsPayload(
  body: unknown
): { ok: true; settings: SiteCmsSettings } | { ok: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'اطلاعات تنظیمات سایت نامعتبر است.' };
  }
  const input = body as Record<string, unknown>;
  const fieldRules: Array<{
    key: keyof Omit<SiteCmsSettings, 'logoUrl' | 'updatedAt'>;
    max: number;
    multiline?: boolean;
    required?: boolean;
    label: string;
  }> = [
    { key: 'brandNameFa', max: INPUT_LIMITS.brandName, required: true, label: 'نام برند (فارسی)' },
    { key: 'brandNameEn', max: INPUT_LIMITS.brandName, required: true, label: 'نام برند (انگلیسی)' },
    { key: 'brandSloganFa', max: INPUT_LIMITS.title, label: 'شعار برند (فارسی)' },
    { key: 'brandSloganEn', max: INPUT_LIMITS.title, label: 'شعار برند (انگلیسی)' },
    { key: 'aboutHeroEyebrowFa', max: INPUT_LIMITS.shortLabel, label: 'سرتیتر درباره ما (فارسی)' },
    { key: 'aboutHeroEyebrowEn', max: INPUT_LIMITS.shortLabel, label: 'سرتیتر درباره ما (انگلیسی)' },
    { key: 'aboutHeroTitleFa', max: INPUT_LIMITS.title, required: true, label: 'عنوان اصلی درباره ما (فارسی)' },
    { key: 'aboutHeroTitleEn', max: INPUT_LIMITS.title, label: 'عنوان اصلی درباره ما (انگلیسی)' },
    { key: 'aboutHeroDescriptionFa', max: INPUT_LIMITS.description, multiline: true, required: true, label: 'متن معرفی درباره ما (فارسی)' },
    { key: 'aboutHeroDescriptionEn', max: INPUT_LIMITS.description, multiline: true, label: 'متن معرفی درباره ما (انگلیسی)' },
    { key: 'aboutPartnerTitleFa', max: INPUT_LIMITS.title, label: 'عنوان بخش همکاری (فارسی)' },
    { key: 'aboutPartnerTitleEn', max: INPUT_LIMITS.title, label: 'عنوان بخش همکاری (انگلیسی)' },
    { key: 'aboutPartnerDescriptionFa', max: INPUT_LIMITS.description, multiline: true, label: 'توضیح بخش همکاری (فارسی)' },
    { key: 'aboutPartnerDescriptionEn', max: INPUT_LIMITS.description, multiline: true, label: 'توضیح بخش همکاری (انگلیسی)' },
    { key: 'contactHeroEyebrowFa', max: INPUT_LIMITS.shortLabel, label: 'سرتیتر تماس با ما (فارسی)' },
    { key: 'contactHeroEyebrowEn', max: INPUT_LIMITS.shortLabel, label: 'سرتیتر تماس با ما (انگلیسی)' },
    { key: 'contactHeroTitleFa', max: INPUT_LIMITS.title, required: true, label: 'عنوان تماس با ما (فارسی)' },
    { key: 'contactHeroTitleEn', max: INPUT_LIMITS.title, label: 'عنوان تماس با ما (انگلیسی)' },
    { key: 'contactHeroDescriptionFa', max: INPUT_LIMITS.description, multiline: true, label: 'توضیح تماس با ما (فارسی)' },
    { key: 'contactHeroDescriptionEn', max: INPUT_LIMITS.description, multiline: true, label: 'توضیح تماس با ما (انگلیسی)' },
    { key: 'contactAddressFa', max: INPUT_LIMITS.address, multiline: true, required: true, label: 'نشانی دفتر (فارسی)' },
    { key: 'contactAddressEn', max: INPUT_LIMITS.address, multiline: true, label: 'نشانی دفتر (انگلیسی)' },
    { key: 'contactPhones', max: INPUT_LIMITS.title, required: true, label: 'شماره‌های تماس' },
    { key: 'contactEmail', max: INPUT_LIMITS.email, required: true, label: 'ایمیل پشتیبانی' },
    { key: 'contactHoursFa', max: INPUT_LIMITS.title, label: 'ساعات پاسخگویی (فارسی)' },
    { key: 'contactHoursEn', max: INPUT_LIMITS.title, label: 'ساعات پاسخگویی (انگلیسی)' },
    { key: 'footerSummaryFa', max: 300, label: 'متن فوتر (فارسی)' },
    { key: 'footerSummaryEn', max: 300, label: 'متن فوتر (انگلیسی)' },
    { key: 'footerTrustNoteFa', max: 240, label: 'یادداشت اعتماد فوتر (فارسی)' },
    { key: 'footerTrustNoteEn', max: 240, label: 'یادداشت اعتماد فوتر (انگلیسی)' },
  ];

  const sanitized: Record<string, string | number> = {};
  for (const rule of fieldRules) {
    const rawVal = input[rule.key] ?? DEFAULT_SITE_CMS_SETTINGS[rule.key];
    const res = sanitizePlainText(rawVal, rule.max, { multiline: rule.multiline });
    if (!res.ok) {
      return { ok: false, error: `${rule.label}: ${res.reason}` };
    }
    const finalVal = res.value || (rule.required ? '' : DEFAULT_SITE_CMS_SETTINGS[rule.key]);
    if (rule.required && !finalVal) {
      return { ok: false, error: `لطفاً فیلد «${rule.label}» را وارد کنید.` };
    }
    sanitized[rule.key] = finalVal;
  }

  const emailVal = String(sanitized.contactEmail || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
    return { ok: false, error: 'فرمت ایمیل پشتیبانی معتبر نیست.' };
  }

  const logoRes = validateSafeUrl(input.logoUrl ?? '', {
    allowRelative: true,
    maxLength: INPUT_LIMITS.url,
  });
  if (!logoRes.ok) {
    return { ok: false, error: `آدرس لوگو: ${logoRes.reason}` };
  }

  const now = Date.now();
  return {
    ok: true,
    settings: {
      ...(sanitized as unknown as Omit<SiteCmsSettings, 'logoUrl' | 'updatedAt'>),
      logoUrl: logoRes.value,
      updatedAt: now,
    },
  };
}

export function siteSettingsRouter(pool: Pool) {
  const router = express.Router();

  router.get('/', async (req, res) => {
    try {
      const settings = await loadSiteSettings(pool);
      return res.json({ settings });
    } catch (err) {
      logError(
        { category: 'catalog', action: 'LOAD_SITE_SETTINGS_FAILED', message: 'Failed to load site settings', statusCode: 503 },
        err,
        req
      );
      return sendErrorResponse(res, 503, 'تنظیمات سایت در حال حاضر در دسترس نیست.');
    }
  });

  router.put('/', async (req, res) => {
    try {
      const actor = await resolveLocalSession(pool, localSessionToken(req));
      if (!actor) return sendErrorResponse(res, 401, 'احراز هویت الزامی است.');
      if (actor.role !== 'admin') return sendErrorResponse(res, 403, 'فقط مدیر کل اجازه ویرایش تنظیمات سایت را دارد.');

      const checked = validateAndSanitizeSiteSettingsPayload(req.body);
      if (!checked.ok || !('settings' in checked)) {
        const errMsg = 'error' in checked ? checked.error : 'اطلاعات تنظیمات سایت نامعتبر است.';
        return sendErrorResponse(res, 400, errMsg);
      }

      const now = Date.now();
      await pool.query(
        `INSERT INTO public.site_settings (id, settings_data, updated_by, updated_at)
         VALUES ('default', $1::jsonb, $2, $3)
         ON CONFLICT (id) DO UPDATE
         SET settings_data = EXCLUDED.settings_data,
             updated_by = EXCLUDED.updated_by,
             updated_at = EXCLUDED.updated_at`,
        [JSON.stringify(checked.settings), actor.uid, now]
      );
      invalidatePublicBootstrapCache();
      return res.json({ settings: { ...checked.settings, updatedAt: now } });
    } catch (err) {
      logError(
        { category: 'catalog', action: 'SAVE_SITE_SETTINGS_FAILED', message: 'Failed to save site settings', statusCode: 503 },
        err,
        req
      );
      return sendErrorResponse(res, 503, 'ذخیره تنظیمات سایت با خطا مواجه شد.');
    }
  });

  return router;
}
