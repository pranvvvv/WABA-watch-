import type { Q } from "../db";
import { redact } from "../crypto";
import { RULES } from "../rules";
import { entitled } from "./billing";
import { joinOutage, outageMessage } from "./outage";
import { HOUR, MIN, type Button, type Ctx, type IncidentRow, type OutMessage } from "./types";

/** `{app}` is filled in when the message is sent. */
export function alertMessage(i: IncidentRow, client: string, number: string, step: string): OutMessage {
  const head = `${i.severity.toUpperCase()} · ${client} · ${number}`;
  const again = step.startsWith("escalate") || step.startsWith("repeat") ? "Nobody has acknowledged this yet.\n\n" : step.startsWith("daily") ? "Daily reminder.\n\n" : "";
  const code = i.data?.meta?.code ? `\n\nMeta error ${i.data.meta.code}: ${i.data.meta.message}` : "";
  const buttons: Button[] = [
    { text: "Acknowledge", action: `ack:${i.id}`, emailUrl: `{app}/incidents/${i.id}` },
    { text: "Open in Meta", url: i.meta_url },
    { text: "Draft client note", url: `{app}/incidents/${i.id}#client-note` },
    { text: "Not a real problem", action: `nr:${i.id}` },
  ];
  return { subject: `${head}: ${i.summary}`, text: `${head}\n\n${again}${i.summary}\n\n${i.effect}\nDo this now: ${i.next_step}${code}`, buttons };
}

function resolvedMessage(i: IncidentRow, client: string, number: string): OutMessage {
  const ask = i.severity === "critical" && !i.not_real;
  return {
    subject: `RESOLVED · ${client} · ${number}: ${RULES[i.rule].name}`,
    text: `RESOLVED · ${client} · ${number}\n\nThis problem is over: ${i.summary}${ask ? "\n\nDid you know before the client did?" : ""}`,
    buttons: [
      ...(ask ? [{ text: "Yes, we knew first", action: `kf1:${i.id}` }, { text: "No", action: `kf0:${i.id}` }] : []),
      { text: "See the timeline", url: `{app}/incidents/${i.id}` },
    ],
  };
}

export async function names(q: Q, i: IncidentRow) {
  const [r] = await q.q<{ client: string; number: string }>(
    `select c.name client, coalesce(
       (select display_number from numbers where id=$2),
       (select case when count(*)=1 then min(display_number) else count(*) || ' numbers' end from numbers where connection_id=$3)) number
     from clients c where c.id=$1`, [i.client_id, i.number_id, i.connection_id]);
  return r;
}

async function put(q: Q, i: IncidentRow, channelId: string, step: string, m: OutMessage, now: Date, due = now) {
  await q.q(`insert into notifications (agency_id, incident_id, channel_id, step, message, next_attempt_at, created_at)
    values ($1,$2,$3,$4,$5::text::jsonb,$6,$7) on conflict (incident_id, channel_id, step) do nothing`, [i.agency_id, i.id, channelId, step, JSON.stringify(m), due, now]);
}

const hourIn = (d: Date, tz: string) => Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: tz }).format(d));

/** When a warning may go out: now, or the end of the agency's quiet hours. */
export function quietUntil(now: Date, tz: string, from: number | null, to: number | null): Date {
  if (from === null || to === null || from === to) return now;
  const inside = (d: Date) => { const h = hourIn(d, tz); return from < to ? h >= from && h < to : h >= from || h < to; };
  if (!inside(now)) return now;
  // Quarter hours are fine enough for every time zone, and stay right when the clocks change.
  let t = new Date(Math.ceil((now.getTime() + 1) / (15 * MIN)) * 15 * MIN);
  while (inside(t)) t = new Date(t.getTime() + 15 * MIN);
  return t;
}

/** Bans can't wait for anything, planned work included. */
const ALWAYS = [1, 2];

/** The earliest time this alert may go to a person. */
async function dueAt(q: Q, i: IncidentRow, now: Date): Promise<Date> {
  const [a] = await q.q<{ timezone: string; quiet_from: number | null; quiet_to: number | null; muted_until: Date | null }>("select a.timezone, a.quiet_from, a.quiet_to, c.muted_until from clients c join agencies a on a.id=c.agency_id where c.id=$1", [i.client_id]);
  if (ALWAYS.includes(i.rule)) return now;
  const start = a.muted_until && a.muted_until > now ? a.muted_until : now;
  return i.severity === "critical" ? start : quietUntil(start, a.timezone, a.quiet_from, a.quiet_to);
}

