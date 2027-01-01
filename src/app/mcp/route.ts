import { mode } from "@/lib/config";
import { redact } from "@/lib/crypto";
import { handleMcp } from "@/lib/server/mcp";
export const dynamic = "force-dynamic";
/** The MCP server for customers' own AI tools. */
export async function POST(req: Request) {
  if (mode() === "unconfigured") return new Response(null, { status: 503 });
  try { return await handleMcp(req); } catch (e) { console.error("mcp", redact(String((e as Error)?.stack ?? e))); return new Response(null, { status: 500 }); }
}
