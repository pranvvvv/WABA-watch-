import { Icon } from "./icon";
import { Mark } from "./status";
export function IncidentItems({ items, tz, showClient }: { items: any[]; tz: string; showClient?: boolean }) {
  const f = (d: Date) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: tz }).format(d);
  return <ul className="inset">{items.map((i) => { const s = i.state === "resolved" ? "healthy" : i.severity === "critical" ? "critical" : i.rule === 16 ? "unknown" : i.severity === "info" ? "setup" : "warning";
    return <li key={i.id} className={`client${i.state === "resolved" ? " is-healthy" : ""}`}><Mark status={s} size={24} /><div className="client-main">
      <p className="client-who"><a className="cover" href={`/incidents/${i.id}`}>{showClient ? i.client : i.summary}</a><span className="num">{f(i.opened_at)}</span></p>{showClient && <p className="client-line">{i.summary}</p>}
      <p className="client-sub">{i.state === "acknowledged" ? `Seen by ${i.acknowledged_by}` : i.state === "escalated" ? "Escalated to backup" : i.state === "open" ? "Nobody has acknowledged this" : `Resolved ${f(i.resolved_at)}`}</p></div><Icon name="chevron" size={16} /></li>; })}</ul>;
}
