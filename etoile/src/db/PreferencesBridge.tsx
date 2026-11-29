import * as SplashScreen from 'expo-splash-screen';
import { Fragment, useEffect, useState, type ReactNode } from 'react';

import { setPinnedTimeZone } from '@/config/timezone';
import { i18n, setLanguage } from '@/i18n';
import { useUiStore } from '@/stores/ui';

import { usePreferences } from './hooks';

/**
 * Applies stored preferences to the app: theme (via the UI store the ThemeProvider reads) and
 * language (i18next). A language change remounts the tree so every string re-renders.
 */
export function PreferencesBridge({ children }: { children: ReactNode }) {
  const preferences = usePreferences();
  const setThemePreference = useUiStore((s) => s.setThemePreference);
  const [language, setLanguageState] = useState(i18n.language);

  useEffect(() => {
    if (!preferences) return;
    setThemePreference(preferences.theme as 'system' | 'light' | 'dark');
    setLanguage(preferences.language as 'en' | 'ru' | null);
    setPinnedTimeZone(preferences.timezoneMode === 'fixed' ? preferences.fixedTimezone : null);
    SplashScreen.hideAsync().catch(() => {});
  }, [preferences, setThemePreference]);

  useEffect(() => {
    const onChange = (next: string) => setLanguageState(next);
    i18n.on('languageChanged', onChange);
    return () => i18n.off('languageChanged', onChange);
  }, []);

  return <Fragment key={language}>{children}</Fragment>;
}
