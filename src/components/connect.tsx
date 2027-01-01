"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/button";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Banner } from "@astryxdesign/core/Banner";
import { api, type Problem } from "@/lib/client-api";
import type { ConnectResult, Step } from "@/lib/engine/connect";
import { Tick } from "./status";

const Err = ({ p }: { p: Problem | null }) => (p ? <Banner status="error" title={p.message} description={p.fix} /> : null);

export function CopyValue({ label, value, open }: { label: string; value: string; open?: boolean }) {
  const [ok, setOk] = useState(false);
  return <div><p className="quiet small">{label}</p><p className="code">{value}</p><div className="row-btns" style={{ marginTop: 8 }}>
    <Button size="sm" label={ok ? "Copied" : "Copy"} onClick={() => navigator.clipboard.writeText(value).then(() => setOk(true), () => {})} />{open && <Button size="sm" variant="ghost" label="Open" href={value} target="_blank" />}</div></div>;
}

export function AddClient() {
  const r = useRouter(); const [v, set] = useState({ name: "", contactName: "", contactEmail: "" }); const [busy, setBusy] = useState(false); const [p, setP] = useState<Problem | null>(null);
  return <form className="form" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const x = await api("/api/clients", "POST", v); if (x.problem) { setP(x.problem); setBusy(false); } else r.push(`/connect/new?client=${x.data.id}`); }}>
    <TextInput label="Client name" placeholder="Bloom Dental" value={v.name} onChange={(name) => set({ ...v, name })} isRequired />
    <TextInput label="Contact person" value={v.contactName} onChange={(contactName) => set({ ...v, contactName })} isRequired autoComplete="off" />
    <TextInput label="Contact email" type="email" description="They get a link to a short agreement they need to accept first." value={v.contactEmail} onChange={(contactEmail) => set({ ...v, contactEmail })} isRequired autoComplete="off" />
    <Err p={p} /><div><Button type="submit" variant="primary" label="Send the agreement" isLoading={busy} /></div></form>;
}

function Steps({ steps }: { steps: Step[] }) {
  return <ol className="steps" aria-live="polite">{steps.map((s) => <li key={s.key}><Tick state={s.state} /><div><strong>{s.title}</strong><div className={s.state === "failed" ? "" : "quiet small"}>{s.detail}</div>{s.fix && <div className="fix">{s.fix}</div>}{s.metaCode ? <div className="quiet small code">Meta error {s.metaCode}</div> : null}</div></li>)}</ol>;
}

export function ConnectForm({ clientId, sample }: { clientId: string; sample?: Record<"appId" | "appSecret" | "token" | "wabaId", string> }) {
  const r = useRouter(); const empty = { appId: "", appSecret: "", token: "", wabaId: "" };
  const [v, set] = useState(empty); const [busy, setBusy] = useState(false); const [p, setP] = useState<Problem | null>(null); const [res, setRes] = useState<ConnectResult | null>(null);
  return <form className="form" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setP(null); setRes(null);
    const x = await api<ConnectResult>("/api/connections", "POST", { ...v, clientId });
    setBusy(false); setP(x.problem ?? null); setRes(x.data ?? null);
    if (x.data?.connectionId) { sessionStorage.setItem(`steps:${x.data.connectionId}`, JSON.stringify(x.data.steps)); r.push(`/connect/${x.data.connectionId}`); } }}>
    {sample && <Banner status="info" title="Trying it out?" description="Fill in the spare pretend account to see how connecting works." endContent={<Button size="sm" label="Fill in" onClick={() => set(sample)} />} />}
    <TextInput label="App ID" inputMode="numeric" description="App settings, Basic" value={v.appId} onChange={(appId) => set({ ...v, appId })} isRequired autoComplete="off" />
    <TextInput label="App secret" type="password" description="App settings, Basic" value={v.appSecret} onChange={(appSecret) => set({ ...v, appSecret })} isRequired autoComplete="off" />
    <TextInput label="System user token" type="password" description="System users, Generate token. Only whatsapp_business_management ticked." value={v.token} onChange={(token) => set({ ...v, token })} isRequired autoComplete="off" />
    <TextInput label="WhatsApp Business account ID" inputMode="numeric" description="Business settings, Accounts, Messaging accounts. The long number under the client's name." value={v.wabaId} onChange={(wabaId) => set({ ...v, wabaId })} isRequired autoComplete="off" />
    <p className="quiet small">The token and secret are encrypted when saved and never shown again.</p>
    <Err p={p} /><div><Button type="submit" variant="primary" label={busy ? "Checking with Meta" : "Check and connect"} isLoading={busy} /></div>
    {res && !res.stored && <Steps steps={res.steps} />}</form>;
}

