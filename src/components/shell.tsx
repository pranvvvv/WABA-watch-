"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand } from "./brand";
import { Icon, type IconName } from "./icon";

export interface Item { href: string; label: string; icon: IconName; /** Only in the sidebar: a phone has room for five tabs. */ wide?: boolean }
/** A floating glass sidebar on a computer, a floating glass tab bar on a phone. Content scrolls behind both. */
export function Shell({ items, home, note, action, end, children }: { items: Item[]; home: string; note?: React.ReactNode; action?: Item; end: React.ReactNode; children: React.ReactNode }) {
  const at = usePathname(), here = (h: string) => at.startsWith(h);
  return <div className="shell">
    <aside className="side"><Brand href={home} />
      <nav aria-label="Main">{items.map((i) => <Link key={i.href} href={i.href} aria-current={here(i.href) ? "page" : undefined}><Icon name={i.icon} /><span>{i.label}</span></Link>)}
        {action && <Link href={action.href} aria-current={here(action.href) ? "page" : undefined}><Icon name={action.icon} /><span>{action.label}</span></Link>}</nav>
      <div className="side-end">{note && <p>{note}</p>}{end}</div></aside>
    <main id="main" className="wrap">{note && <p className="note-top">{note}</p>}{children}<div className="phone-end">{end}</div></main>
    <nav className="tabs glass" data-lens="6" aria-label="Main">{[...items.filter((i) => !i.wide), ...(action ? [{ ...action, label: "Connect" }] : [])].map((i) => <Link key={i.href} href={i.href} aria-current={here(i.href) ? "page" : undefined}><Icon name={i.icon} size={22} /><span>{i.label}</span></Link>)}</nav>
  </div>;
}
