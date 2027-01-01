import type { ReportData } from "@/lib/engine/reports";
import { monthName } from "@/lib/engine/reports";
import { limitLabel } from "@/lib/rules";
import { Mark } from "./status";

export const REPORT_STATE: Record<string, string> = { draft: "Draft", approved: "Approved, not sent", sent: "Sent", not_enough_data: "Not enough data" };
const QUALITY: Record<string, string> = { GREEN: "High", YELLOW: "Medium", RED: "Low" };
const n = (x: number) => x.toLocaleString("en-GB");
const share = (d: { sent: number; delivered: number }) => (d.sent ? `${((d.delivered / d.sent) * 100).toFixed(1)}%` : "No data");

export interface ReportView { client: string; agency: string; month: string; data: ReportData; note: string; accent: string | null; logo: string | null; tz: string }
/** One page, on paper as on screen. */
export function ReportSheet({ r }: { r: ReportView }) {
  const d = r.data, when = (s: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: r.tz }).format(new Date(s));
  const diff = d.before && d.before.sent ? Math.round(((d.sent - d.before.sent) / d.before.sent) * 100) : null;
  return <article className="report" style={r.accent ? ({ "--report": r.accent } as React.CSSProperties) : undefined}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <header>{r.logo ? <img src={r.logo} alt={r.agency} /> : <p><b>{r.agency}</b></p>}<p className="quiet">{monthName(r.month)}</p></header>
    <h1>{r.client}</h1><p className="report-sub">WhatsApp report</p>
    {r.note && <p className="report-note">{r.note}</p>}
    <dl className="report-figures"><div><dt>Messages sent</dt><dd className="num">{n(d.sent)}</dd>{diff !== null && <dd className="quiet small">{diff === 0 ? "Same as the month before" : `${Math.abs(diff)}% ${diff > 0 ? "more" : "fewer"} than the month before`}</dd>}</div>
      <div><dt>Delivered</dt><dd className="num">{share(d)}</dd>{d.before && d.before.sent > 0 && <dd className="quiet small">{share(d.before)} the month before</dd>}</div>
      <div><dt>Problems</dt><dd className="num">{d.problems.length}</dd>{d.problems.length > 0 && <dd className="quiet small">{d.problems.filter((p) => p.resolved).length} solved within the month</dd>}</div></dl>
    <h2>{d.numbers.length === 1 ? "The number" : "The numbers"}</h2>
    <div className="scroll"><table><thead><tr><th>Number</th><th>Quality</th><th>Daily limit</th><th>Sent</th><th>Delivered</th></tr></thead><tbody>{d.numbers.map((x) => <tr key={x.number} className="num"><td>{x.number}</td><td>{QUALITY[x.quality ?? ""] ?? "Not rated yet"}</td><td>{limitLabel(x.limit)}</td><td>{n(x.sent)}</td><td>{share(x)}</td></tr>)}</tbody></table></div>
    <h2>What happened</h2>
    {d.problems.length ? <ul className="report-list">{d.problems.map((p, i) => <li key={i}><Mark status={p.severity} size={18} /><span>{p.summary}<br /><span className="quiet small">{when(p.opened)}{p.resolved ? `, solved ${when(p.resolved) === when(p.opened) ? "the same day" : `on ${when(p.resolved)}`}` : ", still open at the end of the month"}</span></span></li>)}</ul> : <p>No problems this month.</p>}
    <footer>Watched on {d.daysWatched} of {d.days} days. Quality and limit are as they were when the report was made. Message counts come from Meta.</footer></article>;
}
