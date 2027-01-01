import type { Q } from "../db";
/** Counts one use. False when `max` was already reached in this window. */
export async function allow(q: Q, key: string, max: number, seconds: number, now = Date.now()): Promise<boolean> {
  const slot = Math.floor(now / 1000 / seconds) * seconds;
  const [r] = await q.q<{ n: number }>("insert into rate_limits (key, slot, n) values ($1,$2,1) on conflict (key, slot) do update set n=rate_limits.n+1 returning n", [key, slot]);
  return r.n <= max;
}
export const clientIp = (h: Headers) => h.get("cf-connecting-ip") ?? h.get("x-real-ip") ?? "unknown";
