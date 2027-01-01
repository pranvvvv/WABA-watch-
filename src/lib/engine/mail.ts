import type { Q } from "../db";
import { redact } from "../crypto";
import type { Ctx, OutMessage } from "./types";

/** Queues a message that isn't an alert. The same key is only ever sent once to the same person. */
export async function queueMail(q: Q, agencyId: string, key: string, to: "owners" | string, m: OutMessage, now: Date) {
  const people = to === "owners" ? (await q.q<{ email: string }>("select email from members where agency_id=$1 and role='owner'", [agencyId])).map((r) => r.email) : [to];
  for (const p of people) await q.q("insert into mails (agency_id, key, recipient, message, next_attempt_at, created_at) values ($1,$2,$3,$4::text::jsonb,$5,$5) on conflict do nothing", [agencyId, key, p, JSON.stringify(m), now]);
}

export async function deliverMail(ctx: Ctx): Promise<number> {
  let sent = 0;
  for (let i = 0; i < 100; i++) {
    const now = ctx.now();
    const [m] = await ctx.db.q<any>(`update mails set state='sending', attempts=attempts+1, next_attempt_at=$2 where id=(select id from mails where state in ('queued','sending') and next_attempt_at <= $1 order by created_at limit 1 for update skip locked) returning *`, [now, new Date(now.getTime() + 120_000)]);
    if (!m) break;
    try {
      const r = await ctx.send.email(m.recipient, JSON.parse(JSON.stringify(m.message).replaceAll("{app}", ctx.appUrl)), m.id);
      await ctx.db.q("update mails set state='accepted', simulated=$2, last_error=null where id=$1", [m.id, r.simulated]);
      sent++;
    } catch (e: any) {
      // Up to about a day of attempts: these aren't urgent, but they matter.
      await ctx.db.q("update mails set state=$2, next_attempt_at=$3, last_error=$4 where id=$1", [m.id, e?.permanent || m.attempts >= 10 ? "failed" : "queued", new Date(now.getTime() + Math.min(60_000 * 2 ** m.attempts, 6 * 3_600_000)), redact(String(e?.message ?? e)).slice(0, 300)]);
    }
  }
  return sent;
}
