import { asUser, getDb, type Q } from "../db";
import type { IncidentRow } from "../engine/types";
import { deriveStatus, STATUS_ORDER, type Status } from "../status";
import type { Member } from "./session";

const LIVE = "('open','escalated','acknowledged')";
const as = async <T,>(m: Member, fn: (q: Q) => Promise<T>) => asUser(await getDb(), m.userId, fn);

/** Plain data only, so pages can hand it to the browser and the demo can fake it. */
export interface ClientRow {
  id: string; name: string; status: Status; numbers: string; line: string; sub: string;
  incident: { id: string; canAck: boolean; rule: number } | null; needsSetup: boolean; connectionId: string | null;
}

export async function listClients(m: Member): Promise<{ rows: ClientRow[]; checkedAt: string | null }> {
  const now = new Date();
  return as(m, async (q) => {
    const clients = await q.q<any>("select id, name, created_at, agreement_accepted_at, muted_until from clients order by name");
    const conns = await q.q<any>("select id, client_id, state, paused_at, last_check_ok_at, last_webhook_at, test_alert_at, created_at from connection_health");
    const nums = await q.q<any>("select connection_id, display_number, last_check_ok_at, paused_at from numbers order by display_number");
    const incs = await q.q<IncidentRow>(`select * from incidents where state in ${LIVE} order by case severity when 'critical' then 0 when 'warning' then 1 else 2 end, case when rule=16 then 0 else 1 end, opened_at desc`);
    const last = new Map((await q.q<any>("select client_id, max(resolved_at) at from incidents where state='resolved' and severity<>'info' group by client_id")).map((r) => [r.client_id, r.at]));
    const rows = clients.map((c): ClientRow & { at: number } => {
      const cs = conns.filter((x) => x.client_id === c.id);
      const ns = nums.filter((n) => cs.some((x) => x.id === n.connection_id));
      const is = incs.filter((i) => i.client_id === c.id);
      const on = ns.filter((n) => !n.paused_at), off = ns.length - on.length;
      const oldest = on.map((n) => n.last_check_ok_at).sort((a, b) => +(a ?? 0) - +(b ?? 0))[0] ?? null;
      const blind = cs.some((x) => x.state === "blind");
      const status = deriveStatus({ worst: is[0]?.severity ?? null, blind, paused: ns.length > 0 && !on.length, lastOk: oldest, now });
      const i = is.find((x) => x.severity !== "info") ?? null;
      const needsSetup = !cs.length || cs.some((x) => !x.last_webhook_at || !x.test_alert_at);
      const t = (d: Date) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: m.tz }).format(d);
      const mins = (d: Date) => Math.max(0, Math.round((+now - +d) / 60_000));
      const span = (d: Date) => { const x = mins(d); return x < 60 ? `${x} minute${x === 1 ? "" : "s"}` : x < 2880 ? `${Math.round(x / 60)} hour${Math.round(x / 60) === 1 ? "" : "s"}` : `${Math.floor(x / 1440)} days`; };
      let line = "", sub = "";
      if (i) {
        line = i.summary + (is.filter((x) => x.severity !== "info").length > 1 ? ` And ${is.filter((x) => x.severity !== "info").length - 1} more.` : "");
        sub = status === "unknown" && oldest ? `Last good check ${t(oldest)}. We can't confirm anything since.` : i.state === "acknowledged" ? `Seen by ${i.acknowledged_by}, ${t(i.acknowledged_at!)}` : `Opened ${span(i.opened_at!)} ago`;
      } else if (status === "paused") { line = "Not watched. Your plan doesn't cover this number."; }
      else if (status === "unknown") { line = "No good answer from Meta lately."; sub = oldest ? `Last good check ${t(oldest)}` : ""; }
      else if (!cs.length) { line = c.agreement_accepted_at ? "No number connected yet." : "Waiting for the client to accept the agreement."; }
      else if (needsSetup) line = "Watching, but setup isn't finished.";
      else line = `No problems in ${span(last.get(c.id) ?? cs[0].created_at)}`;
      if (off && on.length) sub = [sub, `${off} of ${ns.length} numbers paused by your plan`].filter(Boolean).join(". ");
      if (c.muted_until && c.muted_until > now) sub = [sub, `Alerts paused until ${t(c.muted_until)}`].filter(Boolean).join(". ");
      return {
        id: c.id, name: c.name, status, numbers: ns.length === 0 ? "No number yet" : ns.length === 1 ? ns[0].display_number : `${ns.length} numbers`, line, sub,
        incident: i && { id: i.id, canAck: i.state !== "acknowledged", rule: i.rule }, needsSetup, connectionId: cs[0]?.id ?? null, at: +(i?.opened_at ?? 0),
      };
    });
    rows.sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || Number(b.incident?.canAck ?? 0) - Number(a.incident?.canAck ?? 0) || b.at - a.at || a.name.localeCompare(b.name));
    const checked = nums.map((n) => n.last_check_ok_at).filter(Boolean).sort((a, b) => +b - +a)[0];
    return { rows: rows.map(({ at: _at, ...r }) => r), checkedAt: checked ? checked.toISOString() : null };
  });
}

