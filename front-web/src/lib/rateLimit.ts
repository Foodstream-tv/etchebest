import { ApiError } from "@/lib/api";
import type { TranslationKey, TranslationValues } from "@/i18n";

// Code of the 429 the API sends when a route's limit is reached (the sign-in, registration, code and reset routes).
export const RATE_LIMITED = "RATE_LIMITED";

// The `error` the API puts in the URL when it sends the browser back from a Google sign-in refused by its limit
// (the wait, in seconds, is in `retryAfterSec`).
export const RATE_LIMITED_CALLBACK_ERROR = "rate_limited";

type Translate = (key: TranslationKey, values?: TranslationValues) => string;

function waitInMinutes(seconds: number, t: Translate): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  return t("auth.rateLimited", { count: minutes, plural: minutes > 1 ? "s" : "" });
}

/**
 * The message for a request the API refused because of its rate limit, in the user's language and with the wait
 * rounded up to whole minutes, or null when the error is something else.
 */
export function rateLimitedMessage(err: unknown, t: Translate): string | null {
  if (!(err instanceof ApiError) || err.status !== 429 || err.body?.code !== RATE_LIMITED) return null;
  const seconds = Number(err.body.retryAfterSec);
  return waitInMinutes(Number.isFinite(seconds) ? seconds : 60, t);
}

// The longest wait the API asks for on the Google sign-in (its window is 10 minutes): past that, a URL's value was
// not written by the API, and the page does not repeat it.
const MAX_CALLBACK_WAIT_SEC = 3600;

/**
 * The message for a Google sign-in the API refused because of its rate limit, from the `retryAfterSec` of the URL:
 * the wait in whole minutes, or a plain "wait a moment" when the URL gives no usable wait.
 */
export function rateLimitedCallbackMessage(retryAfterSec: string | null, t: Translate): string {
  const seconds = Number(retryAfterSec);
  if (!retryAfterSec || !Number.isFinite(seconds) || seconds <= 0 || seconds > MAX_CALLBACK_WAIT_SEC) {
    return t("auth.rateLimitedGeneric");
  }
  return waitInMinutes(seconds, t);
}
