import type { Q } from "../db";
import { hmac, redact, safeEqual, serverHash, sha256, stableJson } from "../crypto";
import { WEBHOOK_FIELDS } from "../meta/client";
import { advanceClock, applySignal } from "./incidents";
import { interpret, limitFromWebhook } from "./webhook-signals";
import { creds, getConnection, raiseLimit } from "./poller";
import type { Ctx } from "./types";

export const MAX_BODY = 3 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Derived from the connection, so the setup page can always show it again. */
export const verifyToken = (connectionId: string) => serverHash(`verify:${connectionId}`).slice(0, 40);

export async function verifyChallenge(q: Q, connectionId: string, p: URLSearchParams): Promise<string | null> {
  if (!UUID.test(connectionId) || p.get("hub.mode") !== "subscribe") return null;
  const c = await q.q<{ verify_token_hash: string }>("select verify_token_hash from connections where id=$1", [connectionId]);
  if (!c[0] || !safeEqual(sha256(p.get("hub.verify_token") ?? ""), c[0].verify_token_hash)) return null;
  return p.get("hub.challenge") ?? "";
}

/** Verify, save, answer. No rules run here. */
export async function receive(ctx: Ctx, connectionId: string, raw: Buffer, signature: string | null): Promise<{ status: number; saved: number }> {
  if (raw.length > MAX_BODY) return { status: 413, saved: 0 };
  if (!UUID.test(connectionId)) return { status: 404, saved: 0 };
  const c = await getConnection(ctx.db, connectionId);
  if (!c) return { status: 404, saved: 0 };
  const { appSecret } = await creds(ctx.db, c);
  if (!signature || !safeEqual(signature, `sha256=${hmac(appSecret, raw)}`)) return { status: 401, saved: 0 };

  let body: any;
  try { body = JSON.parse(raw.toString("utf8")); } catch { return { status: 400, saved: 0 }; }
  const now = ctx.now();
  const rows = new Map<string, object>();
  for (const e of body.entry ?? []) for (const ch of e.changes ?? []) {
    // Anything we didn't ask for is dropped, above all "messages".
    if (!(WEBHOOK_FIELDS as readonly string[]).includes(ch.field)) continue;
    const time = Number(e.time) || Math.floor(now.getTime() / 1000);
    const fingerprint = sha256([e.id, ch.field, time, stableJson(ch.value)].join("|"));
    rows.set(fingerprint, { fingerprint, field: ch.field, waba_id: String(e.id), time, payload: ch.value ?? {} });
  }
  const saved = await ctx.db.tx(async (q) => {
    await q.q("update connections set last_webhook_at=$2 where id=$1", [c.id, now]);
    if (!rows.size) return 0;
    const r = await q.q(
      `insert into webhook_events (agency_id, connection_id, fingerprint, field, waba_id, event_time, payload, received_at, next_attempt_at)
       select $1, $2, e.fingerprint, e.field, e.waba_id, to_timestamp(e.time), e.payload, $4, $4
       from jsonb_to_recordset($3::text::jsonb) as e(fingerprint text, field text, waba_id text, time bigint, payload jsonb)
       on conflict (connection_id, fingerprint) do nothing returning 1`, [c.agency_id, c.id, JSON.stringify([...rows.values()]), now]);
    return r.length;
  });
  return { status: 200, saved };
}

/** Works through saved events, oldest first. After 5 failures an event is parked. */
export async function processEvents(ctx: Ctx, max = 2000): Promise<number> {
  let done = 0;
  for (; done < max; done++) {
    const now = ctx.now();
    const [e] = await ctx.db.q<any>(
      `update webhook_events set attempts=attempts+1, next_attempt_at=$2 where id = (select id from webhook_events
         where processed_at is null and parked_at is null and next_attempt_at <= $1 order by event_time, received_at limit 1 for update skip locked) returning *`,
      [now, new Date(now.getTime() + 60_000)]);
    if (!e) break;
    try {
      await ctx.db.tx(async (q) => {
        const c = await getConnection(q, e.connection_id);
        // Meta's "Test" button sends sample data for a made-up account. It proves the pipe, nothing more.
        if (c && !c.paused_at && e.waba_id === c.waba_id) {
          for (const { subject, signals } of await interpret(q, c, e.field, e.payload, e.event_time)) {
            if (!(await advanceClock(q, c, subject, e.event_time))) continue;
            for (const s of signals) await applySignal(q, c, s, now);
            if (subject === "limit") await raiseLimit(q, c.id, limitFromWebhook(e.payload.max_daily_conversations_per_business ?? e.payload.max_daily_conversation_per_phone) ?? "");
            if (subject === "subscription") await q.q("update connections set subscribed=false where id=$1", [c.id]);
          }
        }
        await q.q("update webhook_events set processed_at=$2, last_error=null where id=$1", [e.id, now]);
      });
    } catch (err) {
      await ctx.db.q("update webhook_events set last_error=$2, parked_at = case when attempts >= 5 then $3::timestamptz end, next_attempt_at=$4 where id=$1",
        [e.id, redact(String((err as Error).message)).slice(0, 300), now, new Date(now.getTime() + 30_000 * 2 ** e.attempts)]);
    }
  }
  return done;
}
