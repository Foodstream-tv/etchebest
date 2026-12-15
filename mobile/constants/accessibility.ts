import type { BrandGradient, ThemeColors, ThemeScheme } from './theme';

/** Same settings as the web (front-web/src/lib/accessibility.ts). */
export const TEXT_SIZES = [100, 115, 130] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

export const CONTRAST_MODES = ['normal', 'high'] as const;
export type ContrastMode = (typeof CONTRAST_MODES)[number];

export const COLOR_BLIND_MODES = ['none', 'protanopia', 'deuteranopia', 'tritanopia', 'achromatopsia'] as const;
export type ColorBlindMode = (typeof COLOR_BLIND_MODES)[number];

export type A11ySettings = {
    textSize: TextSize;
    contrast: ContrastMode;
    colorBlind: ColorBlindMode;
};

export const DEFAULT_A11Y: A11ySettings = { textSize: 100, contrast: 'normal', colorBlind: 'none' };

/** Stored as `<textSize>-<contrast>-<colorBlind>`, e.g. `115-high-deuteranopia` (same shape as the web cookie). */
export function serializeA11y({ textSize, contrast, colorBlind }: A11ySettings): string {
    return `${textSize}-${contrast}-${colorBlind}`;
}

/** Unknown or damaged parts fall back to their default one by one. */
export function parseA11y(value: string | null | undefined): A11ySettings {
    const [rawSize, rawContrast, rawColorBlind] = (value ?? '').split('-');
    return {
        textSize: TEXT_SIZES.find((size) => String(size) === rawSize) ?? DEFAULT_A11Y.textSize,
        contrast: CONTRAST_MODES.find((mode) => mode === rawContrast) ?? DEFAULT_A11Y.contrast,
        colorBlind: COLOR_BLIND_MODES.find((mode) => mode === rawColorBlind) ?? DEFAULT_A11Y.colorBlind,
    };
}

export function isA11yCustomized(settings: A11ySettings): boolean {
    return serializeA11y(settings) !== serializeA11y(DEFAULT_A11Y);
}

/** The shades the app uses, from front-web/src/app/accessibility.css (oklch converted to sRGB). */
type Swatch = {
    orange: { 300: string; 400: string; 500: string; 600: string; 700: string };
    red: { 400: string; 600: string };
    blue: { 600: string };
    green: { 400: string; 700: string };
    amber: { 400: string; 700: string };
};

const ORANGE = { 300: '#ffb86a', 400: '#ff8904', 500: '#ff6900', 600: '#f54900', 700: '#ca3500' };
const ORANGE_HIGH = { 300: '#ff6900', 400: '#f54900', 500: '#ca3500', 600: '#9f2d00', 700: '#7e2a0c' };

const SWATCHES: Record<ColorBlindMode, Swatch> = {
    none: {
        orange: { 300: '#ffb86a', 400: '#ff8d3a', 500: '#ff7a1a', 600: '#ea6a0c', 700: '#c2410c' },
        red: { 400: '#f87171', 600: '#e7000b' },
        blue: { 600: '#155dfc' },
        green: { 400: '#4ade80', 700: '#15803d' },
        amber: { 400: '#fbbf24', 700: '#b45309' },
    },
    protanopia: {
        orange: ORANGE,
        red: { 400: '#e60076', 600: '#a3004c' },
        blue: { 600: '#7f22fe' },
        green: { 400: '#53eafd', 700: '#0092b8' },
        amber: { 400: '#ffdf20', 700: '#d08700' },
    },
    deuteranopia: {
        orange: { 300: '#ff8904', 400: '#ff6900', 500: '#f54900', 600: '#ca3500', 700: '#9f2d00' },
        red: { 400: '#f4a8ff', 600: '#e12afb' },
        blue: { 600: '#432dd7' },
        green: { 400: '#009689', 700: '#0b4f4a' },
        amber: { 400: '#ffdf20', 700: '#d08700' },
    },
    tritanopia: {
        orange: { 300: '#ff6900', 400: '#f54900', 500: '#ca3500', 600: '#9f2d00', 700: '#7e2a0c' },
        red: { 400: '#c27aff', 600: '#9810fa' },
        blue: { 600: '#372aac' },
        green: { 400: '#74d4ff', 700: '#0084d1' },
        amber: { 400: '#ffdf20', 700: '#d08700' },
    },
    achromatopsia: {
        orange: ORANGE,
        red: { 400: '#f6339a', 600: '#c6005c' },
        blue: { 600: '#312c85' },
        green: { 400: '#46ecd5', 700: '#009689' },
        amber: { 400: '#fef9c2', 700: '#fdc700' },
    },
};

