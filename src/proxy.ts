import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic gate only: visitors with no session cookie get a real HTTP
 * redirect instead of a streamed one. This is NOT the authorization check —
 * every layout, page, server action and route handler verifies the session
 * and permissions against the database (see src/lib/auth/session.ts).
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has("nx_session")) return NextResponse.next();

  const { pathname } = request.nextUrl;
  const url = request.nextUrl.clone();
  url.search = "";

  if (pathname.startsWith("/account")) {
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
  } else {
    url.pathname = "/team-login";
  }
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/admin/:path*", "/staff/:path*", "/account/:path*"],
};
