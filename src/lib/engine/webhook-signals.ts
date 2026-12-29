import type { Q } from "../db";
import { MESSAGING_RESTRICTIONS, limitRank } from "../rules";
import type { ConnectionRow, Signal } from "./types";

/** Meta sends the ban date as text such as "April 17, 2025", with no time zone. */
export function parseBanDate(s: unknown): Date | null {
  if (typeof s !== "string" || !s) return null;
  const d = new Date(`${s} UTC`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function limitFromWebhook(v: unknown): string | null {
  if (typeof v === "string") return limitRank(v) >= 0 ? v : null;
  if (typeof v !== "number") return null;
  return ({ [-1]: "TIER_UNLIMITED", 50: "TIER_50", 250: "TIER_250", 1000: "TIER_1K", 2000: "TIER_2K", 10000: "TIER_10K", 100000: "TIER_100K" } as Record<number, string>)[v] ?? null;
}

export interface Interpreted { /** Late events are compared per subject. */ subject: string; signals: Signal[] }

/** Turns one Meta notice into signals. Unknown events return nothing. */
export async function interpret(q: Q, conn: ConnectionRow, field: string, value: any, eventTime: Date): Promise<Interpreted[]> {
  const web = { scope: "connection", source: "webhook" } as const;
  switch (field) {
    case "account_update": return account(conn, value, eventTime, web);
    case "business_capability_update":
      return limit(conn, limitFromWebhook(value.max_daily_conversations_per_business ?? value.max_daily_conversation_per_phone));
    case "phone_number_quality_update":
      // Throughput upgrades reuse the same TIER_ names but say nothing about the messaging limit.
      return value.event === "THROUGHPUT_UPGRADE" ? [] : limit(conn, limitFromWebhook(value.max_daily_conversations_per_business));
    case "message_template_status_update": return template(q, conn, value, eventTime);
    case "template_category_update": return category(q, conn, value, eventTime);
    default: return [];
  }
}

function account(conn: ConnectionRow, v: any, at: Date, web: { scope: "connection"; source: "webhook" }): Interpreted[] {
  switch (v.event) {
    case "DISABLED_UPDATE": {
      const state = v.ban_info?.waba_ban_state;
      const deadline = parseBanDate(v.ban_info?.waba_ban_date);
      const p = (rule: number, extra: Partial<Signal> = {}): Signal => ({ ...web, rule, kind: "problem", severity: "critical", ...extra });
      const c = (rule: number): Signal => ({ ...web, rule, kind: "clear", severity: "critical" });
      if (state === "SCHEDULE_FOR_DISABLE") return [{ subject: "ban", signals: [p(1, { deadline }), c(2)] }];
      if (state === "DISABLE") return [{ subject: "ban", signals: [p(2)] }];
      if (state === "REINSTATE") return [{ subject: "ban", signals: [c(1), c(2), c(3)] }];
      return [];
    }
    case "ACCOUNT_RESTRICTION": {
      const items: any[] = v.restriction_info ?? [];
      const out: Interpreted[] = [];
      for (const rule of [3, 4]) {
        const mine = items.filter((r) => MESSAGING_RESTRICTIONS.includes(r.restriction_type) === (rule === 3));
        if (!mine.length) continue;
        // An end time at or before the notice itself carries no information.
        const ends = mine.map((r) => (r.expiration ? r.expiration * 1000 : 0)).filter((t) => t > at.getTime());
        out.push({ subject: `restriction:${rule}`, signals: [{
          ...web, rule, kind: "problem", severity: rule === 3 ? "critical" : "warning",
          deadline: ends.length === mine.length ? new Date(Math.max(...ends)) : null,
          data: { types: mine.map((r) => r.restriction_type), remediation: mine.find((r) => r.remediation)?.remediation ?? null },
        }] });
      }
      return out;
    }
    case "ACCOUNT_VIOLATION":
      return [{ subject: "violation", signals: [{ ...web, rule: 5, kind: "problem", severity: "warning", data: { violation: v.violation_info?.violation_type ?? null } }] }];
    case "ACCOUNT_DELETED":
    case "ACCOUNT_OFFBOARDED":
      return [{ subject: "lifecycle", signals: [{ ...web, rule: 6, kind: "problem", severity: "critical", data: { event: v.event } }] }];
    case "ACCOUNT_RECONNECTED":
      return [{ subject: "lifecycle", signals: [{ ...web, rule: 6, kind: "clear", severity: "critical" }] }];
    case "PARTNER_APP_UNINSTALLED":
      return String(v.waba_info?.partner_app_id) === conn.meta_app_id
        ? [{ subject: "subscription", signals: [{ ...web, rule: 16, kind: "problem", severity: "warning", data: { reason: "unsubscribed" } }] }] : [];
    default: return [];
  }
}

function limit(conn: ConnectionRow, to: string | null): Interpreted[] {
  const s = to && limitSignal(conn, to, "webhook");
  return s ? [{ subject: "limit", signals: [s] }] : [];
}

/** The limit belongs to the portfolio, so all its accounts share one incident. */
export function limitSignal(conn: ConnectionRow, to: string, source: "webhook" | "poll"): Signal | null {
  const from = conn.limit_reference;
  if (limitRank(to) < 0) return null;
  const fell = !!from && limitRank(to) < limitRank(from);
  return { rule: 10, kind: fell ? "problem" : "clear", scope: "portfolio", scopeId: conn.business_id ?? conn.waba_id, severity: "warning", source, data: { from, to } };
}

const STOPPED = ["PAUSED", "DISABLED", "REJECTED"];
const RUNNING = ["APPROVED", "REINSTATED", "UNARCHIVED", "DELETED", "PENDING_DELETION"];

export function templateSignal(t: { id: string; name: string; important: boolean }, status: string, source: "webhook" | "poll", extra: Record<string, any> = {}): Signal | null {
  const base = { rule: 11, scope: "template", scopeId: t.id, source } as const;
  if (STOPPED.includes(status)) return { ...base, kind: "problem", severity: t.important ? "critical" : "warning", data: { name: t.name, status, ...extra } };
  if (status === "FLAGGED") return { ...base, kind: "problem", severity: "info", data: { name: t.name, status } };
  if (RUNNING.includes(status)) return { ...base, kind: "clear", severity: "warning" };
  return null;
}

async function saveTemplate(q: Q, conn: ConnectionRow, v: any, at: Date, set: { status?: string; category?: string }) {
  const [t] = await q.q<{ id: string; name: string; important: boolean }>(
    `insert into templates (agency_id, connection_id, meta_template_id, name, language, status, category, updated_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8)
     on conflict (connection_id, meta_template_id) do update set
       status = coalesce($9::text, templates.status), category = coalesce($7, templates.category), updated_at = $8
     returning id, name, important`,
    [conn.agency_id, conn.id, String(v.message_template_id), v.message_template_name, v.message_template_language ?? "", set.status ?? "APPROVED", set.category ?? null, at, set.status ?? null]);
  return t;
}

async function template(q: Q, conn: ConnectionRow, v: any, at: Date): Promise<Interpreted[]> {
  if (!v.message_template_id) return [];
  const status = v.other_info?.title === "UNPAUSE" ? "APPROVED" : v.event;
  if (!STOPPED.includes(status) && !RUNNING.includes(status) && status !== "FLAGGED") return [];
  const subject = `template:${v.message_template_id}`;
  const [seen] = await q.q("select 1 from event_clock where connection_id=$1 and subject=$2 and last_event_time > $3", [conn.id, subject, at]);
  if (seen) return [];
  const t = await saveTemplate(q, conn, v, at, { status: status === "REINSTATED" || status === "UNARCHIVED" ? "APPROVED" : status, category: v.message_template_category });
  const s = templateSignal(t, status, "webhook", { reason: v.reason ?? null, recommendation: v.rejection_info?.recommendation ?? null });
  return s ? [{ subject, signals: [s] }] : [];
}

async function category(q: Q, conn: ConnectionRow, v: any, at: Date): Promise<Interpreted[]> {
  if (!v.message_template_id) return [];
  const pending = !!v.correct_category;
  const t = await saveTemplate(q, conn, v, at, { category: v.new_category });
  return [{ subject: `category:${v.message_template_id}`, signals: [{
    rule: 12, scope: "template", scopeId: t.id, source: "webhook", severity: "warning", kind: pending ? "problem" : "clear",
    deadline: pending && v.category_update_timestamp ? new Date(v.category_update_timestamp * 1000) : null,
    data: pending ? { name: t.name, from: v.new_category, to: v.correct_category } : undefined,
  }] }];
}
