import { route, text, email } from "@/lib/server/api";
import { listClients } from "@/lib/server/queries";
import { getCtx } from "@/lib/server/ctx";
import { randomToken } from "@/lib/crypto";
import { isLocal } from "@/lib/config";

export const GET = route(({ m }) => listClients(m));

export const POST = route(async ({ m, body }) => {
  const name = text(body, "name", "Client name", 80), contact = text(body, "contactName", "Contact name", 80), to = email(body, "contactEmail", "Contact email");
  const { db, send, appUrl } = await getCtx();
  const token = randomToken();
  const [c] = await db.q<{ id: string }>("insert into clients (agency_id, name, contact_name, contact_email, agreement_token) values ($1,$2,$3,$4,$5) returning id", [m.agencyId, name, contact, to, token]);
  await db.q("insert into audit_log (agency_id, actor, action, target) values ($1,$2,'client.created',$3)", [m.agencyId, m.name, c.id]);
  const agreementUrl = `${appUrl}/agreement/${token}`;
  let emailed = false;
  try {
    await send.email(to, {
      subject: `${m.agency} asks you to approve WhatsApp monitoring`,
      text: `Hi ${contact.split(" ")[0]},\n\n${m.agency} wants to watch the health of ${name}'s WhatsApp number, so problems are caught early. It can't read or send messages.\n\nPlease read the short agreement and accept it if you are happy with it.`,
      buttons: [{ text: "Read the agreement", url: agreementUrl }],
    }, `agreement-${c.id}`);
    emailed = !isLocal();
  } catch { /* The page shows the link, so a failed email doesn't block anyone. */ }
  return { id: c.id, agreementUrl, emailed };
});
