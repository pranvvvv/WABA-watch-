import type { Db, Q } from "../db";
import type { MetaClient } from "../meta/client";

export type Severity = "critical" | "warning" | "info";
export type Scope = "connection" | "number" | "template" | "portfolio";

export interface Signal {
  rule: number;
  kind: "problem" | "clear";
  scope: Scope;
  /** Row id for number and template, business id for portfolio. Unused for connection. */
  scopeId?: string;
  suffix?: string;
  severity: Severity;
  source: "webhook" | "poll";
  /** Skip the second look, for signals that already cover a long window. */
  immediate?: boolean;
  data?: Record<string, any>;
  deadline?: Date | null;
}

export interface ConnectionRow {
  id: string; agency_id: string; client_id: string; meta_app_id: string; waba_id: string; business_id: string | null;
  token_secret_id: string; app_secret_id: string; state: "ok" | "blind"; paused_at: Date | null; limit_reference: string | null;
  last_webhook_at: Date | null; last_check_ok_at: Date | null; created_at: Date;
}
export interface NumberRow {
  id: string; agency_id: string; connection_id: string; phone_number_id: string; display_number: string; traffic_backfilled: boolean; paused_at: Date | null;
}
export interface IncidentRow {
  id: string; agency_id: string; client_id: string; connection_id: string; number_id: string | null; template_id: string | null;
  dedupe_key: string; rule: number; severity: Severity; state: string; source: string; data: Record<string, any>;
  summary: string; effect: string; next_step: string; meta_url: string; deadline_at: Date | null; first_seen_at: Date;
  last_signal_at: Date; opened_at: Date | null; recovering_since: Date | null; acknowledged_by: string | null;
  acknowledged_at: Date | null; resolved_at: Date | null; next_alert_at: Date | null; alert_count: number; cycle: number;
  known_first: boolean | null; not_real: boolean; outage_id: string | null;
}

export interface OutMessage { subject: string; text: string; buttons: Button[] }
export type Button = { text: string; url: string } | { text: string; action: string; /** Where the button leads in email, which can't run actions. */ emailUrl?: string };
export interface Sent { providerId: string | null; simulated: boolean }
export interface Senders {
  telegram(chatId: string, m: OutMessage): Promise<Sent>;
  email(to: string, m: OutMessage, idempotencyKey: string): Promise<Sent>;
  webhook(url: string, secret: string, id: string, body: unknown): Promise<Sent>;
}

export interface Ctx {
  db: Db;
  meta: MetaClient;
  send: Senders;
  now: () => Date;
  appUrl: string;
}
export type { Q };
export const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
