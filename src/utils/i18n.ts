import type { Language } from '../types';

export const SUPPORTED_LANGUAGES: readonly Language[] = ['fa', 'en'] as const;
export const LANGUAGE_STORAGE_KEY = 'dotvisionx_language';

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export interface LanguageMeta {
  lang: Language;
  dir: 'rtl' | 'ltr';
  isFa: boolean;
  htmlLang: 'fa' | 'en';
  locale: 'fa-IR' | 'en-US';
  nativeLabel: string;
  shortLabel: 'FA' | 'EN';
}

export function normalizeLanguage(raw: unknown): Language | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'en' || cleaned.startsWith('en-')) return 'en';
  if (cleaned === 'fa' || cleaned.startsWith('fa-') || cleaned === 'ir') return 'fa';
  return null;
}

export function resolveInitialLanguage(options?: {
  search?: string | null;
  stored?: string | null;
  defaultLang?: Language;
}): Language {
  const search = options?.search ?? (typeof window !== 'undefined' ? window.location.search : '');
  if (search) {
    try {
      const params = new URLSearchParams(search);
      const fromQuery = normalizeLanguage(params.get('lang'));
      if (fromQuery) return fromQuery;
    } catch {
      // Ignore malformed query string
    }
  }

  let stored = options?.stored;
  if (stored === undefined && typeof window !== 'undefined') {
    try {
      stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    } catch {
      stored = null;
    }
  }
  const fromStorage = normalizeLanguage(stored);
  if (fromStorage) return fromStorage;

  return options?.defaultLang ?? 'fa';
}

export function getLanguageMeta(lang: Language): LanguageMeta {
  if (lang === 'en') {
    return {
      lang: 'en',
      dir: 'ltr',
      isFa: false,
      htmlLang: 'en',
      locale: 'en-US',
      nativeLabel: 'English',
      shortLabel: 'EN',
    };
  }
  return {
    lang: 'fa',
    dir: 'rtl',
    isFa: true,
    htmlLang: 'fa',
    locale: 'fa-IR',
    nativeLabel: 'فارسی',
    shortLabel: 'FA',
  };
}

export function formatTwoDigits(num: number, lang: Language): string {
  const padded = String(Math.max(0, Math.trunc(num))).padStart(2, '0');
  if (lang === 'en') return padded;
  return padded.replace(/\d/g, (d) => FA_DIGITS[Number(d)] ?? d);
}

export function formatLocalizedNumber(value: number, lang: Language): string {
  const num = Number.isFinite(value) ? value : 0;
  return num.toLocaleString(lang === 'fa' ? 'fa-IR' : 'en-US');
}

export function formatLocalizedPrice(amount: number, lang: Language): string {
  const formatted = formatLocalizedNumber(amount, lang);
  return lang === 'fa' ? `${formatted} تومان` : `${formatted} Toman`;
}

export function buildLanguageSwitchUrl(currentUrl: string, nextLang: Language): string {
  try {
    const isAbsolute = /^https?:\/\//i.test(currentUrl);
    const parsed = new URL(currentUrl, 'https://dotvisionx.local');
    if (parsed.searchParams.has('lang')) {
      parsed.searchParams.set('lang', nextLang);
    }
    if (isAbsolute) {
      return parsed.toString();
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return currentUrl || '/';
  }
}

export function persistLanguagePreference(lang: Language): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function syncDocumentLanguage(lang: Language): void {
  if (typeof document === 'undefined') return;
  const meta = getLanguageMeta(lang);
  document.documentElement.lang = meta.htmlLang;
  document.documentElement.dir = meta.dir;
  document.documentElement.classList.remove('lang-fa', 'lang-en');
  document.documentElement.classList.add(lang === 'en' ? 'lang-en' : 'lang-fa');
  if (document.body) {
    document.body.dir = meta.dir;
    document.body.classList.remove('lang-fa', 'lang-en');
    document.body.classList.add(lang === 'en' ? 'lang-en' : 'lang-fa');
  }
}
