import { formatReplayDate, replayDate } from '../replayDate';

describe('replayDate', () => {
    const now = new Date(2030, 5, 15, 12).getTime();
    const ago = (ms: number) => new Date(now - ms).toISOString();
    const HOUR = 3_600_000;

    it('uses the end of the live, or its creation', () => {
        expect(replayDate({ ended_at: 'e', created_at: 'c' })).toBe('e');
        expect(replayDate({ created_at: 'c' })).toBe('c');
    });

    it('is relative for a week, then a plain date', () => {
        expect(formatReplayDate(ago(2 * HOUR), 'fr', now)).toBe('il y a 2 heures');
        expect(formatReplayDate(ago(25 * HOUR), 'en', now)).toBe('yesterday');
        expect(formatReplayDate(ago(10 * 24 * HOUR), 'fr', now)).toBe('5 juin');
        expect(formatReplayDate(ago(400 * 24 * HOUR), 'en', now)).toContain('2029');
    });

    it('shows nothing for a missing or unreadable date, and a date when the engine has no relative format', () => {
        expect(formatReplayDate(null, 'fr', now)).toBe('');
        expect(formatReplayDate('garbage', 'fr', now)).toBe('');
        const original = Intl.RelativeTimeFormat;
        (Intl as { RelativeTimeFormat?: unknown }).RelativeTimeFormat = undefined;
        expect(formatReplayDate(ago(2 * HOUR), 'fr', now)).toBe('15 juin');
        (Intl as { RelativeTimeFormat?: unknown }).RelativeTimeFormat = original;
    });
});
