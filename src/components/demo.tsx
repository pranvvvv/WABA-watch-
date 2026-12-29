"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { demoData } from "@/lib/demo-data";
import { headline } from "@/lib/headline";
import { ClientList } from "./client-list";
import { IncidentView } from "./incident-view";

export function Demo({ now }: { now: string }) {
  const [d, setD] = useState(() => demoData(new Date(now))); const [open, setOpen] = useState<string | null>(null); const top = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) window.scrollTo(0, 0); }, [open]);
  const change = (id: string, text: string, kind: string, inc: object, row: object) => setD((x) => ({
    incidents: { ...x.incidents, [id]: { ...x.incidents[id], ...inc, timeline: [...x.incidents[id].timeline, { at: new Date().toISOString(), text, kind }] } },
    rows: x.rows.map((r) => (r.id === id ? { ...r, ...row } : r)) }));
  const ack = (id: string) => change(id, "Acknowledged by you. Repeats stopped.", "acknowledged", { state: "acknowledged", acknowledgedBy: "you" }, { sub: "Seen by you, just now", incident: { id, canAck: false, rule: d.incidents[id].rule } });
  const recover = (id: string) => change(id, "Meta reported recovery. Everyone who was alerted has been told.", "resolved", { state: "resolved", resolvedAt: new Date().toISOString() }, { status: "healthy", line: "No problems in 0 minutes", sub: "", incident: null });
  const i = open ? d.incidents[open] : null;
  return <div ref={top}>{i ? <>
    <IncidentView i={i} tz="Europe/London" now={now} back={<Button size="sm" label="Back to all clients" onClick={() => setOpen(null)} />} actions={{
      ack: async () => ack(i.id), notReal: async () => change(i.id, "You marked this as not a real problem.", "not_real", { notReal: true, state: "acknowledged", acknowledgedBy: "you" }, { incident: { id: i.id, canAck: false, rule: i.rule } }),
      knownFirst: async (yes) => change(i.id, yes ? "The agency knew before the client did." : "The client noticed first.", "known_first", { knownFirst: yes }, {}) }} />
    {i.state !== "resolved" && <p className="row-btns" style={{ marginTop: 40 }}><span className="quiet small">Demo only:</span><Button size="sm" label="Pretend Meta fixed it" onClick={() => recover(i.id)} /></p>}
  </> : <><div className="head"><h1>{headline(d.rows)}</h1><p className="quiet small">Checked 3 minutes ago</p></div><ClientList rows={d.rows} onAck={ack} onOpen={(r) => r.incident && setOpen(r.incident.id)} /></>}</div>;
}
