import { EmptyState } from "@astryxdesign/core/EmptyState";
import { IncidentItems } from "@/components/incident-items";
import { Refresh } from "@/components/live";
import { listIncidents } from "@/lib/server/queries";
import { requireMember } from "@/lib/server/session";
export const metadata = { title: "Incidents" };
export default async function Incidents() {
  const m = await requireMember(); const all = await listIncidents(m);
  if (!all.length) return <EmptyState headingLevel={1} title="No incidents yet" description="When a client's number has a problem, it shows up here with its full timeline." />;
  const open = all.filter((i) => i.state !== "resolved"), past = all.filter((i) => i.state === "resolved");
  return <><Refresh /><div className="head"><h1>Incidents</h1></div>
    {open.length ? <IncidentItems items={open} tz={m.tz} showClient /> : <p className="quiet">Nothing is open right now.</p>}
    {!!past.length && <section className="section"><h2 style={{ marginBottom: 12 }}>Resolved</h2><IncidentItems items={past} tz={m.tz} showClient /></section>}</>;
}
