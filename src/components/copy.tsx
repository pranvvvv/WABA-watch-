"use client";
import { useEffect, useState } from "react";
import { Button } from "./button";

/** Text to copy, one line or many. The button says when it worked. */
export function Snippet({ label, value, note }: { label?: string; value: string; note?: string }) {
  const [ok, setOk] = useState(false);
  useEffect(() => { if (!ok) return; const t = setTimeout(() => setOk(false), 2000); return () => clearTimeout(t); }, [ok]);
  return <div className="snippet">{label && <p className="quiet small">{label}</p>}
    <div className="snippet-box"><pre tabIndex={0}>{value}</pre><Button size="sm" label={ok ? "Copied" : "Copy"} onClick={() => navigator.clipboard.writeText(value).then(() => setOk(true), () => {})} /></div>{note && <p className="quiet small">{note}</p>}</div>;
}
