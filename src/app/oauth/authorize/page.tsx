import { redirect } from "next/navigation";
import { Button } from "@/components/button";
import { Consent } from "@/components/consent";
import { Plain } from "@/components/plain";
import { mode } from "@/lib/config";
import { getDb } from "@/lib/db";
import { safeNext } from "@/lib/next-path";
import { readAsk, redirectHost } from "@/lib/server/oauth";
import { currentMember, currentUser } from "@/lib/server/session";
export const metadata = { title: "Connect an app", robots: { index: false } };
export const dynamic = "force-dynamic";

const KEYS = ["client_id", "redirect_uri", "response_type", "code_challenge", "code_challenge_method", "resource", "state", "scope"];
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (mode() === "unconfigured") redirect("/sign-in");
  const q = await searchParams, ask = Object.fromEntries(KEYS.flatMap((k) => (typeof q[k] === "string" ? [[k, q[k] as string]] : [])));
  const m = await currentMember();
  if (!m) {
    if (await currentUser()) return <Plain title="Finish your account first"><div className="stack"><p>Your WABA Watch account isn&rsquo;t set up yet. Do that first, then connect the app again.</p><div><Button variant="primary" label="Set up my account" href="/welcome" /></div></div></Plain>;
    redirect(`/sign-in?next=${encodeURIComponent(safeNext(`/oauth/authorize?${new URLSearchParams(ask)}`))}`);
  }
  if (m.locked) redirect("/locked");
  if (m.role === "viewer") return <Plain title="Your account can only view"><p>Ask the owner of {m.agency} to connect the app, or to change your role.</p></Plain>;
  const a = await readAsk(await getDb(), ask);
  if ("problem" in a) return <Plain title="We can’t connect this app"><div className="stack"><p>{a.problem}</p><div><Button label="See how to connect" href="/settings/tools" /></div></div></Plain>;
  const https = a.client.id.startsWith("https://");
  return <Plain title={`Connect ${a.client.name}?`}><Consent ask={ask} app={a.client.name} by={https ? new URL(a.client.id).hostname : null} goes={redirectHost(a.redirect)} local={!a.redirect.startsWith("https:")} who={m.email} agency={m.agency} /></Plain>;
}
