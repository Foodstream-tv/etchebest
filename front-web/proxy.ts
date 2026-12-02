import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PROTECTED_PREFIXES = ["/profile", "/studio", "/stream"];
const AUTH_ROUTES = ["/signin", "/signup"];

function isTokenValid(token: string): boolean {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;

    // Decode payload (middle part)
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64").toString("utf-8")
    );

    // Check expiration
    if (payload.exp) {
      const expirationTime = payload.exp * 1000; // Convert to ms
      return Date.now() < expirationTime;
    }

    return true;
  } catch {
    return false;
  }
}

export default function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname === "/track"
  ) {
    return NextResponse.next();
  }

  // If user requested logout explicitly on /signin, clear cookies and allow page load
  if (pathname === "/signin" && req.nextUrl.searchParams.has("logout")) {
    const res = NextResponse.next();
    res.cookies.delete("token");
    res.cookies.delete("auth_token");
    return res;
  }

  const token = req.cookies.get("token")?.value;
  const isLoggedIn = token ? isTokenValid(token) : false;

  // Redirect root
  if (pathname === "/" || pathname === "") {
    if (!isLoggedIn) {
      const url = req.nextUrl.clone();
      url.pathname = "/signin";
      return NextResponse.redirect(url);
    } else {
      const url = req.nextUrl.clone();
      url.pathname = "/home";
      return NextResponse.redirect(url);
    }
  }

  const isProtected = PROTECTED_PREFIXES.some((p) =>
    pathname === p || pathname.startsWith(p + "/")
  );

  const isAuth = AUTH_ROUTES.includes(pathname);

  if (isProtected && !isLoggedIn) {
    const url = req.nextUrl.clone();
    url.pathname = "/signin";
    return NextResponse.redirect(url);
  }

  if (isAuth && isLoggedIn) {
    const url = req.nextUrl.clone();
    url.pathname = "/home";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
