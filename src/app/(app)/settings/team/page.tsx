import { Team } from "@/components/team";
import { requireOwner } from "@/lib/server/session";
import { getTeam } from "@/lib/server/queries";
export const metadata = { title: "Team" };
export default async function Page() {
  const m = await requireOwner(), t = await getTeam(m);
  return <section className="section"><h2>People</h2><Team seats={m.plan.seats} plan={m.plan.name} people={t.people.map((p, i) => ({ id: p.id, name: p.name, email: p.email, role: p.role, me: p.user_id === m.userId, locked: i >= m.plan.seats }))} invites={t.invites.map((i) => ({ id: i.id, email: i.email, role: i.role }))} /></section>;
}
