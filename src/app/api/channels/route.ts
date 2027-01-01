import { ApiError, email, planLimit, route, text } from "@/lib/server/api";
import { getCtx } from "@/lib/server/ctx";
import { randomBytes } from "node:crypto";
import { randomToken, sha256 } from "@/lib/crypto";
import { isLocal, need, telegramReady } from "@/lib/config";
import { publicHost } from "@/lib/engine/safe-url";
import { noticeOwners } from "@/lib/server/ops";

const role = (b: any) => (b.role === "backup" ? "backup" : "primary");

/** Email channels are added directly. Telegram returns a one-time link instead. */
export const POST = route(async ({ m, body }) => {
  const { db } = await getCtx();
  if (body.kind === "webhook") {
    if (!m.plan.webhook) throw planLimit("Webhooks come with the Solo and Agency plans.");
    const url = text(body, "address", "Webhook address", 500), label = text(body, "label", "Name", 60);
    try { await publicHost(url, isLocal() ? async () => ["1.1.1.1"] : undefined); } catch (e) { throw new ApiError(400, "bad_url", `${(e as Error).message}.`, "Copy the address from the Webhook step in n8n or Make."); }
    const secret = `whsec_${randomBytes(32).toString("base64")}`;
    const id = await db.tx(async (q) => {
      const [{ n }] = await q.q<{ n: number }>("select count(*)::int n from channels where agency_id=$1 and kind='webhook'", [m.agencyId]);
      if (n >= 5) throw new ApiError(409, "too_many_hooks", "You already have 5 webhooks.", "Remove one you no longer use.");
      const [s] = await q.q<{ id: string }>("select vault.create_secret($1, $2) id", [secret, `webhook-${randomToken(9)}`]);
      const [c] = await q.q<{ id: string }>("insert into channels (agency_id, kind, role, label, address, secret_id) values ($1,'webhook','primary',$2,$3,$4) on conflict do nothing returning id", [m.agencyId, label, url, s.id]);
      if (!c) throw new ApiError(409, "exists", "This address is already on the list.", "Remove it first to get a new signing secret.");
      await noticeOwners(q, m, `hook:${c.id}`, "Alerts now also go to a webhook", `${m.name} added a webhook named "${label}" that receives every alert.`);
      return c.id;
    });
    return { id, secret };
  }
  if (role(body) === "backup" && !m.plan.backup) throw planLimit("A backup contact comes with the Solo and Agency plans.");
  if (body.kind === "telegram") {
    if (isLocal()) {
      const [c] = await db.q<any>("insert into channels (agency_id, kind, role, label, address) values ($1,'telegram',$2,$3,$4) returning id", [m.agencyId, role(body), "Simulated chat", `local-${randomToken(4)}`]);
      return { id: c.id, simulated: true };
    }
    if (!telegramReady()) throw new ApiError(503, "no_telegram", "Telegram isn't available yet.", "Add an email address for now.");
    const code = randomToken(18);
    await db.q("insert into telegram_codes (code_hash, agency_id, role, expires_at) values ($1,$2,$3, now() + interval '10 minutes')", [sha256(code), m.agencyId, role(body)]);
    const bot = `https://t.me/${need("TELEGRAM_BOT_USERNAME")}`;
    return { link: `${bot}?start=${code}`, group: `${bot}?startgroup=${code}` };
  }
  const address = email(body, "address", "Email"), label = text(body, "label", "Name", 60);
  const [c] = await db.q<any>("insert into channels (agency_id, kind, role, label, address) values ($1,'email',$2,$3,$4) on conflict do nothing returning id", [m.agencyId, role(body), label, address]);
  if (!c) throw new ApiError(409, "exists", "This address is already on the list.", "Remove it first if you want to change its role.");
  return { id: c.id };
});
