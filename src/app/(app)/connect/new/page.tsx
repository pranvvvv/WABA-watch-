import { notFound } from "next/navigation";
import { requireMember } from "@/lib/server/session";
import { asUser, getDb } from "@/lib/db";
import { appUrl, isLocal } from "@/lib/config";
import { loadFake } from "@/lib/dev/fake-meta";
import { SPARE } from "@/lib/dev/seed";
import { ConnectForm, CopyValue } from "@/components/connect";
import { Refresh } from "@/components/live";
import { META } from "@/lib/rules";

export const metadata = { title: "Connect a number" };
export default async function New({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const { client: id = "" } = await searchParams; const m = await requireMember();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await getDb();
  const [c] = await asUser(db, m.userId, (q) => q.q<any>("select * from clients where id=$1", [id]));
  if (!c) notFound();
  const link = `${appUrl()}/agreement/${c.agreement_token}`;
  if (!c.agreement_accepted_at) return <><Refresh every={5000} /><div className="head"><h1>Waiting for {c.contact_name} to accept</h1></div>
    <div className="stack panel panel-in" style={{ maxWidth: 640 }}><p>Meta requires a written agreement before anyone outside {c.name} handles this data. {isLocal() ? "In local mode no email is sent, so open the link yourself." : `We emailed the link to ${c.contact_email}.`} This page moves on by itself once they accept.</p><CopyValue label="Agreement link" value={link} open /></div></>;
  const f = isLocal() ? await loadFake(db, SPARE.waba) : undefined;
  return <><div className="head"><h1>Connect {c.name}</h1><p className="quiet small">Agreement accepted by {c.agreement_accepted_by}</p></div>
    <div className="grid">
      <section className="c6 panel panel-in"><h2 style={{ marginBottom: 12 }}>In {c.name}&rsquo;s Meta account</h2><ol className="guide">
        <li><strong>Create the monitor app.</strong> In <a href={META.apps} target="_blank" rel="noreferrer">Meta for Developers</a>, create an app named &ldquo;{c.name} monitor&rdquo; inside the client&rsquo;s business portfolio and add WhatsApp to it.</li>
        <li><strong>Switch it to Live.</strong> Set the privacy policy URL to <code>{appUrl()}/privacy</code>, then switch the app to Live. Meta holds back some notices from apps still in development.</li>
        <li><strong>Turn on Require App Secret</strong> in App settings, Advanced. A stolen token is then useless on its own.</li>
        <li><strong>Create a separate system user.</strong> In <a href={META.systemUsers} target="_blank" rel="noreferrer">Business settings, System users</a>, add one for monitoring only. Give it view access to the WhatsApp account and the Messaging account.</li>
        <li><strong>Generate its token.</strong> Pick the monitor app and tick only <code>whatsapp_business_management</code>. Leave <code>whatsapp_business_messaging</code> off, or we will refuse the token.</li>
      </ol><p className="quiet small" style={{ marginTop: 16 }}>The client&rsquo;s live app and bot are not touched.</p></section>
      <section className="c6 panel panel-in"><h2 style={{ marginBottom: 12 }}>Paste four values</h2><ConnectForm clientId={id} sample={f && { appId: f.appId, appSecret: f.appSecret, token: f.token, wabaId: SPARE.waba }} /></section>
    </div></>;
}
