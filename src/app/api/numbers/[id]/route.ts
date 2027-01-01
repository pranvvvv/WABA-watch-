import { assertVisible, planLimit, route } from "@/lib/server/api";
import { getDb } from "@/lib/db";
import { enforceNumbers } from "@/lib/engine/billing";
/** "Watch this one instead": it goes to the front of the line, and the last one in line is paused if there is no room. */
export const POST = route(async ({ m, id }) => {
  await assertVisible(m, "numbers", id);
  if (m.plan.numbers < 1) throw planLimit("Your plan has no room for a number.");
  const now = new Date();
  const r = await (await getDb()).tx(async (q) => { await q.q("update numbers set chosen_at=$2 where id=$1", [id, now]); return enforceNumbers(q, m.agencyId, now); });
  return { paused: r.paused };
}, { owner: true });
