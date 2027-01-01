import { notFound, route } from "@/lib/server/api";
import { getDb } from "@/lib/db";
import { audit } from "@/lib/server/ops";
export const DELETE = route(async ({ m, id }) => {
  const db = await getDb();
  if (!(await db.q("delete from api_keys where id=$1 and agency_id=$2 and (user_id=$3 or $4) returning 1", [id, m.agencyId, m.userId, m.role === "owner"])).length) throw notFound();
  await audit(db, m, "key.deleted", id);
});
