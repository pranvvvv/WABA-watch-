"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
/** The same segmented look as the filters, but each part is its own page. */
export function SettingsNav({ owner, viewer }: { owner: boolean; viewer: boolean }) {
  const at = usePathname(), ref = useRef<HTMLElement>(null);
  // On a phone the row scrolls sideways. Keep the current page's name in view.
  useEffect(() => { const n = ref.current, a = n?.querySelector<HTMLElement>("[aria-current]"); if (n && a) n.scrollLeft = a.offsetLeft - (n.clientWidth - a.offsetWidth) / 2; }, [at]);
  const items = [["/settings", "Alerts and agency"], ...(owner ? [["/settings/team", "Team"], ["/settings/billing", "Billing"]] : []), ...(viewer ? [] : [["/settings/tools", "AI tools and webhooks"]])];
  return items.length > 1 ? <nav className="seg seg-nav" aria-label="Settings" ref={ref}>{items.map(([h, l]) => <Link key={h} href={h} aria-current={at === h ? "page" : undefined}>{l}</Link>)}</nav> : null;
}
