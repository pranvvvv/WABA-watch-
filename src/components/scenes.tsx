import { demoData } from "@/lib/demo-data";
import { headline } from "@/lib/headline";
import { clientNote, RULES } from "@/lib/rules";
import { STATUS_LABEL, STATUS_ORDER } from "@/lib/status";
import { Avatar, Logo } from "./brand";
import { Icon, type IconName } from "./icon";
import { Mark, StatusTag } from "./status";

/** Pictures of the product, drawn with the product's own words and the demo's invented clients. */
const { rows, incidents } = demoData(new Date(Date.UTC(2026, 11, 29, 9, 0)));
const ban = incidents["demo-1"];
const TRAFFIC: Record<string, number[]> = {
  "demo-1": [62, 70, 66, 81, 74, 40, 38, 72, 78, 85, 80, 88, 46, 41], "demo-2": [50, 58, 54, 60, 63, 71, 68, 52, 55, 61, 57, 30, 12, 9],
  "demo-3": [34, 41, 38, 44, 47, 20, 18, 40, 45, 42, 48, 0, 0, 0], "demo-4": [44, 48, 52, 50, 58, 22, 20, 51, 56, 60, 57, 63, 25, 24], "demo-5": [70, 66, 74, 78, 82, 90, 86, 69, 73, 77, 80, 84, 92, 88],
};
const Bars = ({ v, s }: { v: number[]; s: string }) => <svg className={`bars s-${s}`} viewBox="0 0 98 28" aria-hidden="true">{v.map((x, i) => x ? <rect key={i} x={i * 7} y={28 - x * 0.28} width="5" height={x * 0.28} rx="1.5" /> : <rect key={i} x={i * 7} y="25" width="5" height="3" rx="1.5" className="none" />)}</svg>;

export function Dashboard() {
  return <figure className="window product" aria-label="The client list in WABA Watch, with sample data">
    <div className="window-bar" aria-hidden="true"><Logo size={22} /><b>Clients</b><span>Incidents</span><span className="opt">Settings</span><em>Sample data</em></div>
    <div className="window-in">
      <p className="window-title">{headline(rows)}</p>
      <ul>{rows.map((r) => <li key={r.id} className={`is-${r.status}`}><Avatar name={r.name} /><div className="w-who"><b>{r.name}</b><span className="num">{r.numbers}</span></div>
        <p className="w-line">{r.line}</p><Bars v={TRAFFIC[r.id]} s={r.status} /><StatusTag status={r.status} live={r.status === "critical"} /></li>)}</ul>
    </div></figure>;
}

export function Phone() {
  return <figure className="hero-card phone product" aria-label="Example alert on Telegram"><div className="phone-in">
    <div className="phone-top"><Logo size={34} /><div><b>WABA Watch</b><span>bot</span></div><time>09:06</time></div>
    <div className="chat"><div className="bubble old"><b>Daily digest: 1 thing to know</b><p>Oak Street Bakery: {RULES[9].copy({ data: { quality: "YELLOW" }, deadline: null, tz: "UTC" }).summary}</p></div><div className="bubble pop" style={{ ["--d" as string]: "1.5s" }}><StatusTag status="critical" /><p className="bubble-who">Bloom Dental<br /><span className="num">{ban.number}</span></p><p className="bubble-main">{ban.summary}</p><p>{ban.effect}</p><p><b>Do this now:</b> {ban.next}</p></div>
      <div className="keys pop" style={{ ["--d" as string]: "1.75s" }} aria-hidden="true"><span className="on">Acknowledge</span><span>Open in Meta</span><span>Draft client note</span></div>
      <div className="bubble mini pop" style={{ ["--d" as string]: "2.6s" }}><p>Acknowledged by Priya. Repeats stopped.</p></div></div>
  </div></figure>;
}

/** Quiet for half an hour turns a number grey. */
export function CheckStrip() {
  return <div className="strip-fig" role="img" aria-label="A row of checks. The early ones are green. Once answers stop, the rest are grey and dashed.">
    <div>{Array.from({ length: 24 }, (_, i) => <i key={i} className={i < 15 ? "ok" : i < 18 ? "miss" : "grey"} style={{ ["--i" as string]: i }} />)}</div>
    <p aria-hidden="true"><span>Healthy</span><span>No answer</span><span>Unknown</span></p></div>;
}

