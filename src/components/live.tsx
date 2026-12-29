"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { api, type Problem } from "@/lib/client-api";
import type { ClientRow, IncidentView as View } from "@/lib/server/queries";
import { Icon } from "./icon";
import { ClientList } from "./client-list";
import { IncidentView } from "./incident-view";

/** Refreshes the page's data while someone is looking at it. */
export function Refresh({ every = 20_000 }: { every?: number }) {
  const r = useRouter();
  useEffect(() => {
    const go = () => { if (!document.hidden) r.refresh(); };
    const t = setInterval(go, every);
    document.addEventListener("visibilitychange", go);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", go); };
  }, [r, every]);
  return null;
}
export function LiveClients({ rows }: { rows: ClientRow[] }) {
  const r = useRouter(); const [busy, setBusy] = useState<string | null>(null); const [p, setP] = useState<Problem | null>(null);
  return <>{p && <div style={{ marginBottom: 16 }}><Banner status="error" title={p.message} description={p.fix} /></div>}
    <ClientList rows={rows} busy={busy} onAck={async (id) => { setBusy(id); const x = await api(`/api/incidents/${id}/acknowledge`, "POST"); setP(x.problem ?? null); r.refresh(); setBusy(null); }} /></>;
}
export function LiveIncident({ i, tz, now }: { i: View; tz: string; now: string }) {
  const r = useRouter();
  const go = (path: string, body?: unknown) => async () => { const x = await api(`/api/incidents/${i.id}/${path}`, "POST", body ?? {}); r.refresh(); return x.problem; };
  return <IncidentView i={i} tz={tz} now={now} back={<a className="back" href="/clients"><Icon name="chevron" size={16} />Clients</a>} actions={{ ack: go("acknowledge"), notReal: go("not-real"), knownFirst: (yes) => go("known-first", { yes })() }} />;
}
