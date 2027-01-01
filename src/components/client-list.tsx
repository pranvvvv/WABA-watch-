"use client";
import { useState } from "react";
import type { ClientRow } from "@/lib/server/queries";
import { STATUS_ORDER, type Status } from "@/lib/status";
import { Button } from "./button";
import { Icon } from "./icon";
import { Segmented } from "./segmented";
import { Mark } from "./status";

interface Props { rows: ClientRow[]; busy?: string | null; onAck: (incidentId: string) => void; onOpen?: (r: ClientRow) => void }
const GROUPS: { id: string; title: string; has: Status[] }[] = [{ id: "act", title: "Needs attention", has: ["critical", "warning"] }, { id: "dark", title: "Can’t see right now", has: ["unknown", "setup"] }, { id: "off", title: "Not watched on your plan", has: ["paused"] }, { id: "ok", title: "Healthy", has: ["healthy"] }];

/** `onOpen` is used by the public demo, which has no pages of its own to link to. */
export function ClientList({ rows, busy, onAck, onOpen }: Props) {
  const [only, setOnly] = useState("all");
  const sorted = [...rows].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status));
  const groups = GROUPS.map((g) => ({ ...g, rows: sorted.filter((r) => g.has.includes(r.status)) })).filter((g) => g.rows.length);
  const shown = only === "all" || !groups.some((g) => g.id === only) ? groups : groups.filter((g) => g.id === only);
  return <>
    {groups.length > 1 && <Segmented label="Show" value={shown.length === 1 ? only : "all"} onChange={setOnly} options={[{ id: "all", label: "All" }, ...groups.map((g) => ({ id: g.id, label: { act: "Attention", dark: "Unknown", off: "Paused", ok: "Healthy" }[g.id]!, count: g.rows.length }))]} />}
    {shown.map((g) => <section key={g.id} className="group"><h2>{g.title}</h2><ul className="inset">{g.rows.map((r) => {
      const go = (href: string) => (onOpen ? { onClick: () => onOpen(r) } : { href });
      const href = r.incident ? `/incidents/${r.incident.id}` : `/clients/${r.id}`, canOpen = !onOpen || !!r.incident;
      const action = r.incident?.canAck && r.status === "critical" ? <Button label="Acknowledge" variant="primary" isLoading={busy === r.incident.id} onClick={() => onAck(r.incident!.id)} />
        : r.status === "unknown" && r.incident?.rule === 16 && r.connectionId && !onOpen ? <Button label="Replace token" {...go(`/connect/${r.connectionId}#token`)} />
        : !r.incident && r.needsSetup ? <Button label="Finish setup" {...go(r.connectionId ? `/connect/${r.connectionId}` : `/connect/new?client=${r.id}`)} /> : null;
      return <li className={`client is-${r.status}`} key={r.id}><Mark status={r.status} size={r.status === "critical" ? 30 : 24} />
        <div className="client-main">
          <p className="client-who">{canOpen ? (onOpen ? <button type="button" className="cover" onClick={() => onOpen(r)}>{r.name}</button> : <a className="cover" href={href}>{r.name}</a>) : <b>{r.name}</b>}<span className="num">{r.numbers}</span></p>
          <p className="client-line">{r.line}</p>{r.sub && <p className="client-sub" key={r.sub}>{r.sub}</p>}</div>
        {action && <div className="client-act">{action}</div>}{canOpen && <Icon name="chevron" size={16} />}</li>;
    })}</ul></section>)}</>;
}
