"use server";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";
import { appUrl, isLocal, mode } from "@/lib/config";
import { AGREEMENT_VERSION } from "@/lib/agreement";
import { currentMember, currentUser, invited, signInLocal, signOut, supabase } from "@/lib/server/session";
import { ensureLocalSeed } from "@/lib/dev/seed";

export type FormState = { error?: string; sent?: boolean } | null;

export async function signInAction(_: FormState, f: FormData): Promise<FormState> {
  if (mode() === "unconfigured") return { error: "This site isn't connected to a database yet. Try the demo instead." };
  if (isLocal()) { await signInLocal(await ensureLocalSeed()); redirect("/clients"); }
  const email = String(f.get("email") ?? "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter your email address, for example name@agency.com." };
  const { error } = await (await supabase()).auth.signInWithOtp({ email, options: { emailRedirectTo: `${appUrl()}/auth/callback` } });
  return error ? { error: "We couldn't send the link. Wait a minute and try again." } : { sent: true };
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
  redirect("/clients");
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
