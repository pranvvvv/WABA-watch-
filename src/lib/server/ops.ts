import { isLocal } from "../config";
import { randomToken } from "../crypto";
import type { Q } from "../db";
import { queueMail } from "../engine/mail";
import { quietUntil } from "../engine/notify";
import type { Ctx } from "../engine/types";
import { ApiError, assertVisible, email, text, throttle } from "./api";
import type { Member } from "./session";

export const audit = (q: Q, m: Pick<Member, "agencyId" | "name">, action: string, target: string) => q.q("insert into audit_log (agency_id, actor, action, target) values ($1,$2,$3,$4)", [m.agencyId, m.name, action, target]);

/** Tells the owners about something sensitive that somebody else did. */
export async function noticeOwners(q: Q, m: Member, key: string, subject: string, body: string) {
  if (m.role !== "owner") await queueMail(q, m.agencyId, key, "owners", { subject, text: `${body}\n\nIf you didn't expect this, open Settings and check who is on your team.`, buttons: [{ text: "Open settings", url: "{app}/settings" }] }, new Date());
}

export async function createClient(ctx: Ctx, m: Member, body: any): Promise<{ id: string; agreementUrl: string; emailed: boolean }> {
  const name = text(body, "name", "Client name", 80), contact = text(body, "contactName", "Contact name", 80), to = email(body, "contactEmail", "Contact email");
  await throttle(`client:${m.agencyId}`, 30, 3600);
  const token = randomToken();
  const [c] = await ctx.db.q<{ id: string }>("insert into clients (agency_id, name, contact_name, contact_email, agreement_token) values ($1,$2,$3,$4,$5) returning id", [m.agencyId, name, contact, to, token]);
  await audit(ctx.db, m, "client.created", c.id);
  return { id: c.id, ...(await mailAgreement(ctx, m, { id: c.id, name, contact, to, token })) };
}
async function mailAgreement(ctx: Ctx, m: Member, c: { id: string; name: string; contact: string; to: string; token: string }) {
  const agreementUrl = `${ctx.appUrl}/agreement/${c.token}`;
  try {
    await ctx.send.email(c.to, {
      subject: `${m.agency} asks you to approve WhatsApp monitoring`,
      text: `Hi ${c.contact.split(" ")[0]},\n\n${m.agency} wants to watch the health of ${c.name}'s WhatsApp number, so problems are caught early. It can't read or send messages.\n\nPlease read the short agreement and accept it if you are happy with it.`,
      buttons: [{ text: "Read the agreement", url: agreementUrl }],
    }, `agreement-${c.id}-${Math.floor(Date.now() / 60_000)}`);
    return { agreementUrl, emailed: !isLocal() };
  } catch { return { agreementUrl, emailed: false }; /* The page shows the link, so a failed email doesn't block anyone. */ }
}
export async function resendAgreement(ctx: Ctx, m: Member, id: string) {
  await assertVisible(m, "clients", id);
  await throttle(`agreement:${id}`, 3, 3600);
  const [c] = await ctx.db.q<any>("select * from clients where id=$1", [id]);
  if (c.agreement_accepted_at) throw new ApiError(409, "accepted", "The agreement is already accepted.", "You can connect the number now.");
  const r = await mailAgreement(ctx, m, { id, name: c.name, contact: c.contact_name, to: c.contact_email, token: c.agreement_token });
  if (!r.emailed && !isLocal()) throw new ApiError(502, "not_sent", "The email could not be sent.", "Copy the link below and send it yourself.");
  return r;
}

/** Planned work: alerts wait until it is over, except bans. */
export async function muteClient(ctx: Ctx, m: Member, id: string, hours: number) {
  await assertVisible(m, "clients", id);
  if (!Number.isFinite(hours) || hours < 0 || hours > 72) throw new ApiError(400, "bad_hours", "Choose between 1 and 72 hours.", "Use a shorter time and extend it if you need to.");
  const until = hours ? new Date(ctx.now().getTime() + hours * 3_600_000) : null;
  await ctx.db.tx(async (q) => {
    await q.q("update clients set muted_until=$2, muted_by=$3 where id=$1", [id, until, until ? m.name : null]);
    // Ending early lets the waiting alerts go at once.
    if (!until) {
      const [a] = await q.q<any>("select timezone, quiet_from, quiet_to from agencies where id=$1", [m.agencyId]), now = ctx.now();
      await q.q("update notifications n set next_attempt_at=case when i.severity='critical' then $2::timestamptz else $3::timestamptz end from incidents i where i.id=n.incident_id and i.client_id=$1 and n.state='queued' and n.attempts=0 and n.next_attempt_at > $2", [id, now, quietUntil(now, a.timezone, a.quiet_from, a.quiet_to)]);
    }
    await audit(q, m, until ? "client.muted" : "client.unmuted", id);
  });
  return { until };
}
