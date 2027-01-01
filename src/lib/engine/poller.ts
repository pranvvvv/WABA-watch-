import type { Q } from "../db";
import { digits, MetaError, type Creds } from "../meta/client";
import { limitRank } from "../rules";
import { billingSweep, enforceAndTell } from "./billing";
import { deliverMail } from "./mail";
import { draftReports } from "./reports";
import { watch } from "./watch";
import { redact } from "../crypto";
import { freeReplySignal, healthOf, readingSignals, trafficSignals } from "./poll-signals";
import { applySignal, LIVE, sweep } from "./incidents";
import { deliver, digest } from "./notify";
import { processEvents } from "./webhooks";
import { templateSignal } from "./webhook-signals";
import { DAY, HOUR, MIN, type ConnectionRow, type Ctx, type NumberRow, type Signal } from "./types";

/** How far behind Meta's half-hour counts may run. Spike S5 should settle this. */
const LAG = Number(process.env.ANALYTICS_LAG_MINUTES ?? 60) * MIN;
const plus = (d: Date, ms: number) => new Date(d.getTime() + ms);

export async function getConnection(q: Q, id: string): Promise<ConnectionRow | undefined> {
  return (await q.q<ConnectionRow>("select * from connections where id=$1", [id]))[0];
}

export async function creds(q: Q, c: ConnectionRow): Promise<Creds> {
  const rows = await q.q<{ id: string; s: string }>("select id, decrypted_secret s from vault.decrypted_secrets where id in ($1,$2)", [c.token_secret_id, c.app_secret_id]);
  const get = (id: string) => rows.find((r) => r.id === id)?.s;
  const token = get(c.token_secret_id), appSecret = get(c.app_secret_id);
  if (!token || !appSecret) throw new Error("Stored credentials are missing");
  return { appId: c.meta_app_id, appSecret, token };
}

async function record(ctx: Ctx, c: ConnectionRow, kind: string, numberId: string | null, ok: boolean, result: unknown, code: number | null = null) {
  await ctx.db.q("insert into checks (agency_id, connection_id, number_id, kind, ok, result, meta_error_code, checked_at) values ($1,$2,$3,$4,$5,$6::text::jsonb,$7,$8)",
    [c.agency_id, c.id, numberId, kind, ok, JSON.stringify(result ?? null), code, ctx.now()]);
}

/** Applies signals together and says whether anything needs a second look. */
async function apply(ctx: Ctx, c: ConnectionRow, signals: Signal[]): Promise<boolean> {
  if (!signals.length) return false;
  return ctx.db.tx(async (q) => {
    let recheck = false;
    for (const s of signals) recheck = (await applySignal(q, c, s, ctx.now())).recheck || recheck;
    return recheck;
  });
}

/** Sorts out what a failed call means. Returns true when a second look is due in a minute. */
async function failed(ctx: Ctx, c: ConnectionRow, kind: string, numberId: string | null, e: unknown): Promise<boolean> {
  const m = e instanceof MetaError ? e : new MetaError(String((e as Error)?.message ?? e), "other");
  await record(ctx, c, kind, numberId, false, { kind: m.kind, message: redact(m.message).slice(0, 300) }, m.code);
  if (m.kind === "rate") {
    await ctx.db.q("update connections set backoff_until=$2 where id=$1", [c.id, plus(ctx.now(), Math.max((m.retryAfterSec ?? 0) * 1000, 15 * MIN))]);
    return false;
  }
  if (m.kind === "auth" || m.kind === "permission") {
    // Grey straight away; the alert itself waits for the second look.
    await ctx.db.q("update connections set state='blind', blind_reason='token', token_ok=false where id=$1", [c.id]);
    return apply(ctx, c, [{ rule: 16, kind: "problem", scope: "connection", source: "poll", severity: "warning", data: { reason: "token", meta: { code: m.code, message: m.message } } }]);
  }
  return false;
}

/** Slow down before Meta's hourly allowance runs out. */
async function respectUsage(ctx: Ctx, c: ConnectionRow) {
  if (ctx.meta.usagePercent >= 80) await ctx.db.q("update connections set backoff_until=$2 where id=$1", [c.id, plus(ctx.now(), 20 * MIN)]);
}

