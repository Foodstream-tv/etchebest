"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { colorSchemeFor } from "@/components/theme/colorScheme";

export type Theme = "light" | "dark";

type ThemeProviderProps = {
  initialTheme: Theme;
  /** Whether the visitor already picked a theme (the `theme` cookie is set). */
  initialChosen: boolean;
  children: React.ReactNode;
};

type ThemeContextValue = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function setThemeCookie(theme: Theme) {
  document.cookie = `theme=${theme}; path=/; max-age=31536000; samesite=lax`;
}

function applyThemeToDocument(theme: Theme, chosen: boolean) {
  const html = document.documentElement;

  if (theme === "dark") {
    html.classList.add("dark");
  } else {
    html.classList.remove("dark");
  }
  const scheme = colorSchemeFor(theme, chosen);
  html.style.colorScheme = scheme;
  document.querySelector('meta[name="color-scheme"]')?.setAttribute("content", scheme);
}

export function ThemeProvider({
  initialTheme,
  initialChosen,
  children,
}: ThemeProviderProps) {
  const [theme, setThemeState] = useState<Theme>(initialTheme);
  // The cookie is written only once the visitor picks a theme, so that the default is never taken for a choice.
  const [chosen, setChosen] = useState(initialChosen);

  useEffect(() => {
    applyThemeToDocument(theme, chosen);
    if (chosen) setThemeCookie(theme);
  }, [theme, chosen]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      setTheme: (nextTheme: Theme) => {
        setChosen(true);
        setThemeState(nextTheme);
      },
      toggleTheme: () => {
        setChosen(true);
        setThemeState((prev) => (prev === "dark" ? "light" : "dark"));
      },
    }),
    [theme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error("useTheme must be used within ThemeProvider");
  }

  return context;
}