import { ApiError, route, text } from "@/lib/server/api";
import { getDb } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/crypto";
import { audit, noticeOwners } from "@/lib/server/ops";

/** The key is shown once. We keep only its hash. */
export const POST = route(async ({ m, body }) => {
  const name = text(body, "name", "Name", 60), db = await getDb();
  const [{ n }] = await db.q<{ n: number }>("select count(*)::int n from api_keys where agency_id=$1 and user_id=$2 and client_id is null", [m.agencyId, m.userId]);
  if (n >= 10) throw new ApiError(409, "too_many_keys", "You already have 10 keys.", "Delete one you no longer use.");
  const key = `ww_${randomToken(32)}`;
  await db.tx(async (q) => {
    const [k] = await q.q<{ id: string }>("insert into api_keys (agency_id, user_id, name, key_hash, hint, can_write) values ($1,$2,$3,$4,$5,$6) returning id", [m.agencyId, m.userId, name, sha256(key), key.slice(-4), body.write === true]);
    await audit(q, m, "key.created", k.id);
    await noticeOwners(q, m, `key:${k.id}`, "A new key for AI tools", `${m.name} made a key named "${name}" that lets an AI tool read your clients' status${body.write === true ? " and make changes" : ""}.`);
  });
  return { key };
});
