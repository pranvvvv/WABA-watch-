"use client";
import { useLayoutEffect, useRef } from "react";
/** The thumb slides, so you see which way you moved. */
export function Segmented({ label, value, options, onChange }: { label: string; value: string; options: { id: string; label: string; count?: number }[]; onChange: (id: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!, put = () => { const b = el.querySelector<HTMLElement>("[aria-pressed=true]"); if (b) { el.style.setProperty("--x", `${b.offsetLeft}px`); el.style.setProperty("--w", `${b.offsetWidth}px`); } };
    put(); const ro = new ResizeObserver(put); ro.observe(el); return () => ro.disconnect();
  }, [value, options.length]);
  return <div className="seg" role="group" aria-label={label} ref={ref}>{options.map((o) => <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)}>{o.label}{o.count !== undefined && <span className="num">{o.count}</span>}</button>)}</div>;
}
