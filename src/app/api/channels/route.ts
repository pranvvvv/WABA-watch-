import { ApiError, email, route, text } from "@/lib/server/api";
import { getCtx } from "@/lib/server/ctx";
import { randomToken, sha256 } from "@/lib/crypto";
import { isLocal, need } from "@/lib/config";

const role = (b: any) => (b.role === "backup" ? "backup" : "primary");

/** Email channels are added directly. Telegram returns a one-time link instead. */
export const POST = route(async ({ m, body }) => {
  const { db } = await getCtx();
  if (body.kind === "telegram") {
    if (isLocal()) {
      const [c] = await db.q<any>("insert into channels (agency_id, kind, role, label, address) values ($1,'telegram',$2,$3,$4) returning id", [m.agencyId, role(body), "Simulated chat", `local-${randomToken(4)}`]);
      return { id: c.id, simulated: true };
    }
    const code = randomToken(18);
    await db.q("insert into telegram_codes (code_hash, agency_id, role, expires_at) values ($1,$2,$3, now() + interval '10 minutes')", [sha256(code), m.agencyId, role(body)]);
    return { link: `https://t.me/${need("TELEGRAM_BOT_USERNAME")}?start=${code}` };
  }
  const address = email(body, "address", "Email"), label = text(body, "label", "Name", 60);
  const [c] = await db.q<any>("insert into channels (agency_id, kind, role, label, address) values ($1,'email',$2,$3,$4) on conflict do nothing returning id", [m.agencyId, role(body), label, address]);
  if (!c) throw new ApiError(409, "exists", "This address is already on the list.", "Remove it first if you want to change its role.");
  return { id: c.id };
});