export interface IncidentView {
  id: string; client: { id: string; name: string; contact: string }; number: string; rule: number; severity: "critical" | "warning" | "info"; state: string;
  summary: string; effect: string; next: string; metaUrl: string; metaError: { code: number; message: string } | null;
  deadline: string | null; openedAt: string | null; acknowledgedBy: string | null; resolvedAt: string | null; knownFirst: boolean | null; notReal: boolean; connectionId: string;
  timeline: { at: string; text: string; kind: string }[];
}

export async function getIncident(m: Member, id: string): Promise<IncidentView | null> {
  return as(m, async (q) => {
    const [i] = await q.q<IncidentRow & { client: string; contact: string; number: string }>(
      `select i.*, c.name client, c.contact_name contact, coalesce(n.display_number, (select string_agg(display_number, ', ' order by display_number) from numbers where connection_id=i.connection_id)) number
       from incidents i join clients c on c.id=i.client_id left join numbers n on n.id=i.number_id where i.id=$1 and i.state not in ('suspected','dropped')`, [id]);
    if (!i) return null;
    const ev = await q.q<any>("select id, type, message, at from incident_events where incident_id=$1 order by at, id", [id]);
    const sent = await q.q<any>("select n.step, n.accepted_at, n.simulated, c.kind, c.label from notifications n join channels c on c.id=n.channel_id where n.incident_id=$1 and n.state='accepted' order by n.accepted_at", [id]);
    const timeline = [
      ...ev.map((e) => ({ at: e.at, text: e.message as string, kind: e.type as string })),
      ...sent.map((s) => ({ at: s.accepted_at, text: `${s.step.startsWith("resolved") ? "Recovery notice" : "Alert"} ${s.simulated ? "recorded (not sent, local mode) for" : "sent to"} ${s.label} by ${{ telegram: "Telegram", email: "email", webhook: "webhook" }[s.kind as string]}.`, kind: "sent" })),
    ].sort((a, b) => +a.at - +b.at).map((e) => ({ ...e, at: e.at.toISOString() }));
    return {
      id: i.id, client: { id: i.client_id, name: i.client, contact: i.contact }, number: i.number ?? "", rule: i.rule, severity: i.severity, state: i.state,
      summary: i.summary, effect: i.effect, next: i.next_step, metaUrl: i.meta_url, metaError: i.data.meta?.code ? { code: i.data.meta.code, message: i.data.meta.message } : null,
      deadline: i.deadline_at?.toISOString() ?? null, openedAt: i.opened_at?.toISOString() ?? null, acknowledgedBy: i.acknowledged_by, resolvedAt: i.resolved_at?.toISOString() ?? null,
      knownFirst: i.known_first, notReal: i.not_real, connectionId: i.connection_id, timeline,
    };
  });
}

export async function listIncidents(m: Member, clientId?: string) {
  return as(m, (q) => q.q<any>(
    `select i.id, i.summary, i.severity, i.state, i.opened_at, i.resolved_at, i.acknowledged_by, i.rule, c.name client from incidents i join clients c on c.id=i.client_id
     where i.state not in ('suspected','dropped') and i.merged_into is null ${clientId ? "and i.client_id=$1" : ""}
     order by (i.state='resolved'), case i.severity when 'critical' then 0 when 'warning' then 1 else 2 end, coalesce(i.resolved_at, i.opened_at) desc limit 200`, clientId ? [clientId] : []));
}

