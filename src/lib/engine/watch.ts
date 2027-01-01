import { hmac, randomToken, sha256 } from "../crypto";
import { dayTime } from "../rules";
import { receive, verifyToken } from "./webhooks";
import { DAY, HOUR, MIN, type Ctx, type OutMessage } from "./types";

/** Tells the founder, by whichever ways are set up. These never go through the queue they report on. */
export async function tellFounder(ctx: Ctx, m: OutMessage, key: string): Promise<boolean> {
  const chat = process.env.FOUNDER_TELEGRAM_CHAT_ID, mail = process.env.FOUNDER_EMAIL;
  const tries = [chat && ctx.send.telegram(chat, m), mail && ctx.send.email(mail, m, `founder-${sha256(key).slice(0, 24)}`)].filter(Boolean) as Promise<unknown>[];
  return (await Promise.allSettled(tries)).some((r) => r.status === "fulfilled");
}

/** WABA Watch watching itself. Runs at the end of every completed minute. */
export async function watch(ctx: Ctx) {
  const now = ctx.now(), ago = (ms: number) => new Date(now.getTime() - ms);
  const [h] = await ctx.db.q<any>("select * from heartbeat where id=1");
  const warned: Record<string, any> = { ...h.warned };
  const problems: [key: string, text: string][] = [];

  if (h.last_ok_at && h.last_ok_at < ago(5 * MIN)) problems.push([`gap:${h.last_ok_at.getTime()}`, `Monitoring stood still from ${dayTime(h.last_ok_at, "UTC")} to ${dayTime(now, "UTC")} (UTC). It is running again.`]);
  const [e] = await ctx.db.q<any>("select min(received_at) filter (where parked_at is null) oldest, count(*) filter (where parked_at is not null)::int parked from webhook_events where processed_at is null");
  if (e.oldest && e.oldest < ago(2 * MIN)) problems.push(["events", `Events from Meta are waiting since ${dayTime(e.oldest, "UTC")} (UTC).`]);
  if (e.parked) problems.push([`parked:${e.parked}`, `${e.parked} event${e.parked === 1 ? "" : "s"} from Meta failed 5 times and ${e.parked === 1 ? "is" : "are"} parked.`]);
  // A critical alert that reached nobody at all.
  for (const i of await ctx.db.q<any>(`select i.id from incidents i where i.severity='critical' and i.state in ('open','escalated') and exists (select 1 from notifications n where n.incident_id=i.id and n.state='failed')
      and not exists (select 1 from notifications n join channels c on c.id=n.channel_id where n.incident_id=i.id and c.kind<>'webhook' and (n.state='accepted' or (n.state in ('queued','sending') and n.next_attempt_at < $1))) limit 5`, [ago(-10 * MIN)]))
    problems.push([`critical:${i.id}`, `A critical alert reached nobody: ${ctx.appUrl}/incidents/${i.id}`]);
  const [m] = await ctx.db.q<any>("select count(*)::int n from mails where state='failed' and created_at > $1", [ago(DAY)]);
  if (m.n) problems.push([`mails:${m.n}`, `${m.n} email${m.n === 1 ? "" : "s"} to customers could not be delivered in the last day.`]);

  const st = await selfTest(ctx, h, now);
  if (st) problems.push(["selftest", st]);

  for (const [key, text] of problems) {
    if (warned[key] && now.getTime() - Number(warned[key]) < 6 * HOUR) continue;
    if (await tellFounder(ctx, { subject: "WABA Watch needs a look", text: `WABA Watch needs a look.\n\n${text}`, buttons: [] }, `${key}:${now.getTime()}`)) warned[key] = now.getTime();
  }
  await copyDeadlines(ctx, warned, now);
  for (const k of Object.keys(warned)) if (k !== "deadlines" && now.getTime() - Number(warned[k]) > 2 * DAY) delete warned[k];
  await ctx.db.q("update heartbeat set last_ok_at=$1, warned=$2::text::jsonb where id=1", [now, JSON.stringify(warned)]);
}

