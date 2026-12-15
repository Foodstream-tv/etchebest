import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

import { A11ySettings, DEFAULT_A11Y, isA11yCustomized, parseA11y, serializeA11y } from '@/constants/accessibility';
import { AppTheme, ThemePreference, ThemeScheme, buildTheme } from '@/constants/theme';
import storage from '@/services/storage';

export const THEME_STORAGE_KEY = 'app_theme';
export const A11Y_STORAGE_KEY = 'a11y';

type ThemeContextValue = AppTheme & {
  preference: ThemePreference;
  setPreference: (next: ThemePreference) => Promise<void>;
  /** Display settings of the accessibility panel, kept on the device */
  accessibility: A11ySettings;
  accessibilityCustomized: boolean;
  updateAccessibility: (patch: Partial<A11ySettings>) => Promise<void>;
  /** false until the stored preferences have been read, to avoid a theme flash */
  ready: boolean;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function parseThemePreference(raw: string | null | undefined): ThemePreference {
  return raw === 'light' || raw === 'dark' || raw === 'system' ? raw : 'system';
}

// `system` is what the OS reports: since React Native 0.83 it can also be 'unspecified', treated like unknown.
export function resolveScheme(preference: ThemePreference, system: string | null | undefined): ThemeScheme {
  if (preference === 'light' || preference === 'dark') {
    return preference;
  }
  return system === 'light' ? 'light' : 'dark';
}

export function ThemeProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  const systemScheme = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  const [accessibility, setAccessibility] = useState<A11ySettings>(DEFAULT_A11Y);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([storage.getItem(THEME_STORAGE_KEY), storage.getItem(A11Y_STORAGE_KEY)])
      .then(([rawTheme, rawA11y]) => {
        if (!active) return;
        setPreferenceState(parseThemePreference(rawTheme));
        setAccessibility(parseA11y(rawA11y));
      })
      .catch(() => {
        // unreadable storage: keep following the system theme
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const setPreference = useCallback(async (next: ThemePreference) => {
    setPreferenceState(next);
    await storage.setItem(THEME_STORAGE_KEY, next);
  }, []);

  const updateAccessibility = useCallback(
    async (patch: Partial<A11ySettings>) => {
      const next = { ...accessibility, ...patch };
      setAccessibility(next);
      await storage.setItem(A11Y_STORAGE_KEY, serializeA11y(next));
    },
    [accessibility]
  );

  const scheme = resolveScheme(preference, systemScheme);
  const theme = useMemo(() => buildTheme(scheme, accessibility), [scheme, accessibility]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      ...theme,
      preference,
      setPreference,
      accessibility,
      accessibilityCustomized: isA11yCustomized(accessibility),
      updateAccessibility,
      ready,
    }),
    [theme, preference, setPreference, accessibility, updateAccessibility, ready]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

const FALLBACK: ThemeContextValue = {
  ...buildTheme('dark'),
  preference: 'dark',
  setPreference: async () => {},
  accessibility: DEFAULT_A11Y,
  accessibilityCustomized: false,
  updateAccessibility: async () => {},
  ready: true,
};

/**
 * Returns the active theme. Outside a ThemeProvider (isolated component tests)
 * it falls back to the dark palette instead of throwing.
 */
export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext) ?? FALLBACK;
}

/** React Native's strict types no longer export `StyleSheet.NamedStyles`. */
type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

/** Applies the text size chosen in the accessibility panel to the typography of a style sheet. */
export function scaleText<T extends NamedStyles<T>>(styles: T, scale: number): T {
  if (scale === 1) return styles;
  const scaled: Record<string, unknown> = {};
  for (const [name, style] of Object.entries(styles as Record<string, TextStyle>)) {
    scaled[name] = {
      ...style,
      ...(typeof style.fontSize === 'number' ? { fontSize: Math.round(style.fontSize * scale) } : null),
      ...(typeof style.lineHeight === 'number' ? { lineHeight: Math.round(style.lineHeight * scale) } : null),
    };
  }
  return scaled as T;
}

/**
 * Builds a memoized StyleSheet from the active theme:
 *
 *   const useStyles = makeStyles((theme) => ({ card: { backgroundColor: theme.colors.card } }));
 *   const styles = useStyles();
 */
export function makeStyles<T extends NamedStyles<T>>(factory: (theme: AppTheme) => T) {
  return function useStyles(): T {
    const theme = useTheme();
    return useMemo(
      () => StyleSheet.create(scaleText(factory(theme), theme.textScale)),
      // factory is a module-level constant; `colors` is a new object whenever the palette changes
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [theme.scheme, theme.colors, theme.textScale]
    );
  };
}
