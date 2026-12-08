"use client";

import { useState } from "react";
import { useI18n } from "@/i18n";
import { apiFetch } from "@/lib/api";
import { rateLimitedMessage } from "@/lib/rateLimit";

export function useAuthSubmit<TResponse = unknown>() {
  const { t } = useI18n();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(path: string, payload: unknown): Promise<TResponse> {
    setLoading(true);
    setError(null);
    try {
      // Silent: a refused form (wrong password, email taken…) is shown to the user, not logged as an error.
      const res = await apiFetch<TResponse | { data: TResponse }>(path, {
        method: "POST",
        body: JSON.stringify(payload),
        silent: true,
      });

      return (res && typeof res === "object" && "data" in res ? res.data : res) as TResponse;
    } catch (err) {
      setError(rateLimitedMessage(err, t) ?? ((err instanceof Error && err.message) || "Une erreur est survenue"));
      throw err;
    } finally {
      setLoading(false);
    }
  }

  return { submit, loading, error, setError };
}
