import { ApiError, notFound, route } from "@/lib/server/api";
import { getDb, type Q } from "@/lib/db";
import { audit } from "@/lib/server/ops";

async function keepOwner(q: Q, agencyId: string, id: string) {
  await q.q("select 1 from agencies where id=$1 for update", [agencyId]);
  if (!(await q.q("select 1 from members where agency_id=$1 and role='owner' and id<>$2", [agencyId, id])).length) throw new ApiError(409, "last_owner", "Your agency needs an owner.", "Make someone else owner first.");
}
export const PATCH = route(async ({ m, id, body }) => {
  if (!["owner", "technician", "viewer"].includes(body.role)) throw new ApiError(400, "bad_role", "Pick a role.", "Choose owner, technician or viewer.");
  await (await getDb()).tx(async (q) => {
    if (body.role !== "owner") await keepOwner(q, m.agencyId, id);
    if (!(await q.q("update members set role=$3 where id=$1 and agency_id=$2 returning 1", [id, m.agencyId, body.role])).length) throw notFound();
    await audit(q, m, `role:${body.role}`, id);
  });
}, { owner: true });
/** Removes a person or takes back an invitation. */
export const DELETE = route(async ({ m, id }) => {
  await (await getDb()).tx(async (q) => {
    if ((await q.q("delete from invites where id=$1 and agency_id=$2 returning 1", [id, m.agencyId])).length) return audit(q, m, "invite.withdrawn", id);
    await keepOwner(q, m.agencyId, id);
    if (!(await q.q("delete from members where id=$1 and agency_id=$2 returning 1", [id, m.agencyId])).length) throw notFound();
    await audit(q, m, "member.removed", id);
  });
}, { owner: true });
