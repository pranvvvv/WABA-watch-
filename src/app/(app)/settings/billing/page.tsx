import { Billing } from "@/components/billing";
import { billingReady } from "@/lib/billing/dodo";
import { isLocal } from "@/lib/config";
import { asUser, getDb } from "@/lib/db";
import { subscription } from "@/lib/engine/billing";
import { day } from "@/lib/rules";
import { requireOwner } from "@/lib/server/session";
export const metadata = { title: "Billing" };
export default async function Page({ searchParams }: { searchParams: Promise<{ paid?: string }> }) {
  const m = await requireOwner(), db = await getDb(), s = await subscription(db, m.agencyId);
  const numbers = await asUser(db, m.userId, (q) => q.q<any>("select n.id, n.display_number number, n.paused_at is not null paused, cl.name client from numbers n join connection_health c on c.id=n.connection_id join clients cl on cl.id=c.client_id where n.agency_id=$1 order by n.paused_at is not null, cl.name, n.display_number", [m.agencyId]));
  return <Billing state={m.plan.state} planId={m.plan.id} planName={m.plan.name} limit={m.plan.numbers} until={m.plan.until ? day(m.plan.until, m.tz) : null} currency={s.currency === "INR" || (!s.currency && /Kolkata|Calcutta/.test(m.tz)) ? "INR" : "USD"}
    current={["active", "past_due"].includes(s.status) ? { plan: s.plan as "solo" | "agency", period: s.period ?? "month", extra: s.extra_numbers } : null} numbers={numbers} open={isLocal() || billingReady()} local={isLocal()} hasPayments={!!s.customer_id} justPaid={!!(await searchParams).paid} />;
}
