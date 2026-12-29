import { GRAPH_VERSION } from "../config";
import { hmac, redact } from "../crypto";

export type MetaErrorKind = "auth" | "permission" | "rate" | "network" | "other";

export class MetaError extends Error {
  constructor(
    message: string,
    readonly kind: MetaErrorKind,
    readonly code: number | null = null,
    readonly retryAfterSec: number | null = null,
  ) {
    super(redact(message));
  }
}

export interface Creds { appId: string; appSecret: string; token: string }
export type Health = "AVAILABLE" | "LIMITED" | "BLOCKED";
export interface HealthEntity {
  entity_type: string; id: string; can_send_message: Health;
  errors?: { error_code: number; error_description: string; possible_solution?: string }[];
  additional_info?: string[];
}
export interface NumberReading { entities: HealthEntity[]; quality: string | null; status: string | null; limit: string | null }
export interface TokenInfo { valid: boolean; appId: string | null; scopes: string[]; expiresAt: Date | null; error?: string }
export interface TrafficPoint { start: number; sent: number; delivered: number }

export const WEBHOOK_FIELDS = [
  "account_update", "account_review_update", "account_alerts", "business_capability_update",
  "phone_number_quality_update", "message_template_status_update", "template_category_update",
] as const; // Never "messages": it carries message content.

