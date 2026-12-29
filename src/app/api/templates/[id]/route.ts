import { assertVisible, route } from "@/lib/server/api";
import { getDb } from "@/lib/db";
export const PATCH = route(async ({ m, id, body }) => {
  await assertVisible(m, "templates", id);
  await (await getDb()).q("update templates set important=$2 where id=$1", [id, body.important === true]);
});
