import { notFound } from "next/navigation";
import { Button } from "@/components/button";
import { Mark } from "@/components/status";
import { getDb } from "@/lib/db";
import { checkServices, isFounder } from "@/lib/server/services";
import { requireMember } from "@/lib/server/session";
export const metadata = { title: "Services" };
export const dynamic = "force-dynamic";
const LOOK = { working: ["healthy", "Working"], missing: ["unknown", "Not set up"], failing: ["critical", "Not working"] } as const;
/** Only for the person who runs WABA Watch. Customers get a plain 404. */
export default async function Page() {
  if (!isFounder(await requireMember())) notFound();
  const all = await checkServices(await getDb()), ok = all.filter((s) => s.state === "working").length;
  return <><div className="head"><h1>Services</h1></div><p className="lede gap">{ok} of {all.length} are working. Each one was asked just now. Only you can see this page.</p>
    <div className="stack">{all.map((s) => <section key={s.name} className="panel stack"><div className="row-btns"><Mark status={LOOK[s.state][0]} /><h2>{s.name}</h2><span className="quiet small">{LOOK[s.state][1]}</span></div><p>{s.detail}</p>
      {s.steps && <ol className="guide">{s.steps.map((x) => <li key={x}>{x}</li>)}</ol>}{s.links && s.state !== "working" && <div className="row-btns">{s.links.map((l) => <Button key={l.href} size="sm" label={l.label} href={l.href} {...(l.href.startsWith("https:") ? { target: "_blank", rel: "noreferrer" } : {})} />)}</div>}</section>)}</div>
    <p className="foot-note">Settings changed in Cloudflare work as soon as you press Deploy there. Never paste a key into a chat.</p></>;
}
