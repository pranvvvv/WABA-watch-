import { appUrl, isLocal, telegramReady } from "../config";
import { redact, sha256 } from "../crypto";
import type { Q } from "../db";
import { telegramApi } from "../engine/senders";

/** Tells Telegram where to send button taps and link codes. Runs again by itself whenever the bot, key or address changes. */
export async function keepTelegramLinked(q: Q) {
  if (isLocal() || !telegramReady()) return;
  const url = `${appUrl()}/webhooks/telegram`, print = sha256(`${process.env.TELEGRAM_BOT_TOKEN}:${process.env.TELEGRAM_WEBHOOK_SECRET}:${url}:1`).slice(0, 24);
  const [h] = await q.q<{ now: string | null }>("select warned->>'telegram_webhook' as now from heartbeat where id=1");
  if (h?.now === print) return;
  try {
    await telegramApi("setWebhook", { url, secret_token: process.env.TELEGRAM_WEBHOOK_SECRET, allowed_updates: ["message", "callback_query"] });
    await q.q("update heartbeat set warned = warned || jsonb_build_object('telegram_webhook', $1::text) where id=1", [print]);
  } catch (e) { console.error("telegram webhook", redact(String((e as Error).message))); }
}
