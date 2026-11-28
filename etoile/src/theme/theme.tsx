import { createContext, useContext, useMemo, type ReactNode } from 'react';
import {
  StyleSheet,
  useColorScheme,
  type ImageStyle,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { useUiStore } from '@/stores/ui';

import { darkColors, lightColors, type ColorTokens } from './colors';
import {
  borderWidth,
  iconSize,
  motion,
  radius,
  shadow,
  spacing,
  touchTarget,
  typography,
} from './tokens';

export type ColorScheme = 'light' | 'dark';

export type Theme = {
  scheme: ColorScheme;
  colors: ColorTokens;
  spacing: typeof spacing;
  radius: typeof radius;
  borderWidth: typeof borderWidth;
  iconSize: typeof iconSize;
  motion: typeof motion;
  shadow: typeof shadow;
  typography: typeof typography;
  touchTarget: number;
};

export function buildTheme(scheme: ColorScheme): Theme {
  return {
    scheme,
    colors: scheme === 'dark' ? darkColors : lightColors,
    spacing,
    radius,
    borderWidth,
    iconSize,
    motion,
    shadow,
    typography,
    touchTarget,
  };
}

const lightTheme = buildTheme('light');
const darkTheme = buildTheme('dark');

const ThemeContext = createContext<Theme>(lightTheme);

/** Resolves the user's preference (system / light / dark) to a concrete theme. */
export function ThemeProvider({
  children,
  scheme: forcedScheme,
}: {
  children: ReactNode;
  /** Tests and previews can force a scheme. */
  scheme?: ColorScheme;
}) {
  const systemScheme = useColorScheme();
  const preference = useUiStore((s) => s.themePreference);
  const resolved: ColorScheme =
    forcedScheme ??
    (preference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference);
  return (
    <ThemeContext.Provider value={resolved === 'dark' ? darkTheme : lightTheme}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

/**
 * Typed style factory bound to the current theme:
 *
 *   const useStyles = makeStyles((t) => ({ root: { backgroundColor: t.colors.bg } }));
 *   const styles = useStyles();
 */
type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

export function makeStyles<T extends NamedStyles<T>>(
  // The intersection gives object literals contextual typing (e.g. flexDirection: 'row').
  factory: (theme: Theme) => T & NamedStyles<T>,
): () => T {
  const cache = new WeakMap<Theme, T>();
  return function useStyles() {
    const theme = useTheme();
    return useMemo(() => {
      const hit = cache.get(theme);
      if (hit) return hit;
      const styles = StyleSheet.create(factory(theme)) as T;
      cache.set(theme, styles);
      return styles;
    }, [theme]);
  };
}