/** Queues an alert. Returns whether a backup contact is among the receivers. Info waits for the digest. */
export async function queueAlert(q: Q, i: IncidentRow, step: string, to: "primary" | "all", now: Date): Promise<boolean> {
  if (i.severity === "info") return false;
  const plan = await entitled(q, i.agency_id, now);
  const outage = step.startsWith("open#") ? await joinOutage(q, i, now) : i.outage_id ? { id: i.outage_id, send: true, step } : null;
  if (outage && !outage.send) return false;
  const chans = (await q.q<{ id: string; role: string; kind: string }>("select id, role, kind from channels where agency_id=$1 and ($2 = 'all' or role='primary')", [i.agency_id, to]))
    .filter((c) => (plan.backup || c.role === "primary") && (plan.webhook || c.kind !== "webhook"));
  const n = await names(q, i);
  const m = outage ? await outageMessage(q, outage.id, i, step) : alertMessage(i, n.client, n.number, step);
  const due = await dueAt(q, i, now);
  // Machines get everything at once. Quiet hours and planned work are for people.
  for (const c of chans) await put(q, i, c.id, outage?.step ?? step, m, now, c.kind === "webhook" ? now : due);
  return chans.some((c) => c.role === "backup");
}

/** Tells everyone who was alerted. */
export async function queueInfo(q: Q, i: IncidentRow, step: string, _kind: "resolved", now: Date) {
  // An alert still waiting for the morning is no longer news.
  await q.q("delete from notifications where incident_id=$1 and state='queued' and attempts=0 and next_attempt_at > $2", [i.id, now]);
  const n = await names(q, i);
  const m = i.outage_id ? { ...resolvedMessage(i, n.client, n.number), subject: `RESOLVED · ${RULES[i.rule].name}`, text: `RESOLVED · ${RULES[i.rule].name}\n\nEvery number in this group has recovered.` } : resolvedMessage(i, n.client, n.number);
  for (const c of await q.q<{ channel_id: string }>("select distinct channel_id from notifications where incident_id=$1", [i.id])) await put(q, i, c.channel_id, step, m, now);
}

export async function queueTest(q: Q, agencyId: string, channelId: string, text: string, now: Date): Promise<string> {
  const m: OutMessage = { subject: "TEST · WABA Watch can reach you", text: `TEST · No action needed\n\n${text}`, buttons: [] };
  const [r] = await q.q<{ id: string }>(`insert into notifications (agency_id, channel_id, step, message, next_attempt_at, created_at)
    values ($1,$2,'test',$3::text::jsonb,$4,$4) returning id`, [agencyId, channelId, JSON.stringify(m), now]);
  return r.id;
}

const BACKOFF = [15_000, 30_000, 60_000, 120_000, 300_000, 600_000, 900_000, 900_000];

/** Sends what is due. Each channel fails and retries alone, for about an hour. */
export async function deliver(ctx: Ctx, only?: string[]): Promise<number> {
  const { db } = ctx;
  let sent = 0;
  for (let i = 0; i < 200; i++) {
    const now = ctx.now();
    // A crashed run leaves rows "sending"; the pushed-out attempt time brings them back.
    const [n] = await db.q<any>(
      `update notifications set state='sending', attempts=attempts+1, first_try_at=coalesce(first_try_at, $1), next_attempt_at=$2
       where id = (select id from notifications where state in ('queued','sending') and next_attempt_at <= $1 ${only ? "and id = any(string_to_array($3, ',')::uuid[])" : ""}
         order by created_at limit 1 for update skip locked) returning *`,
      [now, new Date(now.getTime() + 60_000), ...(only ? [only.join(",")] : [])]);
    if (!n) break;
    const [c] = await db.q<{ kind: "telegram" | "email" | "webhook"; address: string; secret_id: string | null }>("select kind, address, secret_id from channels where id=$1", [n.channel_id]);
    const m: OutMessage = JSON.parse(JSON.stringify(n.message).replaceAll("{app}", ctx.appUrl));
    try {
      const r = c.kind === "telegram" ? await ctx.send.telegram(c.address, m) : c.kind === "email" ? await ctx.send.email(c.address, m, n.id)
        : await ctx.send.webhook(c.address, await signingSecret(db, c.secret_id!), n.id, await webhookBody(ctx, n, m));
      await db.q("update notifications set state='accepted', accepted_at=$2, provider_id=$3, simulated=$4, last_error=null where id=$1", [n.id, ctx.now(), r.providerId, r.simulated]);
      if (n.step === "test") await db.q("update channels set last_test_at=$2, last_test_ok=true where id=$1", [n.channel_id, ctx.now()]);
      sent++;
    } catch (e: any) {
      const giveUp = e?.permanent || n.attempts > BACKOFF.length || (n.attempts > 1 && now.getTime() - Math.max(n.created_at.getTime(), n.first_try_at?.getTime() ?? 0) > HOUR);
      const wait = Math.max((e?.retryAfterSec ?? 0) * 1000, BACKOFF[Math.min(n.attempts, BACKOFF.length) - 1]);
      await db.q("update notifications set state=$2, next_attempt_at=$3, last_error=$4 where id=$1",
        [n.id, giveUp ? "failed" : "queued", new Date(now.getTime() + wait), redact(String(e?.message ?? e)).slice(0, 300)]);
      if (n.step === "test") await db.q("update channels set last_test_at=$2, last_test_ok=false where id=$1", [n.channel_id, ctx.now()]);
      if (giveUp && n.incident_id)
        await db.q("insert into incident_events (agency_id, incident_id, type, message, at) values ($1,$2,'delivery_failed',$3,$4)", [n.agency_id, n.incident_id, `An alert by ${{ telegram: "Telegram", email: "email", webhook: "webhook" }[c.kind]} could not be delivered.`, ctx.now()]);
    }
  }
  return sent;
}