export async function getClient(m: Member, id: string) {
  const now = new Date();
  return as(m, async (q) => {
    const [client] = await q.q<any>("select id, name, contact_name, contact_email, agreement_accepted_at, muted_until, muted_by, delivery_drop, watch_silence from clients where id=$1", [id]);
    if (!client) return null;
    const connections = await q.q<any>(m.role === "viewer" ? "select id, state from connection_health where client_id=$1 order by created_at" : "select id, waba_id, meta_app_id, state, blind_reason, token_ok, token_expires_at, subscribed, last_webhook_at, last_check_ok_at, test_alert_at from connections where client_id=$1 order by created_at", [id]);
    const numbers = await q.q<any>("select n.* from numbers n join connection_health c on c.id=n.connection_id where c.client_id=$1 order by n.display_number", [id]);
    const live = await q.q<any>(`select number_id, connection_id, severity, rule from incidents where client_id=$1 and state in ${LIVE} and template_id is null`, [id]);
    const rank = { critical: 0, warning: 1, info: 2 } as Record<string, number>;
    const traffic = await q.q<any>(`select t.number_id, (t.bucket at time zone $2)::date::text as day, sum(t.sent)::int sent, sum(t.delivered)::int delivered from traffic t join numbers n on n.id=t.number_id join connection_health c on c.id=n.connection_id
      where c.client_id=$1 and t.bucket > now() - interval '14 days' group by 1,2 order by 2`, [id, m.tz]);
    const templates = await q.q<any>("select t.id, t.name, t.language, t.category, t.status, t.important from templates t join connection_health c on c.id=t.connection_id where c.client_id=$1 order by (t.status='APPROVED'), t.name", [id]);
    return { client, connections, templates, numbers: numbers.map((n) => {
      const mine = live.filter((i) => i.number_id === n.id || (!i.number_id && i.connection_id === n.connection_id)).sort((a, b) => rank[a.severity] - rank[b.severity]);
      return { ...n, status: deriveStatus({ worst: mine[0]?.severity ?? null, blind: connections.find((c) => c.id === n.connection_id)?.state === "blind", paused: !!n.paused_at, lastOk: n.last_check_ok_at, now }), traffic: traffic.filter((t) => t.number_id === n.id) };
    }) };
  });
}

export async function getConnectionView(m: Member, id: string) {
  return as(m, async (q) => (await q.q<any>(`select c.id, c.client_id, c.waba_id, c.meta_app_id, c.state, c.token_ok, c.subscribed, c.callback_set, c.last_webhook_at, c.last_check_ok_at, c.test_alert_at, cl.name client from connections c join clients cl on cl.id=c.client_id where c.id=$1`, [id]))[0] ?? null);
}

export async function getSettings(m: Member) {
  return as(m, async (q) => ({
    agency: (await q.q<any>("select name, timezone, quiet_from, quiet_to, accent, logo from agencies where id=$1", [m.agencyId]))[0],
    channels: await q.q<any>("select id, kind, role, label, address, last_test_at, last_test_ok from channels order by (role='backup'), kind desc, created_at"),
  }));
}

export async function getTeam(m: Member) {
  return as(m, async (q) => ({
    people: await q.q<{ id: string; name: string; email: string; role: Member["role"]; user_id: string }>("select id, name, email, role, user_id from members where agency_id=$1 order by (role='owner') desc, created_at, id", [m.agencyId]),
    invites: await q.q<{ id: string; email: string; role: Member["role"]; expires_at: Date }>("select id, email, role, expires_at from invites where agency_id=$1 and expires_at > now() order by created_at", [m.agencyId]),
  }));
}
export async function listReports(m: Member) {
  return as(m, (q) => q.q<{ id: string; month: string; state: string; client: string; data: any }>("select r.id, to_char(r.month,'YYYY-MM-DD') as month, r.state, c.name client, r.data from reports r join clients c on c.id=r.client_id where r.agency_id=$1 order by r.month desc, c.name limit 500", [m.agencyId]));
}
