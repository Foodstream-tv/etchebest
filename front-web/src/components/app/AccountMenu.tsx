"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Languages, LogOut, UserRound } from "lucide-react";

import { useI18n } from "@/i18n/LanguageContext";
import { initialsOf } from "@/components/profile/profileUtils";
import type { User } from "@/lib/useAuth";

type Props = {
  user: User;
  /** Signs out and leaves the page: the menu stays as it is until then. */
  onSignOut: () => Promise<void>;
};

// Each language is named in itself, so that it is found whatever language the page is in.
const LANGUAGES = [
  { code: "fr", name: "Français" },
  { code: "en", name: "English" },
] as const;

const ITEM_CLASS =
  "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-gray-800 transition hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/50 disabled:cursor-default disabled:opacity-60 dark:text-gray-100 dark:hover:bg-white/10";

/** The avatar in the top bar and the account panel it opens (a disclosure: links and buttons, Tab moves through them). */
export default function AccountMenu({ user, onSignOut }: Props) {
  const { t, locale, setLocale } = useI18n();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [failedImage, setFailedImage] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelId = useId();

  // Following a link of the panel (or the back button) closes it: the bar outlives the page.
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      // Back to the avatar only from the panel: focus that is elsewhere on the page stays where it is.
      if (rootRef.current?.contains(document.activeElement)) triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const displayName =
    [user.firstName, user.lastName].filter(Boolean).join(" ") || user.username || user.email;

  const handleSignOut = () => {
    setSigningOut(true);
    void onSignOut();
  };

  return (
    <div
      ref={rootRef}
      className="relative"
      // Tabbing out of the panel closes it, so that it never stays open behind the focus. A click on its text moves the
      // focus nowhere (no relatedTarget) and keeps it open; a click elsewhere is handled by the pointerdown listener.
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (open && next && !event.currentTarget.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={t("nav.accountMenuAria")}
        className="group flex items-center gap-1 rounded-full p-1 pr-2 transition hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/50 dark:hover:bg-white/10"
      >
        <span className="relative h-10 w-10 overflow-hidden rounded-full ring-1 ring-black/10 transition group-hover:ring-orange-500/40 dark:ring-white/10">
          {user.profileImageUrl && !failedImage ? (
            <Image
              src={user.profileImageUrl}
              alt=""
              fill
              sizes="40px"
              className="object-cover"
              onError={() => setFailedImage(true)}
            />
          ) : (
            <span
              className="grid h-full w-full place-items-center bg-gray-200 text-sm font-bold text-gray-700 dark:bg-white/10 dark:text-gray-200"
              aria-hidden="true"
            >
              {initialsOf(user.username, user.email)}
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 text-gray-500 transition group-hover:text-orange-500 dark:text-gray-400 ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          id={panelId}
          className="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-black/10 bg-white p-2 shadow-xl dark:border-white/10 dark:bg-[#1f1712]"
        >
          <div className="border-b border-black/5 px-3 pb-3 pt-2 dark:border-white/10">
            <p className="truncate text-sm font-bold text-gray-950 dark:text-white">{displayName}</p>
            {displayName !== user.email ? (
              <p className="truncate text-xs text-gray-500 dark:text-gray-400">{user.email}</p>
            ) : null}
          </div>

          <div className="space-y-1 py-2">
            <Link href="/profile" className={ITEM_CLASS} onClick={() => setOpen(false)}>
              <UserRound className="h-4 w-4 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" />
              {t("nav.myProfile")}
            </Link>

            <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-2 px-3 py-1">
              <Languages className="h-4 w-4 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" />
              <span id={`${panelId}-language`} className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                {t("profile.preferences.language")}
              </span>
              <div role="group" aria-labelledby={`${panelId}-language`} className="ml-auto flex gap-1">
                {LANGUAGES.map(({ code, name }) => (
                  <button
                    key={code}
                    type="button"
                    lang={code}
                    aria-pressed={locale === code}
                    onClick={() => setLocale(code)}
                    className={`min-h-9 rounded-full px-3 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/50 ${
                      locale === code
                        ? "bg-orange-500 text-[#1a0f05]"
                        : "bg-black/5 text-gray-700 hover:bg-black/10 dark:bg-white/10 dark:text-gray-200 dark:hover:bg-white/15"
                    }`}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="border-t border-black/5 pt-2 dark:border-white/10">
            <button type="button" onClick={handleSignOut} disabled={signingOut} className={ITEM_CLASS}>
              <LogOut className="h-4 w-4 shrink-0 text-gray-500 dark:text-gray-400" aria-hidden="true" />
              {signingOut ? t("nav.signingOut") : t("profile.signout")}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
