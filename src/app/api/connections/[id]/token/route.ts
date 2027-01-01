import { assertVisible, route, throttle, text } from "@/lib/server/api";
import { getCtx } from "@/lib/server/ctx";
import { replaceToken } from "@/lib/engine/connect";
export const maxDuration = 60;
export const PUT = route(async ({ m, id, body }) => {
  await assertVisible(m, "connections", id); await throttle(`check:${id}`, 30, 3600);
  return replaceToken(await getCtx(), id, text(body, "token", "Token", 1000), m.name);
});
