import { notFound } from "next/navigation";
import { Plain } from "@/components/plain";
import { Accept } from "@/components/simple-forms";
import { agreement } from "@/lib/agreement";
import { mode } from "@/lib/config";
import { getDb } from "@/lib/db";
export const metadata = { title: "Monitoring agreement", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  if (mode() === "unconfigured") notFound();
  const [c] = await (await getDb()).q<any>("select c.name, c.agreement_accepted_at, c.agreement_accepted_by, a.name agency from clients c join agencies a on a.id=c.agency_id where c.agreement_token=$1", [(await params).token]);
  if (!c) notFound();
  return <Plain title={`Monitoring agreement for ${c.name}`}>
    {c.agreement_accepted_at && <p style={{ marginBottom: 24 }}><strong>Accepted by {c.agreement_accepted_by} on {new Intl.DateTimeFormat("en-GB", { dateStyle: "long" }).format(c.agreement_accepted_at)}.</strong> You can close this page. {c.agency} will take it from here.</p>}
    <p className="quiet" style={{ marginBottom: 20 }}>Draft wording, not yet checked by a lawyer.</p>
    <dl className="stack">{agreement(c.agency, c.name).map(([t, b]) => <div key={t}><dt><strong>{t}</strong></dt><dd style={{ margin: "2px 0 0" }}>{b}</dd></div>)}</dl>
    {!c.agreement_accepted_at && <div style={{ marginTop: 32 }}><Accept token={(await params).token} /></div>}</Plain>;
}
