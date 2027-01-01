"use client";
import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/button";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Banner } from "@astryxdesign/core/Banner";
import { acceptAgreementAction, createAgencyAction, joinAction } from "@/app/actions";

export function Join({ invites }: { invites: { id: string; agency: string; role: string; invited_by: string }[] }) {
  const [s, go, busy] = useActionState(joinAction, null); const [name, setN] = useState("");
  return <form action={go} className="form">{invites.length > 1 ? <fieldset className="stack">{invites.map((i, k) => <label key={i.id}><input type="radio" name="invite" value={i.id} defaultChecked={!k} /> {i.agency}, as {i.role}</label>)}</fieldset> : <><p>{invites[0].invited_by} invited you as {invites[0].role === "owner" ? "an owner" : `a ${invites[0].role}`}.</p><input type="hidden" name="invite" value={invites[0].id} /></>}
    <TextInput label="Your name" description="Shown to your team when you acknowledge an alert." htmlName="name" value={name} onChange={setN} isRequired autoComplete="name" />
    {s?.error && <Banner status="error" title={s.error} />}<div><Button type="submit" variant="primary" label="Join" isLoading={busy} /></div></form>;
}
export function Welcome() {
  const [s, go, busy] = useActionState(createAgencyAction, null); const [agency, setA] = useState(""), [name, setN] = useState(""), [tz, setTz] = useState("UTC");
  useEffect(() => setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"), []);
  return <form action={go} className="form"><TextInput label="Agency name" htmlName="agency" value={agency} onChange={setA} isRequired /><TextInput label="Your name" description="Shown when you acknowledge an alert." htmlName="name" value={name} onChange={setN} isRequired autoComplete="name" /><input type="hidden" name="tz" value={tz} />
    {s?.error && <Banner status="error" title={s.error} />}<div><Button type="submit" variant="primary" label="Create agency" isLoading={busy} /></div></form>;
}
export function Accept({ token }: { token: string }) {
  const [s, go, busy] = useActionState(acceptAgreementAction, null); const [name, setN] = useState("");
  return <form action={go} className="form"><input type="hidden" name="token" value={token} /><TextInput label="Your full name" htmlName="name" value={name} onChange={setN} isRequired autoComplete="name" />
    <label style={{ display: "flex", gap: 12, alignItems: "start", minHeight: 44 }}><input type="checkbox" name="agree" style={{ width: 20, height: 20, marginTop: 2, flex: "none" }} /> I have read this agreement and accept it for the business.</label>
    {s?.error && <Banner status="error" title={s.error} />}<div><Button type="submit" variant="primary" label="Accept" isLoading={busy} /></div></form>;
}
