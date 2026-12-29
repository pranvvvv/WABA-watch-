import { assertVisible, route } from "@/lib/server/api";
import { getCtx } from "@/lib/server/ctx";
import { disconnect } from "@/lib/engine/connect";

export const DELETE = route(async ({ m, id }) => {
  await assertVisible(m, "clients", id);
  const ctx = await getCtx();
  for (const c of await ctx.db.q<{ id: string }>("select id from connections where client_id=$1", [id])) await disconnect(ctx, c.id, m.name);
  await ctx.db.q("delete from clients where id=$1", [id]);
  await ctx.db.q("insert into audit_log (agency_id, actor, action, target) values ($1,$2,'client.deleted',$3)", [m.agencyId, m.name, id]);
});
