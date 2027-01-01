import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { REPORT_STATE } from "@/components/report-sheet";
import { monthName } from "@/lib/engine/reports";
import { listReports } from "@/lib/server/queries";
import { requireMember } from "@/lib/server/session";
export const metadata = { title: "Reports" };
export default async function Page() {
  const m = await requireMember(), all = await listReports(m), months = [...new Set(all.map((r) => r.month))];
  if (!all.length) return <EmptyState headingLevel={1} title="No reports yet" description={m.plan.reports ? "On the first day of each month, we draft a one-page report for every client. You read it, approve it and send it." : "Monthly client reports come with the Solo and Agency plans."} actions={!m.plan.reports && m.role === "owner" ? <Button label="See plans" variant="primary" href="/settings/billing" /> : undefined} />;
  return <><div className="head"><h1>Reports</h1><p>Nothing goes to a client until you approve it.</p></div>
    {months.map((mo) => <section key={mo} className="group"><h2>{monthName(mo)}</h2><ul className="inset">{all.filter((r) => r.month === mo).map((r) => <li key={r.id} className="row client-row">
      <span><a className="cover" href={`/reports/${r.id}`}>{r.client}</a><br /><span className="quiet small">{r.state === "not_enough_data" ? `Watched for ${r.data.daysWatched} of ${r.data.days} days` : `${r.data.sent.toLocaleString("en-GB")} messages, ${r.data.problems.length === 0 ? "no problems" : r.data.problems.length === 1 ? "1 problem" : `${r.data.problems.length} problems`}`}</span></span>
      <span className="row-btns quiet small">{REPORT_STATE[r.state]}<Icon name="chevron" size={16} /></span></li>)}</ul></section>)}</>;
}