export async function checkNumber(ctx: Ctx, n: NumberRow, c: ConnectionRow): Promise<boolean> {
  let recheck = false, ok = false;
  try {
    const r = await ctx.meta.number(await creds(ctx.db, c), n.phone_number_id);
    ok = true;
    const now = ctx.now(), health = healthOf(r);
    await ctx.db.q("update numbers set health=$2, quality=$3, messaging_limit=coalesce($4, messaging_limit), last_check_ok_at=$5 where id=$1", [n.id, health, r.quality, r.limit, now]);
    await ctx.db.q("update connections set last_check_ok_at=$2, token_ok=true, state='ok', blind_reason=null where id=$1", [c.id, now]);
    await record(ctx, c, "health", n.id, true, { health, quality: r.quality, limit: r.limit });
    const signals = readingSignals(c, n.id, r);
    for (const i of await ctx.db.q<any>(`select data from incidents where connection_id=$1 and rule=16 and state in ('suspected','open','escalated','acknowledged')`, [c.id]))
      if (i.data.reason !== "unsubscribed") signals.unshift({ rule: 16, kind: "clear", scope: "connection", source: "poll", severity: "warning", data: { reason: i.data.reason } });
    recheck = await apply(ctx, c, signals);
    if (r.limit) await raiseLimit(ctx.db, c.id, r.limit);
    await respectUsage(ctx, c);
  } catch (e) {
    recheck = await failed(ctx, c, "health", n.id, e);
  }
  await ctx.db.q("update numbers set next_check_at=$2 where id=$1", [n.id, plus(ctx.now(), recheck ? MIN : ok ? 10 * MIN : 3 * MIN)]);
  return ok;
}

export async function raiseLimit(q: Q, connectionId: string, to: string) {
  if (limitRank(to) < 0) return;
  const [c] = await q.q<{ limit_reference: string | null }>("select limit_reference from connections where id=$1", [connectionId]);
  if (!c?.limit_reference || limitRank(to) > limitRank(c.limit_reference)) await q.q("update connections set limit_reference=$2 where id=$1", [connectionId, to]);
}

export async function checkTraffic(ctx: Ctx, n: NumberRow, c: ConnectionRow) {
  const now = ctx.now();
  let recheck = false;
  const [{ count }] = await ctx.db.q<{ count: number }>("select count(*)::int count from numbers where connection_id=$1 and paused_at is null", [c.id]);
  try {
    const pts = await ctx.meta.traffic(await creds(ctx.db, c), c.waba_id, n.display_number, plus(now, n.traffic_backfilled ? -6 * HOUR : -15 * DAY), now);
    await ctx.db.q(
      `insert into traffic (agency_id, number_id, bucket, sent, delivered)
       select $1, $2, to_timestamp(p.start), p.sent, p.delivered from jsonb_to_recordset($3::text::jsonb) as p(start bigint, sent int, delivered int)
       on conflict (number_id, bucket) do update set sent=excluded.sent, delivered=excluded.delivered`, [c.agency_id, n.id, JSON.stringify(pts)]);
    await ctx.db.q("update numbers set traffic_backfilled=true where id=$1", [n.id]);
    await record(ctx, c, "traffic", n.id, true, { points: pts.length });
    const rows = await ctx.db.q<{ bucket: Date; sent: number; delivered: number }>("select bucket, sent, delivered from traffic where number_id=$1 and bucket > $2", [n.id, plus(now, -15 * DAY)]);
    const [cl] = await ctx.db.q<{ delivery_drop: number; watch_silence: boolean }>("select delivery_drop, watch_silence from clients where id=$1", [c.client_id]);
    recheck = await apply(ctx, c, trafficSignals(n.id, rows, plus(now, -LAG), { drop: cl.delivery_drop / 100, silence: cl.watch_silence }));
    await respectUsage(ctx, c);
  } catch (e) { recheck = await failed(ctx, c, "traffic", n.id, e); }
  // One call per number: accounts with many numbers are checked less often to stay under 200 calls an hour.
  await ctx.db.q("update numbers set next_traffic_at=$2 where id=$1", [n.id, plus(now, recheck ? MIN : count > 10 ? 2 * HOUR : 30 * MIN)]);
}

export async function checkToken(ctx: Ctx, c: ConnectionRow) {
  await ctx.db.q("update connections set next_token_check_at=$2 where id=$1", [c.id, plus(ctx.now(), 6 * HOUR)]);
  try {
    const t = await ctx.meta.debugToken(await creds(ctx.db, c));
    if (!t.valid) throw new MetaError(t.error ?? "The token is no longer valid", "auth", 190);
    await ctx.db.q("update connections set token_expires_at=$2 where id=$1", [c.id, t.expiresAt]);
    await record(ctx, c, "token", null, true, { expires: t.expiresAt });
  } catch (e) {
    if (await failed(ctx, c, "token", null, e)) await ctx.db.q("update connections set next_token_check_at=$2 where id=$1", [c.id, plus(ctx.now(), MIN)]);
  }
}

