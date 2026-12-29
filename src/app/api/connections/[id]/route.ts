import { assertVisible, notFound, route } from "@/lib/server/api";
import { getCtx } from "@/lib/server/ctx";
import { disconnect } from "@/lib/engine/connect";
import { getConnectionView } from "@/lib/server/queries";

export const GET = route(async ({ m, id }) => {
  const c = await getConnectionView(m, id);
  if (!c) throw notFound();
  return c;
});
export const DELETE = route(async ({ m, id }) => {
  await assertVisible(m, "connections", id);
  await disconnect(await getCtx(), id, m.name);
});
