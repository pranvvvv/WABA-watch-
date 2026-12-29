import { ApiError, assertVisible, route } from "@/lib/server/api";
import { getCtx } from "@/lib/server/ctx";
import { deliver, queueTest } from "@/lib/engine/notify";

export const DELETE = route(async ({ m, id }) => {
  await assertVisible(m, "channels", id);
  await (await getCtx()).db.q("delete from channels where id=$1", [id]);
});
/** Sends a test alert. */
export const POST = route(async ({ m, id }) => {
  await assertVisible(m, "channels", id);
  const ctx = await getCtx();
  const n = await queueTest(ctx.db, m.agencyId, id, "This is what an alert from WABA Watch looks like.", ctx.now());
  await deliver(ctx, [n]);
  const [r] = await ctx.db.q<any>("select state, simulated, last_error from notifications where id=$1", [n]);
  if (r.state !== "accepted") throw new ApiError(502, "not_delivered", "The test didn't get through.", r.last_error ? `The service said: ${r.last_error}` : "Try again in a minute.");
  return { simulated: r.simulated };
});
