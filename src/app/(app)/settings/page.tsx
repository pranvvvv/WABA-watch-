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
    <section><h2 style={{ fontSize: 18, marginBottom: 4 }}>Who gets alerts</h2><p className="quiet" style={{ marginBottom: 16, maxWidth: "62ch" }}>The primary contact hears first. If nobody acknowledges a critical alert within 15 minutes, the backup is alerted too.</p><Channels channels={channels} local={isLocal()} /></section>
    <section className="section"><h2>Agency</h2><AgencyForm name={s.agency.name} timezone={s.agency.timezone} zones={Intl.supportedValuesOf("timeZone")} /></section></>;
}
