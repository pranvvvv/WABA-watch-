import { notFound, redirect } from "next/navigation";
import { requireMember } from "@/lib/server/session";
import { getConnectionView } from "@/lib/server/queries";
import { appUrl, isLocal } from "@/lib/config";
import { WEBHOOK_FIELDS } from "@/lib/meta/client";
import { verifyToken } from "@/lib/engine/webhooks";
import { ConnectionPanel } from "@/components/connect";
import { Icon } from "@/components/icon";
import { Refresh } from "@/components/live";
import { ConfirmDelete } from "@/components/client-actions";

export const metadata = { title: "Connection" };
export default async function Connection({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const m = await requireMember();
  if (m.role === "viewer") redirect("/clients");
  const c = /^[0-9a-f-]{36}$/i.test(id) ? await getConnectionView(m, id) : null;
  if (!c) notFound();
  return <><Refresh every={5000} /><a className="back" href={`/clients/${c.client_id}`}><Icon name="chevron" size={16} />{c.client}</a>
    <ConnectionPanel id={id} client={c.client} clientId={c.client_id} local={isLocal()} callback={`${appUrl()}/webhooks/meta/${id}`} verify={verifyToken(id)} fields={WEBHOOK_FIELDS}
      checks={{ token: c.token_ok, health: !!c.last_check_ok_at && c.state === "ok", webhook: !!c.last_webhook_at, alert: !!c.test_alert_at }} />
    <section className="section grid"><h2 className="c3">Disconnect</h2><div className="inset"><div className="row"><p>Stops monitoring this account and erases its token, secret and history.</p>
      <ConfirmDelete label="Disconnect and delete" title="Disconnect this account?" path={`/api/connections/${id}`} to={`/clients/${c.client_id}`} body="The stored token and secret are erased at once, together with the account's numbers and history. This can't be undone. The client's own messaging is not affected." /></div></div></section></>;
}
