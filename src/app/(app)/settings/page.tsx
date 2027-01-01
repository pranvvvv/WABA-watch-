import { requireMember } from "@/lib/server/session";
import { getSettings } from "@/lib/server/queries";
import { isLocal, telegramReady } from "@/lib/config";
import { AgencyForm, Branding, Channels, CloseAccount } from "@/components/settings";
import { Refresh } from "@/components/live";
export const metadata = { title: "Settings" };
export default async function Settings() {
  const m = await requireMember(), s = await getSettings(m), owner = m.role === "owner";
  const channels = s.channels.filter((c) => c.kind !== "webhook").map((c) => ({ id: c.id, kind: c.kind, role: c.role, label: c.label, address: c.kind === "email" ? c.address : null, tested: c.last_test_ok as boolean | null }));
  return <><Refresh every={10_000} />
    <section className="section" id="alerts"><h2>Who gets alerts</h2><Channels channels={channels} local={isLocal()} canEdit={m.role !== "viewer"} backup={m.plan.backup} telegram={telegramReady()} />
      <p className="foot-note">The primary contact hears first. {m.plan.backup ? "If nobody acknowledges a critical alert within 15 minutes, the backup is alerted too." : "On the Free plan, repeats go to the primary contact only."}</p></section>
    <section className="section" id="agency"><h2>Agency</h2>{owner ? <AgencyForm name={s.agency.name} timezone={s.agency.timezone} quietFrom={s.agency.quiet_from} quietTo={s.agency.quiet_to} zones={Intl.supportedValuesOf("timeZone")} /> : <p className="panel quiet">Only the owner can change the agency&rsquo;s name, time zone and quiet hours.</p>}</section>
    {owner && <section className="section" id="look"><h2>Your look on reports</h2><Branding accent={s.agency.accent} logo={s.agency.logo} allowed={m.plan.branding} /></section>}
    {owner && <section className="section"><h2>Close the account</h2><CloseAccount name={s.agency.name} /></section>}</>;
}