const RATE_CODES = new Set([4, 17, 32, 613, 80007, 80008]);

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export class MetaClient {
  /** Highest share of Meta's hourly allowance seen on the last call, 0-100. */
  usagePercent = 0;
  constructor(private fetchImpl: Fetch, private base = `https://graph.facebook.com/${GRAPH_VERSION}`) {}

  private async call<T>(method: "GET" | "POST" | "DELETE", path: string, bearer: string, params: Record<string, string> = {}): Promise<T> {
    const qs = new URLSearchParams(params).toString();
    const url = `${this.base}/${path}${method === "POST" ? "" : qs ? `?${qs}` : ""}`;
    let res: Response, body: any;
    try {
      res = await this.fetchImpl(url, {
        method,
        headers: { Authorization: `Bearer ${bearer}`, ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
        body: method === "POST" ? qs : undefined,
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      });
      body = await res.json();
    } catch (e) {
      throw new MetaError(`Meta did not answer: ${(e as Error).message}`, "network");
    }
    const retry = this.readUsage(res.headers.get("x-business-use-case-usage"));
    if (!res.ok || body?.error) {
      const e = body?.error ?? {};
      const code: number | null = typeof e.code === "number" ? e.code : null;
      const kind: MetaErrorKind =
        code === 190 || code === 102 ? "auth"
        : res.status === 429 || (code !== null && RATE_CODES.has(code)) ? "rate"
        : code === 10 || (code !== null && code >= 200 && code < 300) ? "permission"
        : res.status >= 500 || code === 1 || code === 2 ? "network"
        : "other";
      throw new MetaError(e.message ?? `Meta returned HTTP ${res.status}`, kind, code, retry);
    }
    return body as T;
  }

  private readUsage(header: string | null): number | null {
    this.usagePercent = 0;
    if (!header) return null;
    try {
      let wait = 0;
      for (const list of Object.values(JSON.parse(header)) as any[][])
        for (const u of list) {
          this.usagePercent = Math.max(this.usagePercent, u.call_count ?? 0, u.total_cputime ?? 0, u.total_time ?? 0);
          wait = Math.max(wait, (u.estimated_time_to_regain_access ?? 0) * 60);
        }
      return wait || null;
    } catch { return null; }
  }

  private asUser<T>(c: Creds, method: "GET" | "POST" | "DELETE", path: string, params: Record<string, string> = {}) {
    return this.call<T>(method, path, c.token, { ...params, appsecret_proof: hmac(c.appSecret, c.token) });
  }

  async debugToken(c: Creds): Promise<TokenInfo> {
    const r = await this.call<{ data: any }>("GET", "debug_token", `${c.appId}|${c.appSecret}`, { input_token: c.token });
    const d = r.data ?? {};
    const scopes = new Set<string>([...(d.scopes ?? []), ...(d.granular_scopes ?? []).map((g: any) => g.scope)]);
    return {
      valid: !!d.is_valid, appId: d.app_id ? String(d.app_id) : null, scopes: [...scopes],
      expiresAt: d.expires_at ? new Date(d.expires_at * 1000) : null, error: d.error?.message,
    };
  }

  async account(c: Creds, wabaId: string): Promise<{ name: string | null; businessId: string | null }> {
    const r = await this.asUser<any>(c, "GET", wabaId, { fields: "id,name,owner_business_info" });
    return { name: r.name ?? null, businessId: r.owner_business_info?.id ?? null };
  }

  async numbers(c: Creds, wabaId: string): Promise<{ id: string; display: string; name: string | null }[]> {
    const rows = await this.pages<any>(c, `${wabaId}/phone_numbers`, { fields: "id,display_phone_number,verified_name", limit: "100" });
    return rows.map((n) => ({ id: String(n.id), display: n.display_phone_number, name: n.verified_name ?? null }));
  }

  async number(c: Creds, id: string): Promise<NumberReading> {
    const r = await this.asUser<any>(c, "GET", id, { fields: "health_status,quality_rating,status,whatsapp_business_manager_messaging_limit" });
    if (!Array.isArray(r.health_status?.entities)) throw new MetaError("Meta answered without a health status", "other");
    return {
      entities: r.health_status.entities, quality: r.quality_rating ?? null, status: r.status ?? null,
      limit: r.whatsapp_business_manager_messaging_limit ?? null,
    };
  }

  async traffic(c: Creds, wabaId: string, display: string, start: Date, end: Date): Promise<TrafficPoint[]> {
    const f = `analytics.start(${unix(start)}).end(${unix(end)}).granularity(HALF_HOUR).phone_numbers([${digits(display)}])`;
    const r = await this.asUser<any>(c, "GET", wabaId, { fields: f });
    return (r.analytics?.data_points ?? []).map((p: any) => ({ start: p.start, sent: p.sent ?? 0, delivered: p.delivered ?? 0 }));
  }

  async usage(c: Creds, wabaId: string, start: Date, end: Date) {
    const f = `pricing_analytics.start(${unix(start)}).end(${unix(end)}).granularity(DAILY).metric_types([VOLUME]).dimensions([PHONE,PRICING_CATEGORY,PRICING_TYPE])`;
    const r = await this.asUser<any>(c, "GET", wabaId, { fields: f });
    return ((r.pricing_analytics?.data ?? []) as any[]).flatMap((d) => d.data_points ?? []).map((p: any) => ({
      start: p.start as number, phone: digits(String(p.phone_number ?? "")), category: String(p.pricing_category), type: String(p.pricing_type), volume: Number(p.volume ?? 0),
    }));
  }

  async templates(c: Creds, wabaId: string) {
    const rows = await this.pages<any>(c, `${wabaId}/message_templates`, { fields: "id,name,language,category,status", limit: "200" });
    return rows.map((t) => ({ id: String(t.id), name: t.name as string, language: t.language as string, category: (t.category ?? null) as string | null, status: t.status as string }));
  }

  async isSubscribed(c: Creds, wabaId: string): Promise<boolean> {
    const r = await this.asUser<any>(c, "GET", `${wabaId}/subscribed_apps`);
    return (r.data ?? []).some((a: any) => String(a.whatsapp_business_api_data?.id) === c.appId);
  }
  subscribe(c: Creds, wabaId: string) { return this.asUser(c, "POST", `${wabaId}/subscribed_apps`); }
  unsubscribe(c: Creds, wabaId: string) { return this.asUser(c, "DELETE", `${wabaId}/subscribed_apps`); }

  setCallback(c: Creds, callbackUrl: string, verifyToken: string) {
    return this.call("POST", `${c.appId}/subscriptions`, `${c.appId}|${c.appSecret}`, {
      object: "whatsapp_business_account", callback_url: callbackUrl, verify_token: verifyToken, fields: WEBHOOK_FIELDS.join(","),
    });
  }

  private async pages<T>(c: Creds, path: string, params: Record<string, string>): Promise<T[]> {
    const out: T[] = [];
    let after: string | undefined;
    for (let i = 0; i < 20; i++) {
      const r = await this.asUser<any>(c, "GET", path, after ? { ...params, after } : params);
      out.push(...(r.data ?? []));
      after = r.paging?.next ? r.paging?.cursors?.after : undefined;
      if (!after) break;
    }
    return out;
  }
}

const unix = (d: Date) => Math.floor(d.getTime() / 1000);
export const digits = (s: string) => s.replace(/\D/g, "");
