"use client";
import { Button } from "@astryxdesign/core/Button";
import type { ClientRow } from "@/lib/server/queries";
import { StatusTag } from "./status";
import { STATUS_ORDER } from "@/lib/status";

interface Props { rows: ClientRow[]; busy?: string | null; onAck: (incidentId: string) => void; onOpen?: (r: ClientRow) => void }

/** `onOpen` is used by the public demo, which has no pages of its own to link to. */
export function ClientList({ rows, busy, onAck, onOpen }: Props) {
  const sorted = [...rows].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status));
  return <ul className="list">{sorted.map((r) => {
    const go = (href: string) => (onOpen ? { onClick: () => onOpen(r) } : { href });
    const action = r.incident?.canAck && r.status === "critical"
      ? <Button label="Acknowledge" variant="primary" isLoading={busy === r.incident.id} onClick={() => onAck(r.incident!.id)} />
      : r.status === "unknown" && r.incident?.rule === 16 && r.connectionId ? <Button label="Replace token" {...go(`/connect/${r.connectionId}#token`)} />
      : r.incident ? <Button label="View" {...go(`/incidents/${r.incident.id}`)} />
      : r.needsSetup ? <Button label="Finish setup" {...go(r.connectionId ? `/connect/${r.connectionId}` : `/connect/new?client=${r.id}`)} /> : null;
    return <li className={`client is-${r.status}`} key={r.id}>
      <StatusTag status={r.status} live={r.status === "critical" && !!r.incident?.canAck} />
      <div className="who">
        {onOpen ? (r.incident ? <a href="#incident" onClick={(e) => { e.preventDefault(); onOpen(r); }}>{r.name}</a> : <strong>{r.name}</strong>) : <a href={`/clients/${r.id}`}>{r.name}</a>}
        <div className="quiet small num">{r.numbers}</div>
      </div>
      <div className="what">{r.incident && !onOpen ? <a href={`/incidents/${r.incident.id}`} style={{ textDecoration: "none" }}>{r.line}</a> : <span className={r.incident ? "" : "quiet"}>{r.line}</span>}
        {r.sub && <div key={r.sub.startsWith("Seen") ? "seen" : "sub"} className={`quiet small${r.sub.startsWith("Seen") ? " swap" : ""}`}>{r.sub}</div>}</div>
      <div className="act">{action}</div>
    </li>;
  })}</ul>;
}
