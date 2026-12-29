import { telegramApi } from "../src/lib/engine/senders";
import { need } from "../src/lib/config";
await telegramApi("setWebhook", { url: `${need("APP_URL").replace(/\/$/, "")}/webhooks/telegram`, secret_token: need("TELEGRAM_WEBHOOK_SECRET"), allowed_updates: ["message", "callback_query"] });
console.log("Telegram will now send button taps and link codes to WABA Watch.");
