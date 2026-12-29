"use client";
import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Selector } from "@astryxdesign/core/Selector";
import { Banner } from "@astryxdesign/core/Banner";
import { api } from "@/lib/client-api";

const NOW = "Meta's notice was received. The client list already shows it.";
const POLL = "A scheduled check has to see it twice, a minute apart, so the alert appears in one to two minutes.";
const S: [string, string, string, string][] = [
  ["ban", "Schedule a ban", "Meta says it will disable the account in 6 days.", NOW],
  ["restricted", "Restrict messaging", "The client can't start new chats for 24 hours.", NOW],
  ["template", "Pause a template", "Meta pauses appointment_reminder.", NOW],
  ["blocked", "Block the number", "The number can no longer send.", POLL],
  ["red", "Drop quality to red", "Too many people block or report messages.", POLL],
  ["token", "Kill the monitoring token", "WABA Watch loses sight of the account and must turn it grey.", "The account turns grey within seconds. The alert follows after a second look."],
  ["recover", "Make everything healthy", "Meta lifts the ban, the block and the pause.", "Notices clear at once. Checks need to see it healthy twice."],
];
export function Simulator({ connections }: { connections: { id: string; name: string }[] }) {
  const [id, setId] = useState(connections[0]?.id ?? ""); const [busy, setBusy] = useState<string | null>(null); const [msg, setMsg] = useState<{ s: "success" | "error"; t: string; d: string } | null>(null);
  if (!connections.length) return <p>Connect a number first.</p>;
  return <div className="panel panel-in" style={{ maxWidth: 720 }}><Selector label="Client" options={connections.map((c) => ({ value: c.id, label: c.name }))} value={id} onChange={(v) => setId(v ?? "")} />
    <div aria-live="polite" style={{ marginTop: 16 }}>{msg && <Banner status={msg.s} title={msg.t} description={msg.d} endContent={<Button size="sm" label="Open clients" href="/clients" />} />}</div>
    <ul className="list" style={{ marginTop: 20 }}>{S.map(([k, title, d, after]) => <li key={k} className="row-btns" style={{ justifyContent: "space-between", flexWrap: "nowrap", padding: "12px 0", borderBottom: "1px solid var(--line)" }}><span><strong>{title}</strong><br /><span className="quiet small">{d}</span></span>
      <span style={{ flex: "none" }}><Button label="Run" isLoading={busy === k} onClick={async () => { setBusy(k); const x = await api("/api/dev/simulate", "POST", { connectionId: id, scenario: k }); setMsg(x.problem ? { s: "error", t: x.problem.message, d: x.problem.fix } : { s: "success", t: `${title}: done`, d: after }); setBusy(null); }} /></span></li>)}</ul></div>;
}
