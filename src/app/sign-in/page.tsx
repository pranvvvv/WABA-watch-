import { redirect } from "next/navigation";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Plain } from "@/components/plain";
import { SignIn } from "@/components/simple-forms";
import { isLocal, mode } from "@/lib/config";
import { currentMember } from "@/lib/server/session";
export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (mode() === "unconfigured") return <Plain title="Sign in"><Banner status="info" title="Sign-in isn't open yet" description="WABA Watch is being prepared for its pilot. The demo is open to everyone." endContent={<Button size="sm" label="Open the demo" href="/demo" />} /></Plain>;
  if (await currentMember()) redirect("/clients");
  return <Plain title="Sign in"><SignIn local={isLocal()} linkError={!!(await searchParams).error} /></Plain>;
}
