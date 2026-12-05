/* eslint-disable jsx-a11y/role-supports-aria-props */
"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  ChevronDown,
  Search,
  Video,
  X,
} from "lucide-react";

import AccessibilityButton from "@/components/accessibility/AccessibilityButton";
import { globalSearch, type SearchResponse } from "@/lib/search";
import { useAuth } from "@/lib/useAuth";

import { useI18n } from "@/i18n/LanguageContext";

type NavItem = {
  label: string;
  href: string;
};

function cx(...classes: Array<string | false | undefined | null>) {
  return classes.filter(Boolean).join(" ");
}

function initialsOf(name?: string, email?: string) {
  return (name || email || "?")
    .split(" ")
    .map((part) => part[0]?.toUpperCase())
    .slice(0, 2)
    .join("");
}

export default function AppTopNav() {
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<SearchResponse | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  // Below md the search field is not in the bar: an icon opens it over the bar.
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [failedProfileImage, setFailedProfileImage] = useState(false);
  const [failedSearchImages, setFailedSearchImages] = useState<Set<string>>(
    new Set()
  );

  const searchRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchButtonRef = useRef<HTMLButtonElement | null>(null);
  const pathname = usePathname();
  const { user, ready, token } = useAuth();
  const { t } = useI18n();

  // Navigating (a result, the back button) closes the search: the bar outlives the page it sits on.
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    if (mobileSearchOpen) {
      setSearch("");
      setResults(null);
    }
    setMobileSearchOpen(false);
    setSearchOpen(false);
  }

  const navItems: NavItem[] = [
    { label: t("nav.home"), href: "/home" },
    { label: t("nav.lives"), href: "/watch" },
    { label: t("nav.shop"), href: "/shop" },
    { label: t("nav.replays"), href: "/replays" },
  ];

  // An empty query is handled in onChange: here, only search.
  useEffect(() => {
    if (!search.trim()) return;

    let stale = false;
    const timeout = window.setTimeout(async () => {
      try {
        const res = await globalSearch(search.trim(), token ?? undefined);
        if (stale) return;
        setResults(res);
        setSearchOpen(true);
      } catch {
        if (stale) return;
        setResults(null);
        setSearchOpen(false);
      }
    }, 250);

    return () => {
      stale = true;
      window.clearTimeout(timeout);
    };
  }, [search, token]);

  // Reaching md with the field open over the bar puts it back in the bar.
  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px)");
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setMobileSearchOpen(false);
    };
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const handleMouseDown = (event: MouseEvent) => {
      if (
        searchRef.current &&
        !searchRef.current.contains(event.target as Node)
      ) {
        setSearchOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSearchOpen(false);
      }
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const hasResults =
    Boolean(results?.users?.length) || Boolean(results?.lives?.length);

  // Leaving the search by a result: the dropdown and, on a phone, the field over the bar both close.
  const handleResultClick = () => {
    setSearchOpen(false);
    if (mobileSearchOpen) {
      setMobileSearchOpen(false);
      setSearch("");
      setResults(null);
    }
  };

  // The field is shown by the state, but iOS only raises the keyboard for a focus made during the tap itself:
  // the state is flushed first so the field exists when it is focused.
  const openMobileSearch = () => {
    flushSync(() => setMobileSearchOpen(true));
    searchInputRef.current?.focus();
  };

  const closeMobileSearch = () => {
    // Flushed before the focus: while the bar is inert the icon cannot take it.
    flushSync(() => {
      setMobileSearchOpen(false);
      setSearchOpen(false);
      setSearch("");
      setResults(null);
    });
    searchButtonRef.current?.focus();
  };

  return (
    <header className="sticky top-0 z-50 border-b border-black/5 bg-[#f6f1e9]/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#14100d]/80">
      <div className="mx-auto w-full px-4 sm:px-6 lg:max-w-[1400px] xl:max-w-[1600px]">
        <div className="relative flex h-16 items-center gap-3">
          <Link
            href="/home"
            aria-label={t("nav.homeAria")}
            inert={mobileSearchOpen}
            className="group flex items-center gap-3"
          >
            <div className="relative h-10 w-12 transition-transform group-hover:scale-105">
              <Image
                src="/images/logo-cloche.png"
                alt=""
                fill
                sizes="48px"
                className="object-contain"
                priority
                aria-hidden="true"
              />
            </div>

            <span className="font-display hidden text-2xl font-semibold tracking-tight text-[#1f1711] dark:text-[#f5ede0] sm:block">
              Foodstream
            </span>
          </Link>

          <nav
            className="hidden items-center gap-2 pl-2 md:flex"
            aria-label={t("nav.mainNavAria")}
          >
            {navItems.map((item) => {
              const active =
                item.href === "/home"
                  ? pathname === "/home"
                  : pathname?.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "rounded-full px-3 py-1.5 text-sm font-semibold transition",
                    active
                      ? "bg-gray-900 text-white shadow-sm dark:bg-white dark:text-neutral-900"
                      : "text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-white/10 dark:hover:text-white"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div
            ref={searchRef}
            className={cx(
              mobileSearchOpen
                ? "absolute -inset-x-4 top-0 z-10 flex h-16 items-center gap-2 bg-[#f6f1e9] px-4 sm:-inset-x-6 sm:px-6 md:static md:z-auto md:mx-auto md:block md:h-auto md:w-full md:max-w-xl md:bg-transparent md:px-0 dark:bg-[#14100d] dark:md:bg-transparent"
                : "mx-auto hidden w-full md:block md:max-w-xl"
            )}
          >
            <div className="static min-w-0 flex-1 md:relative md:flex-none">
              <form
                role="search"
                className="relative flex items-center gap-2 rounded-2xl bg-white px-3.5 py-2.5 shadow-sm ring-1 ring-black/15 transition focus-within:ring-2 focus-within:ring-[#ff7a1a]/60 dark:bg-[#f5ede0]/[0.10] dark:shadow-none dark:ring-[#f5ede0]/25 dark:focus-within:bg-[#f5ede0]/[0.14]"
                onSubmit={(event) => event.preventDefault()}
              >
                <Search
                  className="h-4 w-4 text-gray-500 dark:text-[#f5ede0]/70"
                  aria-hidden="true"
                />

                <label htmlFor="top-nav-search" className="sr-only">
                  {t("nav.searchAria")}
                </label>

                <input
                  ref={searchInputRef}
                  id="top-nav-search"
                  name="q"
                  value={search}
                  onChange={(event) => {
                    const next = event.target.value;
                    setSearch(next);
                    if (!next.trim()) {
                      setResults(null);
                      setSearchOpen(false);
                    }
                  }}
                  onFocus={() => {
                    if (results) setSearchOpen(true);
                  }}
                  onKeyDown={(event) => {
                    // First Escape closes the results, the next one the field.
                    if (event.key === "Escape" && mobileSearchOpen && !searchOpen) closeMobileSearch();
                  }}
                  placeholder={t("nav.searchPlaceholder")}
                  autoComplete="off"
                  aria-expanded={searchOpen}
                  aria-controls="top-nav-search-results"
                  className="w-full bg-transparent text-sm outline-none placeholder:text-gray-500 dark:placeholder:text-[#f5ede0]/55"
                />
              </form>

              {searchOpen && results ? (
                <div
                  id="top-nav-search-results"
                  role="region"
                  aria-label={t("nav.searchResultsAria")}
                  className="absolute left-0 right-0 top-[110%] z-50 max-h-[calc(100dvh-5rem)] overflow-y-auto rounded-3xl max-md:mx-4 border border-black/5 bg-white shadow-2xl dark:border-white/10 dark:bg-neutral-950"
                >
                  {hasResults ? (
                    <>
                      {results.users && results.users.length > 0 ? (
                        <div className="p-2">
                          <p className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-gray-400">
                            {t("nav.chefs")}
                          </p>

                          {results.users.map((chef) => {
                            const chefName =
                              chef.username || "Chef FoodStream";

                            return (
                              <Link
                                key={chef.id}
                                href={`/profile/${chef.id}`}
                                onClick={handleResultClick}
                                className="flex items-center gap-3 rounded-2xl px-3 py-2 transition hover:bg-orange-50 dark:hover:bg-white/5"
                              >
                                <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full bg-gray-200 dark:bg-white/10">
                                  {chef.profileImageUrl &&
                                  !failedSearchImages.has(chef.id) ? (
                                    <Image
                                      src={chef.profileImageUrl}
                                      alt={`Photo de profil de ${chefName}`}
                                      fill
                                      sizes="40px"
                                      className="object-cover"
                                      onError={() => {
                                        setFailedSearchImages(
                                          (prev) => new Set([...prev, chef.id])
                                        );
                                      }}
                                    />
                                  ) : (
                                    <div
                                      className="grid h-full w-full place-items-center text-sm font-bold"
                                      aria-hidden="true"
                                    >
                                      {initialsOf(chef.username)}
                                    </div>
                                  )}
                                </div>

                                <div>
                                  <p className="text-sm font-semibold text-gray-900 dark:text-white">
                                    {chefName}
                                  </p>

                                  <p className="text-xs text-gray-500">
                                    {t("nav.chefRole")}
                                  </p>
                                </div>
                              </Link>
                            );
                          })}
                        </div>
                      ) : null}

                      {results.lives && results.lives.length > 0 ? (
                        <div className="border-t border-black/5 p-2 dark:border-white/10">
                          <p className="px-3 py-2 text-xs font-bold uppercase tracking-wide text-gray-400">
                            {t("nav.lives")}
                          </p>

                          {results.lives.map((live) => (
                            <Link
                              key={live.id}
                              href={`/watch/${encodeURIComponent(live.room_id)}`}
                              onClick={handleResultClick}
                              className="flex items-center gap-3 rounded-2xl px-3 py-2 transition hover:bg-orange-50 dark:hover:bg-white/5"
                            >
                              <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-xl bg-gray-200 dark:bg-white/10">
                                {live.thumbnail_url ? (
                                  <Image
                                    src={live.thumbnail_url}
                                    alt={`Miniature du live ${
                                      live.title || t("nav.untitledLive")
                                    }`}
                                    fill
                                    sizes="64px"
                                    unoptimized
                                    className="object-cover"
                                  />
                                ) : null}
                              </div>

                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">
                                  {live.title || t("nav.untitledLive")}
                                </p>

                                {live.dish_name ? (
                                  <p className="text-xs text-gray-500">
                                    {live.dish_name}
                                  </p>
                                ) : null}
                              </div>
                            </Link>
                          ))}
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <p className="p-4 text-sm text-gray-500 dark:text-gray-400">
                      {t("nav.noResults")}
                    </p>
                  )}
                </div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={closeMobileSearch}
              aria-label={t("nav.searchClose")}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-gray-700 transition hover:bg-black/5 md:hidden dark:text-gray-200 dark:hover:bg-white/10"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="ml-auto flex items-center gap-2" inert={mobileSearchOpen}>
            <button
              ref={searchButtonRef}
              type="button"
              onClick={openMobileSearch}
              aria-label={t("nav.searchAria")}
              aria-expanded={mobileSearchOpen}
              aria-controls="top-nav-search"
              className="grid h-11 w-11 place-items-center rounded-full text-gray-700 transition hover:bg-black/5 md:hidden dark:text-gray-200 dark:hover:bg-white/10"
            >
              <Search className="h-5 w-5" aria-hidden="true" />
            </button>

            <AccessibilityButton />

            <Link
              href="/studio"
              className="hidden items-center gap-2 rounded-xl bg-orange-500 px-3 py-2 text-sm font-semibold text-[#1a0f05] shadow-sm hover:bg-orange-600 md:inline-flex"
            >
              <Video className="h-4 w-4" aria-hidden="true" />
              {t("nav.studio")}
            </Link>

            {ready && !user ? (
              <Link
                href="/signin"
                className="rounded-xl bg-[#ff7a1a] px-4 py-2 text-sm font-bold text-[#1a0f05] shadow-sm hover:bg-[#ea6a0c] transition"
              >
                {t("nav.signin")}
              </Link>
            ) : (
              <Link
                href="/profile"
                aria-label={t("nav.openProfileAria")}
                className="group flex items-center gap-2 rounded-full px-2 py-1 transition hover:bg-gray-100 dark:hover:bg-white/10"
                title={t("nav.myProfile")}
              >
                <div className="relative h-10 w-10 overflow-hidden rounded-full ring-1 ring-black/10 transition group-hover:ring-orange-500/40 dark:ring-white/10">
                  {!ready ? (
                    <div
                      className="h-full w-full animate-pulse bg-gray-200 dark:bg-white/10"
                      aria-hidden="true"
                    />
                  ) : user?.profileImageUrl && !failedProfileImage ? (
                    <Image
                      src={user.profileImageUrl}
                      alt={`Photo de profil de ${
                        user.username || user.email || "l'utilisateur"
                      }`}
                      fill
                      sizes="40px"
                      className="object-cover"
                      onError={() => setFailedProfileImage(true)}
                    />
                  ) : (
                    <div
                      className="grid h-full w-full place-items-center bg-gray-200 text-sm font-bold text-gray-700 dark:bg-white/10 dark:text-gray-200"
                      aria-hidden="true"
                    >
                      {initialsOf(user?.username, user?.email)}
                    </div>
                  )}
                </div>

                <ChevronDown
                  className="h-4 w-4 text-gray-500 transition group-hover:text-orange-500"
                  aria-hidden="true"
                />
              </Link>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}