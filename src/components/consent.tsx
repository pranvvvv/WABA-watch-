"use client";
import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Switch } from "@astryxdesign/core/Switch";
import { api, type Problem } from "@/lib/client-api";
import { Button } from "./button";

/** Asks once, in plain words, before an AI app may look at the agency's clients. */
export function Consent({ ask, app, by, goes, local, who, agency }: { ask: Record<string, string>; app: string; by: string | null; goes: string; local: boolean; who: string; agency: string }) {
  const [write, setWrite] = useState(false), [busy, setBusy] = useState(""), [p, setP] = useState<Problem | null>(null), [done, setDone] = useState<string | null>(null);
  const go = async (allow: boolean) => {
    setBusy(allow ? "yes" : "no"); setP(null);
    const r = await api<{ to: string }>("/api/oauth", "POST", { ask, allow, write });
    setBusy("");
    if (r.data) { setDone(r.data.to); window.location.assign(r.data.to); } else setP(r.problem ?? null);
  };
  if (done) return <div className="stack" role="status"><p>Going back to {app}. You can close this page once it says it is connected.</p><div><Button label={`Open ${app}`} href={done} /></div></div>;
  return <div className="stack"><p>{app} will be able to look up {agency}&rsquo;s clients, their problems and their setup. It never sees a Meta token, an app secret or a message.</p>
    <Switch label="Also let it make changes" description="Add clients, send agreements, acknowledge alerts and pause alerts. Leave it off to only read." value={write} onChange={setWrite} />
    <dl className="facts"><div><dt>Signed in as</dt><dd>{who}</dd></div><div><dt>You go back to</dt><dd>{goes}</dd></div><div><dt>The app says it is from</dt><dd>{by ?? "Not stated"}</dd></div></dl>
    {(local || !by) && <Banner status="warning" title="Only continue if you started this" description={`We can’t confirm that this really is ${app}. If you didn’t just ask it to connect, press Cancel.`} />}
    {p && <Banner status="error" title={p.message} description={p.fix} />}
    <div className="row-btns"><Button variant="primary" size="lg" label="Connect" isLoading={busy === "yes"} isDisabled={!!busy} onClick={() => go(true)} /><Button size="lg" label="Cancel" isLoading={busy === "no"} isDisabled={!!busy} onClick={() => go(false)} /></div>
    <p className="quiet small">You can disconnect it at any time under Settings, AI tools.</p></div>;
}
