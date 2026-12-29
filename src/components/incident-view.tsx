"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { TextArea } from "@astryxdesign/core/TextArea";
import { Banner } from "@astryxdesign/core/Banner";
import type { IncidentView as View } from "@/lib/server/queries";
import type { Problem } from "@/lib/client-api";
import { clientNote, RULES } from "@/lib/rules";
import { Avatar } from "./brand";
import { StatusTag } from "./status";

const when = (iso: string, tz: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: tz }).format(new Date(iso));
function timeLeft(iso: string, now: string): string {
  const h = (+new Date(iso) - +new Date(now)) / 3_600_000;
  return h <= 0 ? "The date has passed" : h < 48 ? `${Math.max(1, Math.round(h))} hours left` : `${Math.floor(h / 24)} days left`;
}
const STATE: Record<string, string> = { open: "Open", escalated: "Escalated to backup", acknowledged: "Acknowledged", resolved: "Resolved" };

export interface Actions { ack: () => Promise<Problem | void>; notReal: () => Promise<Problem | void>; knownFirst: (yes: boolean) => Promise<Problem | void> }

export function IncidentView({ i, tz, now, actions, back }: { i: View; tz: string; now: string; actions: Actions; back: React.ReactNode }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const noteRef = useRef<HTMLDivElement>(null);
  const live = i.state === "open" || i.state === "escalated", done = i.state === "resolved";
  const act = async (name: string, fn: () => Promise<Problem | void>) => { setBusy(name); setProblem(null); const p = await fn(); if (p) setProblem(p); setBusy(null); };
  const draft = () => setNote(clientNote({ summary: i.summary, effect: i.effect, client: i.client.name, contact: i.client.contact, resolved: done }));
  useEffect(() => { if (location.hash === "#client-note") draft(); /* Alerts link straight to the draft. */ }, []);
  useEffect(() => { if (note !== null) noteRef.current?.scrollIntoView({ block: "nearest" }); }, [note !== null]);

  const tone = done ? "healthy" : i.severity === "critical" ? "critical" : i.rule === 16 ? "unknown" : i.severity === "info" ? "setup" : "warning";
  return <>{back}<div className="incident grid">
    <div className="c8 panel">
      <div className={`panel-top t-${tone}`}><div className="row-btns" style={{ gap: "4px 16px" }}>
        <StatusTag live={live && i.severity === "critical"} status={tone} label={done ? "Resolved" : i.severity === "info" ? "For information" : i.rule === 16 ? "Unknown" : undefined} />
        </div>
      <h1>{i.summary}</h1>
      <p className="inc-who"><Avatar name={i.client.name} size="sm" /><span><b>{i.client.name}</b> <span className="num">{i.number}</span></span></p></div>
      <div className="panel-in">
      <dl className="facts">
        {i.deadline && !done && <div><dt>{i.rule === 3 || i.rule === 4 ? "Lifts" : "Deadline"}</dt><dd>{timeLeft(i.deadline, now)} <span className="quiet">({i.rule === 1 ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(i.deadline)) : when(i.deadline, tz)})</span></dd></div>}
        <div><dt>{done ? "What was affected" : "Effect"}</dt><dd>{i.effect}</dd></div>
        {!done && <div className="do-now"><dt>Do this now</dt><dd>{i.next}</dd></div>}
        <div><dt>State</dt><dd>{STATE[i.state]}{i.acknowledgedBy && !done ? ` by ${i.acknowledgedBy}. It closes by itself once Meta reports recovery.` : ""}{done && i.resolvedAt ? `, ${when(i.resolvedAt, tz)}` : ""}{i.notReal ? " Marked as not a real problem." : ""}</dd></div>
      </dl>
      {i.metaError && <p className="metaerr">Meta error {i.metaError.code}: {i.metaError.message}</p>}
      {problem && <div style={{ marginTop: 20 }}><Banner status="error" title={problem.message} description={problem.fix} /></div>}
      {live && <div className="thumb" style={{ marginTop: 28 }}><Button size="lg" variant="primary" label="Acknowledge" isLoading={busy === "ack"} onClick={() => act("ack", actions.ack)} /></div>}
      <div className="do" style={live ? { marginTop: 12 } : undefined}>
        {!done && <Button label="Open in Meta" variant={live ? "secondary" : "primary"} href={i.metaUrl} target="_blank" rel="noreferrer" />}
        {!done && i.rule === 16 && !i.id.startsWith("demo") && <Button label="Replace token" href={`/connect/${i.connectionId}#token`} />}
        <Button label="Draft client note" onClick={draft} />
        {!done && !i.notReal && <Button variant="ghost" label="Not a real problem" isLoading={busy === "nr"} onClick={() => act("nr", actions.notReal)} />}
      </div>
      {done && i.severity === "critical" && !i.notReal && <div className="ask">
        <strong>{i.knownFirst === null ? "Did you know before the client did?" : i.knownFirst ? "You knew before the client did." : "The client noticed first."}</strong>
        <div className="row-btns">
          <Button label="Yes" variant={i.knownFirst === true ? "primary" : "secondary"} isLoading={busy === "kf1"} onClick={() => act("kf1", () => actions.knownFirst(true))} />
          <Button label="No" variant={i.knownFirst === false ? "primary" : "secondary"} isLoading={busy === "kf0"} onClick={() => act("kf0", () => actions.knownFirst(false))} />
        </div>
      </div>}
      {note !== null && <div id="client-note" ref={noteRef} className="ask">
        <TextArea label={`Note to ${i.client.contact}`} description="Edit it, then send it from your own email or phone. WABA Watch doesn't send it." rows={11} value={note} onChange={(v) => { setNote(v); setCopied(false); }} />
        <div className="row-btns"><Button label={copied ? "Copied" : "Copy note"} variant="primary" onClick={async () => { try { await navigator.clipboard.writeText(note); setCopied(true); } catch { setProblem({ message: "Your browser blocked copying.", fix: "Select the text and copy it by hand." }); } }} />
          <Button label="Close" variant="ghost" onClick={() => setNote(null)} /></div>
      </div>}
    </div></div>
    <aside className="c4 panel panel-in" aria-label="Timeline">
      <h2 style={{ marginBottom: 12 }}>Timeline</h2>
      <ol className="timeline">{i.timeline.map((e, k) => <li key={k} style={{ ["--i" as string]: k }}><time className="num" dateTime={e.at}>{when(e.at, tz)}</time><span>{e.text}</span></li>)}</ol>
      <p className="quiet small" style={{ marginTop: 16 }}>Rule {i.rule}: {RULES[i.rule].name.toLowerCase()}</p>
    </aside>
  </div></>;
}
