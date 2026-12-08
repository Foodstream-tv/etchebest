import { ApiError } from "@/lib/api";
import type { TranslationKey, TranslationValues } from "@/i18n";

// Code of the 429 the API sends when a route's limit is reached (the sign-in, registration, code and reset routes).
export const RATE_LIMITED = "RATE_LIMITED";

/**
 * The message for a request the API refused because of its rate limit, in the user's language and with the wait
 * rounded up to whole minutes, or null when the error is something else.
 */
export function rateLimitedMessage(
  err: unknown,
  t: (key: TranslationKey, values?: TranslationValues) => string,
): string | null {
  if (!(err instanceof ApiError) || err.status !== 429 || err.body?.code !== RATE_LIMITED) return null;
  const seconds = Number(err.body.retryAfterSec);
  const minutes = Math.max(1, Math.ceil((Number.isFinite(seconds) ? seconds : 60) / 60));
  return t("auth.rateLimited", { count: minutes, plural: minutes > 1 ? "s" : "" });
}
