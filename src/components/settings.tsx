"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Banner } from "@astryxdesign/core/Banner";
import { api, type Problem } from "@/lib/client-api";

interface Channel { id: string; kind: "telegram" | "email"; role: "primary" | "backup"; label: string; address: string | null; tested: boolean | null }
const ROLES = [{ value: "primary", label: "Primary contact" }, { value: "backup", label: "Backup contact" }];

export function Channels({ channels, local }: { channels: Channel[]; local: boolean }) {
  const r = useRouter(); const [busy, setBusy] = useState<string | null>(null); const [msg, setMsg] = useState<{ status: "error" | "success"; title: string; text?: string } | null>(null);
  const [kind, setKind] = useState("telegram"), [role, setRole] = useState("primary"), [label, setLabel] = useState(""), [address, setAddress] = useState(""), [link, setLink] = useState<string | null>(null);
  const run = async (name: string, path: string, method: string, body?: unknown, ok?: (d: any) => void) => { setBusy(name); setMsg(null); const x = await api(path, method, body); if (x.problem) setMsg({ status: "error", title: x.problem.message, text: x.problem.fix }); else ok?.(x.data); r.refresh(); setBusy(null); };
  return <>
    {!channels.some((c) => c.role === "primary") && <div style={{ marginBottom: 16 }}><Banner status="warning" title="No alert can reach you yet" description="Add a Telegram chat or an email address below." /></div>}
    {msg && <div style={{ marginBottom: 16 }}><Banner status={msg.status} title={msg.title} description={msg.text} /></div>}
    <ul className="list">{channels.map((c) => <li key={c.id} className="row-btns" style={{ justifyContent: "space-between", padding: "12px 0", borderBottom: "1px solid var(--line)" }}>
      <span><strong>{c.label}</strong> · {c.kind === "telegram" ? "Telegram" : c.address}<br /><span className="quiet small">{c.role === "primary" ? "Primary" : "Backup"} · {c.tested === null ? "Not tested yet" : c.tested ? "Last test worked" : "Last test failed"}</span></span>
      <span className="row-btns"><Button size="sm" label="Send test" isLoading={busy === c.id} onClick={() => run(c.id, `/api/channels/${c.id}`, "POST", {}, (d) => setMsg({ status: "success", title: d.simulated ? "Test recorded" : "Test sent", text: d.simulated ? "Local mode doesn't send real messages." : `Check ${c.label}'s ${c.kind === "telegram" ? "Telegram" : "inbox"}.` }))} />
        <Button size="sm" variant="ghost" label="Remove" isLoading={busy === `x${c.id}`} onClick={() => run(`x${c.id}`, `/api/channels/${c.id}`, "DELETE")} /></span></li>)}</ul>
    <form className="form" style={{ marginTop: 28 }} onSubmit={(e) => { e.preventDefault(); setLink(null); run("add", "/api/channels", "POST", { kind, role, label, address }, (d) => { if (d.link) setLink(d.link); setLabel(""); setAddress(""); }); }}>
      <h3 style={{ fontSize: 16 }}>Add a contact</h3>
      <Selector label="Send by" options={[{ value: "telegram", label: "Telegram" }, { value: "email", label: "Email" }]} value={kind} onChange={(v) => setKind(v ?? "telegram")} />
      <Selector label="Role" options={ROLES} value={role} onChange={(v) => setRole(v ?? "primary")} />
      {kind === "email" && <><TextInput label="Name" value={label} onChange={setLabel} isRequired /><TextInput label="Email" type="email" value={address} onChange={setAddress} isRequired /></>}
      <div><Button type="submit" label={kind === "email" ? "Add email" : local ? "Add a pretend chat" : "Get a Telegram link"} isLoading={busy === "add"} /></div>
      {link && <Banner status="info" title="Open this link in Telegram within 10 minutes" description={<><a href={link} target="_blank" rel="noreferrer">{link}</a><br />Press Start in the chat that should get alerts. The link works once.</>} />}
    </form></>;
}

export function AgencyForm({ name, timezone, zones }: { name: string; timezone: string; zones: string[] }) {
  const r = useRouter(); const [n, setN] = useState(name), [tz, setTz] = useState(timezone), [busy, setBusy] = useState(false), [p, setP] = useState<Problem | null>(null), [ok, setOk] = useState(false);
  return <form className="form" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setOk(false); const x = await api("/api/agency", "PATCH", { name: n, timezone: tz }); setP(x.problem ?? null); setOk(!x.problem); setBusy(false); r.refresh(); }}>
    <TextInput label="Agency name" value={n} onChange={setN} isRequired />
    <Selector label="Time zone" description="Used for times in alerts and the daily digest at 9:00." options={[...new Set([timezone, "UTC", ...zones])].map((z) => ({ value: z, label: z.replace(/_/g, " ") }))} hasSearch value={tz} onChange={(v) => setTz(v ?? "UTC")} />
    {p && <Banner status="error" title={p.message} description={p.fix} />}{ok && <Banner status="success" title="Saved" />}
    <div><Button type="submit" label="Save" isLoading={busy} /></div></form>;
}