const SYMPTOMS: [string, IconName][] = [["Ban scheduled", "clock"], ["Number can’t send", "mute"], ["Delivery drop", "drop"], ["Traffic stopped", "pause"]];
export function Merge() {
  return <div className="merge" role="img" aria-label="Four symptoms, a scheduled ban, a number that can't send, a delivery drop and stopped traffic, join into one alert: Meta has disabled this WhatsApp account.">
    <ul aria-hidden="true">{SYMPTOMS.map(([t, i]) => <li key={t}><Icon name={i} size={18} />{t}</li>)}</ul>
    <svg viewBox="0 0 120 200" preserveAspectRatio="none" aria-hidden="true">{[25, 75, 125, 175].map((y) => <path key={y} d={`M0 ${y}C70 ${y} 50 100 120 100`} pathLength={1} />)}</svg>
    <div className="merge-one" aria-hidden="true"><StatusTag status="critical" /><b>{RULES[2].copy({ data: {}, deadline: null, tz: "UTC" }).summary}</b><span>1 alert, not 5</span></div></div>;
}

export function Note() {
  const t = clientNote({ summary: ban.summary, effect: ban.effect, client: ban.client.name, contact: ban.client.contact, resolved: false }).trim().split("\n\n");
  return <figure className="letter product" aria-label="Example client note"><div className="letter-to"><Avatar name={ban.client.contact} size="sm" /><span>Note to {ban.client.contact}</span><Icon name="pen" size={16} /></div>{t.map((p) => <p key={p}>{p}</p>)}<span className="fake-btn" aria-hidden="true">Copy note</span></figure>;
}

export function Templates() {
  const T = [["class_reminder", "Paused", "warning"], ["order_ready", "Approved", "healthy"], ["spring_offer", "Rejected", "warning"], ["payment_receipt", "Approved", "healthy"]] as const;
  return <ul className="tpl product">{T.map(([n, s, k]) => <li key={n}><code>{n}</code><StatusTag status={k} label={s} /></li>)}</ul>;
}

export function Delivery() {
  const v = [96, 95, 97, 96, 94, 96, 97, 95, 96, 81, 72, 72];
  return <figure className="delivery"><svg viewBox="0 0 240 110" preserveAspectRatio="none" role="img" aria-label="Share of messages delivered: steady at about 96%, then a fall to 72%."><rect x="0" y="6" width="240" height="14" className="norm" />{v.map((x, i) => { const h = (x - 40) * 1.7; return <rect key={i} x={i * 20 + 3} y={110 - h} width="14" height={h} rx="3" className={x < 90 ? "low" : "bar"} />; })}</svg>
    <figcaption><span>Normal, 96%</span><b>72% now</b></figcaption></figure>;
}

export function Digest() {
  return <figure className="digest" aria-label="Example morning digest"><svg viewBox="0 0 320 130" aria-hidden="true" preserveAspectRatio="xMidYMax slice">{[120, 92, 64].map((r, i) => <circle key={r} cx="160" cy="130" r={r} className={`sun s${i}`} />)}<circle cx="160" cy="130" r="38" className="sun-core" /></svg>
    <div className="digest-card product"><b>Daily digest: 2 things to know</b><p>Oak Street Bakery: {RULES[9].copy({ data: { quality: "YELLOW" }, deadline: null, tz: "UTC" }).summary}</p><p>Kite Tutors: {RULES[15].copy({ data: { used: 840 }, deadline: null, tz: "UTC" }).summary}</p></div></figure>;
}

export function Portfolio() {
  return <div className="portfolio"><p className="portfolio-name">Bloom Dental&rsquo;s own Meta portfolio</p>
    <div className="portfolio-apps"><div className="app-tile live"><span className="app-ico"><Icon name="chat" /></span><b>Live app</b><p>Their bot sends and answers here. We never touch it.</p></div>
      <div className="app-tile mon"><span className="app-ico"><Icon name="eye" /></span><b>Monitor app</b><p>Reads health, limits and notices. Nothing else.</p></div></div>
    <div className="tokens"><p className="ok"><Icon name="check" size={18} /><code>whatsapp_business_management</code><b>Accepted</b></p><p className="no"><Icon name="cross" size={18} /><code>whatsapp_business_messaging</code><b>Refused</b></p></div></div>;
}

export function Legend() { return <ul className="legend">{STATUS_ORDER.map((s) => <li key={s} className={`status s-${s}`}><Mark status={s} /><span>{STATUS_LABEL[s]}</span></li>)}</ul>; }
