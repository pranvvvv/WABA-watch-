import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Keeps the Supabase session fresh. Access checks happen in each page and route. */
export async function proxy(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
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
  await s.auth.getUser();
  return res;
}
export const config = { matcher: ["/clients/:path*", "/incidents/:path*", "/settings/:path*", "/connect/:path*", "/welcome", "/sign-in", "/api/((?!cron).*)"] };
