"use client";
import { useState } from "react";
import { demoData } from "@/lib/demo-data";
import { headline } from "@/lib/headline";
import { ClientList } from "./client-list";
import { IncidentView } from "./incident-view";
import { Sheet } from "./sheet";

export function Demo({ now }: { now: string }) {
  const [d, setD] = useState(() => demoData(new Date(now))); const [open, setOpen] = useState<string | null>(null), [last, setLast] = useState<string | null>(null);
  const change = (id: string, text: string, kind: string, inc: object, row: object) => setD((x) => ({
    incidents: { ...x.incidents, [id]: { ...x.incidents[id], ...inc, timeline: [...x.incidents[id].timeline, { at: new Date().toISOString(), text, kind }] } },
    rows: x.rows.map((r) => (r.id === id ? { ...r, ...row } : r)) }));
  const ack = (id: string) => change(id, "Acknowledged by you. Repeats stopped.", "acknowledged", { state: "acknowledged", acknowledgedBy: "you" }, { sub: "Seen by you, just now", incident: { id, canAck: false, rule: d.incidents[id].rule } });
  const recover = (id: string) => change(id, "Meta reported recovery. Everyone who was alerted has been told.", "resolved", { state: "resolved", resolvedAt: new Date().toISOString() }, { status: "healthy", line: "No problems in 0 minutes", sub: "", incident: null });
  const i = last ? d.incidents[last] : null;
  return <><div className="head"><h1>Clients</h1><p>{headline(d.rows)}. Checked 3 minutes ago.</p></div>
    <ClientList rows={d.rows} onAck={ack} onOpen={(r) => { if (r.incident) { setLast(r.incident.id); setOpen(r.incident.id); } }} />
    <Sheet open={!!open} onClose={() => setOpen(null)} label={i ? `${i.client.name}: ${i.summary}` : "Incident"} size="lg">{i && <IncidentView key={i.id} sheet i={i} tz="Europe/London" now={now} extra={i.state !== "resolved" ? { label: "Pretend Meta fixed it", run: () => recover(i.id) } : undefined} actions={{
      ack: async () => ack(i.id), notReal: async () => change(i.id, "You marked this as not a real problem.", "not_real", { notReal: true, state: "acknowledged", acknowledgedBy: "you" }, { sub: "Marked as not a real problem", incident: { id: i.id, canAck: false, rule: i.rule } }),
      knownFirst: async (yes) => change(i.id, yes ? "The agency knew before the client did." : "The client noticed first.", "known_first", { knownFirst: yes }, {}) }} />}</Sheet></>;
}
