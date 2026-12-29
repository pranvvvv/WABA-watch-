import { notFound } from "next/navigation";
import { LiveIncident, Refresh } from "@/components/live";
import { getIncident } from "@/lib/server/queries";
import { requireMember } from "@/lib/server/session";
export const metadata = { title: "Incident" };
export default async function Incident({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const m = await requireMember();
  const i = /^[0-9a-f-]{36}$/i.test(id) ? await getIncident(m, id) : null;
  if (!i) notFound();
  return <><Refresh /><LiveIncident i={i} tz={m.tz} now={new Date().toISOString()} /></>;
}
