import type { Q } from "../db";
import { hmac } from "../crypto";
import type { Fetch, Health } from "../meta/client";

/** A stand-in for Meta's Graph API. State lives in the local database, so it survives restarts. */
export interface FakeAccount {
  name: string; businessId: string; appId: string; appSecret: string; token: string;
  tokenValid: boolean; scopes: string[]; subscribed: boolean;
  numbers: { id: string; display: string; name: string; health: Health; quality: string; limit: string; botDown: boolean; deliveryRate: number; perHalfHour: number; serviceUsed: number }[];
  waba: Health; app: Health;
  templates: { id: string; name: string; language: string; category: string; status: string }[];
  callback?: { url: string; verifyToken: string };
  fail?: "timeout" | "rate" | null;
}

export async function loadFake(q: Q, waba: string): Promise<FakeAccount | undefined> {
  return (await q.q<{ state: FakeAccount }>("select state from dev_meta where waba_id=$1", [waba]))[0]?.state;
}
export async function saveFake(q: Q, waba: string, s: FakeAccount) {
  await q.q("insert into dev_meta (waba_id, state) values ($1, $2::text::jsonb) on conflict (waba_id) do update set state=excluded.state", [waba, JSON.stringify(s)]);
}

/** Office hours Monday to Saturday, nothing at night: the shape rules 13 and 14 must not trip over. */
export function normalSent(t: Date, per: number): number {
  const h = t.getUTCHours();
  if (t.getUTCDay() === 0 || h < 7 || h >= 20) return 0;
  return per + ((t.getUTCHours() * 7 + t.getUTCDate() * 3 + t.getUTCMinutes()) % 9);
}

const json = (b: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(b), { status, headers });
const err = (code: number, message: string, status = 400) => json({ error: { code, message, type: "OAuthException" } }, status);

