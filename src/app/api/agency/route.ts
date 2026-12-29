import { ApiError, route, text } from "@/lib/server/api";
import { getDb } from "@/lib/db";
export const PATCH = route(async ({ m, body }) => {
  const name = text(body, "name", "Agency name", 80), tz = text(body, "timezone", "Time zone", 64);
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); } catch { throw new ApiError(400, "bad_timezone", "That time zone isn't known.", "Pick one from the list."); }
  await (await getDb()).q("update agencies set name=$2, timezone=$3 where id=$1", [m.agencyId, name, tz]);
});