/** Keeps a copy of every open deadline outside the database, in the founder's inbox. */
async function copyDeadlines(ctx: Ctx, warned: Record<string, any>, now: Date) {
  const mail = process.env.FOUNDER_EMAIL;
  if (!mail) return;
  const rows = await ctx.db.q<any>("select a.name agency, c.name client, i.summary, i.deadline_at from incidents i join agencies a on a.id=i.agency_id join clients c on c.id=i.client_id where i.state in ('open','escalated','acknowledged') and i.deadline_at > $1 and not a.internal order by i.deadline_at limit 500", [now]);
  const text = rows.map((r) => `${r.deadline_at.toISOString().slice(0, 16)}Z  ${r.agency}, ${r.client}: ${r.summary}`).join("\n"), print = sha256(text);
  const old = warned.deadlines ?? { print: sha256(""), at: 0 };
  if (old.print === print || now.getTime() - old.at < HOUR) return;
  try { await ctx.send.email(mail, { subject: `Open deadlines: ${rows.length}`, text: `Keep this message. It is the copy to work from if the database is ever lost.\n\n${text || "No open deadlines."}`, buttons: [] }, `deadlines-${print.slice(0, 24)}`); warned.deadlines = { print, at: now.getTime() }; } catch { /* Tried again next minute. */ }
}

/**
 * Every 15 minutes a signed, made-up ban notice goes through the real path: signature check, storage,
 * rules and Telegram. Returns what's wrong, if the last one didn't arrive in time.
 */
async function selfTest(ctx: Ctx, h: any, now: Date): Promise<string | null> {
  const chat = process.env.SELFTEST_TELEGRAM_CHAT_ID;
  if (!chat) return null;
  let id: string | null = h.selftest_connection;
  let trouble: string | null = null;
  if (id && h.selftest_at) {
    const [done] = await ctx.db.q<any>("select n.accepted_at at from notifications n join incidents i on i.id=n.incident_id where i.connection_id=$1 and n.state='accepted' order by n.accepted_at limit 1", [id]);
    if (done) {
      await ctx.db.q("update heartbeat set selftest_ok_at=$1 where id=1", [done.at]);
      await ctx.db.q("delete from incidents where connection_id=$1", [id]);
      h = { ...h, selftest_ok_at: done.at };
    }
    if ((!h.selftest_ok_at || h.selftest_ok_at < h.selftest_at) && now.getTime() - h.selftest_at.getTime() > 2 * MIN) trouble = `The self-test sent at ${dayTime(h.selftest_at, "UTC")} (UTC) did not reach its chat.`;
  }
  if (h.selftest_at && now.getTime() - h.selftest_at.getTime() < 15 * MIN - 5000) return trouble;
  id ??= await ctx.db.tx(async (q) => {
    const far = "2999-01-01T00:00:00Z", cid = crypto.randomUUID();
    const [a] = await q.q<{ id: string }>("insert into agencies (name, internal) values ('Self-test', true) returning id");
    const [c] = await q.q<{ id: string }>("insert into clients (agency_id, name, contact_name, contact_email, agreement_token) values ($1,'Self-test','Self-test','selftest@invalid',$2) returning id", [a.id, randomToken()]);
    const secret = async () => (await q.q<{ id: string }>("select vault.create_secret($1, $2) id", [randomToken(), `selftest-${randomToken(9)}`]))[0].id;
    await q.q(`insert into connections (id, agency_id, client_id, meta_app_id, waba_id, token_secret_id, app_secret_id, verify_token_hash, next_token_check_at, next_daily_at, next_templates_at)
      values ($1,$2,$3,'0','selftest',$4,$5,$6,$7,$7,$7)`, [cid, a.id, c.id, await secret(), await secret(), sha256(verifyToken(cid)), far]);
    await q.q("update heartbeat set selftest_connection=$1 where id=1", [cid]);
    return cid;
  });
  await ctx.db.q(`with a as (select agency_id from connections where id=$1), gone as (delete from channels where agency_id=(select agency_id from a) and address<>$2)
    insert into channels (agency_id, kind, role, label, address) select agency_id, 'telegram', 'primary', 'Self-test', $2 from a on conflict do nothing`, [id, chat]);
  await ctx.db.q("delete from incidents where connection_id=$1", [id]);
  const [{ s }] = await ctx.db.q<{ s: string }>("select decrypted_secret s from vault.decrypted_secrets where id=(select app_secret_id from connections where id=$1)", [id]);
  const raw = Buffer.from(JSON.stringify({ entry: [{ id: "selftest", time: Math.floor(now.getTime() / 1000), changes: [{ field: "account_update", value: { event: "DISABLED_UPDATE", ban_info: { waba_ban_state: "DISABLE" } } }] }] }));
  const r = await receive(ctx, id, raw, `sha256=${hmac(s, raw)}`);
  await ctx.db.q("update heartbeat set selftest_at=$1 where id=1", [now]);
  return r.saved ? trouble : `The self-test event was refused with ${r.status}.`;
}