export function fakeMeta(q: Q, now: () => Date, challenge: (url: string, params: URLSearchParams) => Promise<string | null>): Fetch {
  return async (raw, init) => {
    const url = new URL(raw);
    const p = init?.method === "POST" ? new URLSearchParams(String(init.body ?? "")) : url.searchParams;
    const path = url.pathname.replace(/^\/v[\d.]+\//, "").split("/");
    const bearer = String((init?.headers as any)?.Authorization ?? "").replace("Bearer ", "");
    const all = (await q.q<{ waba_id: string; state: FakeAccount }>("select waba_id, state from dev_meta")).map((r) => ({ waba: r.waba_id, a: r.state }));

    if (path[0] === "debug_token") {
      const app = all.find((x) => `${x.a.appId}|${x.a.appSecret}` === bearer);
      if (!app) return err(190, "Invalid OAuth access token signature.");
      const t = all.find((x) => x.a.token === p.get("input_token"));
      if (!t) return json({ data: { is_valid: false, error: { code: 190, message: "Malformed access token" } } });
      return json({ data: { app_id: t.a.appId, is_valid: t.a.tokenValid, scopes: t.a.scopes, expires_at: 0, granular_scopes: t.a.scopes.map((scope) => ({ scope })) } });
    }
    if (path[1] === "subscriptions") {
      const app = all.find((x) => `${x.a.appId}|${x.a.appSecret}` === bearer && x.a.appId === path[0]);
      if (!app) return err(190, "Invalid OAuth access token signature.");
      const cb = p.get("callback_url")!, vt = p.get("verify_token")!;
      const answer = await challenge(cb, new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": vt, "hub.challenge": "1158201444" }));
      if (answer !== "1158201444") return err(2200, "Callback verification failed");
      app.a.callback = { url: cb, verifyToken: vt };
      await saveFake(q, app.waba, app.a);
      return json({ success: true });
    }

    const me = all.find((x) => x.a.token === bearer);
    if (!me || !me.a.tokenValid) return err(190, "Error validating access token: Session has expired.", 401);
    const { a, waba } = me;
    if (p.get("appsecret_proof") !== hmac(a.appSecret, a.token)) return err(100, "Invalid appsecret_proof provided in the API argument");
    if (a.fail === "timeout") throw new Error("The operation was aborted due to timeout");
    if (a.fail === "rate") return json({ error: { code: 80008, message: "There have been too many calls to this WhatsApp Business account." } }, 400,
      { "x-business-use-case-usage": JSON.stringify({ [waba]: [{ type: "whatsapp", call_count: 100, estimated_time_to_regain_access: 5 }] }) });
    const fields = p.get("fields") ?? "";

    const n = a.numbers.find((x) => x.id === path[0]);
    if (n) return json({
      id: n.id, quality_rating: n.quality, status: "CONNECTED", whatsapp_business_manager_messaging_limit: n.limit,
      health_status: {
        can_send_message: "BLOCKED", // Always includes the APP line, which must be ignored.
        entities: [
          { entity_type: "PHONE_NUMBER", id: n.id, can_send_message: n.health, ...(n.health === "BLOCKED" ? { errors: [{ error_code: 141000, error_description: "This phone number is not allowed to send messages.", possible_solution: "Check the number's status in WhatsApp Manager" }] } : {}), ...(n.health === "LIMITED" ? { additional_info: ["Your display name has not been approved yet. Your message limit will increase after the display name is approved."] } : {}) },
          { entity_type: "WABA", id: waba, can_send_message: a.waba, ...(a.waba === "BLOCKED" ? { errors: [{ error_code: 141006, error_description: "The WhatsApp account has been disabled.", possible_solution: "Request a review in Business Support Home" }] } : {}) },
          { entity_type: "BUSINESS", id: a.businessId, can_send_message: "AVAILABLE" },
          { entity_type: "APP", id: a.appId, can_send_message: a.app },
        ],
      },
    });
    if (path[0] !== waba) return err(100, "Unsupported get request. Object does not exist or cannot be loaded due to missing permissions");
    if (path[1] === "phone_numbers") return json({ data: a.numbers.map((x) => ({ id: x.id, display_phone_number: x.display, verified_name: x.name })) });
    if (path[1] === "message_templates") return json({ data: a.templates });
    if (path[1] === "subscribed_apps") {
      if (init?.method === "GET") return json({ data: a.subscribed ? [{ whatsapp_business_api_data: { id: a.appId, name: "Monitor" } }] : [] });
      a.subscribed = init?.method === "POST";
      await saveFake(q, waba, a);
      return json({ success: true });
    }
    if (fields.startsWith("analytics")) {
      const num = (k: string) => Number(fields.match(new RegExp(`${k}\\((\\d+)\\)`))![1]) * 1000;
      const phone = fields.match(/phone_numbers\(\[(\d+)\]\)/)![1];
      const x = a.numbers.find((y) => y.display.replace(/\D/g, "") === phone)!;
      const pts = [];
      const half = 1_800_000, t = now().getTime();
      for (let s = Math.ceil(num("start") / half) * half; s < Math.min(num("end"), t); s += half) {
        const recent = t - s < 5 * 3_600_000;
        const sent = recent && x.botDown ? 0 : normalSent(new Date(s), x.perHalfHour);
        pts.push({ start: s / 1000, end: (s + half) / 1000, sent, delivered: Math.round(sent * (recent ? x.deliveryRate : 0.96)) });
      }
      return json({ id: waba, analytics: { granularity: "HALF_HOUR", data_points: pts.filter((d) => d.sent) } });
    }
    if (fields.startsWith("pricing_analytics")) return json({ id: waba, pricing_analytics: { data: [{ data_points: a.numbers.map((x) => (
      { start: Math.floor(now().getTime() / 86_400_000) * 86400, end: 0, phone_number: x.display.replace(/\D/g, ""), pricing_type: "FREE_CUSTOMER_SERVICE", pricing_category: "SERVICE", volume: x.serviceUsed })) }] } });
    return json({ id: waba, name: a.name, owner_business_info: { id: a.businessId, name: a.name } });
  };
}

export function newFake(over: Partial<FakeAccount> & { id: string; display: string }): FakeAccount {
  const { id: waba, display, ...rest } = over;
  return {
    name: "Test account", businessId: `9${waba.slice(1)}`, appId: `7${waba.slice(1)}`, appSecret: `secret${waba}`, token: `EAAFAKE${waba}`,
    tokenValid: true, scopes: ["whatsapp_business_management"], subscribed: false, waba: "AVAILABLE", app: "BLOCKED",
    numbers: [{ id: `5${waba.slice(1)}`, display, name: "Test", health: "AVAILABLE", quality: "GREEN", limit: "TIER_10K", botDown: false, deliveryRate: 0.96, perHalfHour: 22, serviceUsed: 240 }],
    templates: [
      { id: `81${waba.slice(2)}`, name: "appointment_reminder", language: "en_GB", category: "UTILITY", status: "APPROVED" },
      { id: `82${waba.slice(2)}`, name: "old_promo", language: "en_GB", category: "MARKETING", status: "REJECTED" },
    ],
    fail: null, ...rest,
  };
}
