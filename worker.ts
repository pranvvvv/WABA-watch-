// @ts-ignore Written by `opennextjs-cloudflare build`.
import app from "./.open-next/worker.js";

interface Env { APP_URL?: string; CRON_SECRET?: string; DATABASE_URL?: string; HYPERDRIVE?: unknown }

export default {
  fetch: app.fetch,
  /** Every minute. Goes through the same guarded route an outside scheduler would use. */
  async scheduled(_: unknown, env: Env, ctx: unknown) {
    if (!(env.HYPERDRIVE || env.DATABASE_URL) || !env.CRON_SECRET || !env.APP_URL) return;
    const r: Response = await app.fetch(new Request(`${env.APP_URL}/api/cron/tick`, { headers: { authorization: `Bearer ${env.CRON_SECRET}` } }), env, ctx);
    if (!r.ok) throw new Error(`Monitoring run failed with ${r.status}`);
    await r.text();
  },
};
