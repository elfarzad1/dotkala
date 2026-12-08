import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Language } from '../types';
import {
  buildLanguageSwitchUrl,
  getLanguageMeta,
  LANGUAGE_STORAGE_KEY,
  normalizeLanguage,
  persistLanguagePreference,
  resolveInitialLanguage,
  syncDocumentLanguage,
} from '../utils/i18n';

interface LanguageContextValue {
  language: Language;
  isFa: boolean;
  dir: 'rtl' | 'ltr';
  locale: 'fa-IR' | 'en-US';
  setLanguage: (next: Language) => void;
  toggleLanguage: () => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => resolveInitialLanguage());

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
    persistLanguagePreference(next);
    syncDocumentLanguage(next);
    if (typeof window !== 'undefined') {
      const currentFull = window.location.pathname + window.location.search + window.location.hash;
      const updatedUrl = buildLanguageSwitchUrl(currentFull, next);
      if (updatedUrl !== currentFull) {
        window.history.replaceState(window.history.state, '', updatedUrl);
      }
      window.dispatchEvent(new CustomEvent('npv-language-change', { detail: { language: next } }));
    }
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguage(language === 'fa' ? 'en' : 'fa');
  }, [language, setLanguage]);

  useEffect(() => {
    syncDocumentLanguage(language);
  }, [language]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const queryLang = normalizeLanguage(params.get('lang'));
      if (queryLang) {
        setLanguageState((prev) => {
          if (prev !== queryLang) {
            persistLanguagePreference(queryLang);
            syncDocumentLanguage(queryLang);
          }
          return queryLang;
        });
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === LANGUAGE_STORAGE_KEY) {
        const storedLang = normalizeLanguage(e.newValue);
        if (storedLang) {
          setLanguageState(storedLang);
          syncDocumentLanguage(storedLang);
        }
      }
    };
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const value = useMemo<LanguageContextValue>(() => {
    const meta = getLanguageMeta(language);
    return {
      language,
      isFa: meta.isFa,
      dir: meta.dir,
      locale: meta.locale,
      setLanguage,
      toggleLanguage,
    };
  }, [language, setLanguage, toggleLanguage]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    const fallbackLang = resolveInitialLanguage();
    const meta = getLanguageMeta(fallbackLang);
    return {
      language: fallbackLang,
      isFa: meta.isFa,
      dir: meta.dir,
      locale: meta.locale,
      setLanguage: persistLanguagePreference,
      toggleLanguage: () => {},
    };
  }
  return ctx;
}
