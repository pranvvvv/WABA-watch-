"use client";
import { Button } from "@astryxdesign/core/Button";
import type { ClientRow } from "@/lib/server/queries";
import { Avatar } from "./brand";
import { Mark, StatusTag } from "./status";
import { STATUS_LABEL, STATUS_ORDER } from "@/lib/status";

interface Props { rows: ClientRow[]; busy?: string | null; onAck: (incidentId: string) => void; onOpen?: (r: ClientRow) => void }

/** One tile for each state that has clients in it, worst first, with their names. */
export function Tally({ rows }: { rows: ClientRow[] }) {
  return <ul className="tally">{STATUS_ORDER.map((s) => ({ s, who: rows.filter((r) => r.status === s) })).filter((x) => x.who.length).map(({ s, who }) => <li key={s} className={`t-${s}`}>
    <span className={`status s-${s}`}><Mark status={s} /><span>{STATUS_LABEL[s]}</span></span><b className="num">{who.length}</b><p>{who.slice(0, 2).map((r) => r.name).join(", ")}{who.length > 2 ? ` and ${who.length - 2} more` : ""}</p></li>)}</ul>;
}

/** `onOpen` is used by the public demo, which has no pages of its own to link to. */
export function ClientList({ rows, busy, onAck, onOpen }: Props) {
  const sorted = [...rows].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status));
  return <><Tally rows={rows} /><ul className="list clients">{sorted.map((r) => {
    const go = (href: string) => (onOpen ? { onClick: () => onOpen(r) } : { href });
    const action = r.incident?.canAck && r.status === "critical"
      ? <Button label="Acknowledge" variant="primary" isLoading={busy === r.incident.id} onClick={() => onAck(r.incident!.id)} />
      : r.status === "unknown" && r.incident?.rule === 16 && r.connectionId ? <Button label="Replace token" {...go(`/connect/${r.connectionId}#token`)} />
      : r.incident ? <Button label="View" {...go(`/incidents/${r.incident.id}`)} />
      : r.needsSetup ? <Button label="Finish setup" {...go(r.connectionId ? `/connect/${r.connectionId}` : `/connect/new?client=${r.id}`)} /> : null;
    return <li className={`client is-${r.status}`} key={r.id}>
      <Avatar name={r.name} />
      <StatusTag status={r.status} live={r.status === "critical" && !!r.incident?.canAck} />
      <div className="who">
        {onOpen ? (r.incident ? <a href="#incident" onClick={(e) => { e.preventDefault(); onOpen(r); }}>{r.name}</a> : <strong>{r.name}</strong>) : <a href={`/clients/${r.id}`}>{r.name}</a>}
        <div className="quiet small num">{r.numbers}</div>
      </div>
      <div className="what">{r.incident && !onOpen ? <a href={`/incidents/${r.incident.id}`} style={{ textDecoration: "none" }}>{r.line}</a> : <span className={r.incident ? "" : "quiet"}>{r.line}</span>}
        {r.sub && <div key={r.sub.startsWith("Seen") ? "seen" : "sub"} className={`quiet small${r.sub.startsWith("Seen") ? " swap" : ""}`}>{r.sub}</div>}</div>
      <div className="act">{action}</div>
    </li>;
  })}</ul></>;
}
