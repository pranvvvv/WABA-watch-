import type { Q } from "../db";
import { entitlement, GRACE_DAYS, PLANS, type Entitlement, type PlanId, type Subscription } from "../plans";
import { day } from "../rules";
import { queueMail } from "./mail";
import { DAY, type Ctx } from "./types";

export async function subscription(q: Q, agencyId: string): Promise<Subscription> {
  const [s] = await q.q<Subscription>("select * from subscriptions where agency_id=$1", [agencyId]);
  if (!s) throw new Error("Agency has no subscription row");
  return s;
}
export const entitled = async (q: Q, agencyId: string, now: Date): Promise<Entitlement> => entitlement(await subscription(q, agencyId), now);

/**
 * Pauses numbers beyond the plan and wakes them again when there is room. Numbers the agency picked come
 * first, newest pick on top, then the oldest. Safe to run at any time.
 */
export async function enforceNumbers(q: Q, agencyId: string, now: Date): Promise<{ paused: { number: string; client: string }[]; resumed: number }> {
  await q.q("select 1 from agencies where id=$1 for update", [agencyId]);
  const { numbers: limit } = await entitled(q, agencyId, now);
  const all = await q.q<{ id: string; connection_id: string; paused_at: Date | null; number: string; client: string }>(
    `select n.id, n.connection_id, n.paused_at, n.display_number number, cl.name client from numbers n join connections c on c.id=n.connection_id join clients cl on cl.id=c.client_id
     where n.agency_id=$1 order by n.chosen_at desc nulls last, n.created_at, n.phone_number_id`, [agencyId]);
  const paused = [], touched = new Set<string>();
  let resumed = 0;
  for (const [i, n] of all.entries()) {
    if (i >= limit && !n.paused_at) {
      await q.q("update numbers set paused_at=$2 where id=$1", [n.id, now]);
      await quiet(q, "number_id=$1", n.id, now);
      paused.push({ number: n.number, client: n.client }); touched.add(n.connection_id);
    } else if (i < limit && n.paused_at) {
      await q.q("update numbers set paused_at=null, last_check_ok_at=null, next_check_at=$2, next_traffic_at=$2 where id=$1", [n.id, now]);
      resumed++; touched.add(n.connection_id);
    }
  }
  for (const id of touched) {
    const [c] = await q.q<{ paused_at: Date | null; off: boolean }>("select paused_at, (select bool_and(paused_at is not null) from numbers where connection_id=c.id) off from connections c where id=$1 for update", [id]);
    if (c.off && !c.paused_at) {
      await q.q("update connections set paused_at=$2 where id=$1", [id, now]);
      await quiet(q, "connection_id=$1", id, now);
    } else if (!c.off && c.paused_at) {
      // Meta's notices kept arriving while nobody was watching. Read them now, in case one still matters.
      await q.q("update webhook_events set processed_at=null, parked_at=null, attempts=0, next_attempt_at=$3 where connection_id=$1 and received_at >= $2", [id, c.paused_at, now]);
      await q.q("update connections set paused_at=null, last_check_ok_at=null, next_token_check_at=$2, next_daily_at=$2, next_templates_at=$2 where id=$1", [id, now]);
    }
  }
  return { paused, resumed };
}

/** Applies the limit and tells the owners which numbers went quiet because of it. */
export async function enforceAndTell(q: Q, agencyId: string, now: Date) {
  const r = await enforceNumbers(q, agencyId, now);
  if (r.paused.length) {
    const e = await entitled(q, agencyId, now);
    await queueMail(q, agencyId, `paused:${now.getTime()}`, "owners", {
      subject: `${n(r.paused.length, "number")} not watched`,
      text: `Your agency is on the ${e.name} plan, which covers ${n(e.numbers, "number")}.\n\nThese are paused. You will not get alerts about them:\n${r.paused.map((p) => `${p.client}, ${p.number}`).join("\n")}\n\nYou can choose a different plan, or pick which numbers stay on.`, buttons: open }, now);
  }
  return r;
}

/** Closes open problems of a number we stopped watching, without claiming that it recovered. */
async function quiet(q: Q, where: string, id: string, now: Date) {
  await q.q(`with closed as (update incidents set state=case when state='suspected' then 'dropped' else 'resolved' end, resolved_at=$2, next_alert_at=null, recovering_since=null
      where ${where} and state in ('suspected','open','escalated','acknowledged') returning id, agency_id)
    insert into incident_events (agency_id, incident_id, type, message, at) select agency_id, id, 'paused', 'Stopped watching: this number is paused because of the plan. We don''t know whether the problem is over.', $2 from closed`, [id, now]);
  await q.q(`update notifications set state='failed', last_error='Paused by plan' where state='queued' and incident_id in (select id from incidents where ${where} and resolved_at=$2)`, [id, now]);
}

// ------------------------------------------------------------- from Dodo

export interface BillingEvent {
  id: string; type: string; at: Date; agencyId: string | null; subscriptionId: string; customerId: string | null; status: string;
  plan: PlanId | null; period: "month" | "year" | null; currency: string | null; extraNumbers: number; periodEnd: Date | null; cancelAtEnd: boolean;
}

