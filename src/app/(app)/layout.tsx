import { Button } from "@/components/button";
import { Lenses } from "@/components/lens";
import { Shell } from "@/components/shell";
import { isLocal } from "@/lib/config";
import { requireMember } from "@/lib/server/session";
import { signOutAction } from "../actions";

export const dynamic = "force-dynamic";
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireMember();
  const local = isLocal();
  return <><Lenses /><Shell home="/clients" items={[{ href: "/clients", label: "Clients", icon: "people" }, { href: "/incidents", label: "Incidents", icon: "bell" }, { href: "/settings", label: "Settings", icon: "gear" }, ...(local ? [{ href: "/simulator", label: "Simulator", icon: "play" as const }] : [])]}
    action={{ href: "/connect", label: "Connect a number", icon: "plus" }} note={local ? "Local mode. Sample clients and a pretend Meta. No alert leaves this computer." : undefined}
    end={<form action={signOutAction}><Button type="submit" variant="ghost" size="sm" label="Sign out" /></form>}>{children}</Shell></>;
}
