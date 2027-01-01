"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/button";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Banner } from "@astryxdesign/core/Banner";
import { Snippet } from "./copy";
import { Sheet } from "./sheet";
import { api, type Problem } from "@/lib/client-api";

interface Channel { id: string; kind: "telegram" | "email"; role: "primary" | "backup"; label: string; address: string | null; tested: boolean | null }
const ROLES = [{ value: "primary", label: "Primary contact" }, { value: "backup", label: "Backup contact" }];

export function Channels({ channels, local, canEdit, backup, telegram }: { channels: Channel[]; local: boolean; canEdit: boolean; backup: boolean; telegram: boolean }) {
  const r = useRouter(); const [busy, setBusy] = useState<string | null>(null); const [msg, setMsg] = useState<{ status: "error" | "success"; title: string; text?: string } | null>(null);
  const [kind, setKind] = useState(telegram ? "telegram" : "email"), [role, setRole] = useState("primary"), [label, setLabel] = useState(""), [address, setAddress] = useState(""), [link, setLink] = useState<{ link: string; group: string } | null>(null);
  const run = async (name: string, path: string, method: string, body?: unknown, ok?: (d: any) => void) => { setBusy(name); setMsg(null); const x = await api(path, method, body); if (x.problem) setMsg({ status: "error", title: x.problem.message, text: x.problem.fix }); else ok?.(x.data); r.refresh(); setBusy(null); };
  return <>
    {!channels.some((c) => c.role === "primary") && <div style={{ marginBottom: 16 }}><Banner status="warning" title="No alert can reach you yet" description="Add a contact below." /></div>}
    {msg && <div style={{ marginBottom: 16 }}><Banner status={msg.status} title={msg.title} description={msg.text} /></div>}
    <ul className="inset">{channels.map((c) => <li key={c.id} className="row">
      <span><strong>{c.label}</strong> · {c.kind === "telegram" ? "Telegram" : c.address}<br /><span className="quiet small">{c.role === "primary" ? "Primary" : "Backup"} · {c.tested === null ? "Not tested yet" : c.tested ? "Last test worked" : "Last test failed"}</span></span>
      {canEdit ? <span className="row-btns"><Button size="sm" label="Send test" isLoading={busy === c.id} onClick={() => run(c.id, `/api/channels/${c.id}`, "POST", {}, (d) => setMsg({ status: "success", title: d.simulated ? "Test recorded" : "Test sent", text: d.simulated ? "Local mode doesn't send real messages." : `Check ${c.label}'s ${c.kind === "telegram" ? "Telegram" : "inbox"}.` }))} />
        <Button size="sm" variant="destructive" label="Remove" isLoading={busy === `x${c.id}`} onClick={() => run(`x${c.id}`, `/api/channels/${c.id}`, "DELETE")} /></span> : <span />}</li>)}</ul>
    {canEdit && <form className="form panel" style={{ marginTop: 20 }} onSubmit={(e) => { e.preventDefault(); setLink(null); run("add", "/api/channels", "POST", { kind, role, label, address }, (d) => { if (d.link) setLink(d); setLabel(""); setAddress(""); }); }}>
      <h3>Add a contact</h3>
      <Selector label="Send by" options={[...(telegram ? [{ value: "telegram", label: "Telegram" }] : []), { value: "email", label: "Email" }]} value={kind} onChange={(v) => setKind(v ?? "telegram")} />
      <Selector label="Role" options={backup ? ROLES : ROLES.slice(0, 1)} value={role} onChange={(v) => setRole(v ?? "primary")} />
      {kind === "email" && <><TextInput label="Name" value={label} onChange={setLabel} isRequired /><TextInput label="Email" type="email" value={address} onChange={setAddress} isRequired /></>}
      <div><Button type="submit" variant="primary" label={kind === "email" ? "Add email" : local ? "Add a pretend chat" : "Get a Telegram link"} isLoading={busy === "add"} /></div>
      {kind === "telegram" && !link && !local && <p className="quiet small">You get a link that opens Telegram. Press Start there and the chat is linked. You can also link a group, so the whole team sees each alert.</p>}
      {link && <><Banner status="info" title="Open one of these within 10 minutes" description="Each link works once. This page shows the chat as soon as it is linked." />
        <ol className="guide"><li><strong>For yourself.</strong> Open Telegram and press Start.<div className="row-btns" style={{ marginTop: 8 }}><Button size="sm" variant="primary" label="Open Telegram" href={link.link} target="_blank" rel="noreferrer" /></div></li>
          <li><strong>For a group.</strong> Pick the group and confirm. Telegram adds the bot and links the group.<div className="row-btns" style={{ marginTop: 8 }}><Button size="sm" label="Choose a group" href={link.group} target="_blank" rel="noreferrer" /></div></li>
          <li><strong>For a colleague&rsquo;s phone.</strong> Send them this link.<Snippet value={link.link} /></li></ol></>}
    </form>}</>;
}