export async function syncNumbers(ctx: Ctx, c: ConnectionRow): Promise<number> {
  const found = await ctx.meta.numbers(await creds(ctx.db, c), c.waba_id);
  for (const n of found)
    await ctx.db.q(`insert into numbers (agency_id, connection_id, phone_number_id, display_number, verified_name, next_check_at, next_traffic_at) values ($1,$2,$3,$4,$5,$6,$6)
      on conflict (connection_id, phone_number_id) do update set display_number=excluded.display_number, verified_name=excluded.verified_name`, [c.agency_id, c.id, n.id, n.display, n.name, ctx.now()]);
  // An account can hold more numbers than the plan covers.
  await ctx.db.tx((q) => enforceAndTell(q, c.agency_id, ctx.now()));
  return found.length;
}

export async function checkTemplates(ctx: Ctx, c: ConnectionRow) {
  await ctx.db.q("update connections set next_templates_at=$2 where id=$1", [c.id, plus(ctx.now(), 6 * HOUR)]);
  try {
    const [seen] = await ctx.db.q("select 1 from checks where connection_id=$1 and kind='templates' and ok limit 1", [c.id]);
    const list = await ctx.meta.templates(await creds(ctx.db, c), c.waba_id);
    const old = new Map((await ctx.db.q<any>("select meta_template_id, status from templates where connection_id=$1", [c.id])).map((t) => [t.meta_template_id, t.status]));
    const signals: Signal[] = [];
    for (const t of list) {
      if (old.get(t.id) === t.status) continue;
      const [row] = await ctx.db.q<any>(
        `insert into templates (agency_id, connection_id, meta_template_id, name, language, category, status, updated_at) values ($1,$2,$3,$4,$5,$6,$7,$8)
         on conflict (connection_id, meta_template_id) do update set status=excluded.status, category=excluded.category, updated_at=excluded.updated_at returning id, name, important`,
        [c.agency_id, c.id, t.id, t.name, t.language, t.category, t.status, ctx.now()]);
      // The first read is the starting point: templates rejected long ago aren't news.
      const s = seen && templateSignal(row, t.status, "poll");
      if (s) signals.push({ ...s, immediate: true });
    }
    await record(ctx, c, "templates", null, true, { count: list.length });
    await apply(ctx, c, signals);
  } catch (e) { await failed(ctx, c, "templates", null, e); }
}

export async function checkDaily(ctx: Ctx, c: ConnectionRow) {
  const now = ctx.now();
  await ctx.db.q("update connections set next_daily_at=$2 where id=$1", [c.id, plus(now, DAY)]);
  try {
    const k = await creds(ctx.db, c);
    await syncNumbers(ctx, c);
    await checkSubscription(ctx, c);
    const month = now.toISOString().slice(0, 7);
    const usage = await ctx.meta.usage(k, c.waba_id, new Date(`${month}-01T00:00:00Z`), now);
    for (const n of await ctx.db.q<NumberRow>("select * from numbers where connection_id=$1", [c.id])) {
      const mine = usage.filter((u) => u.phone === digits(n.display_number));
      const rows = new Map<string, any>();
      for (const u of mine) {
        const day = new Date(u.start * 1000).toISOString().slice(0, 10), key = `${day}|${u.category}|${u.type}`;
        const r = rows.get(key) ?? { day, category: u.category, pricing_type: u.type, volume: 0 };
        r.volume += u.volume; rows.set(key, r);
      }
      await ctx.db.q(`insert into usage_daily (agency_id, number_id, day, category, pricing_type, volume)
        select $1, $2, p.day, p.category, p.pricing_type, p.volume from jsonb_to_recordset($3::text::jsonb) as p(day date, category text, pricing_type text, volume int)
        on conflict (number_id, day, category, pricing_type) do update set volume=excluded.volume`, [c.agency_id, n.id, JSON.stringify([...rows.values()])]);
      const used = mine.filter((u) => u.category === "SERVICE" && u.type === "FREE_CUSTOMER_SERVICE").reduce((a, u) => a + u.volume, 0);
      await apply(ctx, c, [freeReplySignal(n.id, used, month)]);
    }
    await record(ctx, c, "daily", null, true, null);
  } catch (e) { await failed(ctx, c, "daily", null, e); }
}

/** Subscribes the monitor app again if it dropped off, and alerts only if that fails. */
export async function checkSubscription(ctx: Ctx, c: ConnectionRow): Promise<boolean> {
  const k = await creds(ctx.db, c);
  let on = await ctx.meta.isSubscribed(k, c.waba_id);
  if (!on) {
    try { await ctx.meta.subscribe(k, c.waba_id); on = await ctx.meta.isSubscribed(k, c.waba_id); }
    catch (e) { if (e instanceof MetaError && e.kind === "auth") throw e; }
  }
  await ctx.db.q("update connections set subscribed=$2 where id=$1", [c.id, on]);
  await apply(ctx, c, [{ rule: 16, kind: on ? "clear" : "problem", scope: "connection", source: "poll", immediate: true, severity: "warning", data: { reason: "unsubscribed" } }]);
  return on;
}

