import { createHmac } from "node:crypto";
import { isLocal, need } from "../config";
import { publicHost } from "./safe-url";
import type { OutMessage, Senders } from "./types";

class SendError extends Error {
  constructor(m: string, readonly permanent = false, readonly retryAfterSec = 0) { super(m); }
}

/** Local mode records alerts instead of sending them. */
export const simulated: Senders = {
  telegram: async () => ({ providerId: null, simulated: true }),
  email: async () => ({ providerId: null, simulated: true }),
  webhook: async () => ({ providerId: null, simulated: true }),
};

export async function telegramApi(method: string, body: unknown): Promise<any> {
  const r = await fetch(`https://api.telegram.org/bot${need("TELEGRAM_BOT_TOKEN")}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!j.ok) throw new SendError(`Telegram: ${j.description ?? r.status}`, r.status === 400 || r.status === 403, j.parameters?.retry_after ?? 0);
  return j.result;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const emailLinks = (m: OutMessage) =>
  m.buttons.flatMap((b) => ("url" in b ? [b] : b.emailUrl ? [{ text: b.text, url: b.emailUrl }] : []));

export function emailHtml(m: OutMessage): string {
  const body = m.text.split("\n\n").map((p, i) => `<p style="margin:0 0 16px;${i === 0 ? "font-weight:600" : ""}">${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  const links = emailLinks(m).map((b) => `<a href="${esc(b.url)}" style="display:inline-block;margin:0 8px 8px 0;padding:10px 16px;border:1px solid #bbb;border-radius:8px;color:#111;text-decoration:none">${esc(b.text)}</a>`).join("");
  return `<div style="font:16px/1.5 system-ui,sans-serif;color:#111;max-width:560px">${body}${links}</div>`;
}

/** Standard Webhooks headers, so ready-made verifiers work. Shared with the check on Dodo's own webhooks. */
export function signWebhook(secret: string, id: string, timestamp: number, raw: string): Record<string, string> {
  const sig = createHmac("sha256", Buffer.from(secret.replace(/^whsec_/, ""), "base64")).update(`${id}.${timestamp}.${raw}`).digest("base64");
  return { "webhook-id": id, "webhook-timestamp": String(timestamp), "webhook-signature": `v1,${sig}` };
}

const live: Senders = {
  async telegram(chat_id, m) {
    // Telegram refuses buttons that point at localhost, which only matters in development.
    const rows = m.buttons.map((b) => [("url" in b) ? { text: b.text, url: b.url } : { text: b.text, callback_data: b.action }]);
    const r = await telegramApi("sendMessage", { chat_id, text: m.text, reply_markup: rows.length ? { inline_keyboard: rows } : undefined });
    return { providerId: String(r.message_id), simulated: false };
  },
  async email(to, m, idempotencyKey) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${need("RESEND_API_KEY")}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({ from: need("ALERT_FROM_EMAIL"), to: [to], subject: m.subject, text: m.text + emailLinks(m).map((b) => `\n\n${b.text}: ${b.url}`).join(""), html: emailHtml(m) }),
      signal: AbortSignal.timeout(10_000),
    });
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok) throw new SendError(`Resend: ${j.message ?? r.status}`, r.status === 400 || r.status === 422, Number(r.headers.get("retry-after") ?? 0));
    return { providerId: j.id ?? null, simulated: false };
  },
  async webhook(url, secret, id, body) {
    await publicHost(url);
    const raw = JSON.stringify(body);
    // A redirect could lead somewhere the check above never saw.
    const r = await fetch(url, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/json", "User-Agent": "WABA-Watch/1", ...signWebhook(secret, id, Math.floor(Date.now() / 1000), raw) }, body: raw, signal: AbortSignal.timeout(10_000) });
    if (r.status < 200 || r.status > 299) throw new SendError(`The webhook answered ${r.status}`, r.status === 410);
    return { providerId: null, simulated: false };
  },
};

export const senders = (): Senders => (isLocal() ? simulated : live);
