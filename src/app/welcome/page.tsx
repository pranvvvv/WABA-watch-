import { redirect } from "next/navigation";
import { Button } from "@/components/button";
import { Plain } from "@/components/plain";
import { Join, Welcome } from "@/components/simple-forms";
import { getDb } from "@/lib/db";
import { currentMember, currentUser, invited } from "@/lib/server/session";
import { signOutAction } from "../actions";
export const metadata = { title: "Welcome" };
export const dynamic = "force-dynamic";
export default async function Page() {
  const u = await currentUser();
  if (!u) redirect("/sign-in");
  if (await currentMember()) redirect("/clients");
  const invites = await (await getDb()).q<any>("select i.id, i.role, i.invited_by, a.name agency from invites i join agencies a on a.id=i.agency_id where i.email=$1 and i.expires_at > now() order by i.created_at desc limit 5", [u.email.toLowerCase()]);
  const other = <form action={signOutAction}><Button type="submit" variant="ghost" size="sm" label="Sign in with another address" /></form>;
  if (invites.length) return <Plain title={`Join ${invites[0].agency}`}><Join invites={invites} />{other}</Plain>;
  return invited(u.email) ? <Plain title="Set up your agency"><div className="stack"><p className="quiet">Your 14-day free trial of the Agency plan starts now. No card needed.</p><Welcome /></div></Plain>
    : <Plain title="You’re not on the pilot list yet"><div className="stack"><p>WABA Watch is in a private pilot, and {u.email} isn&rsquo;t on the list. If a colleague invited you, sign in with the address they used. You can also <a href="/demo">look around the demo</a>.</p>{other}</div></Plain>;
}
