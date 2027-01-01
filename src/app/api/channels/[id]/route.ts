import { ApiError, assertVisible, route, throttle } from "@/lib/server/api";
import { getCtx } from "@/lib/server/ctx";
import { deliver, queueTest } from "@/lib/engine/notify";

export const DELETE = route(async ({ m, id }) => {
  await assertVisible(m, "channels", id);
  await (await getCtx()).db.tx(async (q) => {
    const [c] = await q.q<{ secret_id: string | null }>("delete from channels where id=$1 returning secret_id", [id]);
    if (c?.secret_id) await q.q("delete from vault.secrets where id=$1", [c.secret_id]);
  });
});
/** Sends a test alert. */
export const POST = route(async ({ m, id }) => {
  await assertVisible(m, "channels", id);
  await throttle(`test:${m.agencyId}`, 20, 3600);
  const ctx = await getCtx();
  const n = await queueTest(ctx.db, m.agencyId, id, "This is what an alert from WABA Watch looks like.", ctx.now());
  await deliver(ctx, [n]);
  const [r] = await ctx.db.q<any>("select state, simulated, last_error from notifications where id=$1", [n]);
  if (r.state !== "accepted") throw new ApiError(502, "not_delivered", "The test didn't get through.", r.last_error ? `The service said: ${r.last_error}` : "Try again in a minute.");
  return { simulated: r.simulated };
});
