import { ApiError, route, throttle } from "@/lib/server/api";
import { getDb } from "@/lib/db";
import { appUrl, isLocal } from "@/lib/config";
import { randomToken } from "@/lib/crypto";
import { applyBilling, subscription, type BillingEvent } from "@/lib/engine/billing";
import { billingReady, changePlan, checkout, portal, setCancel, type Paid, type Period } from "@/lib/billing/dodo";
import { audit } from "@/lib/server/ops";
import { PLANS, EXTRA_NUMBER_USD } from "@/lib/plans";

const closed = () => new ApiError(503, "billing_closed", "Paying isn't open yet.", "Your trial keeps working. We'll email you when plans can be bought.");
const monthly = (s: { plan: string; extra_numbers: number }) => PLANS[s.plan as Paid].usd + s.extra_numbers * EXTRA_NUMBER_USD;

export const POST = route(async ({ m, body }) => {
  await throttle(`billing:${m.agencyId}`, 20, 3600);
  const db = await getDb(), now = new Date(), s = await subscription(db, m.agencyId);
  if (!isLocal() && !billingReady()) throw closed();
  const running = s.status === "active" || s.status === "past_due";
  /** On this computer, a pretend payment takes the same way in as a real one. */
  const pretend = (o: Partial<BillingEvent>) => db.tx((q) => applyBilling(q, {
    id: `local-${randomToken(6)}`, type: "subscription.updated", at: now, agencyId: m.agencyId, subscriptionId: s.subscription_id ?? `local-${randomToken(6)}`, customerId: "local", status: "active",
    plan: s.plan, period: s.period, currency: "USD", extraNumbers: s.extra_numbers, periodEnd: s.current_period_end, cancelAtEnd: s.cancel_at_period_end, ...o }, now));

  const failed = (e: unknown): never => {
    if (e instanceof ApiError) throw e;
    console.error("billing", (e as Error).message);
    throw new ApiError(502, "billing_failed", "The payment service didn't accept that.", "Nothing was changed. Open Manage payment to check your card, then try again.");
  };

  if (body.action === "choose") {
    const plan = body.plan as Paid, period = body.period as Period, extra = Number(body.extra ?? 0);
    if (!["solo", "agency"].includes(plan) || !["month", "year"].includes(period) || !Number.isInteger(extra) || extra < 0 || extra > 500) throw new ApiError(400, "bad_plan", "Pick a plan.", "Reload the page and choose again.");
    const end = new Date(now); if (period === "year") end.setUTCFullYear(end.getUTCFullYear() + 1); else end.setUTCMonth(end.getUTCMonth() + 1);
    if (!running) {
      if (isLocal()) { await pretend({ plan, period, extraNumbers: extra, periodEnd: end, subscriptionId: `local-${randomToken(6)}`, cancelAtEnd: false }); return { done: true }; }
      return { url: await checkout({ agencyId: m.agencyId, email: m.email, name: m.name, customerId: s.customer_id, plan, period, extra, back: `${appUrl()}/settings/billing` }).catch(failed) };
    }
    if (s.status === "past_due") throw new ApiError(409, "unpaid", "The last payment is still open.", "Choose Manage payment and pay it first.");
    if (s.plan === plan && s.period === period && s.extra_numbers === extra) throw new ApiError(409, "same_plan", "You already have this plan.", "Pick something else to change it.");
    // Cheaper per month, or going from yearly to monthly, waits for the end of what is paid.
    const up = period === s.period ? monthly({ plan, extra_numbers: extra }) > monthly(s) : period === "year";
    if (isLocal()) { await pretend({ plan, period, extraNumbers: extra, periodEnd: up ? end : s.current_period_end }); return { done: true }; }
    await changePlan(s.subscription_id!, { agencyId: m.agencyId, plan, period, extra, now: up }).catch(failed);
    await audit(db, m, `billing.change:${plan}:${period}:${extra}`, m.agencyId);
    return up ? { done: true, soon: true } : { done: true, later: s.current_period_end };
  }
  if (body.action === "cancel" || body.action === "resume") {
    const cancel = body.action === "cancel";
    if (!running) throw new ApiError(409, "nothing", "There is no paid plan to change.", "Reload the page.");
    if (isLocal()) await pretend({ cancelAtEnd: cancel });
    else {
      await setCancel(s.subscription_id!, cancel).catch(failed);
      // Shown at once; Dodo's own event confirms it.
      await db.q("update subscriptions set cancel_at_period_end=$2, updated_at=$3 where agency_id=$1", [m.agencyId, cancel, now]);
    }
    await audit(db, m, `billing.${body.action}`, m.agencyId);
    return { done: true };
  }
  if (body.action === "portal") {
    if (isLocal()) throw new ApiError(409, "local", "There are no invoices in local mode.", "On the live site this opens your cards and invoices.");
    if (!s.customer_id) throw new ApiError(409, "no_customer", "There are no payments yet.", "Choose a plan first.");
    return { url: await portal(s.customer_id).catch(failed) };
  }
  throw new ApiError(400, "bad_action", "Unknown action.", "Reload the page and try again.");
}, { owner: true });