/** Reinforced contrast only darkens the shades of the light theme; the dark theme keeps the palette above. */
const HIGH_CONTRAST_LIGHT: Record<ColorBlindMode, Swatch> = {
    none: {
        orange: ORANGE_HIGH,
        red: { 400: '#e7000b', 600: '#9f0712' },
        blue: { 600: '#193cb8' },
        green: { 400: '#00a63e', 700: '#0d542b' },
        amber: { 400: '#e17100', 700: '#7b3306' },
    },
    protanopia: {
        orange: ORANGE_HIGH,
        red: { 400: '#a3004c', 600: '#510424' },
        blue: { 600: '#5d0ec0' },
        green: { 400: '#00b8db', 700: '#005f78' },
        amber: { 400: '#f0b100', 700: '#894b00' },
    },
    deuteranopia: {
        orange: { 300: '#f54900', 400: '#ca3500', 500: '#9f2d00', 600: '#7e2a0c', 700: '#441306' },
        red: { 400: '#e12afb', 600: '#a800b7' },
        blue: { 600: '#312c85' },
        green: { 400: '#005f5a', 700: '#022f2e' },
        amber: { 400: '#f0b100', 700: '#894b00' },
    },
    tritanopia: {
        orange: { 300: '#ca3500', 400: '#9f2d00', 500: '#7e2a0c', 600: '#441306', 700: '#441306' },
        red: { 400: '#9810fa', 600: '#6e11b0' },
        blue: { 600: '#1e1a4d' },
        green: { 400: '#00a6f4', 700: '#00598a' },
        amber: { 400: '#f0b100', 700: '#894b00' },
    },
    achromatopsia: {
        orange: ORANGE_HIGH,
        red: { 400: '#c6005c', 600: '#861043' },
        blue: { 600: '#1e1a4d' },
        green: { 400: '#00bba7', 700: '#005f5a' },
        amber: { 400: '#ffdf20', 700: '#d08700' },
    },
};

/** Sample dots per colour-vision mode, shown in the settings panel (brand, live, done, scheduled, warning). */
export function swatchPreview(mode: ColorBlindMode): readonly string[] {
    const { orange, red, green, blue, amber } = SWATCHES[mode];
    return [orange[500], red[600], green[700], blue[600], amber[400]];
}

function channel(hex: string, start: number): number {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** WCAG contrast ratio of two `#rrggbb` colours. */
export function contrastRatio(a: string, b: string): number {
    const [low, high] = [a, b]
        .map((hex) => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5))
        .sort((x, y) => x - y);
    return (high + 0.05) / (low + 0.05);
}

/** The more readable of the two label colours over every given fill. */
function readableOn(fills: readonly string[], dark: string, light: string): string {
    const worst = (color: string) => Math.min(...fills.map((fill) => contrastRatio(color, fill)));
    return worst(dark) >= worst(light) ? dark : light;
}

function rgba(hex: string, alpha: number): string {
    const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Colours of the theme once the accessibility settings are applied. With the default
 * settings the very same objects are returned, so memoized styles stay valid.
 */
export function applyAccessibility(
    scheme: ThemeScheme,
    colors: ThemeColors,
    gradient: BrandGradient,
    { contrast, colorBlind }: A11ySettings
): { colors: ThemeColors; gradient: BrandGradient } {
    const high = contrast === 'high';
    if (!high && colorBlind === 'none') return { colors, gradient };

    const light = scheme === 'light';
    const { orange, red, blue, green, amber } = (high && light ? HIGH_CONTRAST_LIGHT : SWATCHES)[colorBlind];
    // The web gradient follows orange-400 -> orange-600 as soon as one of the modes is on.
    const nextGradient: BrandGradient = [orange[400], orange[600]];
    const danger = light ? red[600] : red[400];

    const adapted: ThemeColors = {
        ...colors,
        orange: orange[500],
        orangeDim: orange[600],
        orangeGlow: rgba(orange[500], 0.28),
        orangeSoft: light ? colors.orangeSoft : rgba(orange[500], 0.1),
        orangeText: light ? orange[700] : orange[300],
        // Some palettes are dark enough for the usual dark label to disappear.
        onBrand: readableOn([orange[400], orange[500], orange[600]], colors.onBrand, '#ffffff'),
        live: red[600],
        scheduled: blue[600],
        danger,
        dangerSoft: rgba(danger, 0.12),
        success: light ? green[700] : green[400],
        warning: light ? amber[700] : amber[400],
    };

    if (high) {
        const strong = light ? '#364153' : '#e5e7eb';
        Object.assign(adapted, {
            text: light ? '#000000' : '#ffffff',
            muted: light ? '#1e2939' : '#d1d5dc',
            placeholder: light ? '#364153' : '#d1d5dc',
            border: strong,
            fieldBorder: strong,
            card: colors.cardSolid,
            surface: light ? '#ffffff' : colors.surface,
            tabBar: colors.bg,
        });
    }

    return { colors: adapted, gradient: nextGradient };
}
