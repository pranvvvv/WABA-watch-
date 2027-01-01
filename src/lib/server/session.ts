import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isLocal, mode, need } from "../config";
import { getDb, type Q } from "../db";
import { entitlement, type Entitlement } from "../plans";
import { SITE } from "../site";
import { safeEqual, serverHash } from "../crypto";

export interface Member { userId: string; email: string; name: string; role: "owner" | "technician" | "viewer"; agencyId: string; agency: string; tz: string; plan: Entitlement; /** More people than seats: this one waits until there is room. */ locked: boolean }
const COOKIE = "ww_local";

export async function supabase() {
  const { createServerClient } = await import("@supabase/ssr");
  const jar = await cookies();
  return createServerClient(need("SUPABASE_URL"), need("SUPABASE_PUBLISHABLE_KEY"), {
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
  return memberOf(await getDb(), u.id);
}

export async function memberOf(q: Q, userId: string): Promise<Member | null> {
  const [m] = await q.q<any>(`select m.*, a.name agency, a.timezone, row_to_json(s) sub, (select count(*)::int from members o where o.agency_id=m.agency_id and
      ((o.role='owner')::int, m.created_at, m.id) > ((m.role='owner')::int, o.created_at, o.id)) ahead
    from members m join agencies a on a.id=m.agency_id join subscriptions s on s.agency_id=a.id where m.user_id=$1 order by m.created_at limit 1`, [userId]);
  if (!m) return null;
  const dates = ["trial_ends_at", "current_period_end", "past_due_since", "last_event_at"];
  const plan = entitlement(Object.fromEntries(Object.entries(m.sub).map(([k, v]) => [k, v && dates.includes(k) ? new Date(v as string) : v])) as any, new Date());
  return { userId, email: m.email, name: m.name, role: m.role, agencyId: m.agency_id, agency: m.agency, tz: m.timezone, plan, locked: m.ahead >= plan.seats };
}

/** For pages: sends people to the right place when they aren't ready to be here. */
export async function requireMember(): Promise<Member> {
  const u = await currentUser();
  if (!u) redirect("/sign-in");
  const m = await currentMember();
  if (!m) redirect("/welcome");
  if (m.locked) redirect("/locked");
  return m;
}
export async function requireOwner(): Promise<Member> {
  const m = await requireMember();
  if (m.role !== "owner") redirect("/settings");
  return m;
}

export const signupsOpen = () => isLocal() || SITE.signupsOpen || process.env.SIGNUPS === "open";
/** Until sign-ups are open, only listed emails may create an agency. */
export function invited(email: string): boolean {
  if (signupsOpen()) return true;
  return (process.env.PILOT_EMAILS ?? "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean).includes(email.toLowerCase());
}
