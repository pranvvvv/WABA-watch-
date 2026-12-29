import { ApiError, assertVisible, route } from "@/lib/server/api";
import { getCtx } from "@/lib/server/ctx";
import { sendTestAlert } from "@/lib/engine/connect";
export const POST = route(async ({ m, id }) => {
  await assertVisible(m, "connections", id);
  const r = await sendTestAlert(await getCtx(), id);
  if (!r.ok) throw new ApiError(409, "test_failed", "The test alert wasn't sent.", r.error!);
  return r;
});