/** Applies one signed billing event. Repeats and late arrivals change nothing. */
export async function applyBilling(q: Q, e: BillingEvent, now: Date): Promise<"applied" | "ignored" | "duplicate"> {
  const [known] = await q.q<{ agency_id: string }>("select agency_id from subscriptions where subscription_id=$1 or agency_id::text=$2 order by (subscription_id=$1) desc nulls last limit 1", [e.subscriptionId, e.agencyId ?? ""]);
  const agencyId = known?.agency_id ?? null;
  const [fresh] = await q.q("insert into billing_events (id, agency_id, type, event_time, received_at) values ($1,$2,$3,$4,$5) on conflict do nothing returning 1", [e.id, agencyId, e.type, e.at, now]);
  if (!fresh) return "duplicate";
  if (!agencyId) return "ignored";
  const [s] = await q.q<Subscription>("select * from subscriptions where agency_id=$1 for update", [agencyId]);
  const same = s.subscription_id === e.subscriptionId;
  if (same && s.last_event_at && s.last_event_at > e.at) return "ignored";
  const status = e.status === "active" ? "active" : e.status === "past_due" || e.status === "on_hold" ? "past_due" : e.status === "cancelled" || e.status === "expired" ? "cancelled" : null;
  // Pending and failed attempts aren't subscriptions. An old one ending must not touch its replacement.
  if (!status || (!same && (status !== "active" || (s.last_event_at && s.last_event_at > e.at)))) return "ignored";
  if (!e.plan) throw new Error(`Billing event ${e.id} names a product that isn't in DODO_PRODUCTS`);
  const failedFirst = status === "past_due" ? s.past_due_since ?? e.at : null;
  await q.q(`update subscriptions set plan=$2, status=$3, period=$4, currency=$5, extra_numbers=$6, current_period_end=$7, cancel_at_period_end=$8, past_due_since=$9, customer_id=coalesce($10, customer_id), subscription_id=$11, last_event_at=$12, updated_at=$13 where agency_id=$1`,
    // When a subscription is over, its next billing date is the end of what was paid for.
    [agencyId, e.plan, status, e.period, e.currency, e.extraNumbers, e.periodEnd, e.cancelAtEnd, failedFirst, e.customerId, e.subscriptionId, e.at, now]);
  await q.q("update billing_events set applied=true where id=$1", [e.id]);
  await settle(q, agencyId, now);
  return "applied";
}

// ---------------------------------------------------------- time passing

const n = (x: number, w: string) => `${x} ${w}${x === 1 ? "" : "s"}`;
const open = [{ text: "Open billing", url: "{app}/settings/billing" }];

/** Brings numbers in line with the plan, and tells the owners what changed. */
export async function settle(q: Q, agencyId: string, now: Date) {
  const s = await subscription(q, agencyId), e = entitlement(s, now);
  const applied = `${e.id}:${e.numbers}`;
  if (s.applied === applied) return;
  const r = await enforceAndTell(q, agencyId, now);
  await q.q("update subscriptions set applied=$2 where agency_id=$1", [agencyId, applied]);
  if (!r.paused.length && s.applied && e.state === "free") await queueMail(q, agencyId, `free:${now.getTime()}`, "owners", { subject: "You are now on the Free plan", text: `Your agency has moved to the Free plan. It covers ${n(e.numbers, "number")}, without the backup contact, client reports or webhooks.\n\nYou can choose a paid plan at any time.`, buttons: open }, now);
}

/** Trials ending, failed payments running out. Runs every minute. */
export async function billingSweep(ctx: Ctx) {
  const now = ctx.now();
  const rows = await ctx.db.q<Subscription & { agency_id: string; timezone: string }>("select s.*, a.timezone from subscriptions s join agencies a on a.id=s.agency_id where not a.internal");
  for (const s of rows) {
    const e = entitlement(s, now);
    if (s.applied !== `${e.id}:${e.numbers}`) await ctx.db.tx((q) => settle(q, s.agency_id, now));
    const left = e.until ? Math.ceil((e.until.getTime() - now.getTime()) / DAY) : 0;
    if (e.state === "trial" && left <= 3) await queueMail(ctx.db, s.agency_id, `trial:${left <= 1 ? 1 : 3}`, "owners", {
      subject: `Your trial ends on ${day(e.until!, s.timezone)}`,
      text: `Your 14-day trial of the Agency plan ends on ${day(e.until!, s.timezone)}.\n\nIf you do nothing, you move to the Free plan. It watches 1 number and the others are paused. You won't be charged, because we don't have a card.\n\nTo keep everything on, choose a plan.`, buttons: open }, now);
    if (e.state === "past_due") {
      const since = Math.floor((now.getTime() - s.past_due_since!.getTime()) / DAY), step = since >= GRACE_DAYS - 1 ? 3 : since >= 3 ? 2 : 1;
      await queueMail(ctx.db, s.agency_id, `payment:${s.past_due_since!.getTime()}:${step}`, "owners", {
        subject: step === 3 ? "Last reminder: your payment failed" : "Your payment failed",
        text: `We couldn't take the payment for your ${PLANS[s.plan].name} plan.\n\nEverything keeps working until ${day(e.until!, s.timezone)}. After that you move to the Free plan, and all numbers but one are paused.\n\nPlease update your payment method.`, buttons: open }, now);
    }
  }
}
