import { assertVisible, route } from "@/lib/server/api";
import { getCtx } from "@/lib/server/ctx";
import { verify } from "@/lib/engine/connect";
export const maxDuration = 60;
export const POST = route(async ({ m, id }) => { await assertVisible(m, "connections", id); return verify(await getCtx(), id); });
