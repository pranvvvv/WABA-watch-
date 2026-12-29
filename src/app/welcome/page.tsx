import { redirect } from "next/navigation";
import { Plain } from "@/components/plain";
import { Welcome } from "@/components/simple-forms";
import { currentMember, currentUser, invited } from "@/lib/server/session";
export const metadata = { title: "Welcome" };
export const dynamic = "force-dynamic";
export default async function Page() {
  const u = await currentUser();
  if (!u) redirect("/sign-in");
  if (await currentMember()) redirect("/clients");
  return invited(u.email) ? <Plain title="Set up your agency"><Welcome /></Plain>
    : <Plain title="You're not on the pilot list yet"><p>WABA Watch is in a private pilot, and {u.email} isn&rsquo;t on the list. You can still <a href="/demo">look around the demo</a>.</p></Plain>;
}
