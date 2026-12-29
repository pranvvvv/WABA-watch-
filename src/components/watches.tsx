"use client";
import { useState } from "react";
import { Segmented } from "./segmented";
import { Mark } from "./status";
type Kind = "critical" | "warning" | "unknown";
const SETS: Record<Kind, { say: string; rows: [string, string][] }> = {
  critical: { say: "Alerts at any hour and repeats until someone answers.", rows: [
    ["Account scheduled to be disabled", "With the date, while there is still time to ask Meta for a review."],
    ["Account disabled, deleted or offboarded", "Every number on the account has stopped."],
    ["Starting chats or replying blocked", "Which of the two is blocked, and until when."],
    ["Number can’t send", "With Meta’s own error and its suggested fix."]] },
  warning: { say: "Alerts once, with the next step.", rows: [
    ["Template paused, disabled or rejected", "By name. Mark a template important and this turns critical."],
    ["Messaging limit fell", "The old limit and the new one."],
    ["Fewer messages delivered than normal", "Two bad hours against that number’s own normal."],
    ["Traffic stopped when it shouldn’t have", "Three quiet hours, at a time that number is usually busy."]] },
  unknown: { say: "Turns grey when we can’t see. Never green by default.", rows: [
    ["Monitoring token expired or revoked", "Paste a new one and the history carries on."],
    ["Monitor app removed", "Checks still run, but Meta’s notices no longer reach us."],
    ["No answer from Meta for 30 minutes", "It says so, instead of repeating the last good result."]] },
};
export function Watches() {
  const [k, setK] = useState<Kind>("critical");
  return <div className="watches"><Segmented label="Kind of problem" value={k} onChange={(v) => setK(v as Kind)} options={[{ id: "critical", label: "Critical" }, { id: "warning", label: "Warning" }, { id: "unknown", label: "Unknown" }]} />
    <p className="watches-say" key={k} aria-live="polite">{SETS[k].say}</p>
    <ul className="inset big" key={`${k}l`}>{SETS[k].rows.map(([t, d], i) => <li key={t} style={{ ["--i" as string]: i }}><Mark status={k} size={26} /><div><b>{t}</b><p>{d}</p></div></li>)}</ul></div>;
}
