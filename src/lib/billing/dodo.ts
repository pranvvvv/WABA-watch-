import { need } from "../config";
import { safeEqual } from "../crypto";
import { signWebhook } from "../engine/senders";
import type { BillingEvent } from "../engine/billing";
import type { PlanId } from "../plans";

export type Paid = Exclude<PlanId, "free">;
export type Period = "month" | "year";
/** The ids that `npm run dodo:setup` prints. */
export type Products = Record<`${Paid | "extra"}_${Period}`, string>;

const live = () => process.env.DODO_MODE === "live";
const base = () => (live() ? "https://live.dodopayments.com" : "https://test.dodopayments.com");
export const billingReady = () => !!(process.env.DODO_API_KEY && process.env.DODO_PRODUCTS && process.env.DODO_WEBHOOK_SECRET);
export const products = (): Products => JSON.parse(need("DODO_PRODUCTS"));

export class DodoError extends Error { constructor(readonly status: number, readonly code: string) { super(`Dodo Payments answered ${status} ${code}`); } }

export async function dodo<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(base() + path, { method, headers: { Authorization: `Bearer ${need("DODO_API_KEY")}`, "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
  const j: any = await r.json().catch(() => null);
  if (!r.ok) throw new DodoError(r.status, String(j?.code ?? "error").slice(0, 60));
  return j;
}

const extras = (period: Period, n: number) => (n > 0 ? [{ addon_id: products()[`extra_${period}`], quantity: n }] : []);

export async function checkout(a: { agencyId: string; email: string; name: string; customerId: string | null; plan: Paid; period: Period; extra: number; back: string }): Promise<string> {
  const r = await dodo("POST", "/checkouts", {
    product_cart: [{ product_id: products()[`${a.plan}_${a.period}`], quantity: 1, addons: extras(a.period, a.extra) }],
    customer: a.customerId ? { customer_id: a.customerId } : { email: a.email, name: a.name },
    return_url: `${a.back}?paid=1`, cancel_url: a.back, metadata: { agency_id: a.agencyId },
  });
  const url = new URL(r.checkout_url);
  if (url.protocol !== "https:" || !/(^|\.)dodopayments\.com$/.test(url.hostname)) throw new Error("Unexpected checkout address");
  return url.toString();
}

/** More starts now and is charged in proportion. Less starts when the paid period ends. */
export const changePlan = (id: string, a: { agencyId: string; plan: Paid; period: Period; extra: number; now: boolean }) =>
  dodo("POST", `/subscriptions/${encodeURIComponent(id)}/change-plan`, {
    product_id: products()[`${a.plan}_${a.period}`], quantity: 1, addons: extras(a.period, a.extra), metadata: { agency_id: a.agencyId }, cancel_scheduled_change_plan: true,
    ...(a.now ? { proration_billing_mode: "prorated_immediately", effective_at: "immediately", on_payment_failure: "prevent_change" } : { proration_billing_mode: "do_not_bill", effective_at: "next_billing_date" }),
  });
export const setCancel = (id: string, cancel: boolean) => dodo("PATCH", `/subscriptions/${encodeURIComponent(id)}`, { cancel_at_next_billing_date: cancel });
export const portal = async (customerId: string): Promise<string> => (await dodo("POST", `/customers/${encodeURIComponent(customerId)}/customer-portal/session`)).link;

/** Standard Webhooks: an old or wrongly signed message is refused. */
export function verifyDodo(h: Headers, raw: string, now: Date): boolean {
  const id = h.get("webhook-id") ?? "", ts = Number(h.get("webhook-timestamp"));
  if (!id || !Number.isFinite(ts) || Math.abs(now.getTime() / 1000 - ts) > 300) return false;
  const want = signWebhook(need("DODO_WEBHOOK_SECRET"), id, ts, raw)["webhook-signature"];
  return (h.get("webhook-signature") ?? "").split(" ").some((s) => safeEqual(s, want));
}

const date = (v: unknown) => { const d = typeof v === "string" ? new Date(v) : null; return d && !Number.isNaN(d.getTime()) ? d : null; };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Null for events that aren't about a subscription. */
export function readEvent(id: string, b: any, p: Products = products()): BillingEvent | null {
  if (typeof b?.type !== "string" || !b.type.startsWith("subscription.") || !b.data?.subscription_id) return null;
  const d = b.data, key = (Object.keys(p) as (keyof Products)[]).find((k) => p[k] === d.product_id && !k.startsWith("extra"));
  const [plan, period] = (key?.split("_") ?? [null, null]) as [Paid | null, Period | null];
  const agency = d.metadata?.agency_id;
  return {
    id, type: b.type, at: date(b.timestamp) ?? new Date(), agencyId: typeof agency === "string" && UUID.test(agency) ? agency : null,
    subscriptionId: d.subscription_id, customerId: d.customer?.customer_id ?? null, status: d.status, plan, period, currency: d.currency ?? null,
    extraNumbers: (d.addons ?? []).filter((a: any) => a.addon_id === p.extra_month || a.addon_id === p.extra_year).reduce((n: number, a: any) => n + (Number(a.quantity) || 0), 0),
    periodEnd: date(d.next_billing_date), cancelAtEnd: d.cancel_at_next_billing_date === true,
  };
}
