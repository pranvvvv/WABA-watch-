import Link from "next/link";
import { Button } from "@astryxdesign/core/Button";
import { Nav } from "@/components/nav";
import { isLocal } from "@/lib/config";
import { requireMember } from "@/lib/server/session";
import { signOutAction } from "../actions";

export const dynamic = "force-dynamic";
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireMember();
  const local = isLocal();
  return <>
    {local && <div className="strip"><p className="bar-in" style={{ minHeight: 0 }}>Local mode: sample clients and a pretend Meta. No alert leaves this computer.</p></div>}
    <header className="bar"><div className="bar-in">
      <Link className="brand" href="/clients">WABA Watch</Link>
      <Nav items={[["/clients", "Clients"], ["/incidents", "Incidents"], ["/settings", "Settings"], ...(local ? [["/simulator", "Simulator"] as [string, string]] : [])]} />
      <div className="bar-end"><span className="wide"><Button label="Connect a number" href="/connect" /></span><span className="narrow"><Button label="Connect" href="/connect" /></span><form action={signOutAction}><Button type="submit" variant="ghost" label="Sign out" /></form></div>
    </div></header>
    <main id="main" className="wrap">{children}</main>
  </>;
}
