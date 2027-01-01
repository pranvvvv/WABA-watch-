import { expect, it } from "vitest";
import { world } from "./helpers";
/** Slow, so only when asked for: LOAD=1 npx vitest run tests/load.test.ts */
it.skipIf(!process.env.LOAD)("checks 1,600 numbers on time", async () => {
  const w = await world(); let calls = 0;
  const a = await w.agency(); await w.db.q("update subscriptions set plan='agency', status='active', extra_numbers=5000, current_period_end='2030-01-01' where agency_id=$1", [a.id]);
  for (let i = 0; i < 1600; i++) await w.connected(`10229${1000000000 + i}`, {}, a);
  const meta = w.ctx.meta as any, f = meta.f ?? meta.fetch ?? meta._fetch; const key = ["f", "fetch", "_fetch", "http"].find((k) => typeof meta[k] === "function");
  if (key && f) meta[key] = (...x: unknown[]) => { calls++; return f(...x); };
  const runs: [number, number][] = [];
  for (let m = 0; m < 25; m++) { const t = Date.now(), c = calls; await w.run(1); runs.push([Date.now() - t, calls - c]); }
  const [r] = await w.db.q<any>("select count(*) filter (where last_check_ok_at > $1)::int fresh, count(*)::int n, min(last_check_ok_at) oldest from numbers", [new Date(w.ctx.now().getTime() - 15 * 60_000)]);
  console.log(JSON.stringify({ ...r, now: w.ctx.now(), slowest: Math.max(...runs.map((x) => x[0])), mostCalls: Math.max(...runs.map((x) => x[1])), runs }));
  expect(r.fresh).toBe(r.n); await w.db.close();
}, 590_000);
