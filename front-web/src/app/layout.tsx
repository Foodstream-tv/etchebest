import type { Metadata } from "next";
import "./globals.css";
import { cookies } from "next/headers";
import { Fraunces, Inter } from "next/font/google";
import { ThemeProvider, type Theme } from "@/components/theme/ThemeProvider";
import { colorSchemeFor, parseThemeCookie } from "@/components/theme/colorScheme";
import AppBackground from "@/components/layout/AppBackground";
import { NotificationProvider } from "@/components/notifications/NotificationProvider";
import NotificationPoller from "@/components/notifications/NotificationPoller";
import ScheduledLiveToast from "@/components/notifications/ScheduledLiveToast";
import SessionGuard from "@/components/notifications/SessionGuard";
import { LanguageProvider, type Locale } from "@/i18n/LanguageContext";
import { AccessibilityProvider } from "@/components/accessibility/AccessibilityProvider";
import { A11Y_COOKIE, a11yDataAttributes, parseA11y } from "@/lib/accessibility";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
  fallback: ["Georgia", "Times New Roman", "serif"],
});

export const metadata: Metadata = {
  title: "FoodStream",
  description: "Streaming de cuisine en direct",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const chosenTheme = parseThemeCookie(cookieStore.get("theme")?.value);
  const initialTheme: Theme = chosenTheme ?? "light";
  // Declared from the first paint, so that a browser's own dark mode never repaints the chosen theme. The meta tag
  // lives here and not in `generateViewport`: the root layout is kept across client navigations, so the value
  // ThemeProvider sets on a toggle stays, where a prefetched viewport would bring back the old one.
  const colorScheme = colorSchemeFor(initialTheme, chosenTheme !== null);
  const cookieLocale = cookieStore.get("locale")?.value as Locale | undefined;
  const initialLocale: Locale = cookieLocale === "en" ? "en" : "fr";

  const initialA11y = parseA11y(cookieStore.get(A11Y_COOKIE)?.value);

  return (
    <html
      lang={initialLocale}
      {...a11yDataAttributes(initialA11y)}
      className={`${inter.variable} ${fraunces.variable} ${initialTheme === "dark" ? "dark" : ""}`}
      style={{ colorScheme }}
    >
      <head>
        <meta name="color-scheme" content={colorScheme} />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-screen text-gray-900 dark:text-gray-50"
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-9999 focus:rounded-xl focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-gray-900 focus:shadow-lg dark:focus:bg-[#1f1712] dark:focus:text-white"
        >
          Aller au contenu principal
        </a>

        <ThemeProvider initialTheme={initialTheme} initialChosen={chosenTheme !== null}>
          <LanguageProvider initialLocale={initialLocale}>
            <AccessibilityProvider initialSettings={initialA11y}>
              <NotificationProvider>
                <SessionGuard />
                <NotificationPoller />
                <ScheduledLiveToast />
                <AppBackground>{children}</AppBackground>
              </NotificationProvider>
            </AccessibilityProvider>
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}