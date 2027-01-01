import { ApiError, assertVisible, notFound, planLimit, route } from "@/lib/server/api";
import { getCtx } from "@/lib/server/ctx";
import { audit } from "@/lib/server/ops";
import { approveReport, sendReport } from "@/lib/engine/reports";
import { deliverMail } from "@/lib/engine/mail";

export const POST = route(async ({ m, id, body }) => {
  await assertVisible(m, "reports", id);
  if (!m.plan.reports) throw planLimit("Client reports come with the Solo and Agency plans.");
  const ctx = await getCtx(), now = ctx.now();
  if (body.action === "approve") {
    if (!(await ctx.db.tx((q) => approveReport(q, id, m.name, now)))) throw new ApiError(409, "not_draft", "This report was already approved.", "Reload the page.");
  } else if (body.action === "send") {
    const to = await ctx.db.tx((q) => sendReport(q, id, now));
    if (!to) throw new ApiError(409, "not_approved", "Approve the report first.", "Read it through, then press Approve.");
    await audit(ctx.db, m, "report.sent", id);
    await deliverMail(ctx);
    return { to };
  } else if (body.action === "reopen") {
    if (!(await ctx.db.q("update reports set state='draft', approved_by=null, approved_at=null where id=$1 and state='approved' returning 1", [id])).length) throw notFound();
  } else throw new ApiError(400, "bad_action", "Unknown action.", "Reload the page and try again.");
});
/** The agency's own words at the top, while it is still a draft. */
export const PATCH = route(async ({ m, id, body }) => {
  await assertVisible(m, "reports", id);
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 1500) : "";
  if (!(await (await getCtx()).db.q("update reports set note=$2 where id=$1 and state='draft' returning 1", [id, note])).length) throw new ApiError(409, "not_draft", "This report is no longer a draft.", "Reopen it to change the note.");
});
