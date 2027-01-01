import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Keeps the Supabase session fresh. Access checks happen in each page and route. */
export async function middleware(req: NextRequest) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_PUBLISHABLE_KEY;
  let res = NextResponse.next({ request: req });
  if (!url || !key) return res;
  const s = createServerClient(url, key, { cookies: {
    getAll: () => req.cookies.getAll(),
    setAll: (all) => {
      all.forEach(({ name, value }) => req.cookies.set(name, value));
      res = NextResponse.next({ request: req });
      all.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
    },
  } });
  const { data } = await s.auth.getUser();
  const { pathname, search } = req.nextUrl;
  // Remember where they were going. The page itself still checks who they are.
  if (!data.user && req.method === "GET" && !/^\/(api|sign-in|welcome|locked)/.test(pathname)) return NextResponse.redirect(new URL(`/sign-in?next=${encodeURIComponent(pathname + search)}`, req.url));
  return res;
}
export const config = { matcher: ["/clients/:path*", "/incidents/:path*", "/settings/:path*", "/connect/:path*", "/reports/:path*", "/setup", "/services", "/locked", "/welcome", "/sign-in", "/api/((?!cron).*)"] };
