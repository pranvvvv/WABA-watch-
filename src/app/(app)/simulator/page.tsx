import { notFound } from "next/navigation";
import { requireMember } from "@/lib/server/session";
import { asUser, getDb } from "@/lib/db";
import { isLocal } from "@/lib/config";
import { Simulator } from "@/components/simulator";
export const metadata = { title: "Simulator" };
export default async function Page() {
  if (!isLocal()) notFound();
  const m = await requireMember();
  const cs = await asUser(await getDb(), m.userId, (q) => q.q<{ id: string; name: string }>("select c.id, l.name from connections c join clients l on l.id=c.client_id order by l.name"));
  return <><div className="head"><h1>Simulator</h1></div><p className="quiet" style={{ maxWidth: "62ch", marginBottom: 24 }}>Makes the pretend Meta send a notice or change a number&rsquo;s health, so you can watch the real rules react. This page only exists on your computer.</p><Simulator connections={cs} /></>;
}
