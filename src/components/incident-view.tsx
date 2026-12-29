"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/button";
import { TextArea } from "@astryxdesign/core/TextArea";
import { Banner } from "@astryxdesign/core/Banner";
import type { IncidentView as View } from "@/lib/server/queries";
import type { Problem } from "@/lib/client-api";
import { clientNote, RULES } from "@/lib/rules";
import { Icon } from "./icon";
import { Sheet } from "./sheet";
import { Mark } from "./status";

const when = (iso: string, tz: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: tz }).format(new Date(iso));
function timeLeft(iso: string, now: string): string {
  const h = (+new Date(iso) - +new Date(now)) / 3_600_000;
  return h <= 0 ? "The date has passed" : h < 48 ? `${Math.max(1, Math.round(h))} hours left` : `${Math.floor(h / 24)} days left`;
}
const STATE: Record<string, string> = { open: "Open", escalated: "Escalated to backup", acknowledged: "Acknowledged", resolved: "Resolved" };

export interface Actions { ack: () => Promise<Problem | void>; notReal: () => Promise<Problem | void>; knownFirst: (yes: boolean) => Promise<Problem | void> }

export function IncidentView({ i, tz, now, actions, back, sheet, extra }: { i: View; tz: string; now: string; actions: Actions; back?: React.ReactNode; sheet?: boolean; extra?: { label: string; run: () => void } }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [note, setNote] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const live = i.state === "open" || i.state === "escalated", done = i.state === "resolved";
  const act = async (name: string, fn: () => Promise<Problem | void>) => { setBusy(name); setProblem(null); const p = await fn(); if (p) setProblem(p); setBusy(null); };
  const draft = () => { setCopied(false); setNoteOpen(true); setNote(clientNote({ summary: i.summary, effect: i.effect, client: i.client.name, contact: i.client.contact, resolved: done })); };
  useEffect(() => { if (location.hash === "#client-note") draft(); /* Alerts link straight to the draft. */ }, []);

  const tone = done ? "healthy" : i.severity === "critical" ? "critical" : i.rule === 16 ? "unknown" : i.severity === "info" ? "setup" : "warning";
  const menu = `more-${i.id}`;
  return <article className={`incident${sheet ? " in-sheet" : ""}`}>{back}
    <header><Mark status={tone} size={44} /><p className="inc-who">{i.id.startsWith("demo") ? <b>{i.client.name}</b> : <a href={`/clients/${i.client.id}`}><b>{i.client.name}</b></a>}<span className="num">{i.number}</span></p><h1>{i.summary}</h1></header>
    {!done && <section className="now"><h2>Do this now</h2><p>{i.next}</p><Button label="Open in Meta" href={i.metaUrl} target="_blank" rel="noreferrer" /></section>}
    <dl className="inset facts">
      {i.deadline && !done && <div><dt>{i.rule === 3 || i.rule === 4 ? "Lifts" : "Deadline"}</dt><dd>{timeLeft(i.deadline, now)} <span className="quiet">({i.rule === 1 ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(i.deadline)) : when(i.deadline, tz)})</span></dd></div>}
      <div><dt>{done ? "Affected" : "Effect"}</dt><dd>{i.effect}</dd></div>
      <div><dt>State</dt><dd>{STATE[i.state]}{i.acknowledgedBy && !done ? ` by ${i.acknowledgedBy}. It closes by itself once Meta reports recovery.` : ""}{done && i.resolvedAt ? `, ${when(i.resolvedAt, tz)}` : ""}{i.notReal ? " Marked as not a real problem." : ""}</dd></div>
      {i.metaError && <div><dt>Meta error {i.metaError.code}</dt><dd className="code">{i.metaError.message}</dd></div>}
    </dl>
    {done && i.severity === "critical" && !i.notReal && <div className="inset ask"><strong>{i.knownFirst === null ? "Did you know before the client did?" : i.knownFirst ? "You knew before the client did." : "The client noticed first."}</strong>
      <div className="row-btns"><Button size="sm" label="Yes" variant={i.knownFirst === true ? "primary" : "secondary"} isLoading={busy === "kf1"} onClick={() => act("kf1", () => actions.knownFirst(true))} /><Button size="sm" label="No" variant={i.knownFirst === false ? "primary" : "secondary"} isLoading={busy === "kf0"} onClick={() => act("kf0", () => actions.knownFirst(false))} /></div></div>}
    {problem && !noteOpen && <Banner status="error" title={problem.message} description={problem.fix} />}
    <section aria-label="Timeline"><h2 className="group-title">Timeline</h2>
      <ol className="inset timeline">{[...i.timeline].reverse().map((e, k) => <li key={`${e.at}${e.kind}${k}`}><time className="num" dateTime={e.at}>{when(e.at, tz)}</time><span>{e.text}</span></li>)}</ol>
      <p className="foot-note">Rule {i.rule}: {RULES[i.rule].name.toLowerCase()}</p></section>
    <div className="actions glass" data-lens="6">
      {live && <Button size="lg" variant="primary" label="Acknowledge" isLoading={busy === "ack"} onClick={() => act("ack", actions.ack)} />}
      {!live && !done && i.rule === 16 && !i.id.startsWith("demo") && <Button size="lg" variant="primary" label="Replace token" href={`/connect/${i.connectionId}#token`} />}
      <Button size="lg" variant="glass" icon="pen" label="Draft client note" onClick={draft} />
      {(extra || (!done && !i.notReal)) && <><Button size="lg" variant="glass" icon="more" iconOnly label="More" popoverTarget={menu} />
        <div id={menu} popover="auto" className="menu glass">{!done && !i.notReal && <button type="button" onClick={() => { document.getElementById(menu)?.hidePopover(); act("nr", actions.notReal); }}><Icon name="mute" size={18} />Not a real problem</button>}
          {extra && <button type="button" onClick={() => { document.getElementById(menu)?.hidePopover(); extra.run(); }}><Icon name="check" size={18} />{extra.label}</button>}</div></>}
    </div>
    <Sheet open={noteOpen} onClose={() => setNoteOpen(false)} label="Client note"><div className="note">
      <h2>Note to {i.client.contact}</h2><p className="quiet">Edit it, then send it from your own email or phone. WABA Watch doesn&rsquo;t send it.</p>
      <TextArea label={`Note to ${i.client.contact}`} isLabelHidden rows={13} value={note} onChange={(v) => { setNote(v); setCopied(false); }} />
      {problem && <Banner status="error" title={problem.message} description={problem.fix} />}
      <div className="row-btns end"><Button label="Cancel" onClick={() => setNoteOpen(false)} /><Button label={copied ? "Copied" : "Copy note"} icon={copied ? "check" : undefined} variant="primary" onClick={async () => { try { await navigator.clipboard.writeText(note); setCopied(true); } catch { setProblem({ message: "Your browser blocked copying.", fix: "Select the text and copy it by hand." }); } }} /></div></div></Sheet>
  </article>;
}
