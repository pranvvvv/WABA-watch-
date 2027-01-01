import { mode } from "@/lib/config";
import { getDb } from "@/lib/db";
import { redact } from "@/lib/crypto";

export const dynamic = "force-dynamic";
/** For an outside uptime check. Says whether the database answers and nothing about customers. */
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  if (mode() === "unconfigured") return Response.json({ ok: false, database: "not set up" }, { status: 503, headers });
  try {
    const db = await getDb();
    const read = async () => String((await db.q<{ pings: string }>("select pings from heartbeat where id=1"))[0]?.pings);
    const before = await read();
    const [w] = await db.q<{ pings: string }>("update heartbeat set pings=pings+1 where id=1 returning pings");
    // Old answers would hide problems, so a caching link counts as broken.
    if ((await read()) === before && String(w.pings) !== before) return Response.json({ ok: false, database: "answers are cached: turn caching off in Hyperdrive" }, { status: 503, headers });
    return Response.json({ ok: true, database: "ok" }, { headers });
  } catch (e) {
    // The code names the kind of failure (wrong password, unknown host) without the address or the password.
    console.error("health", redact(String((e as Error)?.message ?? e)));
    return Response.json({ ok: false, database: String((e as any)?.code ?? "error").slice(0, 40) }, { status: 503, headers });
  }
}
