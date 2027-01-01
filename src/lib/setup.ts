import type { Q } from "./db";
import { telegramReady } from "./config";
import { META } from "./rules";
import type { Member } from "./server/session";

export interface GuideStep { title: string; why?: string; do: string[]; link?: { label: string; href: string }; copy?: { label: string; value: string }[]; trouble?: string }

/**
 * What to press in Meta, in order. Names follow Meta's documentation of December 2026.
 * The connect page and the AI tools both read this list, so they can't drift apart.
 */
export function metaGuide(client: string, appUrl: string): GuideStep[] {
  return [
    { title: "Open the right business portfolio", why: "Everything below happens inside the client's own Meta business, so it stays theirs.",
      do: [`Ask ${client} to add you as a person with full control in Business settings, under Users, People. If they prefer, share your screen and let them press the buttons.`, `Check that ${client}'s name is shown in the menu at the top left.`],
      link: { label: "Open Business settings", href: "https://business.facebook.com/settings" }, trouble: "If you don't see Business settings, the client has not given you access yet." },
    { title: "Create the monitor app", why: "A separate app keeps the live bot untouched.",
      do: ["Press Create app.", `Name it “${client} monitor” and enter your email address.`, "Choose the use case “Connect with customers through WhatsApp”, then press Next.", `Pick ${client}'s business portfolio, then press Next and Create app.`],
      link: { label: "Open Meta for Developers", href: META.apps }, trouble: "The first time, Meta asks you to register as a developer. That is free and takes a minute." },
    { title: "Fill in the app's basic settings", do: ["In the app, open App settings, Basic.", "Paste the privacy policy address below and press Save changes.", "Keep this page open. You need the App ID and the App secret from it at the end."], copy: [{ label: "Privacy policy URL", value: `${appUrl}/privacy` }] },
    { title: "Require the app secret", why: "A stolen token is then useless on its own.", do: ["Open App settings, Advanced.", "In the Security section, turn on Require App Secret and save."] },
    { title: "Publish the app", why: "Meta holds back some notices from apps that are still in development.", do: ["Open Publish in the menu on the left and publish the app. In older apps this is a switch from Development to Live at the top."] },
    { title: "Add a system user just for monitoring", why: "Its token isn't tied to a person, so it keeps working when someone leaves.",
      do: ["In Business settings, open Users, System users.", "Press Add. Name it “WABA Watch monitor” and choose the role Employee.", "Select it, press Assign assets, choose your new monitor app and turn on Manage app."],
      link: { label: "Open System users", href: META.systemUsers } },
    { title: "Let it see both WhatsApp accounts", why: "Meta has split this into two entries, and it needs both.",
      do: ["In Business settings, open Accounts, WhatsApp accounts, and select the client's account.", "Open the People tab, press Add people, choose “WABA Watch monitor” and give it partial access with the view options only.", "Do exactly the same under Accounts, Messaging accounts."],
      trouble: "If a check below says that Meta refused, it is nearly always because one of these two is missing." },
    { title: "Generate the token",
      do: ["Go back to System users, select “WABA Watch monitor” and press Generate token.", "Pick the monitor app.", "Choose the token expiration. Never means you don't have to come back. With 60 days, WABA Watch warns you when it stops working.", "Tick only whatsapp_business_management. Leave whatsapp_business_messaging off, or we will refuse the token.", "Copy the token at once. Meta shows it only this time."] },
    { title: "Find the account ID", do: ["In Business settings, open Accounts, Messaging accounts, and select the client's account.", "Copy the ID shown under its name. It is a long number."], trouble: "Meta also calls it WhatsApp Business account ID or WABA ID. It isn't the phone number ID." },
  ];
}

export interface SetupItem { key: string; title: string; detail: string; done: boolean; href: string; action: string; optional?: boolean }

