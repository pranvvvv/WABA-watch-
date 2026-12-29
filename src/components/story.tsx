"use client";
import { useEffect, useRef, useState } from "react";
import { Mark } from "./status";

const STEPS = [
  { at: 0, label: "Notice received", title: "Meta sends a notice", text: "A scheduled ban opens one incident straight away. Symptoms that follow from it join that incident, so you get one alert instead of several." },
  { at: 0, label: "Primary contact alerted", title: "Your primary contact gets the alert", text: "On Telegram and by email: what broke, what still works and the next step. Acknowledge it and the repeats stop." },
  { at: 15, label: "Backup alerted", title: "No answer? The backup hears too", text: "Your backup contact is alerted. The alert then repeats every 30 minutes until someone acknowledges." },
  { at: null, label: "Resolved", title: "It closes itself", text: "Everyone who was alerted is told, and the full timeline stays on record." },
] as const;

/** Scroll position drives the clock and the line, forwards and backwards. Nothing plays by itself. */
export function Story() {
  const list = useRef<HTMLOListElement>(null), clock = useRef<HTMLSpanElement>(null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = 0; const el = list.current!, mid = innerHeight * 0.52;
      const tops = [...el.children].map((c) => c.getBoundingClientRect().top + 14);
      let p = 0; for (let i = 0; i < tops.length - 1; i++) p += Math.min(1, Math.max(0, (mid - tops[i]) / (tops[i + 1] - tops[i])));
      const i = Math.min(tops.length - 2, Math.floor(p));
      el.style.setProperty("--track", `${tops[tops.length - 1] - tops[0]}px`); el.style.setProperty("--done", `${tops[i] - tops[0] + (p - i) * (tops[i + 1] - tops[i])}px`);
      const s = Math.round(Math.min(1, Math.max(0, p - 1)) * 900);
      clock.current!.textContent = p > tops.length - 1.04 ? "Closed" : `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
      setNow(Math.min(STEPS.length - 1, Math.floor(p + 0.04)));
    };
    const on = () => { raf ||= requestAnimationFrame(draw); };
    draw(); addEventListener("scroll", on, { passive: true }); addEventListener("resize", on);
    return () => { cancelAnimationFrame(raf); removeEventListener("scroll", on); removeEventListener("resize", on); };
  }, []);
  const done = now === STEPS.length - 1;
  return <div className="grid story">
    <div className="c5 story-side"><h2 style={{ maxWidth: "12ch" }}>What happens when one breaks</h2>
      <div className="story-clock" aria-hidden="true"><span className="num" ref={clock}>00:00</span>
        <p key={now} className={`status s-${done ? "healthy" : "critical"}`}><Mark status={done ? "healthy" : "critical"} /><span>{STEPS[now].label}</span></p></div></div>
    <ol ref={list} className="c6 from7 story-steps">{STEPS.map((s, i) => <li key={s.title} data-on={i <= now || undefined}>
      <p className="small quiet num">{s.at === null ? "When Meta reports recovery" : s.at ? `After ${s.at} minutes` : "Straight away"}</p><h3>{s.title}</h3><p>{s.text}</p></li>)}</ol>
  </div>;
}
