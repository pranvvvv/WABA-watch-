import { Avatar } from "./brand";
import { StatusTag } from "./status";
export function IncidentItems({ items, tz, showClient }: { items: any[]; tz: string; showClient?: boolean }) {
  const f = (d: Date) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: tz }).format(d);
  return <ul className="list panel items">{items.map((i) => <li key={i.id} className={`item${showClient ? " has-who" : ""}`}>{showClient && <Avatar name={i.client} />}
    {i.state === "resolved" ? <StatusTag status="healthy" label="Resolved" /> : <StatusTag status={i.severity === "critical" ? "critical" : i.rule === 16 ? "unknown" : i.severity === "info" ? "setup" : "warning"} label={i.severity === "info" ? "Info" : undefined} />}
    <div><a href={`/incidents/${i.id}`}>{i.summary}</a><div className="quiet small">{showClient ? `${i.client} · ` : ""}{i.state === "acknowledged" ? `Seen by ${i.acknowledged_by}` : i.state === "escalated" ? "Escalated to backup" : i.state === "open" ? "Nobody has acknowledged this" : `Resolved ${f(i.resolved_at)}`}</div></div>
    <span className="quiet small num">{f(i.opened_at)}</span></li>)}</ul>;
}
