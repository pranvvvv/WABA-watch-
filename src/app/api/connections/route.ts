import { after } from "next/server";
import { ApiError, assertVisible, notFound, numeric, route, text } from "@/lib/server/api";
import { getCtx } from "@/lib/server/ctx";
import { connect, firstRead } from "@/lib/engine/connect";

export const maxDuration = 60;
export const POST = route(async ({ m, body }) => {
  const clientId = text(body, "clientId", "Client");
  if (!/^[0-9a-f-]{36}$/i.test(clientId)) throw notFound();
  await assertVisible(m, "clients", clientId);
  const input = { appId: numeric(body, "appId", "App ID"), appSecret: text(body, "appSecret", "App secret"), token: text(body, "token", "Token", 1000), wabaId: numeric(body, "wabaId", "WhatsApp Business account ID") };
  const ctx = await getCtx();
  const [c] = await ctx.db.q<any>("select agreement_accepted_at from clients where id=$1", [clientId]);
  if (!c.agreement_accepted_at) throw new ApiError(409, "agreement_needed", "The client hasn't accepted the agreement yet.", "Send them the agreement link again. You can connect the number once they accept.");
  const [dup] = await ctx.db.q("select 1 from connections where agency_id=$1 and waba_id=$2", [m.agencyId, input.wabaId]);
  if (dup) throw new ApiError(409, "already_connected", "This WhatsApp account is already connected.", "Open it from the client list. To change its token, choose Replace token.");
  const r = await connect(ctx, { agencyId: m.agencyId, clientId, actor: m.name }, input);
  if (r.connectionId) after(() => firstRead(ctx, r.connectionId!).catch(() => {}));
  return r;
});
