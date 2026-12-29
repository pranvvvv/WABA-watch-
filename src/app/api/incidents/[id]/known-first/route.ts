import { assertVisible, route } from "@/lib/server/api";
import { getDb } from "@/lib/db";
import { answerKnownFirst } from "@/lib/engine/incidents";
export const POST = route(async ({ m, id, body }) => {
  await assertVisible(m, "incidents", id);
  const db = await getDb();
  await db.tx((q) => answerKnownFirst(q, id, body.yes === true, m.name, new Date()));
});