const HOURS = [{ value: "off", label: "Off" }, ...Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: `${String(h).padStart(2, "0")}:00` }))];
export function AgencyForm({ name, timezone, zones, quietFrom, quietTo }: { name: string; timezone: string; zones: string[]; quietFrom: number | null; quietTo: number | null }) {
  const r = useRouter(); const [n, setN] = useState(name), [tz, setTz] = useState(timezone), [from, setFrom] = useState(quietFrom === null ? "off" : String(quietFrom)), [to, setTo] = useState(quietTo === null ? "7" : String(quietTo)), [busy, setBusy] = useState(false), [p, setP] = useState<Problem | null>(null), [ok, setOk] = useState(false);
  return <form className="form panel" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setOk(false); const x = await api("/api/agency", "PATCH", { name: n, timezone: tz, quietFrom: from === "off" ? null : Number(from), quietTo: from === "off" ? null : Number(to) }); setP(x.problem ?? null); setOk(!x.problem); setBusy(false); r.refresh(); }}>
    <TextInput label="Agency name" value={n} onChange={setN} isRequired />
    <Selector label="Time zone" description="Used for times in alerts and the daily digest at 9:00." options={[...new Set([timezone, "UTC", ...zones])].map((z) => ({ value: z, label: z.replace(/_/g, " ") }))} hasSearch value={tz} onChange={(v) => setTz(v ?? "UTC")} />
    <div className="pair"><Selector label="Quiet hours from" options={HOURS} value={from} onChange={(v) => setFrom(v ?? "off")} />{from !== "off" && <Selector label="until" options={HOURS.slice(1)} value={to} onChange={(v) => setTo(v ?? "7")} />}</div>
    <p className="quiet small">During quiet hours, warnings wait until the end. Critical alerts always come through.</p>
    {p && <Banner status="error" title={p.message} description={p.fix} />}{ok && <Banner status="success" title="Saved" />}
    <div><Button type="submit" variant="primary" label="Save" isLoading={busy} /></div></form>;
}

/** Makes any picture small enough to store: at most 480 wide, 160 high. */
async function shrink(file: File): Promise<string> {
  const img = await createImageBitmap(file), k = Math.min(1, 480 / img.width, 160 / img.height), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}
export function Branding({ accent, logo, allowed }: { accent: string | null; logo: string | null; allowed: boolean }) {
  const r = useRouter(); const [color, setColor] = useState(accent ?? "#0a63e6"), [pic, setPic] = useState(logo), [busy, setBusy] = useState(false), [p, setP] = useState<Problem | null>(null), [ok, setOk] = useState(false);
  if (!allowed) return <div className="panel row-btns"><p>Your own logo and colour come with the Agency plan.</p><Button size="sm" label="See plans" href="/settings/billing" /></div>;
  return <form className="form panel" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setOk(false); const x = await api("/api/agency", "PATCH", { accent: color, logo: pic }); setP(x.problem ?? null); setOk(!x.problem); setBusy(false); r.refresh(); }}>
    <div className="pick-logo"><label htmlFor="logo"><strong>Logo</strong><br /><span className="quiet small">PNG, JPEG or WebP. We make it smaller for you.</span></label>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {pic && <img src={pic} alt="Your logo" />}
      <div className="row-btns"><input id="logo" type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { setPic(await shrink(f)); setP(null); } catch { setP({ message: "That file isn't a picture we can use.", fix: "Use a PNG, JPEG or WebP file." }); } }} />{pic && <Button size="sm" variant="ghost" label="Remove logo" onClick={() => setPic(null)} />}</div></div>
    <label className="pick-color"><input type="color" value={color} onChange={(e) => setColor(e.target.value)} /><span><strong>Colour</strong><br /><span className="quiet small">Used for the line at the top of each report.</span></span></label>
    {p && <Banner status="error" title={p.message} description={p.fix} />}{ok && <Banner status="success" title="Saved" />}<div><Button type="submit" variant="primary" label="Save" isLoading={busy} /></div></form>;
}
export function CloseAccount({ name }: { name: string }) {
  const [open, setOpen] = useState(false), [typed, setTyped] = useState(""), [busy, setBusy] = useState(false), [p, setP] = useState<Problem | null>(null);
  return <><div className="inset"><div className="row"><p>Stops all monitoring and erases your clients, tokens, history and team.</p><Button variant="destructive" label="Close account" onClick={() => setOpen(true)} /></div></div>
    <Sheet open={open} onClose={() => setOpen(false)} label="Close the account?" size="alert"><form className="alert" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const x = await api("/api/agency", "DELETE", { name: typed }); if (x.problem) { setP(x.problem); setBusy(false); } else location.href = "/"; }}><h2>Close the account?</h2><p>Everything is erased now and can&rsquo;t be brought back. Your clients&rsquo; own WhatsApp messaging is not affected.</p>
      <TextInput label={`Type ${name} to confirm`} value={typed} onChange={setTyped} autoComplete="off" />{p && <Banner status="error" title={p.message} description={p.fix} />}
      <div className="alert-btns"><Button type="submit" variant="destructive" label="Erase everything" isDisabled={typed !== name} isLoading={busy} /><Button label="Keep it" onClick={() => setOpen(false)} /></div></form></Sheet></>;
}
