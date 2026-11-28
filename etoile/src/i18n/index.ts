// Hermes has no Intl.PluralRules; without it i18next always picks the `other` form ("5 дня").
import 'intl-pluralrules';

import { getLocales } from 'expo-localization';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { en, type Dictionary } from './en';
import { ru } from './ru';

export const SUPPORTED_LANGUAGES = ['en', 'ru'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];

type PluralSuffix = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other';
type StripPlural<K> = K extends `${infer Base}_${PluralSuffix}` ? Base : K;

/** Every valid key, e.g. `'tabs.today'`; plural groups appear once (`'count.tasks'`). */
export type TranslationKey = StripPlural<Leaves<Dictionary>>;

/** First supported language in the device's preference list, English otherwise. */
export function deviceLanguage(): Language {
  for (const locale of getLocales()) {
    const code = locale.languageCode?.toLowerCase();
    if (code && (SUPPORTED_LANGUAGES as readonly string[]).includes(code)) return code as Language;
  }
  return 'en';
}

const i18next = createInstance();

i18next.use(initReactI18next).init({
  resources: { en: { translation: en }, ru: { translation: ru } },
  lng: deviceLanguage(),
  fallbackLng: 'en',
  supportedLngs: SUPPORTED_LANGUAGES,
  interpolation: { escapeValue: false }, // React already escapes
  returnNull: false,
  initAsync: false, // resources are bundled: initialise synchronously
});

export const i18n = i18next;

/** Translate. `count` selects the plural form (Russian: one / few / many). */
export function t(key: TranslationKey, params?: Record<string, string | number>): string {
  return params ? i18next.t(key, params) : i18next.t(key);
}

/** Switch language; `null` follows the device language. */
export function setLanguage(language: Language | null): void {
  const next = language ?? deviceLanguage();
  if (i18next.language !== next) void i18next.changeLanguage(next);
}

/** BCP-47 tag for Intl formatting of dates and numbers in the current language. */
export function currentLocale(): string {
  return i18next.language === 'ru' ? 'ru-RU' : 'en-GB';
}
