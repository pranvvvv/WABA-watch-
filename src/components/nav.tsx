"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
export function Nav({ items }: { items: [string, string][] }) {
  const at = usePathname();
  return <nav className="nav" aria-label="Main">{items.map(([href, label]) => <Link key={href} href={href} aria-current={at.startsWith(href) ? "page" : undefined}>{label}</Link>)}</nav>;
}
