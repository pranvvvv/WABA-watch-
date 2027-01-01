import { billingReady, readEvent, verifyDodo } from "@/lib/billing/dodo";
import { redact } from "@/lib/crypto";
import { getDb } from "@/lib/db";
import { applyBilling } from "@/lib/engine/billing";

export async function POST(req: Request) {
  if (!billingReady()) return new Response(null, { status: 503 });
  if (Number(req.headers.get("content-length") ?? 0) > 1_000_000) return new Response(null, { status: 413 });
  const raw = await req.text(), now = new Date();
  if (!verifyDodo(req.headers, raw, now)) return new Response(null, { status: 401 });
  try {
    const e = readEvent(req.headers.get("webhook-id")!, JSON.parse(raw));
    if (e) await (await getDb()).tx((q) => applyBilling(q, e, now));
    return new Response();
  } catch (e) {
    // An error answer makes Dodo send it again.
    console.error("dodo webhook", redact(String((e as Error)?.message ?? e)));
    return new Response(null, { status: 500 });
  }
}
