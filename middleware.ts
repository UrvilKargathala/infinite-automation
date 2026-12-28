import { NextResponse, type NextRequest } from "next/server";
import { sql } from "@/lib/db";
import { verifySession, SESSION_COOKIE } from "@/lib/session";

/** 401 that also drops the cookie, so the browser can reach /login instead of bouncing back to the dashboard. */
function signedOut() {
  const res = NextResponse.json({ error: "Not signed in" }, { status: 401 });
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === "/api/login") return NextResponse.next();

  const isLoginPage = pathname.startsWith("/login");
  const isApiRoute = pathname.startsWith("/api");
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await verifySession(token) : null;

  if (!session) {
    if (isLoginPage) return NextResponse.next();
    if (isApiRoute) return signedOut();
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  // Every API request re-checks the account, so deactivating or deleting someone cuts them off at once.
  // Pages hold no data of their own, so they skip the query.
  if (isApiRoute) {
    try {
      const rows = await sql`SELECT 1 FROM users WHERE id = ${session.userId} AND status = 'Active'`;
      return rows.length > 0 ? NextResponse.next() : signedOut();
    } catch {
      return NextResponse.json({ error: "Couldn't check your account. Try again in a moment." }, { status: 503 });
    }
  }

  if (isLoginPage) {
    const url = req.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  if (pathname.startsWith("/audit") && session.role === "Purchase") {
    const url = req.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next|.*\\..*).*)", "/(api|trpc)(.*)"],
};
