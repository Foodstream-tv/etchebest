import type { Theme } from "@/components/theme/ThemeProvider";

export type ColorScheme = "dark" | "light" | "only light";

/** The `color-scheme` of the page. A browser that darkens pages by itself (Chrome's auto dark theme on Android) leaves
 * alone a page that declares `only light`, and does not darken again a page that declares `dark`: without it, the
 * light theme came out as a greyed dark one. `only light` is kept for a visitor who picked the light theme: one who
 * never chose keeps the darkening their browser applies. */
export function colorSchemeFor(theme: Theme, chosen: boolean): ColorScheme {
  if (theme === "dark") return "dark";
  return chosen ? "only light" : "light";
}

/** The theme in the `theme` cookie, or null when the visitor never picked one. */
export function parseThemeCookie(value: string | undefined): Theme | null {
  return value === "dark" || value === "light" ? value : null;
}
