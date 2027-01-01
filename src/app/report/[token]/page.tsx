import { notFound } from "next/navigation";
import { PrintButton } from "@/components/report-actions";
import { ReportSheet } from "@/components/report-sheet";
import { mode } from "@/lib/config";
import { getDb } from "@/lib/db";
import { subscription } from "@/lib/engine/billing";
import { entitlement } from "@/lib/plans";
export const metadata = { title: "WhatsApp report", robots: { index: false } };
export const dynamic = "force-dynamic";
/** What the client sees. It exists only once a person has approved it. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  if (mode() === "unconfigured") notFound();
  const db = await getDb();
  const [r] = await db.q<any>("select r.data, r.note, r.agency_id, to_char(r.month,'YYYY-MM-DD') as month, c.name client, a.name agency, a.accent, a.logo, a.timezone from reports r join clients c on c.id=r.client_id join agencies a on a.id=r.agency_id where r.token=$1 and r.state in ('approved','sent')", [(await params).token]);
  if (!r) notFound();
  const { branding } = entitlement(await subscription(db, r.agency_id), new Date());
  return <main id="main" className="report-page"><ReportSheet r={{ ...r, tz: r.timezone, logo: branding ? r.logo : null, accent: branding ? r.accent : null }} /><div className="report-foot"><PrintButton /></div></main>;
}
