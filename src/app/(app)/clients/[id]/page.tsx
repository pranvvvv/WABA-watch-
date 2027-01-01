import { Fragment } from "react";
import { notFound } from "next/navigation";
import { Button } from "@/components/button";
import { Refresh } from "@/components/live";
import { ClientForm, DeleteClient, Important, Mute } from "@/components/client-actions";
import { Icon } from "@/components/icon";
import { StatusTag } from "@/components/status";
import { IncidentItems } from "@/components/incident-items";
import { getClient, listIncidents } from "@/lib/server/queries";
import { requireMember } from "@/lib/server/session";
import { limitLabel } from "@/lib/rules";
import { ago, type Status } from "@/lib/status";

const UUID = /^[0-9a-f-]{36}$/i;
const QUALITY: Record<string, string> = { GREEN: "High (green)", YELLOW: "Medium (yellow)", RED: "Low (red)" };
const TPL: Record<string, string> = { APPROVED: "Approved", PAUSED: "Paused", DISABLED: "Disabled", REJECTED: "Rejected", PENDING: "In review", FLAGGED: "At risk" };

function Spark({ days }: { days: { day: string; sent: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.sent)), w = 100 / Math.max(14, days.length);
  return <svg className="spark" viewBox="0 0 100 24" preserveAspectRatio="none" role="img" aria-label={`Messages sent per day: ${days.map((d) => `${d.day} ${d.sent}`).join(", ")}`}>
    {days.map((d, i) => { const h = (d.sent / max) * 23; return <rect key={d.day} x={i * w} width={w * 0.72} y={24 - h} height={h} fill="currentColor"><title>{`${d.day}: ${d.sent} sent`}</title></rect>; })}
  </svg>;
}

export default async function Client({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requireMember();
  const [d, incidents] = UUID.test(id) ? await Promise.all([getClient(m, id), listIncidents(m, id)]) : [null, []];
  if (!d) notFound();
  const now = new Date(), edit = m.role !== "viewer", muted = d.client.muted_until && d.client.muted_until > now;
  return <><Refresh />
    <a className="back" href="/clients"><Icon name="chevron" size={16} />Clients</a>
    <div className="head"><h1>{d.client.name}</h1><p>{d.client.contact_name}, {d.client.contact_email}</p></div>
    {!d.connections.length && edit && <div className="row-btns"><p>No number is connected for this client yet.</p><Button label="Connect a number" variant="primary" href={`/connect/new?client=${id}`} /></div>}
    {!!d.numbers.length && <section className="section section-first grid"><h2 className="c3">Numbers</h2><div className="stack c8 from5" style={{ gap: 16 }}>{d.numbers.map((n) => {
      const sent = n.traffic.reduce((a: number, t: any) => a + t.sent, 0), del = n.traffic.reduce((a: number, t: any) => a + t.delivered, 0);
      return <div key={n.id} className="panel">
        <div className="row-btns" style={{ gap: "4px 20px", marginBottom: 12 }}><StatusTag status={n.status as Status} /><strong className="num">{n.display_number}</strong>
          <span className="quiet small">{n.last_check_ok_at ? `Last good check ${ago(n.last_check_ok_at, now)}` : "Not checked yet"}</span></div>
        <div className="scroll"><table><thead><tr><th>Quality</th><th>Daily limit</th><th>Sent, 14 days</th><th>Delivered</th></tr></thead>
          <tbody><tr className="num"><td>{QUALITY[n.quality] ?? "Not rated yet"}</td><td>{limitLabel(n.messaging_limit)}</td><td>{sent.toLocaleString("en-GB")}</td><td>{sent ? `${Math.round((del / sent) * 100)}%` : "No data"}</td></tr></tbody></table></div>
        {sent > 0 && <div style={{ marginTop: 16 }}><p className="quiet small">Messages sent per day</p><Spark days={n.traffic} /></div>}
      </div>; })}</div></section>}
    {!!d.templates.length && <section className="section grid"><div className="c3"><h2>Templates</h2><p className="quiet small lede">If an important template stops, the alert is critical instead of a warning.</p></div>
      <div className="scroll c8 from5 inset"><table><thead><tr><th>Name</th><th className="wide-cell">Category</th><th>Status</th><th>Important</th></tr></thead><tbody>{d.templates.map((t) => <tr key={t.id}><td><code>{t.name.split("_").map((w: string, i: number) => <Fragment key={i}>{i > 0 && <>_<wbr /></>}{w}</Fragment>)}</code></td><td className="wide-cell">{t.category ? t.category[0] + t.category.slice(1).toLowerCase() : "Unknown"}</td><td>{TPL[t.status] ?? t.status}</td><td><Important id={t.id} name={t.name} value={t.important} canEdit={edit} /></td></tr>)}</tbody></table></div></section>}
    <section className="section grid"><h2 className="c3">History</h2><div className="c8 from5">{incidents.length ? <IncidentItems items={incidents} tz={m.tz} /> : <p className="panel quiet">No problems recorded.</p>}</div></section>
    {edit && <section className="section"><h2>Alerts for this client</h2><ul className="inset gap"><Mute id={id} until={muted ? new Intl.DateTimeFormat("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: m.tz }).format(d.client.muted_until) : null} by={d.client.muted_by} /></ul>
      <ClientForm id={id} name={d.client.name} contactName={d.client.contact_name} contactEmail={d.client.contact_email} deliveryDrop={d.client.delivery_drop} watchSilence={d.client.watch_silence} /></section>}
    {edit && <section className="section grid"><h2 className="c3">Connection</h2><div className="c8 from5"><ul className="inset">{d.connections.map((c) => <li key={c.id} className="row"><span>WhatsApp account <code>{c.waba_id}</code></span><Button label="Manage connection" href={`/connect/${c.id}`} /></li>)}
      <li className="row"><span>Stop monitoring and erase everything</span><DeleteClient id={id} name={d.client.name} /></li></ul></div></section>}</>;
}
