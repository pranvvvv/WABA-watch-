import { after } from "next/server";
import { redact } from "@/lib/crypto";
import { getCtx } from "@/lib/server/ctx";
import { getDb } from "@/lib/db";
import { MAX_BODY, processEvents, receive, verifyChallenge } from "@/lib/engine/webhooks";
import { deliver } from "@/lib/engine/notify";

export const maxDuration = 60;
type P = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: P) {
  const answer = await verifyChallenge(await getDb(), (await params).id, new URL(req.url).searchParams);
  return answer === null ? new Response("Forbidden", { status: 403 }) : new Response(answer, { headers: { "Content-Type": "text/plain" } });
}

export async function POST(req: Request, { params }: P) {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return new Response(null, { status: 413 });
  try {
    const ctx = await getCtx();
    const r = await receive(ctx, (await params).id, Buffer.from(await req.arrayBuffer()), req.headers.get("x-hub-signature-256"));
    if (r.saved) after(async () => { await processEvents(ctx); await deliver(ctx); });
    return new Response(null, { status: r.status });
  } catch (e) {
    // 503 makes Meta keep the event and try again, for up to 7 days.
    console.error("webhook", redact(String((e as Error)?.message ?? e)));
    return new Response(null, { status: 503 });
  }
}
