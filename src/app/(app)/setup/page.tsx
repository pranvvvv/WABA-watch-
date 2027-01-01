import { Button } from "@/components/button";
import { Refresh } from "@/components/live";
import { Tick } from "@/components/status";
import { getDb } from "@/lib/db";
import { requireMember } from "@/lib/server/session";
import { setupItems, type SetupItem } from "@/lib/setup";
export const metadata = { title: "Set up" };
export default async function Page() {
  const m = await requireMember(), items = await setupItems(await getDb(), m);
  const must = items.filter((i) => !i.optional), more = items.filter((i) => i.optional), done = must.filter((i) => i.done).length, next = must.find((i) => !i.done);
  const Row = ({ i }: { i: SetupItem }) => <li className={`row setup-row${i.done ? " is-done" : ""}`}><Tick state={i.done ? "passed" : "waiting"} /><span><strong>{i.title}</strong><br /><span className="quiet small">{i.detail}</span></span>
    {m.role === "viewer" ? <span /> : <Button size="sm" variant={i === next ? "primary" : "secondary"} label={i.done ? "Open" : i.action} href={i.href} />}</li>;
  return <><Refresh /><div className="head"><h1>{done === must.length ? "You’re all set up" : "Set up WABA Watch"}</h1><p>{done === must.length ? "Every step below stays here if you want to change something." : `${done} of ${must.length} steps done. You can stop at any time and come back.`}</p></div>
    <section className="group"><h2>To get going</h2><ol className="inset">{must.map((i) => <Row key={i.key} i={i} />)}</ol></section>
    <section className="group"><h2>When you want more</h2><ul className="inset">{more.map((i) => <Row key={i.key} i={i} />)}</ul></section></>;
}
