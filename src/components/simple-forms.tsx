"use client";
import { useActionState, useEffect, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Banner } from "@astryxdesign/core/Banner";
import { acceptAgreementAction, createAgencyAction, signInAction } from "@/app/actions";

export function SignIn({ local, linkError }: { local: boolean; linkError: boolean }) {
  const [s, go, busy] = useActionState(signInAction, null); const [email, setEmail] = useState("");
  if (s?.sent) return <Banner status="success" title="Check your email" description={`We sent a sign-in link to ${email}. Open it on this device.`} />;
  return <form action={go} className="form">{linkError && !s && <Banner status="error" title="That link didn't work" description="It may have expired or been used already. Ask for a new one." />}
    {local ? <p>You are running WABA Watch on your own computer. Open the sample agency to look around. The first time takes a few seconds, while it plays through 12 days of sample history.</p>
      : <TextInput label="Work email" type="email" htmlName="email" value={email} onChange={setEmail} autoComplete="email" isRequired />}
    {s?.error && <Banner status="error" title={s.error} />}<div><Button type="submit" variant="primary" label={local ? "Open the sample agency" : "Email me a sign-in link"} isLoading={busy} /></div></form>;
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
