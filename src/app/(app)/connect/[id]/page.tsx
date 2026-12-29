import { notFound } from "next/navigation";
import { requireMember } from "@/lib/server/session";
import { getConnectionView } from "@/lib/server/queries";
import { appUrl, isLocal } from "@/lib/config";
import { verifyToken } from "@/lib/engine/webhooks";
import { ConnectionPanel } from "@/components/connect";
import { Refresh } from "@/components/live";
import { ConfirmDelete } from "@/components/client-actions";

export const metadata = { title: "Connection" };
export default async function Connection({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const m = await requireMember();
  const c = /^[0-9a-f-]{36}$/i.test(id) ? await getConnectionView(m, id) : null;
  if (!c) notFound();
  return <><Refresh every={5000} /><a className="small" href={`/clients/${c.client_id}`}>{c.client}</a>
    <ConnectionPanel id={id} client={c.client} clientId={c.client_id} local={isLocal()} callback={`${appUrl()}/webhooks/meta/${id}`} verify={verifyToken(id)}
      checks={{ token: c.token_ok, health: !!c.last_check_ok_at && c.state === "ok", webhook: !!c.last_webhook_at, alert: !!c.test_alert_at }} />
    <section className="section grid"><h2 className="c3">Disconnect</h2><div className="c8 from5"><p className="quiet" style={{ marginBottom: 12, maxWidth: "60ch" }}>Stops monitoring this account and erases its token, secret and history.</p>
      <ConfirmDelete label="Disconnect and delete" title="Disconnect this account?" path={`/api/connections/${id}`} to={`/clients/${c.client_id}`} body="The stored token and secret are erased at once, together with the account's numbers and history. This can't be undone. The client's own messaging is not affected." /></div></section></>;
}