const signingSecret = async (q: Q, id: string) => (await q.q<{ s: string }>("select decrypted_secret s from vault.decrypted_secrets where id=$1", [id]))[0]?.s ?? "";

const TYPES: [string, string][] = [["open", "incident.opened"], ["group", "incident.opened"], ["worse", "incident.updated"], ["date", "incident.updated"], ["escalate", "incident.escalated"], ["repeat", "incident.repeated"], ["daily", "incident.repeated"], ["resolved", "incident.resolved"], ["digest", "digest"], ["test", "test"]];

/** What n8n or Make receives. The shape is a promise: add to it, don't change it. */
async function webhookBody(ctx: Ctx, n: any, m: OutMessage) {
  const [i] = n.incident_id ? await ctx.db.q<IncidentRow>("select * from incidents where id=$1", [n.incident_id]) : [];
  const who = i && (await names(ctx.db, i));
  return {
    id: n.id, type: TYPES.find(([k]) => n.step.startsWith(k))?.[1] ?? "incident.updated", created_at: n.created_at.toISOString(), text: m.text,
    incident: i ? { id: i.id, rule: RULES[i.rule].key, severity: i.severity, state: i.state, client: who!.client, number: who!.number, summary: i.summary, effect: i.effect, next_step: i.next_step, deadline_at: i.deadline_at?.toISOString() ?? null, url: `${ctx.appUrl}/incidents/${i.id}` } : null,
  };
}

/** Info findings go out once a day at 9 in the agency's own time zone. */
export async function digest(ctx: Ctx) {
  const now = ctx.now();
  for (const a of await ctx.db.q<{ id: string; timezone: string; last: string | null }>("select id, timezone, last_digest_on::text last from agencies")) {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: a.timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now).map((x) => [x.type, x.value]));
    const today = `${p.year}-${p.month}-${p.day}`;
    if (Number(p.hour) < 9 || a.last === today) continue;
    await ctx.db.tx(async (q) => {
      const [mine] = await q.q("update agencies set last_digest_on=$2::text::date where id=$1 and last_digest_on is distinct from $2::text::date returning 1", [a.id, today]);
      if (!mine) return;
      const rows = await q.q<IncidentRow & { client: string }>("select i.*, c.name client from incidents i join clients c on c.id=i.client_id where i.agency_id=$1 and i.severity='info' and i.state in ('open','acknowledged') and i.digested_at is null order by c.name", [a.id]);
      if (!rows.length) return;
      const m: OutMessage = { subject: `Daily digest: ${rows.length} thing${rows.length > 1 ? "s" : ""} to know`, text: "Nothing urgent.\n\n" + rows.map((r) => `${r.client}: ${r.summary}\n${r.next_step}`).join("\n\n"), buttons: [{ text: "Open WABA Watch", url: "{app}/clients" }] };
      for (const c of await q.q<{ id: string }>("select id from channels where agency_id=$1 and role='primary' and kind<>'webhook'", [a.id]))
        await q.q("insert into notifications (agency_id, channel_id, step, message, next_attempt_at, created_at) values ($1,$2,$3,$4::text::jsonb,$5,$5)", [a.id, c.id, `digest:${today}`, JSON.stringify(m), now]);
      await q.q("update incidents set digested_at=$2 where agency_id=$1 and severity='info' and state in ('open','acknowledged') and digested_at is null", [a.id, now]);
    });
  }
}
