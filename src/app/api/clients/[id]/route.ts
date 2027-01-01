import { ApiError, assertVisible, email, route, text } from "@/lib/server/api";
import { getCtx } from "@/lib/server/ctx";
import { audit, muteClient, resendAgreement } from "@/lib/server/ops";
import { disconnect } from "@/lib/engine/connect";

export const POST = route(async ({ m, id, body }) => {
  const ctx = await getCtx();
  if (body.action === "mute") return muteClient(ctx, m, id, Number(body.hours));
  if (body.action === "resend") return resendAgreement(ctx, m, id);
  throw new ApiError(400, "bad_action", "Unknown action.", "Reload the page and try again.");
});
export const PATCH = route(async ({ m, id, body }) => {
  await assertVisible(m, "clients", id);
  const drop = Number(body.deliveryDrop);
  if (!Number.isInteger(drop) || drop < 5 || drop > 80) throw new ApiError(400, "bad_drop", "Choose a drop between 5 and 80 points.", "20 suits most clients.");
  await (await getCtx()).db.q("update clients set name=$2, contact_name=$3, contact_email=$4, delivery_drop=$5, watch_silence=$6 where id=$1",
    [id, text(body, "name", "Client name", 80), text(body, "contactName", "Contact name", 80), email(body, "contactEmail", "Contact email"), drop, body.watchSilence !== false]);
});
export const DELETE = route(async ({ m, id }) => {
  await assertVisible(m, "clients", id);
  const ctx = await getCtx();
  for (const c of await ctx.db.q<{ id: string }>("select id from connections where client_id=$1", [id])) await disconnect(ctx, c.id, m.name);
  await ctx.db.q("delete from clients where id=$1", [id]);
  await audit(ctx.db, m, "client.deleted", id);
});
