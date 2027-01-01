"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Selector } from "@astryxdesign/core/Selector";
import { TextInput } from "@astryxdesign/core/TextInput";
import { api, type Problem } from "@/lib/client-api";
import { Button } from "./button";

type Role = "owner" | "technician" | "viewer";
const ROLES = [{ value: "owner", label: "Owner" }, { value: "technician", label: "Technician" }, { value: "viewer", label: "Viewer" }];
export function Team({ seats, plan, people, invites }: { seats: number; plan: string; people: { id: string; name: string; email: string; role: Role; me: boolean; locked: boolean }[]; invites: { id: string; email: string; role: Role }[] }) {
  const r = useRouter(); const [busy, setBusy] = useState(""), [p, setP] = useState<Problem | null>(null), [ok, setOk] = useState(""), [mail, setMail] = useState(""), [role, setRole] = useState<string>("technician");
  const run = async (name: string, path: string, method: string, body: unknown, done: string) => { setBusy(name); setP(null); setOk(""); const x = await api(path, method, body); setP(x.problem ?? null); if (!x.problem) setOk(done); setBusy(""); r.refresh(); return !x.problem; };
  const used = people.length + invites.length, full = used >= seats;
  return <>
    {p && <div className="gap"><Banner status="error" title={p.message} description={p.fix} /></div>}{ok && <div className="gap"><Banner status="success" title={ok} /></div>}
    <ul className="inset">{people.map((x) => <li key={x.id} className="row"><span><strong>{x.name}</strong>{x.me && " (you)"}<br /><span className="quiet small">{x.email}{x.locked && ". No seat on this plan, so they can’t open the app"}</span></span>
      <span className="row-btns"><Selector label={`Role of ${x.name}`} isLabelHidden options={ROLES} value={x.role} onChange={(v) => v && v !== x.role && run(x.id, `/api/team/${x.id}`, "PATCH", { role: v }, `${x.name} is now ${v}`)} />
        {!x.me && <Button size="sm" variant="destructive" label="Remove" isLoading={busy === `x${x.id}`} onClick={() => run(`x${x.id}`, `/api/team/${x.id}`, "DELETE", {}, `${x.name} was removed`)} />}</span></li>)}
      {invites.map((x) => <li key={x.id} className="row"><span>{x.email}<br /><span className="quiet small">Invited as {x.role}, hasn&rsquo;t joined yet</span></span>
        <span className="row-btns"><Button size="sm" label="Send again" isLoading={busy === x.id} onClick={() => run(x.id, "/api/team", "POST", { email: x.email, role: x.role }, `Sent again to ${x.email}`)} /><Button size="sm" variant="destructive" label="Withdraw" isLoading={busy === `x${x.id}`} onClick={() => run(`x${x.id}`, `/api/team/${x.id}`, "DELETE", {}, "Invitation withdrawn")} /></span></li>)}</ul>
    <p className="foot-note">{used} of {seats} seat{seats === 1 ? "" : "s"} used on the {plan} plan. Owners can do everything. Technicians connect clients and answer alerts. Viewers can only look.</p>
    {full ? <div className="panel row-btns top-gap"><p>All seats are taken.</p><Button size="sm" label="See plans" href="/settings/billing" /></div>
      : <form className="form panel top-gap" onSubmit={async (e) => { e.preventDefault(); if (await run("invite", "/api/team", "POST", { email: mail, role }, `Invitation sent to ${mail}`)) setMail(""); }}><h3>Invite someone</h3>
        <TextInput label="Email" type="email" description="They sign in with exactly this address." value={mail} onChange={setMail} isRequired /><Selector label="Role" options={ROLES} value={role} onChange={(v) => setRole(v ?? "technician")} />
        <div><Button type="submit" variant="primary" label="Send invitation" isLoading={busy === "invite"} /></div></form>}</>;
}
