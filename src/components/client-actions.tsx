"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/button";
import { Switch } from "@astryxdesign/core/Switch";
import { Selector } from "@astryxdesign/core/Selector";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Snippet } from "./copy";
import { Sheet } from "./sheet";
import { Banner } from "@astryxdesign/core/Banner";
import { api, type Problem } from "@/lib/client-api";

export function Important({ id, name, value, canEdit = true }: { id: string; name: string; value: boolean; canEdit?: boolean }) {
  const [on, setOn] = useState(value);
  if (!canEdit) return <>{value ? "Yes" : "No"}</>;
  return <Switch label={`${name} is important`} isLabelHidden value={on} onChange={async (v) => { setOn(v); const x = await api(`/api/templates/${id}`, "PATCH", { important: v }); if (x.problem) setOn(!v); }} />;
}
/** A delete button that says what goes and asks once. */
export function ConfirmDelete({ label, title, body, path, to }: { label: string; title: string; body: string; path: string; to: string }) {
  const r = useRouter(); const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [p, setP] = useState<Problem | null>(null);
  return <><Button label={label} variant="destructive" onClick={() => setOpen(true)} />
    <Sheet open={open} onClose={() => setOpen(false)} label={title} size="alert"><div className="alert">
      <h2>{title}</h2><p>{body}</p>{p && <Banner status="error" title={p.message} description={p.fix} />}
      <div className="alert-btns"><Button label={label} variant="destructive" isLoading={busy} onClick={async () => { setBusy(true); const x = await api(path, "DELETE"); setBusy(false); if (x.problem) setP(x.problem); else { r.push(to); r.refresh(); } }} /><Button label="Keep it" onClick={() => setOpen(false)} /></div>
    </div></Sheet></>;
}
export const DeleteClient = ({ id, name }: { id: string; name: string }) => <ConfirmDelete label="Delete client" title={`Delete ${name}?`} path={`/api/clients/${id}`} to="/clients"
  body="Monitoring stops now. The stored token and secret, all numbers and the whole history are erased. This can't be undone. The client's own WhatsApp messaging is not affected." />;

const HOURS = [["1", "1 hour"], ["2", "2 hours"], ["4", "4 hours"], ["8", "8 hours"], ["24", "1 day"], ["72", "3 days"]].map(([value, label]) => ({ value, label }));
/** Planned work: alerts wait, bans don't. */
export function Mute({ id, until, by }: { id: string; until: string | null; by: string | null }) {
  const r = useRouter(); const [hours, setHours] = useState("2"), [busy, setBusy] = useState(false), [p, setP] = useState<Problem | null>(null);
  const set = async (h: number) => { setBusy(true); const x = await api(`/api/clients/${id}`, "POST", { action: "mute", hours: h }); setP(x.problem ?? null); setBusy(false); r.refresh(); };
  return <li className="row"><span><strong>{until ? `Alerts paused until ${until}` : "Planned work"}</strong><br /><span className="quiet small">{until ? `Paused by ${by}. Bans still come through.` : "Pause alerts while you change something. Bans still come through."}</span>{p && <span className="small"> {p.message} {p.fix}</span>}</span>
    <span className="row-btns">{until ? <Button size="sm" label="Turn alerts back on" isLoading={busy} onClick={() => set(0)} /> : <><Selector label="For how long" isLabelHidden options={HOURS} value={hours} onChange={(v) => setHours(v ?? "2")} /><Button size="sm" label="Pause alerts" isLoading={busy} onClick={() => set(Number(hours))} /></>}</span></li>;
}
export function ResendAgreement({ id, link }: { id: string; link: string }) {
  const [busy, setBusy] = useState(false), [p, setP] = useState<Problem | null>(null), [ok, setOk] = useState(false);
  return <div className="stack">{p && <Banner status="error" title={p.message} description={p.fix} />}{ok && <Banner status="success" title="Sent again" />}<Snippet label="Agreement link" value={link} />
    <div className="row-btns"><Button label="Email it again" isLoading={busy} onClick={async () => { setBusy(true); setOk(false); const x = await api(`/api/clients/${id}`, "POST", { action: "resend" }); setP(x.problem ?? null); setOk(!x.problem); setBusy(false); }} /><Button variant="ghost" label="Open the link" href={link} target="_blank" /></div></div>;
}
export function ClientForm({ id, name, contactName, contactEmail, deliveryDrop, watchSilence }: { id: string; name: string; contactName: string; contactEmail: string; deliveryDrop: number; watchSilence: boolean }) {
  const r = useRouter(); const [v, set] = useState({ name, contactName, contactEmail, watchSilence }), [drop, setDrop] = useState(String(deliveryDrop)), [busy, setBusy] = useState(false), [p, setP] = useState<Problem | null>(null), [ok, setOk] = useState(false);
  return <form className="form panel" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setOk(false); const x = await api(`/api/clients/${id}`, "PATCH", { ...v, deliveryDrop: Number(drop) }); setP(x.problem ?? null); setOk(!x.problem); setBusy(false); r.refresh(); }}>
    <TextInput label="Client name" value={v.name} onChange={(name) => set({ ...v, name })} isRequired /><div className="pair"><TextInput label="Contact person" value={v.contactName} onChange={(contactName) => set({ ...v, contactName })} isRequired autoComplete="off" /><TextInput label="Contact email" type="email" value={v.contactEmail} onChange={(contactEmail) => set({ ...v, contactEmail })} isRequired autoComplete="off" /></div>
    <Selector label="Warn when delivery drops by" description="Compared with this client’s own normal." options={[...new Set([10, 15, 20, 30, 40, 50, deliveryDrop])].sort((a, b) => a - b).map((n) => ({ value: String(n), label: `${n} points` }))} value={drop} onChange={(x) => setDrop(x ?? "20")} />
    <Switch label="Warn when messages stop" description="Turn this off for a client who often has quiet days." value={v.watchSilence} onChange={(watchSilence) => set({ ...v, watchSilence })} />
    {p && <Banner status="error" title={p.message} description={p.fix} />}{ok && <Banner status="success" title="Saved" />}<div><Button type="submit" label="Save" isLoading={busy} /></div></form>;
}
