"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Mail } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/useAuth";
import { useAuthSubmit } from "@/lib/useAuthSubmit";
import { apiFetch, ApiError } from "@/lib/api";
import {
  RATE_LIMITED_CALLBACK_ERROR,
  rateLimitedCallbackMessage,
  rateLimitedMessage,
} from "@/lib/rateLimit";
import { BANNED_ERROR, formatBanMessage, SESSION_TOKEN } from "@/lib/session";
import { trackEvent } from "@/lib/analytics";
import { useI18n } from "@/i18n";
import AuthCard from "@/components/auth/AuthCard";
import TextField from "@/components/auth/TextField";
import PasswordField from "@/components/auth/PasswordField";
import OAuthButton from "@/components/auth/OAuthButton";

// The API refuses shorter passwords (binding min=8 on /login and /register).
const PASSWORD_MIN_LENGTH = 8;

type LoginResponse = {
  token: string;
};

type MeResponse = {
  id: string;
  email: string;
  username?: string;
  firstName?: string;
  lastName?: string;
  profileImageUrl?: string;
};

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export default function SignInPage() {
  const router = useRouter();
  const params = useSearchParams();
  const callbackError = params.get("error");
  const resetSuccess = params.get("reset") === "success";
  const { t, locale } = useI18n();
  // A Google sign-in refused by the API's rate limit says how long to wait; any other failure is reported as one.
  const callbackErrorMessage =
    callbackError === RATE_LIMITED_CALLBACK_ERROR
      ? rateLimitedCallbackMessage(params.get("retryAfterSec"), t)
      : t("auth.signin.externalAuthError");

  const { setAuth } = useAuth();
  const { submit, loading, error, setError } = useAuthSubmit<LoginResponse>();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [unverifiedInfo, setUnverifiedInfo] = useState<{ userId?: string; email?: string } | null>(null);

  const hasError = Boolean(error || callbackError);

  const canSubmit = useMemo(() => {
    return isValidEmail(email) && password.length >= 1;
  }, [email, password]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setUnverifiedInfo(null);

    if (!isValidEmail(email)) {
      setError(t("auth.signin.invalidEmail"));
      return;
    }

    if (!password.trim()) {
      setError(t("auth.signin.emptyPassword"));
      return;
    }

    // Same rule as the API: a shorter password cannot belong to any account.
    if (password.length < PASSWORD_MIN_LENGTH) {
      setError(t("auth.signin.passwordTooShort", { min: PASSWORD_MIN_LENGTH }));
      return;
    }

    try {
      const login = await submit("/login", {
        email: email.trim().toLowerCase(),
        password,
        rememberMe,
      });

      if (!login?.token) {
        setError(t("auth.signin.serverError"));
        return;
      }

      const user = await apiFetch<MeResponse>("/users/me", {
        method: "GET",
        token: SESSION_TOKEN,
      });

      if (!user?.id) {
        setError(t("auth.signin.fetchProfileError"));
        return;
      }

      setAuth(
        { user },
        rememberMe
      );

      router.replace("/home");
    } catch (err) {
      // Refusals from the API are expected and shown below; only log what is not one (network, bug…).
      if (!(err instanceof ApiError)) {
        console.error("Login error:", err);
      }

      if (
        err instanceof ApiError &&
        err.status === 403 &&
        err.body?.code === "ACCOUNT_NOT_VERIFIED"
      ) {
        setUnverifiedInfo({
          userId: err.body?.userId,
          email: err.body?.email || email,
        });
        setError(t("auth.signin.notVerified"));
        return;
      }

      if (
        err instanceof ApiError &&
        err.status === 403 &&
        err.body?.error === BANNED_ERROR
      ) {
        setError(formatBanMessage(err.body?.bannedUntil, locale));
        return;
      }

      const limited = rateLimitedMessage(err, t);
      if (limited) {
        setError(limited);
        return;
      }

      // 400: the API rejected the credentials' format (e.g. too short), which a sign-in form reports as wrong credentials.
      if (err instanceof ApiError && (err.status === 401 || err.status === 400)) {
        setError(t("auth.signin.invalidCreds"));
        return;
      }

      setError(t("auth.signin.genericError"));
    }
  }

  return (
    <AuthCard
      label={t("auth.signin.label")}
      title={t("auth.signin.title")}
      subtitle={t("auth.signin.subtitle")}
      bottomText={t("auth.signin.noAccount")}
      bottomLinkHref="/signup"
      bottomLinkLabel={t("auth.signin.signupLink")}
      onBottomLinkClick={() => trackEvent("cta_click", { cta: "signin_to_signup" })}
    >
      {resetSuccess ? (
        <div
          role="status"
          aria-live="polite"
          className="mb-4 rounded-2xl border border-green-500/20 bg-green-500/10 px-4 py-3 text-sm text-green-700 dark:text-green-300"
        >
          {t("auth.reset.success")}
        </div>
      ) : null}

      <form onSubmit={onSubmit} className="space-y-4">
        <TextField
          icon={Mail}
          value={email}
          onChange={setEmail}
          placeholder={t("auth.signin.emailPlaceholder")}
          type="email"
          autoComplete="email"
          required
          disabled={loading}
          aria-describedby={hasError ? "signin-error" : undefined}
        />

        <div>
          <PasswordField
            value={password}
            onChange={setPassword}
            placeholder={t("auth.signin.passwordPlaceholder")}
            autoComplete="current-password"
            disabled={loading}
            aria-describedby={hasError ? "signin-error signin-password-hint" : "signin-password-hint"}
          />
          <p id="signin-password-hint" className="mt-1.5 px-1 text-xs text-gray-500 dark:text-gray-400">
            {t("auth.signin.passwordHint", { min: PASSWORD_MIN_LENGTH })}
          </p>
        </div>

        <div className="flex items-center justify-between text-sm">
          <label className="flex cursor-pointer items-center gap-3 text-gray-600 dark:text-gray-300">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              disabled={loading}
              className="h-4 w-4 rounded border-gray-300 accent-amber-500"
            />
            <span>{t("auth.signin.rememberMe")}</span>
          </label>

          <Link
            href="/forgot-password"
            className="text-xs font-medium text-orange-500 max-md:inline-block max-md:-my-3.5 max-md:py-3.5 transition hover:text-orange-400 hover:underline dark:text-orange-400 dark:hover:text-orange-300"
          >
            {t("auth.signin.forgotPassword")}
          </Link>
        </div>

        {hasError ? (
          <div className="space-y-1">
            <p
              id="signin-error"
              role="alert"
              className="text-sm font-medium text-red-500"
            >
              {error || callbackErrorMessage}
            </p>
            {unverifiedInfo ? (
              <p className="text-xs">
                <Link
                  href={`/verify?userId=${unverifiedInfo.userId || ""}&email=${encodeURIComponent(
                    unverifiedInfo.email || ""
                  )}`}
                  className="font-semibold text-orange-400 hover:text-orange-300 underline"
                >
                  {t("auth.signin.verifyNow")} →
                </Link>
              </p>
            ) : null}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={loading || !canSubmit}
          className="auth-btn-primary"
        >
          {loading ? t("auth.signin.submitting") : t("auth.signin.submit")}
        </button>
      </form>

      <div className="my-5 flex items-center gap-3 text-sm text-gray-500 dark:text-gray-400">
        <span className="h-px flex-1 bg-black/10 dark:bg-white/10" />
        <span>{t("auth.signin.or")}</span>
        <span className="h-px flex-1 bg-black/10 dark:bg-white/10" />
      </div>

      <div className="space-y-3">
        <OAuthButton provider="google" disabled={loading} />
      </div>
    </AuthCard>
  );
}