async function silent(ctx: Ctx) {
  const now = ctx.now();
  const rows = await ctx.db.q<ConnectionRow>(
    `select c.* from connections c where coalesce(last_check_ok_at, created_at) < $1 and paused_at is null and id is distinct from (select selftest_connection from heartbeat) and not exists (select 1 from incidents i where i.connection_id=c.id and i.rule=16 and i.state in ${LIVE})`, [plus(now, -30 * MIN)]);
  for (const c of rows) {
    await ctx.db.q("update connections set state='blind', blind_reason=coalesce(blind_reason,'silent') where id=$1", [c.id]);
    await apply(ctx, c, [{ rule: 16, kind: "problem", scope: "connection", source: "poll", immediate: true, severity: "warning", data: { reason: "silent" } }]);
  }
}

async function pool<T>(items: T[], size: number, fn: (t: T) => Promise<unknown>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { for (let i; (i = queue.shift()); ) await fn(i); }));
}

/** One scheduler run. Overlapping runs are safe: rows are claimed before use. */
export async function tick(ctx: Ctx, budgetMs = 45_000) {
  const started = Date.now();
  const stats = { events: 0, checks: 0, alerts: 0 };
  const claim = async (col: "next_check_at" | "next_traffic_at") => {
    const now = ctx.now();
    const ns = await ctx.db.q<NumberRow>(
      `update numbers set ${col}=$2 where id in (select n.id from numbers n join connections c on c.id=n.connection_id
         where n.${col} <= $1 and n.paused_at is null and (c.backoff_until is null or c.backoff_until <= $1) order by n.${col} limit 60 for update of n skip locked) returning *`, [now, plus(now, 2 * MIN)]);
    const cs = new Map<string, ConnectionRow>();
    for (const n of ns) if (!cs.has(n.connection_id)) cs.set(n.connection_id, (await getConnection(ctx.db, n.connection_id))!);
    return ns.map((n) => ({ n, c: cs.get(n.connection_id)! }));
  };

  await billingSweep(ctx);
  stats.events = await processEvents(ctx);
  for (let batch; Date.now() - started < budgetMs && (batch = await claim("next_check_at")).length; ) {
    await pool(batch, 20, ({ n, c }) => checkNumber(ctx, n, c));
    stats.checks += batch.length;
  }
  for (const [col, fn] of [["next_token_check_at", checkToken], ["next_templates_at", checkTemplates], ["next_daily_at", checkDaily]] as const) {
    const due = await ctx.db.q<ConnectionRow>(`update connections set ${col}=$2 where id in (select id from connections where ${col} <= $1 and paused_at is null and (backoff_until is null or backoff_until <= $1) limit 40 for update skip locked) returning *`, [ctx.now(), plus(ctx.now(), 5 * MIN)]);
    if (Date.now() - started < budgetMs) await pool(due, 10, (c) => fn(ctx, c));
  }
  for (let batch; Date.now() - started < budgetMs && (batch = await claim("next_traffic_at")).length; )
    await pool(batch, 10, ({ n, c }) => checkTraffic(ctx, n, c));

  await silent(ctx);
  await ctx.db.tx((q) => sweep(q, ctx.now()));
  await digest(ctx);
  await draftReports(ctx);
  stats.alerts = await deliver(ctx);
  await deliverMail(ctx);
  await cleanup(ctx);
  await watch(ctx);
  return stats;
}

async function cleanup(ctx: Ctx) {
  const now = ctx.now();
  await ctx.db.q("delete from webhook_events where id in (select id from webhook_events where received_at < $1 limit 5000)", [plus(now, -30 * DAY)]);
  await ctx.db.q("delete from checks where id in (select id from checks where checked_at < $1 order by checked_at limit 5000)", [plus(now, -30 * DAY)]);
  await ctx.db.q("delete from traffic where bucket < $1", [plus(now, -45 * DAY)]);
  await ctx.db.q("delete from incidents where state='dropped' and first_seen_at < $1", [plus(now, -30 * DAY)]);
  await ctx.db.q("delete from incidents where resolved_at < $1", [plus(now, -396 * DAY)]);
  await ctx.db.q("delete from telegram_codes where expires_at < $1", [now]);
  await ctx.db.q("delete from invites where expires_at < $1", [now]);
  await ctx.db.q("delete from mails where created_at < $1", [plus(now, -90 * DAY)]);
  await ctx.db.q("delete from oauth_codes where expires_at < $1", [plus(now, -DAY)]);
  await ctx.db.q("delete from api_keys where client_id is not null and rotated_at < $1", [plus(now, -60 * DAY)]);
  await ctx.db.q("delete from oauth_clients where used_at is null and created_at < $1", [plus(now, -90 * DAY)]);
  await ctx.db.q("delete from rate_limits where slot < $1", [Math.floor(now.getTime() / 1000) - 90_000]);
}
