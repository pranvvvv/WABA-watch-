"use server";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { appUrl, isLocal, mode } from "@/lib/config";
import { sha256 } from "@/lib/crypto";
import { AGREEMENT_VERSION } from "@/lib/agreement";
import { currentMember, currentUser, invited, signInLocal, signOut, supabase } from "@/lib/server/session";
import { cookies, headers } from "next/headers";
import { safeNext } from "@/lib/next-path";
import { allow, clientIp } from "@/lib/server/limit";
import { ensureLocalSeed } from "@/lib/dev/seed";

export type FormState = { error?: string; sent?: boolean; code?: boolean } | null;
const NEXT = "ww_next";

export async function signInAction(_: FormState, f: FormData): Promise<FormState> {
  if (mode() === "unconfigured") return { error: "This site isn't connected to a database yet. Try the demo instead." };
  if (isLocal()) { await signInLocal(await ensureLocalSeed()); redirect(safeNext(f.get("next"))); }
  const email = String(f.get("email") ?? "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter your email address, for example name@agency.com." };
  const db = await getDb(), ip = clientIp(await headers());
  if (!(await allow(db, `signin:${sha256(email.toLowerCase())}`, 5, 900)) || !(await allow(db, `signin-ip:${ip}`, 20, 900))) return { error: "Too many sign-in links were asked for. Wait 15 minutes and try again." };
  const { error } = await (await supabase()).auth.signInWithOtp({ email, options: { emailRedirectTo: `${appUrl()}/auth/callback` } });
  if (error) { console.error("sign-in", error.status, error.code); return { error: "We couldn't send the link. Wait a minute and try again." }; }
  // Remembered in this browser, so an alert's link still leads to its incident after signing in.
  (await cookies()).set(NEXT, safeNext(f.get("next")), { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 3600 });
  return { sent: true, code: process.env.SIGN_IN_CODE === "1" };
}
/** For people who read their email on another device. Needs {{ .Token }} in the email template. */
export async function codeAction(_: FormState, f: FormData): Promise<FormState> {
  if (mode() !== "live") return { error: "Codes aren't switched on here." };
  const email = String(f.get("email") ?? "").trim(), token = String(f.get("code") ?? "").replace(/\s/g, "");
  if (!/^\d{6,10}$/.test(token)) return { error: "Type the digits from the email." };
  if (!(await allow(await getDb(), `code:${sha256(email.toLowerCase())}`, 6, 900))) return { error: "Too many tries. Ask for a new email in 15 minutes." };
  const { error } = await (await supabase()).auth.verifyOtp({ email, token, type: "email" });
  if (error) return { error: "That code didn't work. Check it, or ask for a new email." };
  redirect(safeNext((await cookies()).get(NEXT)?.value));
}
export async function signOutAction() { await signOut(); redirect("/"); }

export async function createAgencyAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await currentUser();
  if (!u) redirect("/sign-in");
  if (await currentMember()) redirect("/clients");
  if (!invited(u.email)) return { error: "WABA Watch is in a private pilot, and this email isn't on the list yet." };
  const agency = String(f.get("agency") ?? "").trim().slice(0, 80), name = String(f.get("name") ?? "").trim().slice(0, 60), tz = String(f.get("tz") ?? "UTC");
  if (!agency || !name) return { error: "Fill in both names." };
  let zone = "UTC"; try { new Intl.DateTimeFormat("en", { timeZone: tz }); zone = tz; } catch { /* keep UTC */ }
  await (await getDb()).tx(async (q) => {
    const [a] = await q.q<{ id: string }>("insert into agencies (name, timezone) values ($1,$2) returning id", [agency, zone]);
    await q.q("insert into members (agency_id, user_id, role, name, email) values ($1,$2,'owner',$3,$4)", [a.id, u.id, name, u.email]);
    await q.q("insert into channels (agency_id, kind, role, label, address) values ($1,'email','primary',$2,$3)", [a.id, name, u.email]);
  });
  redirect("/setup");
}

/** Joins the agency that invited this verified email address. */
export async function joinAction(_: FormState, f: FormData): Promise<FormState> {
  const u = await currentUser();
  if (!u) redirect("/sign-in");
  if (await currentMember()) redirect("/clients");
  const name = String(f.get("name") ?? "").trim().slice(0, 60), id = String(f.get("invite") ?? "");
  if (!name) return { error: "Fill in your name." };
  const ok = await (await getDb()).tx(async (q) => {
    const [i] = await q.q<any>("delete from invites where id::text=$1 and email=$2 and expires_at > now() returning agency_id, role", [id, u.email.toLowerCase()]);
    if (!i) return false;
    await q.q("insert into members (agency_id, user_id, role, name, email) values ($1,$2,$3,$4,$5)", [i.agency_id, u.id, i.role, name, u.email]);
    await q.q("insert into audit_log (agency_id, actor, action, target) values ($1,$2,'member.joined',$2)", [i.agency_id, name]);
    return true;
  });
  if (!ok) return { error: "This invitation has expired or was withdrawn. Ask for a new one." };
  redirect("/clients");
}

/** Only offered when Google is switched on in Supabase. */
export async function googleAction() {
  if (mode() !== "live" || process.env.GOOGLE_SIGN_IN !== "1") redirect("/sign-in");
  const { data } = await (await supabase()).auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${appUrl()}/auth/callback`, skipBrowserRedirect: true } });
  redirect(data?.url ?? "/sign-in?error=link");
}

export async function acceptAgreementAction(_: FormState, f: FormData): Promise<FormState> {
  const name = String(f.get("name") ?? "").trim().slice(0, 100), token = String(f.get("token") ?? "");
  if (name.length < 2) return { error: "Type your full name to accept." };
  if (f.get("agree") !== "on") return { error: "Tick the box to accept." };
  const db = await getDb();
  await db.tx(async (q) => {
    const [c] = await q.q<any>("update clients set agreement_accepted_at=now(), agreement_accepted_by=$2, agreement_version=$3 where agreement_token=$1 and agreement_accepted_at is null returning id, agency_id", [token, name, AGREEMENT_VERSION]);
    if (c) await q.q("insert into audit_log (agency_id, actor, action, target) values ($1,$2,$3,$4)", [c.agency_id, name, `agreement.accepted:${AGREEMENT_VERSION}`, c.id]);
  });
  redirect(`/agreement/${encodeURIComponent(token)}`);
}
