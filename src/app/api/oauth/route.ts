import { ApiError, route, throttle } from "@/lib/server/api";
import { getDb } from "@/lib/db";
import { answer, approve, readAsk } from "@/lib/server/oauth";
import { audit, noticeOwners } from "@/lib/server/ops";

/** The person's answer on the connect page. Returns where the browser goes next. */
export const POST = route(async ({ m, body }) => {
  await throttle(`oauth-ask:${m.userId}`, 30, 3600);
  const db = await getDb(), a = await readAsk(db, body.ask && typeof body.ask === "object" ? body.ask : {});
  if ("problem" in a) throw new ApiError(400, "bad_request", "We can't connect this app.", a.problem);
  if (body.allow !== true) return { to: answer(a, { error: "access_denied", error_description: "The person said no." }) };
  const write = body.write === true, to = await approve(db, m, a, write);
  await audit(db, m, `app.connected:${a.client.name}`, a.client.id);
  await noticeOwners(db, m, `app:${crypto.randomUUID()}`, `${a.client.name} was connected`, `${m.name} connected ${a.client.name} to WABA Watch. It can read your clients' status${write ? " and make changes" : ""}.`);
  return { to };
});
