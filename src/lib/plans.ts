/** Plans, prices and what each one includes. The front page, the billing page and the limits all read this. */
export type PlanId = "free" | "solo" | "agency";
export interface Plan { id: PlanId; name: string; usd: number; inr: number; numbers: number; seats: number; extras: boolean; backup: boolean; reports: boolean; webhook: boolean; branding: boolean }
export const PLANS: Record<PlanId, Plan> = {
  free: { id: "free", name: "Free", usd: 0, inr: 0, numbers: 1, seats: 1, extras: false, backup: false, reports: false, webhook: false, branding: false },
  solo: { id: "solo", name: "Solo", usd: 19, inr: 1499, numbers: 5, seats: 1, extras: true, backup: true, reports: true, webhook: true, branding: false },
  agency: { id: "agency", name: "Agency", usd: 49, inr: 3999, numbers: 25, seats: 3, extras: true, backup: true, reports: true, webhook: true, branding: true },
};
export const EXTRA_NUMBER_USD = 2, YEAR_MONTHS = 10, TRIAL_DAYS = 14, GRACE_DAYS = 7;
export const money = (n: number, currency: "USD" | "INR") => (currency === "INR" ? `₹${n.toLocaleString("en-IN")}` : `$${n.toLocaleString("en-US")}`);

export interface Subscription {
  plan: PlanId; status: "none" | "active" | "past_due" | "cancelled"; trial_ends_at: Date; period: "month" | "year" | null; currency: string | null; extra_numbers: number;
  current_period_end: Date | null; cancel_at_period_end: boolean; past_due_since: Date | null; customer_id: string | null; subscription_id: string | null; last_event_at: Date | null; applied: string | null;
}
export type BillingState = "trial" | "active" | "past_due" | "ending" | "free";
export interface Entitlement extends Omit<Plan, "extras"> { state: BillingState; /** When this state ends on its own. */ until: Date | null }

/** What an agency may use right now. Everything that enforces a limit asks this. */
export function entitlement(s: Subscription, now: Date): Entitlement {
  const of = (id: PlanId, state: BillingState, until: Date | null, extra = 0): Entitlement => { const { extras: _, ...p } = PLANS[id]; return { ...p, numbers: p.numbers + extra, state, until }; };
  const later = (d: Date | null) => !!d && d > now;
  if (s.plan !== "free") {
    if (s.status === "active") return of(s.plan, s.cancel_at_period_end ? "ending" : "active", s.current_period_end, s.extra_numbers);
    const grace = s.past_due_since && new Date(s.past_due_since.getTime() + GRACE_DAYS * 86_400_000);
    if (s.status === "past_due" && later(grace)) return of(s.plan, "past_due", grace, s.extra_numbers);
    // Cancelling ends at the close of the period that was paid for.
    if (s.status === "cancelled" && later(s.current_period_end)) return of(s.plan, "ending", s.current_period_end, s.extra_numbers);
  }
  if (later(s.trial_ends_at)) return of("agency", "trial", s.trial_ends_at);
  return of("free", "free", null);
}
