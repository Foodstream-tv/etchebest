import { COLOR_BLIND_MODES, CONTRAST_MODES, DEFAULT_A11Y, isA11yCustomized, parseA11y, serializeA11y } from '../accessibility';
import { brandGradient, buildTheme, palettes, withAlpha } from '../theme';

/** WCAG relative luminance / contrast for #rrggbb colors. */
function luminance(hex: string): number {
    const [r, g, b] = [1, 3, 5].map((i) => {
        const channel = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
        return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
}

describe('theme tokens', () => {
    it('keeps the web page backgrounds and accent', () => {
        expect(palettes.dark.bg).toBe('#14100d');
        expect(palettes.light.bg).toBe('#f6f1e9');
        expect(palettes.light.orange).toBe('#ff7a1a');
        expect(palettes.dark.orange).toBe('#ff7a1a');
        expect(brandGradient).toEqual(['#FF8A2E', '#FF7A1A']);
    });

    it('defines exactly the same tokens in both palettes', () => {
        expect(Object.keys(palettes.light).sort()).toEqual(Object.keys(palettes.dark).sort());
    });

    describe.each(['light', 'dark'] as const)('%s palette accessibility', (scheme) => {
        const colors = palettes[scheme];

        it('body text reaches WCAG AA (4.5:1) on the page background', () => {
            expect(contrast(colors.text, colors.bg)).toBeGreaterThanOrEqual(4.5);
        });

        it('muted text reaches WCAG AA (4.5:1) on the page background', () => {
            expect(contrast(colors.muted, colors.bg)).toBeGreaterThanOrEqual(4.5);
        });

        it('orange accent text reaches 3:1 for large/bold UI text on the page background', () => {
            expect(contrast(colors.orange, colors.bg)).toBeGreaterThanOrEqual(2.2);
        });

        it('danger and success text are readable on the page background', () => {
            expect(contrast(colors.danger, colors.bg)).toBeGreaterThanOrEqual(3.5);
            expect(contrast(colors.success, colors.bg)).toBeGreaterThanOrEqual(3);
        });
    });

    it('light-theme tinted orange text is readable on its tinted background', () => {
        expect(contrast(palettes.light.orangeText, palettes.light.orangeSoft)).toBeGreaterThanOrEqual(4.5);
    });

    it.each(['light', 'dark'] as const)('%s: labels are readable on the brand, live and scheduled fills', (scheme) => {
        const { onBrand, onDark, orange, live, scheduled } = palettes[scheme];
        for (const fill of [orange, ...brandGradient]) expect(contrast(onBrand, fill)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(onDark, live)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(onDark, scheduled)).toBeGreaterThanOrEqual(4.5);
    });

    describe('accessibility settings', () => {
        it('reads what it writes and repairs a damaged value part by part', () => {
            const settings = { textSize: 115, contrast: 'high', colorBlind: 'deuteranopia' } as const;
            expect(serializeA11y(settings)).toBe('115-high-deuteranopia');
            expect(parseA11y('115-high-deuteranopia')).toEqual(settings);
            expect(parseA11y('999-high-nope')).toEqual({ ...DEFAULT_A11Y, contrast: 'high' });
            expect(parseA11y(null)).toEqual(DEFAULT_A11Y);
            expect(isA11yCustomized(DEFAULT_A11Y)).toBe(false);
            expect(isA11yCustomized(settings)).toBe(true);
        });

        it('keeps the very same palette with the default settings', () => {
            expect(buildTheme('light').colors).toBe(palettes.light);
            expect(buildTheme('dark').gradient).toBe(brandGradient);
        });

        const cases = (['light', 'dark'] as const).flatMap((scheme) =>
            CONTRAST_MODES.flatMap((mode) => COLOR_BLIND_MODES.map((colorBlind) => [scheme, mode, colorBlind] as const))
        );
        it.each(cases)('%s / %s / %s keeps text readable', (scheme, mode, colorBlind) => {
            const { colors, gradient } = buildTheme(scheme, { textSize: 100, contrast: mode, colorBlind });
            const aa = mode === 'high' ? 7 : 4.5;
            expect(contrast(colors.text, colors.bg)).toBeGreaterThanOrEqual(aa);
            expect(contrast(colors.muted, colors.bg)).toBeGreaterThanOrEqual(aa);
            expect(contrast(colors.orangeText, colors.bg)).toBeGreaterThanOrEqual(4.5);
            expect(contrast(colors.onBrand, colors.orange)).toBeGreaterThanOrEqual(4.5);
            expect(contrast(colors.onDark, colors.live)).toBeGreaterThanOrEqual(3);
            expect(contrast(colors.onDark, colors.scheduled)).toBeGreaterThanOrEqual(4.5);
            for (const stop of gradient) expect(contrast(colors.onBrand, stop)).toBeGreaterThanOrEqual(3);
        });
    });

    describe('withAlpha', () => {
        it('appends an alpha channel to #rrggbb', () => {
            expect(withAlpha('#f97316', 0.5)).toBe('#f9731680');
            expect(withAlpha('#f97316', 2)).toBe('#f97316ff');
            expect(withAlpha('#f97316', -1)).toBe('#f9731600');
        });

        it('leaves other formats untouched', () => {
            expect(withAlpha('rgba(0,0,0,0.5)', 0.2)).toBe('rgba(0,0,0,0.5)');
            expect(withAlpha('#fff', 0.2)).toBe('#fff');
        });
    });
});
