import { need } from "@/lib/config";
import { getDb } from "@/lib/db";
import { safeEqual, sha256 } from "@/lib/crypto";
import { acknowledge, answerKnownFirst, markNotReal } from "@/lib/engine/incidents";
import { telegramApi } from "@/lib/engine/senders";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  if (!process.env.TELEGRAM_WEBHOOK_SECRET) return new Response(null, { status: 503 });
  if (!safeEqual(req.headers.get("x-telegram-bot-api-secret-token") ?? "", need("TELEGRAM_WEBHOOK_SECRET"))) return new Response(null, { status: 401 });
  const u: any = await req.json().catch(() => null);
  if (!u || typeof u !== "object") return new Response();
  const db = await getDb();

  // Telegram gives a group a new id when it grows into a supergroup.
  const moved = u.message?.migrate_to_chat_id;
  if (moved) { await db.q("update channels c set address=$2 where kind='telegram' and address=$1 and not exists (select 1 from channels o where o.agency_id=c.agency_id and o.kind='telegram' and o.address=$2)", [String(u.message.chat.id), String(moved)]); return new Response(); }

  const start = u.message?.text?.match(/^\/start(?:@\w+)? (\S+)/)?.[1];
  if (start) {
    const chat = u.message.chat;
    const done = await db.tx(async (q) => {
      const [c] = await q.q<any>("delete from telegram_codes where code_hash=$1 and expires_at > now() returning agency_id, role", [sha256(start)]);
      if (!c) return false;
      await q.q(`insert into channels (agency_id, kind, role, label, address) values ($1,'telegram',$2,$3,$4) on conflict (agency_id, kind, address) do update set role=excluded.role, label=excluded.label`,
        [c.agency_id, c.role, chat.title ?? ([chat.first_name, chat.last_name].filter(Boolean).join(" ") || "Telegram chat").slice(0, 60), String(chat.id)]);
      return true;
    });
    await telegramApi("sendMessage", { chat_id: chat.id, text: done ? "Linked. WABA Watch alerts will arrive in this chat." : "That link has expired or was already used. Create a new one in Settings." }).catch(() => {});
    return new Response();
  }

  const cb = u.callback_query;
  if (cb) {
    const [action, id] = String(cb.data ?? "").split(":");
    const chat = String(cb.message?.chat?.id ?? "");
    const by = String(cb.from?.first_name ?? "Someone").slice(0, 60);
    let text = "This alert belongs to another chat.";
    // The chat must be linked to the agency that owns the incident.
    const [ok] = UUID.test(id ?? "") ? await db.q("select 1 from incidents i join channels c on c.agency_id=i.agency_id and c.kind='telegram' and c.address=$2 where i.id=$1", [id, chat]) : [];
    if (ok) {
      const now = new Date();
      text = await db.tx(async (q) => {
        if (action === "ack") {
          const i = await acknowledge(q, id, by, now);
          return i?.state === "resolved" ? "Already resolved." : `Acknowledged by ${i?.acknowledged_by ?? by}. Repeats stopped.`;
        }
        if (action === "nr") { await markNotReal(q, id, by, now); return "Noted as not a real problem. It will stay quiet until it recovers."; }
        if (action === "kf1" || action === "kf0") { await answerKnownFirst(q, id, action === "kf1", by, now); return "Thanks, noted."; }
        return "Unknown action.";
      });
      if (action === "ack" || action === "nr") await telegramApi("sendMessage", { chat_id: chat, text, reply_to_message_id: cb.message.message_id }).catch(() => {});
    }
    await telegramApi("answerCallbackQuery", { callback_query_id: cb.id, text }).catch(() => {});
  }
  return new Response();
}
