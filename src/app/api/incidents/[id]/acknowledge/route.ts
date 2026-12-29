import { assertVisible, route } from "@/lib/server/api";
import { getDb } from "@/lib/db";
import { acknowledge } from "@/lib/engine/incidents";
export const POST = route(async ({ m, id }) => {
  await assertVisible(m, "incidents", id);
  const db = await getDb();
  await db.tx((q) => acknowledge(q, id, m.name, new Date()));
});
