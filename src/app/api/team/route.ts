import { ApiError, email, planLimit, route } from "@/lib/server/api";
import { throttle } from "@/lib/server/api";
import { getCtx } from "@/lib/server/ctx";
import { audit } from "@/lib/server/ops";
import { queueMail, deliverMail } from "@/lib/engine/mail";

export const POST = route(async ({ m, body }) => {
  const to = email(body, "email", "Email"), role = body.role;
  if (!["owner", "technician", "viewer"].includes(role)) throw new ApiError(400, "bad_role", "Pick a role.", "Choose owner, technician or viewer.");
  await throttle(`invite:${m.agencyId}`, 20, 86_400);
  const ctx = await getCtx(), now = ctx.now();
  await ctx.db.tx(async (q) => {
    await q.q("select 1 from agencies where id=$1 for update", [m.agencyId]);
    if ((await q.q("select 1 from members where agency_id=$1 and lower(email)=$2", [m.agencyId, to])).length) throw new ApiError(409, "exists", "This person is already on your team.", "Change their role in the list.");
    const [{ n }] = await q.q<{ n: number }>("select (select count(*) from members where agency_id=$1)::int + (select count(*) from invites where agency_id=$1 and email<>$2 and expires_at > $3)::int n", [m.agencyId, to, now]);
    if (n >= m.plan.seats) throw planLimit(`Your ${m.plan.name} plan has ${m.plan.seats} seat${m.plan.seats === 1 ? "" : "s"}, and all are taken.`);
    await q.q("insert into invites (agency_id, email, role, invited_by, expires_at) values ($1,$2,$3,$4,$5) on conflict (agency_id, email) do update set role=excluded.role, invited_by=excluded.invited_by, expires_at=excluded.expires_at", [m.agencyId, to, role, m.name, new Date(now.getTime() + 7 * 86_400_000)]);
    await queueMail(q, m.agencyId, `invite:${now.getTime()}`, to, { subject: `${m.name} invites you to ${m.agency} on WABA Watch`, text: `${m.name} wants you to help watch ${m.agency}'s WhatsApp numbers.\n\nSign in with this email address, ${to}, and choose Join. The invitation works for 7 days.`, buttons: [{ text: "Sign in", url: "{app}/sign-in" }] }, now);
    await audit(q, m, `invited:${role}`, to);
  });
  await deliverMail(ctx);
}, { owner: true });
