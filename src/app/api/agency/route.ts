import { ApiError, planLimit, route, text } from "@/lib/server/api";
import { getDb } from "@/lib/db";
import { getCtx } from "@/lib/server/ctx";
import { disconnect } from "@/lib/engine/connect";
import { signOut } from "@/lib/server/session";

const hour = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const MAGIC: Record<string, (b: Buffer) => boolean> = {
  "image/png": (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10])),
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/webp": (b) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP",
};
/** Pictures only, checked by their first bytes. SVG is left out because it can carry scripts. */
function logo(v: unknown): string | null {
  if (!v) return null;
  const m = typeof v === "string" ? /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+=*)$/.exec(v) : null;
  const bytes = m && Buffer.from(m[2], "base64");
  if (!m || !bytes || !MAGIC[m[1]](bytes)) throw new ApiError(400, "bad_logo", "That file isn't a picture we can use.", "Use a PNG, JPEG or WebP file.");
  if (bytes.length > 200_000) throw new ApiError(400, "big_logo", "That picture is too large.", "Use one under 200 KB.");
  return v as string;
}

export const PATCH = route(async ({ m, body }) => {
  const db = await getDb();
  if ("accent" in body || "logo" in body) {
    if (!m.plan.branding) throw planLimit("Your own logo and colour come with the Agency plan.");
    const accent = body.accent ? String(body.accent).toLowerCase() : null;
    if (accent && !/^#[0-9a-f]{6}$/.test(accent)) throw new ApiError(400, "bad_color", "That isn't a colour we know.", "Write it like #1f6feb.");
    await db.q("update agencies set accent=$2, logo=$3 where id=$1", [m.agencyId, accent, logo(body.logo)]);
    return;
  }
  const name = text(body, "name", "Agency name", 80), tz = text(body, "timezone", "Time zone", 64), from = hour(body.quietFrom), to = hour(body.quietTo);
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); } catch { throw new ApiError(400, "bad_timezone", "That time zone isn't known.", "Pick one from the list."); }
  for (const h of [from, to]) if (h !== null && (!Number.isInteger(h) || h < 0 || h > 23)) throw new ApiError(400, "bad_hour", "Quiet hours need a full hour.", "Pick one from the list.");
  if ((from === null) !== (to === null)) throw new ApiError(400, "half_quiet", "Quiet hours need a start and an end.", "Pick both, or turn them off.");
  await db.q("update agencies set name=$2, timezone=$3, quiet_from=$4, quiet_to=$5 where id=$1", [m.agencyId, name, tz, from, to]);
}, { owner: true });

/** Closing the account erases everything, keys first. */
export const DELETE = route(async ({ m, body }) => {
  if (body.name !== m.agency) throw new ApiError(400, "name_mismatch", "The name doesn't match.", `Type ${m.agency} exactly.`);
  const ctx = await getCtx();
  const [s] = await ctx.db.q<any>("select status, cancel_at_period_end from subscriptions where agency_id=$1", [m.agencyId]);
  if (["active", "past_due"].includes(s.status) && !s.cancel_at_period_end) throw new ApiError(409, "still_paying", "Your subscription is still running.", "Cancel it under Billing first, so you aren't charged again.");
  for (const c of await ctx.db.q<{ id: string }>("select id from connections where agency_id=$1", [m.agencyId])) await disconnect(ctx, c.id, m.name);
  await ctx.db.q("delete from vault.secrets where id in (select secret_id from channels where agency_id=$1 and secret_id is not null)", [m.agencyId]);
  await ctx.db.q("delete from agencies where id=$1", [m.agencyId]);
  await signOut();
}, { owner: true });
