import type { Q } from "../db";
import { randomToken } from "../crypto";
import { queueMail } from "./mail";
import { DAY, type Ctx } from "./types";

export interface ReportData {
  daysWatched: number; days: number; sent: number; delivered: number; before: { sent: number; delivered: number } | null;
  numbers: { number: string; quality: string | null; limit: string | null; sent: number; delivered: number }[];
  problems: { summary: string; severity: "critical" | "warning"; opened: string; resolved: string | null }[];
}
/** Fewer days than this say nothing useful about a month. */
const ENOUGH_DAYS = 14;

export const monthName = (iso: string) => new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));

/** On the first day of a month, in each agency's own time zone, drafts a report per client about the month before. */
export async function draftReports(ctx: Ctx) {
  const now = ctx.now();
  const due = await ctx.db.q<{ id: string; month: string }>(
    `select a.id, to_char(date_trunc('month', $1::timestamptz at time zone a.timezone) - interval '1 month', 'YYYY-MM-DD') as month from agencies a join subscriptions s on s.agency_id=a.id
     where not a.internal and (s.trial_ends_at > $1 or s.status in ('active','past_due') or (s.status='cancelled' and s.current_period_end > $1))
       and (a.last_report_month is null or a.last_report_month < (date_trunc('month', $1::timestamptz at time zone a.timezone) - interval '1 month')::date) limit 20`, [now]);
  for (const a of due) await ctx.db.tx(async (q) => {
    let ready = 0;
    for (const c of await q.q<{ id: string }>("select c.id from clients c where agency_id=$1 and exists (select 1 from connections where client_id=c.id)", [a.id])) if (await draft(q, a.id, c.id, a.month, now)) ready++;
    await q.q("update agencies set last_report_month=$2::date where id=$1", [a.id, a.month]);
    if (ready) await queueMail(q, a.id, `reports:${a.month}`, "owners", {
      subject: `${ready} client report${ready === 1 ? "" : "s"} for ${monthName(a.month)} ready to check`,
      text: `The report drafts for ${monthName(a.month)} are ready. Nothing goes to a client until you approve it.`, buttons: [{ text: "Check the reports", url: "{app}/reports" }] }, now);
  });
}

/** True when there was enough to report on. */
export async function draft(q: Q, agencyId: string, clientId: string, month: string, now: Date): Promise<boolean> {
  const [r] = await q.q<{ from: Date; to: Date }>("select ($2::date::timestamp at time zone timezone) as from, (($2::date + interval '1 month')::timestamp at time zone timezone) as to from agencies where id=$1", [agencyId, month]);
  const days = Math.round((r.to.getTime() - r.from.getTime()) / DAY);
  const [{ since }] = await q.q<{ since: Date }>("select min(created_at) since from connections where client_id=$1", [clientId]);
  const daysWatched = Math.max(0, Math.min(days, Math.floor((r.to.getTime() - since.getTime()) / DAY)));
  const numbers = await q.q<any>(
    `select n.display_number "number", n.quality, n.messaging_limit "limit", coalesce(sum(t.sent),0)::int sent, coalesce(sum(t.delivered),0)::int delivered
     from numbers n join connections c on c.id=n.connection_id left join traffic t on t.number_id=n.id and t.bucket >= $2 and t.bucket < $3
     where c.client_id=$1 and n.paused_at is null group by n.id order by n.display_number`, [clientId, r.from, r.to]);
  const problems = await q.q<any>(
    `select summary, severity, opened_at, resolved_at from incidents where client_id=$1 and severity<>'info' and not not_real and merged_into is null and state not in ('suspected','dropped') and opened_at < $3 and (resolved_at is null or resolved_at >= $2)
     order by opened_at limit 30`, [clientId, r.from, r.to]);
  const [prev] = await q.q<{ data: ReportData }>("select data from reports where client_id=$1 and month = ($2::date - interval '1 month')::date and state<>'not_enough_data'", [clientId, month]);
  const total = (k: "sent" | "delivered") => numbers.reduce((a: number, n: any) => a + n[k], 0);
  const data: ReportData = { daysWatched, days, sent: total("sent"), delivered: total("delivered"), before: prev ? { sent: prev.data.sent, delivered: prev.data.delivered } : null, numbers,
    problems: problems.map((p) => ({ summary: p.summary, severity: p.severity, opened: p.opened_at.toISOString(), resolved: p.resolved_at && p.resolved_at < r.to ? p.resolved_at.toISOString() : null })) };
  const enough = daysWatched >= ENOUGH_DAYS && numbers.length > 0;
  await q.q("insert into reports (agency_id, client_id, month, state, data, token, created_at) values ($1,$2,$3::date,$4,$5::text::jsonb,$6,$7) on conflict (client_id, month) do nothing",
    [agencyId, clientId, month, enough ? "draft" : "not_enough_data", JSON.stringify(data), randomToken(), now]);
  return enough;
}

/** A person approves first. Only then does the client hear about it. */
export async function approveReport(q: Q, id: string, by: string, now: Date) {
  return (await q.q("update reports set state='approved', approved_by=$2, approved_at=$3 where id=$1 and state='draft' returning 1", [id, by, now])).length > 0;
}
export async function sendReport(q: Q, id: string, now: Date): Promise<string | null> {
  const [r] = await q.q<any>("select r.*, to_char(r.month,'YYYY-MM-DD') m, c.name client, c.contact_name, c.contact_email, a.name agency from reports r join clients c on c.id=r.client_id join agencies a on a.id=r.agency_id where r.id=$1 and r.state in ('approved','sent') for update of r", [id]);
  if (!r) return null;
  await q.q("update reports set state='sent' where id=$1", [id]);
  await queueMail(q, r.agency_id, `report:${id}`, r.contact_email, {
    subject: `${r.client}: WhatsApp report for ${monthName(r.m)}`,
    text: `Hi ${r.contact_name.split(" ")[0]},\n\nHere is the ${monthName(r.m)} report on ${r.client}'s WhatsApp number, from ${r.agency}.`, buttons: [{ text: "Open the report", url: `{app}/report/${r.token}` }] }, now);
  return r.contact_email;
}
