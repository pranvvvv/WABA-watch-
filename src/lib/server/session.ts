import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isLocal, mode, need } from "../config";
import { getDb } from "../db";
import { safeEqual, serverHash } from "../crypto";

export interface Member { userId: string; email: string; name: string; role: "owner" | "technician" | "viewer"; agencyId: string; agency: string; tz: string }
const COOKIE = "ww_local";

export async function supabase() {
  const { createServerClient } = await import("@supabase/ssr");
  const jar = await cookies();
  return createServerClient(need("NEXT_PUBLIC_SUPABASE_URL"), need("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), {
    cookies: {
      getAll: () => jar.getAll(),
      // Server components can't set cookies. The proxy refreshes them instead.
      setAll: (all) => { try { all.forEach(({ name, value, options }) => jar.set(name, value, options)); } catch { /* see above */ } },
    },
  });
}

export async function currentUser(): Promise<{ id: string; email: string } | null> {
  if (mode() === "unconfigured") return null;
  if (isLocal()) {
    const [id, sig] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
    return id && sig && safeEqual(sig, serverHash(`session:${id}`)) ? { id, email: "you@example.com" } : null;
  }
  const { data } = await (await supabase()).auth.getUser();
  return data.user?.email ? { id: data.user.id, email: data.user.email } : null;
}

export async function signInLocal(userId: string) {
  if (!isLocal()) throw new Error("Only available in local mode");
  (await cookies()).set(COOKIE, `${userId}.${serverHash(`session:${userId}`)}`, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
}
export async function signOut() {
  if (isLocal()) (await cookies()).delete(COOKIE);
  else await (await supabase()).auth.signOut();
}

export async function currentMember(): Promise<Member | null> {
  const u = await currentUser();
  if (!u) return null;
  const db = await getDb();
  const [m] = await db.q<any>("select m.*, a.name agency, a.timezone from members m join agencies a on a.id=m.agency_id where m.user_id=$1 order by m.created_at limit 1", [u.id]);
  return m ? { userId: u.id, email: m.email, name: m.name, role: m.role, agencyId: m.agency_id, agency: m.agency, tz: m.timezone } : null;
}

/** For pages: sends people to the right place when they aren't ready to be here. */
export async function requireMember(): Promise<Member> {
  const u = await currentUser();
  if (!u) redirect("/sign-in");
  return (await currentMember()) ?? redirect("/welcome");
}

/** Pilot access is by invitation: only listed emails may create an agency. */
export function invited(email: string): boolean {
  if (isLocal()) return true;
  return (process.env.PILOT_EMAILS ?? "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean).includes(email.toLowerCase());
}
