import { isLocal } from "../config";
import { getDb } from "../db";
import { MetaClient } from "../meta/client";
import { connect, firstRead, sendTestAlert } from "../engine/connect";
import { acknowledge } from "../engine/incidents";
import { tick } from "../engine/poller";
import { receive, verifyChallenge } from "../engine/webhooks";
import { simulated } from "../engine/senders";
import { appUrl } from "../config";
import { hmac } from "../crypto";
import type { Ctx } from "../engine/types";
import { fakeMeta, loadFake, newFake, saveFake, type FakeAccount } from "./fake-meta";

const OWNER = "00000000-0000-4000-8000-000000000001";
const DAY = 86_400_000, MIN = 60_000;
export const SAMPLES = [
  { waba: "102290129340391", name: "Bloom Dental", contact: "Ana Reyes", phone: "+44 20 7946 0123" },
  { waba: "102290129340392", name: "Harbour Gym", contact: "Tom Ellis", phone: "+44 20 7946 0155" },
  { waba: "102290129340393", name: "Nila Interiors", contact: "Nila Rao", phone: "+44 20 7946 0161" },
  { waba: "102290129340394", name: "Kite Tutors", contact: "Joe Kite", phone: "+44 20 7946 0178" },
  { waba: "102290129340395", name: "Oak Street Bakery", contact: "Mia Oak", phone: "+44 20 7946 0190" },
];
/** A spare fake account, for trying the Connect page. */
export const SPARE = { waba: "102290129340399", phone: "+44 20 7946 0142" };

const g = globalThis as unknown as { __wwSeed?: Promise<string> };
export function ensureLocalSeed(): Promise<string> {
  if (!isLocal()) throw new Error("Only available in local mode");
  g.__wwSeed ??= seed();
  g.__wwSeed.catch(() => { g.__wwSeed = undefined; });
  return g.__wwSeed;
}

export async function sendFakeWebhook(ctx: Ctx, connectionId: string, waba: string, field: string, value: unknown, entryId = waba) {
  const f = (await loadFake(ctx.db, waba))!;
  const raw = Buffer.from(JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: entryId, time: Math.floor(ctx.now().getTime() / 1000), changes: [{ field, value }] }] }));
  return receive(ctx, connectionId, raw, `sha256=${hmac(f.appSecret, raw)}`);
}

/** Builds the sample agency by running the real engine over the last few days. */
async function seed(): Promise<string> {
  const db = await getDb();
  if ((await db.q("select 1 from members where user_id=$1", [OWNER])).length) return OWNER;
  // Leftovers from a run that was interrupted halfway.
  await db.exec("truncate agencies cascade; truncate dev_meta; delete from vault.secrets;");
  const real = Date.now();
  let t = real - 12 * DAY;
  const now = () => new Date(t);
  const ctx: Ctx = { db, now, appUrl: appUrl(), send: simulated, meta: new MetaClient(fakeMeta(db, now, (u, p) => verifyChallenge(db, u.split("/").pop()!, p))) };
  const [a] = await db.q<{ id: string }>("insert into agencies (name, timezone, last_digest_on, created_at) values ('Northside Studio', $1, current_date, $2) returning id", [Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", now()]);
  await db.q("insert into channels (agency_id, kind, role, label, address) values ($1,'telegram','primary','Priya','local-priya'), ($1,'email','primary','Priya','priya@example.com'), ($1,'telegram','backup','Sam','local-sam')", [a.id]);
  const ids: Record<string, string> = {};
  for (const s of SAMPLES) {
    const f = newFake({ id: s.waba, display: s.phone, name: s.name });
    if (s.name === "Harbour Gym") f.templates.push({ id: "8300129340392", name: "class_reminder", language: "en_GB", category: "UTILITY", status: "APPROVED" });
    await saveFake(db, s.waba, f);
    const [c] = await db.q<{ id: string }>(`insert into clients (agency_id, name, contact_name, contact_email, agreement_token, agreement_version, agreement_accepted_by, agreement_accepted_at, created_at)
      values ($1,$2,$3,'client@example.com',$4,'sample',$3,$5,$5) returning id`, [a.id, s.name, s.contact, crypto.randomUUID(), now()]);
    const r = await connect(ctx, { agencyId: a.id, clientId: c.id, actor: "Priya" }, { ...f, wabaId: s.waba });
    ids[s.waba] = r.connectionId!;
    await sendFakeWebhook(ctx, r.connectionId!, s.waba, "account_update", { event: "ACCOUNT_VIOLATION" }, "0");
    await sendTestAlert(ctx, r.connectionId!);
  }
  await saveFake(db, SPARE.waba, newFake({ id: SPARE.waba, display: SPARE.phone, name: "Spare account" }));
  await tick(ctx);

  const change = async (waba: string, fn: (f: FakeAccount) => void) => { const f = (await loadFake(db, waba))!; fn(f); await saveFake(db, waba, f); };
  const [bloom, gym, nila] = SAMPLES;
  t = real - 5 * DAY; // An old problem that came and went, for the history page.
  await tick(ctx);
  await change(gym.waba, (f) => { f.numbers[0].quality = "RED"; });
  for (let i = 0; i < 4; i++) { t += 11 * MIN; await tick(ctx); }
  await change(gym.waba, (f) => { f.numbers[0].quality = "GREEN"; });
  for (let i = 0; i < 3; i++) { t += 11 * MIN; await tick(ctx); }

  t = real - 95 * MIN; await tick(ctx);
  await sendFakeWebhook(ctx, ids[gym.waba], gym.waba, "message_template_status_update", { event: "PAUSED", message_template_id: "8300129340392", message_template_name: "class_reminder", message_template_language: "en_GB", reason: "NONE", other_info: { title: "FIRST_PAUSE" } });
  await tick(ctx);
  const [gi] = await db.q<{ id: string }>("select id from incidents where connection_id=$1 and rule=11", [ids[gym.waba]]);
  t += 6 * MIN; await db.tx((q) => acknowledge(q, gi.id, "Priya", now()));
  t = real - 48 * MIN; await tick(ctx);
  await change(nila.waba, (f) => { f.tokenValid = false; });
  for (let i = 0; i < 4; i++) { t += 9 * MIN; await tick(ctx); }
  t = real - 6 * MIN;
  const ends = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(real + 6 * DAY));
  await sendFakeWebhook(ctx, ids[bloom.waba], bloom.waba, "account_update", { event: "DISABLED_UPDATE", ban_info: { waba_ban_state: "SCHEDULE_FOR_DISABLE", waba_ban_date: ends } });
  await tick(ctx);
  t = real; await tick(ctx);
  // Written last, so a half-finished seed is never mistaken for a complete one.
  await db.q("insert into members (agency_id, user_id, role, name, email) values ($1,$2,'owner','Priya','you@example.com')", [a.id, OWNER]);
  return OWNER;
}
