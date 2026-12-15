import { A11ySettings, applyAccessibility, DEFAULT_A11Y } from './accessibility';

/**
 * Design tokens shared with the web front (front-web).
 *
 * Source of truth on the web side:
 *  - background: AppBackground.tsx (#14100d dark / #f6f1e9 light, one warm glow)
 *  - brand gradient: lib/ui/colors.ts (#FF8A2E -> #FF7A1A), with dark text on it
 *  - accent: orange-500 of globals.css (#ff7a1a)
 *  - cards: white/72 (light) and #1f1712/60 (dark), 28px radius
 *  - titles: Fraunces semibold
 *  - accessibility palettes: accessibility.css (see ./accessibility.ts)
 */

export type ThemeScheme = 'light' | 'dark';
export type ThemePreference = ThemeScheme | 'system';
export type BrandGradient = readonly [string, string];

export type ThemeColors = {
  /** Page background */
  bg: string;
  /** Large rounded card (web `rounded-[28px]` blocks) */
  card: string;
  /** Opaque variant of the card, for sheets/modals that must not show what is behind */
  cardSolid: string;
  /** Subtle surface (chips, inputs, rows) */
  surface: string;
  /** Stronger surface (pressed/selected chips) */
  surfaceStrong: string;
  /** Text inputs and secondary buttons */
  field: string;
  fieldBorder: string;
  border: string;
  text: string;
  muted: string;
  placeholder: string;
  orange: string;
  orangeDim: string;
  orangeGlow: string;
  /** orange-50 / orange-500/10 tinted background */
  orangeSoft: string;
  /** orange-700 / orange-300 text on the tinted background */
  orangeText: string;
  /** Text/icon color on top of the brand gradient or an orange fill (dark, like the web) */
  onBrand: string;
  /** Text/icon color on video, dark scrims and red or blue fills */
  onDark: string;
  /** Fill of the "live" and "replay" badges */
  live: string;
  /** Fill of the "scheduled" badge */
  scheduled: string;
  danger: string;
  dangerSoft: string;
  success: string;
  warning: string;
  /** Scrim behind modals */
  overlay: string;
  tabBar: string;
  /** Video surfaces stay dark in both themes */
  video: string;
};

export const palettes: Record<ThemeScheme, ThemeColors> = {
  light: {
    bg: '#f6f1e9',
    card: 'rgba(255, 255, 255, 0.72)',
    cardSolid: '#ffffff',
    surface: 'rgba(255, 255, 255, 0.72)',
    surfaceStrong: 'rgba(31, 23, 17, 0.05)',
    field: '#ffffff',
    fieldBorder: 'rgba(0, 0, 0, 0.15)',
    border: 'rgba(0, 0, 0, 0.08)',
    text: '#1f1711',
    muted: '#4b5563',
    placeholder: '#6b7280',
    orange: '#ff7a1a',
    orangeDim: '#ea6a0c',
    orangeGlow: 'rgba(255, 122, 26, 0.28)',
    orangeSoft: '#fff7ed',
    orangeText: '#c2410c',
    onBrand: '#1a0f05',
    onDark: '#ffffff',
    live: '#e7000b',
    scheduled: '#155dfc',
    danger: '#dc2626',
    dangerSoft: 'rgba(220, 38, 38, 0.10)',
    success: '#15803d',
    warning: '#b45309',
    overlay: 'rgba(0, 0, 0, 0.45)',
    tabBar: 'rgba(246, 241, 233, 0.96)',
    video: '#000000',
  },
  dark: {
    bg: '#14100d',
    card: 'rgba(31, 23, 18, 0.6)',
    cardSolid: '#1f1712',
    surface: 'rgba(245, 237, 224, 0.06)',
    surfaceStrong: 'rgba(245, 237, 224, 0.10)',
    field: 'rgba(245, 237, 224, 0.10)',
    fieldBorder: 'rgba(245, 237, 224, 0.25)',
    border: 'rgba(255, 255, 255, 0.10)',
    text: '#f5ede0',
    muted: '#a8a29a',
    placeholder: '#928b82',
    orange: '#ff7a1a',
    orangeDim: '#ea6a0c',
    orangeGlow: 'rgba(255, 122, 26, 0.28)',
    orangeSoft: 'rgba(255, 122, 26, 0.10)',
    orangeText: '#ffb86a',
    onBrand: '#1a0f05',
    onDark: '#ffffff',
    live: '#e7000b',
    scheduled: '#155dfc',
    danger: '#f87171',
    dangerSoft: 'rgba(248, 113, 113, 0.12)',
    success: '#4ade80',
    warning: '#fbbf24',
    overlay: 'rgba(0, 0, 0, 0.65)',
    tabBar: 'rgba(20, 16, 13, 0.96)',
    video: '#000000',
  },
};

/** `ORANGE_GRADIENT` of the web (lib/ui/colors.ts). Components read `useTheme().gradient`, which follows the accessibility palette. */
export const brandGradient: BrandGradient = ['#FF8A2E', '#FF7A1A'];

/** Warm glow of the web page background (AppBackground.tsx): one calm radial tint at the top left, no orbs. */
export const pageGlow: Record<ThemeScheme, string> = {
  light: '#fffaf2',
  dark: '#261910',
};

/**
 * Title font of the web (`font-display`). The family already carries the weight:
 * never add `fontWeight`, Android would fall back to the system font.
 */
export const fonts = {
  display: 'Fraunces_600SemiBold',
  displayItalic: 'Fraunces_600SemiBold_Italic',
} as const;

export const radii = {
  sm: 8,
  md: 12,
  /** Tailwind `rounded-2xl` : inputs, buttons */
  lg: 16,
  xl: 20,
  /** Web `rounded-[28px]` cards */
  card: 28,
  pill: 999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export type AppTheme = {
  scheme: ThemeScheme;
  colors: ThemeColors;
  gradient: BrandGradient;
  /** Multiplier of every `fontSize` / `lineHeight` declared through `makeStyles` */
  textScale: number;
  fonts: typeof fonts;
  radii: typeof radii;
  spacing: typeof spacing;
};

export function buildTheme(scheme: ThemeScheme, a11y: A11ySettings = DEFAULT_A11Y): AppTheme {
  return {
    scheme,
    ...applyAccessibility(scheme, palettes[scheme], brandGradient, a11y),
    textScale: a11y.textSize / 100,
    fonts,
    radii,
    spacing,
  };
}

/** Appends an alpha channel to a `#rrggbb` color; other formats are returned untouched. */
export function withAlpha(color: string, alpha: number): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) {
    return color;
  }
  const clamped = Math.min(1, Math.max(0, alpha));
  const channel = Math.round(clamped * 255)
    .toString(16)
    .padStart(2, '0');
  return `${color}${channel}`;
}
