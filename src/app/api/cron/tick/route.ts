import { need } from "@/lib/config";
import { redact, safeEqual } from "@/lib/crypto";
import { getCtx } from "@/lib/server/ctx";
import { keepTelegramLinked } from "@/lib/server/telegram";
import { tick } from "@/lib/engine/poller";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** Called every minute by the Worker's own schedule, which sends CRON_SECRET as a bearer token. */
export async function GET(req: Request) {
  if (!safeEqual(req.headers.get("authorization") ?? "", `Bearer ${need("CRON_SECRET")}`)) return new Response("Unauthorized", { status: 401 });
  try {
    const ctx = await getCtx(), stats = await tick(ctx);
    await keepTelegramLinked(ctx.db);
    // The outside watchdog warns the founder when these pings stop.
    if (process.env.HEALTHCHECK_URL) await fetch(process.env.HEALTHCHECK_URL, { signal: AbortSignal.timeout(5000) }).catch(() => {});
    return Response.json(stats);
  } catch (e) {
    console.error("tick", redact(String((e as Error)?.stack ?? e)));
    return new Response("Tick failed", { status: 500 });
  }
}