/** Where this agency stands, from what is really stored. */
export async function setupItems(q: Q, m: Member): Promise<SetupItem[]> {
  const [r] = await q.q<any>(
    `select (select count(*) from channels where agency_id=$1 and role='primary' and kind<>'webhook')::int prim,
      exists(select 1 from channels where agency_id=$1 and role='primary' and kind='telegram') tg,
      exists(select 1 from channels where agency_id=$1 and kind<>'webhook' and last_test_ok) tested,
      exists(select 1 from channels where agency_id=$1 and role='backup') backup, exists(select 1 from channels where agency_id=$1 and kind='webhook') hook,
      (select quiet_from is not null from agencies where id=$1) quiet, exists(select 1 from clients where agency_id=$1) client,
      exists(select 1 from clients where agency_id=$1 and agreement_accepted_at is not null) agreed, exists(select 1 from connections where agency_id=$1) conn,
      (select id from connections where agency_id=$1 and (last_webhook_at is null or test_alert_at is null) order by created_at limit 1) unfinished,
      exists(select 1 from connections where agency_id=$1 and last_webhook_at is not null and test_alert_at is not null) complete,
      (select id from clients c where agency_id=$1 and not exists (select 1 from connections where client_id=c.id) order by agreement_accepted_at nulls last, created_at limit 1) next_client,
      (select count(*) from members where agency_id=$1)::int + (select count(*) from invites where agency_id=$1)::int team, exists(select 1 from api_keys where agency_id=$1) keys,
      (select status in ('active','past_due') from subscriptions where agency_id=$1) paid`, [m.agencyId]);
  const nextConnect = r.next_client ? `/connect/new?client=${r.next_client}` : "/connect";
  const item = (key: string, title: string, detail: string, done: boolean, href: string, action: string, optional = false): SetupItem => ({ key, title, detail, done, href, action, optional });
  return [
    ...(telegramReady() ? [item("telegram", "Get alerts on Telegram", "The fastest way to hear about a problem. You press one link and then Start.", r.tg, "/settings#alerts", "Link Telegram")] : [item("email", "Choose who gets alerts", "Your own email address is already on the list. Add anyone else who should hear first.", r.prim > 0, "/settings#alerts", "Add a contact")]),
    item("test", "Send yourself a test alert", "Make sure an alert really reaches you before you need one.", r.tested, "/settings#alerts", "Send a test"),
    item("backup", "Name a backup contact", m.plan.backup ? "They are alerted when nobody answers a critical alert within 15 minutes." : "Comes with the Solo and Agency plans.", r.backup, m.plan.backup ? "/settings#alerts" : "/settings/billing", m.plan.backup ? "Add a backup" : "See plans"),
    item("client", "Add your first client", "We email them a short agreement to accept. Meta requires it.", r.client, "/connect", "Add a client"),
    item("agreement", "Have the agreement accepted", "It takes your client about a minute. You can send the link again if it got lost.", r.agreed, nextConnect, "See the link"),
    item("connect", "Connect their WhatsApp account", "Nine small steps in Meta, each one explained on the page. About 15 minutes.", r.conn, nextConnect, "Open the guide"),
    item("checks", "Finish the four checks", "The last two are a test notice from Meta and a real alert to you.", r.complete, r.unfinished ? `/connect/${r.unfinished}` : nextConnect, "Finish"),
    item("quiet", "Set quiet hours", "Warnings wait until morning. Critical alerts always come through.", r.quiet, "/settings#agency", "Set hours", true),
    item("team", "Invite your team", m.plan.seats > 1 ? `Your plan has ${m.plan.seats} seats. Viewers can look but not change anything.` : "More seats come with the Agency plan.", r.team > 1, m.plan.seats > 1 ? "/settings/team" : "/settings/billing", m.plan.seats > 1 ? "Invite" : "See plans", true),
    item("webhook", "Send alerts to n8n or Make", m.plan.webhook ? "Paste a webhook address and every alert goes there too." : "Comes with the Solo and Agency plans.", r.hook, m.plan.webhook ? "/settings/tools#webhook" : "/settings/billing", m.plan.webhook ? "Add a webhook" : "See plans", true),
    item("ai", "Connect your AI tools", "Ask Claude, ChatGPT or Cursor which clients need you. Connect by signing in.", r.keys, "/settings/tools", "Connect a tool", true),
    item("plan", "Choose a plan", "Your trial includes everything in Agency. Nothing is charged by itself.", !!r.paid, "/settings/billing", "See plans", true),
  ];
}
