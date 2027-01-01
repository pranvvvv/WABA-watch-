import { redirect } from "next/navigation";
import { Button } from "@/components/button";
import { Plain } from "@/components/plain";
import { currentMember } from "@/lib/server/session";
import { signOutAction } from "../actions";
export const metadata = { title: "No seat" };
export const dynamic = "force-dynamic";
export default async function Page() {
  const m = await currentMember();
  if (!m) redirect("/sign-in");
  if (!m.locked) redirect("/clients");
  return <Plain title="There is no seat for you right now"><div className="stack"><p>{m.agency} is on the {m.plan.name} plan, which has {m.plan.seats} seat{m.plan.seats === 1 ? "" : "s"}. Your account and settings are kept. You can come back in as soon as the owner chooses a bigger plan.</p>
    <form action={signOutAction}><Button type="submit" label="Sign out" /></form></div></Plain>;
}
