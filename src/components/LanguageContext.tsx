import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  getLanguageMeta,
  loadSavedLanguage,
  saveLanguage,
  TRANSLATIONS,
  type LanguageCode,
  type LanguageOption,
  type Translations,
} from '../game/i18n';

interface LanguageContextValue {
  language: LanguageCode;
  languageMeta: LanguageOption;
  t: Translations;
  setLanguage: (lang: LanguageCode) => void;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'en',
  languageMeta: getLanguageMeta('en'),
  t: TRANSLATIONS.en,
  setLanguage: () => {},
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<LanguageCode>(() => loadSavedLanguage());

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((lang: LanguageCode) => {
    setLanguageState(lang);
    saveLanguage(lang);
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem('buna_bolt_profile_v1');
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          parsed.language = lang;
          parsed.updatedAtMs = Date.now();
          window.localStorage.setItem('buna_bolt_profile_v1', JSON.stringify(parsed));
        }
      } catch {
        // Ignore storage sync errors
      }
    }
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      languageMeta: getLanguageMeta(language),
      t: TRANSLATIONS[language],
      setLanguage,
    }),
    [language, setLanguage],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
