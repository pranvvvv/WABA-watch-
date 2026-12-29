"use client";
import Link from "next/link";
import { useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";
export function Nav({ items }: { items: [string, string][] }) {
  const at = usePathname();
  const ref = useRef<HTMLElement>(null);
  // The underline slides between tabs, so you can see where you moved from.
  useLayoutEffect(() => {
    const nav = ref.current!, put = () => { const a = nav.querySelector<HTMLElement>("[aria-current]"); nav.style.setProperty("--x", `${a?.offsetLeft ?? 0}px`); nav.style.setProperty("--w", String(a?.offsetWidth ?? 0)); };
    put(); const ro = new ResizeObserver(put); ro.observe(nav); return () => ro.disconnect();
  }, [at]);
  return <nav className="nav" aria-label="Main" ref={ref}>{items.map(([href, label]) => <Link key={href} href={href} aria-current={at.startsWith(href) ? "page" : undefined}>{label}</Link>)}</nav>;
}
