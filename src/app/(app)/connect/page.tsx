import { redirect } from "next/navigation";
import { requireMember } from "@/lib/server/session";
import { asUser, getDb } from "@/lib/db";
import { AddClient } from "@/components/connect";
import { Button } from "@/components/button";
export const metadata = { title: "Connect a number" };
export default async function Connect() {
  const m = await requireMember();
  if (m.role === "viewer") redirect("/clients");
  const open = await asUser(await getDb(), m.userId, (q) => q.q<any>("select id, name, agreement_accepted_at from clients c where not exists (select 1 from connections x where x.client_id=c.id) order by created_at desc"));
  return <><div className="head"><h1>Connect a number</h1><p>First your client accepts a short agreement. Then you follow nine small steps in Meta, each one explained. It takes about 15 minutes.</p></div>
    <div className="grid"><section className="c6"><h2 className="group-title">Start with a new client</h2><div className="panel"><AddClient /></div></section>
      {!!open.length && <section className="c6"><h2 className="group-title">Or continue with</h2><ul className="inset">{open.map((c) => <li key={c.id} className="row">
        <span>{c.name}<br /><span className="quiet small">{c.agreement_accepted_at ? "Agreement accepted" : "Waiting for the agreement"}</span></span><Button label="Continue" href={`/connect/new?client=${c.id}`} /></li>)}</ul></section>}</div></>;
}
