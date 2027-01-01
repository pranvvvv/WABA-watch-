import { redirect } from "next/navigation";
import { Keys, Webhooks } from "@/components/tools";
import { appUrl, isLocal } from "@/lib/config";
import { getDb } from "@/lib/db";
import { getSettings } from "@/lib/server/queries";
import { requireMember } from "@/lib/server/session";
import { ago } from "@/lib/status";
export const metadata = { title: "AI tools and webhooks" };
export default async function Page() {
  const m = await requireMember();
  if (m.role === "viewer") redirect("/settings");
  const keys = await (await getDb()).q<any>("select k.id, k.name, k.hint, k.can_write, k.client_id, k.last_used_at, m.name person from api_keys k join members m on m.user_id=k.user_id and m.agency_id=k.agency_id where k.agency_id=$1 and (k.user_id=$2 or $3) order by k.created_at", [m.agencyId, m.userId, m.role === "owner"]);
  const hooks = (await getSettings(m)).channels.filter((c) => c.kind === "webhook");
  return <><section className="section" id="ai"><h2>Connect your AI tools</h2><Keys url={`${appUrl()}/mcp`} keys={keys.map((k) => ({ id: k.id, name: k.name, hint: k.hint, write: k.can_write, app: !!k.client_id, person: k.person, used: k.last_used_at ? ago(k.last_used_at, new Date()) : null }))} /></section>
    <section className="section" id="webhook"><h2>Send alerts to n8n, Make or your own code</h2><Webhooks allowed={m.plan.webhook} local={isLocal()} hooks={hooks.map((h) => ({ id: h.id, label: h.label, address: h.address, tested: h.last_test_ok }))} /></section></>;
}
