/** Local mode has no Vercel schedule, so the dev server runs the poller itself. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { isLocal } = await import("./lib/config");
  if (!isLocal() || process.env.NEXT_PHASE === "phase-production-build") return;
  const { getCtx } = await import("./lib/server/ctx");
  const { tick } = await import("./lib/engine/poller");
  let busy = false;
  setInterval(async () => {
    if (busy) return;
    busy = true;
    try { await tick(await getCtx()); } catch (e) { console.error("local poller:", (e as Error).message); } finally { busy = false; }
  }, 15_000).unref();
}
