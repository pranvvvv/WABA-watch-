import Link from "next/link";
import { Button } from "@/components/button";
import { Lenses } from "@/components/lens";
import { Shell } from "@/components/shell";
import { isLocal } from "@/lib/config";
import { getDb } from "@/lib/db";
import { isFounder } from "@/lib/server/services";
import { setupItems } from "@/lib/setup";
import { requireMember } from "@/lib/server/session";
import { signOutAction } from "../actions";

export const dynamic = "force-dynamic";
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const m = await requireMember(), local = isLocal(), edit = m.role !== "viewer", owner = m.role === "owner";
  const setup = edit ? await setupItems(await getDb(), m) : [], left = setup.filter((i) => !i.optional && !i.done).length;
  const days = m.plan.until ? Math.ceil((m.plan.until.getTime() - Date.now()) / 86_400_000) : 0, billing = (label: string) => (owner ? <Link href="/settings/billing">{label}</Link> : null);
  const note = <>{m.plan.state === "trial" && <span>{days} day{days === 1 ? "" : "s"} left of your free trial. {billing("See plans")}</span>}{m.plan.state === "past_due" && <span>The last payment failed. {billing("Fix it")}</span>}{m.plan.state === "ending" && <span>Your plan ends in {days} day{days === 1 ? "" : "s"}. {billing("Keep it")}</span>}
    {left > 0 && <span className="only-phone">{left} setup step{left === 1 ? "" : "s"} left. <Link href="/setup">Continue</Link></span>}{local && <span>Local mode: sample clients and a pretend Meta. No alert leaves this computer. <Link className="only-phone" href="/simulator">Simulator</Link></span>}</>;
  return <><Lenses /><Shell home="/clients" items={[{ href: "/clients", label: "Clients", icon: "people" }, { href: "/incidents", label: "Incidents", icon: "bell" }, { href: "/reports", label: "Reports", icon: "page" }, ...(edit ? [{ href: "/setup", label: left ? `Set up (${left} left)` : "Set up", icon: "check" as const, wide: true }] : []), { href: "/settings", label: "Settings", icon: "gear" }, ...(isFounder(m) ? [{ href: "/services", label: "Services", icon: "check" as const, wide: true }] : []), ...(local ? [{ href: "/simulator", label: "Simulator", icon: "play" as const, wide: true }] : [])]}
    action={edit ? { href: "/connect", label: "Connect a number", icon: "plus" } : undefined} note={note}
    end={<form action={signOutAction}><Button type="submit" variant="ghost" size="sm" label="Sign out" /></form>}>{children}</Shell></>;
}