interface PanelProps { id: string; client: string; clientId: string; local: boolean; callback: string; verify: string; fields: readonly string[]; checks: { token: boolean; health: boolean; webhook: boolean; alert: boolean } }
export function ConnectionPanel({ id, client, clientId, local, callback, verify, fields, checks }: PanelProps) {
  const r = useRouter(); const [steps, setSteps] = useState<Step[] | null>(null); const [busy, setBusy] = useState<string | null>(null); const [p, setP] = useState<Problem | null>(null); const [token, setToken] = useState("");
  useEffect(() => { try { const s = sessionStorage.getItem(`steps:${id}`); if (s) { setSteps(JSON.parse(s)); sessionStorage.removeItem(`steps:${id}`); } } catch { /* not important */ } }, [id]);
  const run = async (name: string, path: string, method: string, body?: unknown) => { setBusy(name); setP(null); const x = await api(path, method, body); setP(x.problem ?? null); if (x.data?.steps) setSteps(x.data.steps); r.refresh(); setBusy(null); return x; };
  const n = Object.values(checks).filter(Boolean).length;
  const Row = ({ ok, title, children }: { ok: boolean; title: string; children?: React.ReactNode }) => <li><Tick state={ok ? "passed" : "waiting"} /><div><strong>{title}</strong>{!ok && children && <div className="stack" style={{ marginTop: 6, gap: 10 }}>{children}</div>}</div></li>;
  return <><div className="head" style={{ marginTop: 12 }}><h1>{n === 4 ? `${client} is connected` : `${client}: ${n} of 4 checks done`}</h1></div>
    <div className="grid"><section className="c6 panel">
      <ol className="steps" aria-live="polite">
        <Row ok={checks.token} title="Token valid"><p className="quiet small">Replace the token below.</p></Row>
        <Row ok={checks.health} title="Health read"><p className="quiet small">Choose Run checks again to see what Meta answered.</p></Row>
        <Row ok={checks.webhook} title="Notice received from Meta"><ol className="guide small"><li>Open the monitor app in <a href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer">Meta for Developers</a>.</li><li>Open Use cases, press Customize, then Configuration. In older apps it is WhatsApp, Configuration.</li><li>In the list of webhook fields, find <code>account_update</code> and press <strong>Test</strong>, then <strong>Send to server</strong>.</li><li>Leave this page open. It notices the message by itself.</li></ol>
          {local && <div><Button label="Pretend to press Test in Meta" isLoading={busy === "sim"} onClick={() => run("sim", "/api/dev/simulate", "POST", { connectionId: id, scenario: "test" })} /></div>}</Row>
        <Row ok={checks.alert} title="Test alert delivered">{checks.webhook ? <div><Button variant="primary" label="Send me a test alert" isLoading={busy === "alert"} onClick={() => run("alert", `/api/connections/${id}/test-alert`, "POST")} /></div> : <p className="quiet small">Comes after Meta&rsquo;s notice.</p>}</Row>
      </ol>
      <div className="stack" style={{ marginTop: 20 }}><Err p={p} />
        <div className="row-btns">{n === 4 && <Button variant="primary" label="Go to client" href={`/clients/${clientId}`} />}<Button label="Run checks again" isLoading={busy === "verify"} onClick={() => run("verify", `/api/connections/${id}/verify`, "POST")} /></div></div>
      {steps && <div style={{ marginTop: 28 }}><h2 style={{ marginBottom: 8 }}>What we checked</h2><Steps steps={steps} /></div>}
    </section>
    <section id="token" className="stack c6 panel" style={{ gap: 40, alignContent: "start" }}>
      <form className="form" onSubmit={async (e) => { e.preventDefault(); const x = await run("token", `/api/connections/${id}/token`, "PUT", { token }); if (x.data?.stored) setToken(""); }}>
        <h2>Replace token</h2><p>Generate a new token for the monitor system user in Meta and paste it here. History and settings stay.</p>
        <TextInput label="New token" type="password" value={token} onChange={setToken} autoComplete="off" isRequired /><div><Button type="submit" label="Replace token" isLoading={busy === "token"} /></div></form>
      <details><summary>Set the callback by hand</summary><div className="stack" style={{ marginTop: 12 }}><p className="quiet small">Only needed when the automatic step fails. In the monitor app, open Use cases, Customize, Configuration. Paste both, press Verify and save, then subscribe to these fields: {fields.join(", ")}.</p><CopyValue label="Callback URL" value={callback} /><CopyValue label="Verify token" value={verify} /></div></details>
    </section></div></>;
}
