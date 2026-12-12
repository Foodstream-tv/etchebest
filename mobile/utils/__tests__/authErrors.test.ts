import { ApiError } from '@/services/http';
import { rateLimitedMessage } from '@/utils/authErrors';

// A translator that shows what it was asked, whatever the language.
const t = (key: string, values?: Record<string, string | number>) => `${key}${values ? JSON.stringify(values) : ''}`;

describe('rateLimitedMessage', () => {
    it('gives the wait in whole minutes, rounded up', () => {
        expect(rateLimitedMessage(new ApiError('x', 429, { retryAfterSec: 600 }), t)).toBe('auth.rateLimited{"count":10,"plural":"s"}');
        expect(rateLimitedMessage(new ApiError('x', 429, { retryAfterSec: 61 }), t)).toBe('auth.rateLimited{"count":2,"plural":"s"}');
    });

    it('never says zero minutes and uses the singular for one', () => {
        expect(rateLimitedMessage(new ApiError('x', 429, { retryAfterSec: 1 }), t)).toBe('auth.rateLimited{"count":1,"plural":""}');
        expect(rateLimitedMessage(new ApiError('x', 429, { retryAfterSec: 60 }), t)).toBe('auth.rateLimited{"count":1,"plural":""}');
    });

    it('asks to wait a moment when the server gives no delay', () => {
        expect(rateLimitedMessage(new ApiError('x', 429, null), t)).toBe('auth.rateLimitedGeneric');
        expect(rateLimitedMessage(new ApiError('x', 429, { retryAfterSec: 'soon' }), t)).toBe('auth.rateLimitedGeneric');
        expect(rateLimitedMessage(new ApiError('x', 429, { retryAfterSec: 0 }), t)).toBe('auth.rateLimitedGeneric');
    });

    it('is null for anything that is not a 429', () => {
        expect(rateLimitedMessage(new ApiError('x', 401, { retryAfterSec: 60 }), t)).toBeNull();
        expect(rateLimitedMessage(new Error('x'), t)).toBeNull();
        expect(rateLimitedMessage(undefined, t)).toBeNull();
    });
});
