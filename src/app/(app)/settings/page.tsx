import { requireMember } from "@/lib/server/session";
import { getSettings } from "@/lib/server/queries";
import { isLocal } from "@/lib/config";
import { AgencyForm, Channels } from "@/components/settings";
import { Refresh } from "@/components/live";
export const metadata = { title: "Settings" };
export default async function Settings() {
  const m = await requireMember(); const s = await getSettings(m);
  const channels = s.channels.map((c) => ({ id: c.id, kind: c.kind, role: c.role, label: c.label, address: c.kind === "email" ? c.address : null, tested: c.last_test_ok as boolean | null }));
  return <><Refresh every={10_000} /><div className="head"><h1>Settings</h1></div>
    <section className="section section-first grid"><div className="c4"><h2>Who gets alerts</h2><p className="quiet small lede">The primary contact hears first. If nobody acknowledges a critical alert within 15 minutes, the backup is alerted too.</p></div><div className="c8"><Channels channels={channels} local={isLocal()} /></div></section>
    <section className="section grid"><h2 className="c4">Agency</h2><div className="c8"><AgencyForm name={s.agency.name} timezone={s.agency.timezone} zones={Intl.supportedValuesOf("timeZone")} /></div></section></>;
}
