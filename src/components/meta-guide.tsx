"use client";
import { useEffect, useState } from "react";
import type { GuideStep } from "@/lib/setup";
import { Button } from "./button";
import { Snippet } from "./copy";
import { Tick } from "./status";

/** The steps in Meta, one open at a time. What was ticked off is remembered on this device. */
export function MetaGuide({ steps, id }: { steps: GuideStep[]; id: string }) {
  const [done, setDone] = useState<number[]>([]), [open, setOpen] = useState(0);
  useEffect(() => { try { const d = JSON.parse(localStorage.getItem(`guide:${id}`) ?? "[]"); if (Array.isArray(d)) { setDone(d); setOpen(steps.findIndex((_, i) => !d.includes(i))); } } catch { /* start from the top */ } }, [id, steps]);
  const mark = (i: number) => { const d = done.includes(i) ? done.filter((x) => x !== i) : [...done, i]; setDone(d); try { localStorage.setItem(`guide:${id}`, JSON.stringify(d)); } catch { /* only this visit */ } if (!done.includes(i)) setOpen(steps.findIndex((_, k) => !d.includes(k))); };
  return <><p className="quiet small guide-count" aria-live="polite">{done.length === steps.length ? "All steps done. Paste the four values next." : `${done.length} of ${steps.length} steps done`}</p>
    <ol className="inset walk">{steps.map((s, i) => <li key={s.title} data-open={open === i || undefined}>
      <button type="button" className="walk-head" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}><Tick state={done.includes(i) ? "passed" : "waiting"} /><span><span className="quiet num">{i + 1}.</span> {s.title}</span></button>
      {open === i && <div className="walk-body">{s.why && <p className="quiet">{s.why}</p>}
        <ul>{s.do.map((d) => <li key={d}>{d}</li>)}</ul>
        {s.copy?.map((c) => <Snippet key={c.label} label={c.label} value={c.value} />)}
        {s.trouble && <p className="quiet small">{s.trouble}</p>}
        <div className="row-btns">{s.link && <Button size="sm" label={s.link.label} href={s.link.href} target="_blank" rel="noreferrer" />}<Button size="sm" variant={done.includes(i) ? "secondary" : "primary"} label={done.includes(i) ? "Not done yet" : "Done, next step"} onClick={() => mark(i)} /></div></div>}</li>)}</ol></>;
}
