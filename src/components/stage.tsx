"use client";
import { useEffect, useRef, useState } from "react";
import { demoData } from "@/lib/demo-data";
import { headline } from "@/lib/headline";
import { clientNote, RULES } from "@/lib/rules";
import { STATUS_LABEL } from "@/lib/status";
import { Button } from "./button";
import { Icon, type IconName } from "./icon";
import { Logo } from "./brand";
import { Mark } from "./status";

export const SAMPLE = demoData(new Date(Date.UTC(2026, 11, 29, 9, 0)));
const BAN = SAMPLE.incidents["demo-1"];
const NAV: [IconName, string][] = [["people", "Clients"], ["bell", "Incidents"], ["gear", "Settings"]];

/** The product on the front page, and it works: answering the alert changes the window behind it. */
export function Stage() {
  const [step, setStep] = useState<"in" | "busy" | "seen" | "gone">("in"); const t = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => t.current.forEach(clearTimeout), []);
  const ack = () => { setStep("busy"); t.current = [setTimeout(() => setStep("seen"), 550), setTimeout(() => setStep("gone"), 3200)]; };
  const seen = step === "seen" || step === "gone";
  return <div className="stage">
    <div className="window">
      <div className="window-side" aria-hidden="true"><i className="lights"><b /><b /><b /></i>{NAV.map(([i, l], k) => <span key={l} className={k ? "" : "on"}><Icon name={i} size={18} />{l}</span>)}</div>
      <div className="window-main"><p className="window-title">Clients</p><p className="window-sum">{headline(SAMPLE.rows)}</p>
        <ul className="inset">{SAMPLE.rows.map((r) => <li key={r.id} className="client"><Mark status={r.status} size={24} /><div className="client-main"><p className="client-who"><b>{r.name}</b><span className="num">{r.numbers}</span></p><p className="client-line"><span className="sr">{STATUS_LABEL[r.status]}: </span>{r.line}</p>
          {r.id === "demo-1" ? <p className="client-sub" key={String(seen)}>{seen ? "Seen by you, just now" : r.sub}</p> : r.sub && <p className="client-sub">{r.sub}</p>}</div></li>)}</ul></div>
    </div>
    <div className={`notice glass${step === "gone" ? " is-gone" : ""}`} data-lens="9" inert={step === "gone"}>
      <p className="notice-app"><Logo size={20} /><span>WABA Watch</span><time>now</time></p>
      {seen ? <div className="notice-done" role="status"><Mark status="healthy" size={26} /><p><b>Acknowledged</b><br />The repeats have stopped. Your name is on it.</p></div>
        : <><p className="notice-title">{BAN.client.name}</p><p>{BAN.summary}</p><p className="notice-next">{BAN.next}</p>
          <div className="notice-btns"><Button label="Acknowledge" variant="primary" isLoading={step === "busy"} onClick={ack} /><Button label="Open alert" variant="glass" href="/demo" /></div></>}
    </div>
    <div className={`again${step === "gone" ? "" : " is-gone"}`} inert={step !== "gone"}><Button label="Play again" icon="replay" variant="glass" size="sm" onClick={() => setStep("in")} /></div>
  </div>;
}

const STACK: [string, string][] = [
  ["A ban was scheduled", "The notice Meta sent last week."],
  ["The number can’t send", "Meta’s health check says blocked."],
  ["Fewer messages delivered", "Far below normal for two hours."],
  ["Traffic stopped", "Nothing has gone out for three hours."],
];
/** Like a pile of notifications on a phone: press it and it fans out. */
export function Pile() {
  const [open, setOpen] = useState(false);
  return <div className={`pile${open ? " is-open" : ""}`}>
    <ul><li className="glass" data-lens="8"><p className="notice-app"><Logo size={20} /><span>WABA Watch</span><time>now</time></p><p className="notice-title">Harbour Gym</p><p>{RULES[2].copy({ data: {}, deadline: null, tz: "UTC" }).summary} Four other problems have joined this alert.</p></li>
      {STACK.map(([t, d], i) => <li key={t} className="glass" style={{ ["--i" as string]: i + 1 }} aria-hidden={!open}><p className="notice-title">{t}</p><p>{d}</p></li>)}</ul>
    <Button variant="glass" label={open ? "Show less" : "Show the 4 that joined"} onClick={() => setOpen(!open)} />
  </div>;
}

export function NotePreview() {
  const text = clientNote({ summary: BAN.summary, effect: BAN.effect, client: BAN.client.name, contact: BAN.client.contact, resolved: false });
  const [copied, setCopied] = useState(false);
  return <div className="letter"><div className="letter-bar"><p><b>Note to {BAN.client.contact}</b></p><Button size="sm" label={copied ? "Copied" : "Copy"} icon={copied ? "check" : undefined} variant="primary" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true), () => {})} /></div><p className="letter-body">{text.trim()}</p></div>;
}
