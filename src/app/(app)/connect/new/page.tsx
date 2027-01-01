import { notFound, redirect } from "next/navigation";
import { requireMember } from "@/lib/server/session";
import { getDb } from "@/lib/db";
import { appUrl, isLocal } from "@/lib/config";
import { loadFake } from "@/lib/dev/fake-meta";
import { SPARE } from "@/lib/dev/seed";
import { ResendAgreement } from "@/components/client-actions";
import { ConnectForm } from "@/components/connect";
import { MetaGuide } from "@/components/meta-guide";
import { Refresh } from "@/components/live";
import { metaGuide } from "@/lib/setup";

export const metadata = { title: "Connect a number" };
export default async function New({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const { client: id = "" } = await searchParams; const m = await requireMember();
  if (m.role === "viewer") redirect("/clients");
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const db = await getDb();
  const [c] = await db.q<any>("select * from clients where id=$1 and agency_id=$2", [id, m.agencyId]);
  if (!c) notFound();
  const link = `${appUrl()}/agreement/${c.agreement_token}`;
  if (!c.agreement_accepted_at) return <><Refresh every={5000} /><div className="head"><h1>Waiting for {c.contact_name} to accept</h1></div>
    <div className="stack panel" style={{ maxWidth: 640 }}><p>Meta requires a written agreement before anyone outside {c.name} handles this data. {isLocal() ? "In local mode no email is sent, so open the link yourself." : `We emailed the link to ${c.contact_email}.`} This page moves on by itself once they accept.</p><ResendAgreement id={id} link={link} /></div></>;
  const f = isLocal() ? await loadFake(db, SPARE.waba) : undefined;
  return <><div className="head"><h1>Connect {c.name}</h1><p className="quiet small">Agreement accepted by {c.agreement_accepted_by}</p></div>
    <div className="grid">
      <section className="c6"><h2 className="group-title">1. In {c.name}&rsquo;s Meta account</h2><MetaGuide id={id} steps={metaGuide(c.name, appUrl())} /><p className="foot-note">The client&rsquo;s live app and bot are not touched. Menu names are Meta&rsquo;s, as of December 2026. If one has moved, use the search box in Business settings.</p></section>
      <section className="c6 stay"><h2 className="group-title">2. Paste four values here</h2><div className="panel"><ConnectForm clientId={id} sample={f && { appId: f.appId, appSecret: f.appSecret, token: f.token, wabaId: SPARE.waba }} /></div></section>
    </div></>;
}
