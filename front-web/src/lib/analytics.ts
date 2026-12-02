"use client";

const UTM_KEY = "fs_utm";

export type UtmParams = {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
};

export function captureUtmParams(): UtmParams {
  if (typeof window === "undefined") return {};

  const params = new URLSearchParams(window.location.search);
  const fromUrl: UtmParams = {
    utm_source: params.get("utm_source") || undefined,
    utm_medium: params.get("utm_medium") || undefined,
    utm_campaign: params.get("utm_campaign") || undefined,
  };

  if (fromUrl.utm_source || fromUrl.utm_medium || fromUrl.utm_campaign) {
    try {
      sessionStorage.setItem(UTM_KEY, JSON.stringify(fromUrl));
    } catch {
      // Storage may be unavailable in restricted browsing modes.
    }
    return fromUrl;
  }

  try {
    const saved = sessionStorage.getItem(UTM_KEY);
    return saved ? (JSON.parse(saved) as UtmParams) : {};
  } catch {
    return {};
  }
}

export function trackEvent(
  event: "page_view" | "cta_click",
  extra?: { cta?: string }
): void {
  if (typeof window === "undefined") return;

  const payload = JSON.stringify({
    event,
    path: window.location.pathname,
    ...captureUtmParams(),
    ...extra,
  });

  if (typeof navigator.sendBeacon === "function") {
    navigator.sendBeacon(
      "/track",
      new Blob([payload], { type: "application/json" })
    );
    return;
  }

  void fetch("/track", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    keepalive: true,
  }).catch(() => {
    // Analytics must never interrupt navigation or user actions.
  });
}
