"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { api, type Problem } from "@/lib/client-api";
import { EXTRA_NUMBER_USD, money, PLANS, YEAR_MONTHS, type BillingState, type PlanId } from "@/lib/plans";
import { Button } from "./button";
import { Icon } from "./icon";
import { Refresh } from "./live";
import { Segmented } from "./segmented";
import { Sheet } from "./sheet";

interface Props { state: BillingState; planId: PlanId; planName: string; limit: number; until: string | null; currency: "USD" | "INR"; current: { plan: "solo" | "agency"; period: "month" | "year"; extra: number } | null; numbers: { id: string; number: string; paused: boolean; client: string }[]; open: boolean; local: boolean; hasPayments: boolean; justPaid: boolean }
const HAS: Record<"solo" | "agency", string[]> = { solo: ["1 seat", "Backup contact and escalation", "Monthly client reports", "Webhooks for n8n and Make"], agency: ["3 seats", "Everything in Solo", "Your own logo and colour on reports"] };

export function Billing({ state, planName, limit, until, currency, current, numbers, open, local, hasPayments, justPaid }: Props) {
  const r = useRouter(); const [period, setPeriod] = useState<string>(current?.period ?? "month"), [extra, setExtra] = useState(current?.extra ?? 0), [busy, setBusy] = useState(""), [p, setP] = useState<Problem | null>(null), [ok, setOk] = useState(""), [ask, setAsk] = useState(false);
  const act = async (name: string, body: unknown, path = "/api/billing") => {
    setBusy(name); setP(null); setOk(""); const x = await api(path, "POST", body); setAsk(false);
    if (x.data?.url) { location.href = x.data.url; return; }
    setP(x.problem ?? null); if (!x.problem) setOk(x.data?.later ? "Saved. The change starts when your paid period ends." : x.data?.soon ? "Sent. Your new plan shows here in a moment." : "Saved"); setBusy(""); r.refresh();
  };
  const say = { trial: [`Free trial of the Agency plan until ${until}`, "After that you move to the Free plan unless you choose one below. We never charge without you choosing a plan."], active: [`${planName} plan`, until ? `Renews on ${until}.` : ""], ending: [`${planName} plan, ends on ${until}`, "Everything keeps working until then. After that you move to the Free plan."],
    past_due: ["Your last payment failed", `Everything keeps working until ${until}. Update your card before then, or you move to the Free plan.`], free: ["Free plan", "One number, one seat, Telegram and email alerts."] }[state];
  const waiting = justPaid && !current, on = numbers.filter((n) => !n.paused).length, months = period === "year" ? YEAR_MONTHS : 1;
  return <>{waiting && <><Refresh every={3000} /><div className="gap top-gap"><Banner status="info" title="Thanks. We’re waiting for the payment to be confirmed" description="This usually takes a few seconds. The page updates by itself." /></div></>}
    {p && <div className="gap top-gap"><Banner status="error" title={p.message} description={p.fix} /></div>}{ok && <div className="gap top-gap"><Banner status="success" title={ok} /></div>}
    <section className="section"><h2>Your plan</h2><div className="panel stack"><div><h3>{say[0]}</h3><p className="quiet">{say[1]}</p></div><p>{on} of {limit} number{limit === 1 ? "" : "s"} in use.</p>
      <div className="row-btns">{hasPayments && <Button variant={state === "past_due" ? "primary" : "secondary"} label="Manage payment and invoices" isLoading={busy === "portal"} onClick={() => act("portal", { action: "portal" })} />}
        {state === "ending" && current && <Button variant="primary" label="Keep my plan" isLoading={busy === "resume"} onClick={() => act("resume", { action: "resume" })} />}{(state === "active" || state === "past_due") && <Button variant="destructive" label="Cancel plan" onClick={() => setAsk(true)} />}</div></div></section>
    <section className="section"><h2>{current ? "Change your plan" : "Choose a plan"}</h2>
      {!open && <div className="gap"><Banner status="info" title="Paying isn’t open yet" description="Your trial keeps working. We’ll email you when plans can be bought." /></div>}
      <Segmented label="Pay" value={period} onChange={setPeriod} options={[{ id: "month", label: "Monthly" }, { id: "year", label: "Yearly, 2 months free" }]} />
      <div className="pick">{(["solo", "agency"] as const).map((id) => { const x = PLANS[id], base = (currency === "INR" ? x.inr : x.usd) * months, same = current?.plan === id && current.period === period && current.extra === extra; return <article key={id} className="panel">
        <h3>{x.name}</h3><p className="quiet">{x.numbers} numbers</p><p className="price num"><b>{money(base, currency)}</b><span>a {period}</span></p>
        <ul>{HAS[id].map((h) => <li key={h}><Icon name="check" size={16} />{h}</li>)}</ul>
        <Button variant={id === "agency" && !same ? "primary" : "secondary"} label={same ? "Your plan" : current ? `Change to ${x.name}` : `Choose ${x.name}`} isDisabled={same || !open} isLoading={busy === id} onClick={() => act(id, { action: "choose", plan: id, period, extra })} /></article>; })}</div>
      <div className="panel row top-gap"><span><strong>Extra numbers</strong><br /><span className="quiet small">{money(EXTRA_NUMBER_USD * months, "USD")} each a {period}{extra > 0 && `, ${money(EXTRA_NUMBER_USD * months * extra, "USD")} for ${extra}`}</span></span>
        <span className="row-btns"><Button size="sm" iconOnly icon="minus" label="One less" isDisabled={!extra} onClick={() => setExtra(extra - 1)} /><strong className="num count" aria-live="polite">{extra}</strong><Button size="sm" iconOnly icon="plus" label="One more" isDisabled={extra >= 500} onClick={() => setExtra(extra + 1)} /></span></div>
      <p className="foot-note">{local ? "In local mode choosing a plan only pretends to pay." : "Payments are handled by Dodo Payments, which sells you the plan and sends the invoice. Tax may be added at checkout, where you see the final amount in your currency."}</p></section>
    {numbers.length > 0 && <section className="section"><h2>Numbers on your plan</h2><ul className="inset">{numbers.map((n) => <li key={n.id} className="row"><span className="num"><strong>{n.client}</strong><br /><span className="quiet small">{n.number}</span></span>{n.paused ? <Button size="sm" label="Watch this one" isLoading={busy === n.id} onClick={() => act(n.id, {}, `/api/numbers/${n.id}`)} /> : <span className="quiet small">Watched</span>}</li>)}</ul>
      {numbers.some((n) => n.paused) && <p className="foot-note">A paused number isn&rsquo;t watched and sends no alerts. If your plan is full, watching one pauses another.</p>}</section>}
    <Sheet open={ask} onClose={() => setAsk(false)} label="Cancel your plan?" size="alert"><div className="alert"><h2>Cancel your plan?</h2><p>{until ? `It keeps working until ${until}. ` : ""}Then you move to the Free plan: one number is watched and the others are paused. Nothing is deleted.</p>
      <div className="alert-btns"><Button variant="destructive" label="Cancel plan" isLoading={busy === "cancel"} onClick={() => act("cancel", { action: "cancel" })} /><Button label="Keep it" onClick={() => setAsk(false)} /></div></div></Sheet></>;
}
