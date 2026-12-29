import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { headline } from "@/lib/headline";
import { LiveClients, Refresh } from "@/components/live";
import { listClients } from "@/lib/server/queries";
import { requireMember } from "@/lib/server/session";
import { ago } from "@/lib/status";

export const metadata = { title: "Clients" };
export default async function Clients() {
  const { rows, checkedAt } = await listClients(await requireMember());
  if (!rows.length) return <EmptyState headingLevel={1} title="No clients yet" description="Add your first client to start watching their WhatsApp number. It takes about 15 minutes." actions={<Button label="Connect a number" variant="primary" href="/connect" />} />;
  return <><Refresh />
    <div className="head"><h1>{headline(rows)}</h1>{checkedAt && <p className="quiet small">Checked {ago(checkedAt, new Date())}</p>}</div>
    <LiveClients rows={rows} /></>;
}
