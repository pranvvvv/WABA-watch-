import { notFound } from "next/navigation";
import { Icon } from "@/components/icon";
import { ReportActions } from "@/components/report-actions";
import { ReportSheet, REPORT_STATE } from "@/components/report-sheet";
import { appUrl } from "@/lib/config";
import { getDb } from "@/lib/db";
import { requireMember } from "@/lib/server/session";
export const metadata = { title: "Report" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, m = await requireMember();
  const [r] = /^[0-9a-f-]{36}$/i.test(id) ? await (await getDb()).q<any>("select r.id, r.state, r.data, r.note, r.token, r.approved_by, to_char(r.month,'YYYY-MM-DD') as month, c.name client, c.contact_name, c.contact_email, a.name agency, a.accent, a.logo, a.timezone from reports r join clients c on c.id=r.client_id join agencies a on a.id=r.agency_id where r.id=$1 and r.agency_id=$2", [id, m.agencyId]) : [];
  if (!r) notFound();
  return <><a className="back" href="/reports"><Icon name="chevron" size={16} />Reports</a>
    <ReportActions id={id} state={r.state} label={REPORT_STATE[r.state]} note={r.note} contact={r.contact_name} email={r.contact_email} approvedBy={r.approved_by} link={`${appUrl()}/report/${r.token}`} canEdit={m.role !== "viewer"} />
    <ReportSheet r={{ ...r, tz: r.timezone, logo: m.plan.branding ? r.logo : null, accent: m.plan.branding ? r.accent : null }} /></>;
}
