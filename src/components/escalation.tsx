"use client";
import { useEffect, useRef, useState } from "react";
import { Mark } from "./status";
const STEPS = [
  { who: "At once", title: "Priya gets the alert.", text: "The primary contact hears first, on Telegram and by email." },
  { who: "After 15 minutes", title: "Nobody answered, so Dev hears too.", text: "The backup contact is alerted. It then repeats every 30 minutes." },
  { who: "Someone presses Acknowledge", title: "It goes quiet.", text: "Everyone can see who has it. Nobody else has to get up." },
  { who: "Meta reports recovery", title: "It closes by itself.", text: "Everyone who was alerted is told, and the timeline is kept." },
];
/** Scrolling moves the clock, both ways. Without scripts, or with reduced motion, it is a plain list. */
export function Escalation() {
  const ref = useRef<HTMLDivElement>(null), clock = useRef<HTMLSpanElement>(null); const [live, setLive] = useState(false), [at, setAt] = useState(0);
  useEffect(() => { const m = matchMedia("(prefers-reduced-motion: reduce)"), f = () => setLive(!m.matches); f(); m.addEventListener("change", f); return () => m.removeEventListener("change", f); }, []);
  useEffect(() => { // the bar turns dark while it is over the black
    const bar = document.querySelector(".top"), io = new IntersectionObserver(([e]) => bar?.classList.toggle("on-dark", e.isIntersecting), { rootMargin: "-40px 0px -94% 0px" });
    io.observe(ref.current!); return () => { io.disconnect(); bar?.classList.remove("on-dark"); };
  }, []);
  useEffect(() => {
    if (!live) return; let raf = 0;
    const draw = () => { raf = 0; const b = ref.current!.getBoundingClientRect(), p = Math.min(1, Math.max(0, -b.top / (b.height - innerHeight)));
      const keys = [[0, 0], [0.22, 15], [0.5, 22], [0.76, 41], [1, 41]], k = Math.max(1, keys.findIndex(([x]) => x >= p)), [x0, m0] = keys[k - 1], [x1, m1] = keys[k];
      const m = 12 + Math.round(m0 + (m1 - m0) * (p - x0) / (x1 - x0)); clock.current!.textContent = `3:${String(m).padStart(2, "0")}`; setAt(p < 0.22 ? 0 : p < 0.48 ? 1 : p < 0.74 ? 2 : 3); };
    const on = () => { raf ||= requestAnimationFrame(draw); }; draw(); addEventListener("scroll", on, { passive: true }); addEventListener("resize", on);
    return () => { cancelAnimationFrame(raf); removeEventListener("scroll", on); removeEventListener("resize", on); };
  }, [live]);
  return <section className={`night${live ? " is-live" : ""}`} ref={ref} aria-labelledby="night"><div className="night-in"><h2 id="night">A number breaks at 3:12 in the morning.</h2>
    <p className="night-clock num" aria-hidden="true" data-calm={at > 1 || undefined}><span ref={clock}>3:12</span></p>
    <ol>{STEPS.map((s, i) => <li key={s.title} data-on={i === at || undefined}><p className="night-who"><Mark status={i < 2 ? "critical" : i === 2 ? "warning" : "healthy"} size={18} />{s.who}</p><h3>{s.title}</h3><p>{s.text}</p></li>)}</ol>
    <p className="night-dots" aria-hidden="true">{STEPS.map((s, i) => <i key={s.title} data-on={i <= at || undefined} />)}</p></div></section>;
}
