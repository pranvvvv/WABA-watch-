"use client";
import { useEffect, useRef } from "react";
import { Button } from "./button";

/**
 * A sheet over the page: centred on a computer, from the bottom edge on a phone. Built on <dialog>, so
 * focus, Escape and the page behind it are handled by the browser. Clicking outside closes it.
 */
export function Sheet({ open, onClose, label, size = "md", children }: { open: boolean; onClose: () => void; label: string; size?: "alert" | "md" | "lg"; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (open && !d.open) d.showModal(); else if (!open && d.open) d.close(); }, [open]);
  return <dialog ref={ref} className={`sheet sheet-${size}`} aria-label={label} onClose={(e) => { if (e.target === e.currentTarget) onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="sheet-in">{size !== "alert" && <div className="sheet-x"><Button label="Close" icon="cross" iconOnly onClick={onClose} /></div>}{children}</div></dialog>;
}
