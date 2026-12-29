import type { Severity } from "./engine/types";

/** The 16 rules and every word people read about them. Plain, one cause, one next step. */
export interface Copy { summary: string; effect: string; next: string; url: string }
export interface CopyInput { data: Record<string, any>; deadline: Date | null; tz: string }
interface Rule { key: string; name: string; severity: Severity; copy: (i: CopyInput) => Copy }

export const META = {
  support: "https://business.facebook.com/business-support-home",
  numbers: "https://business.facebook.com/wa/manage/phone-numbers/",
  templates: "https://business.facebook.com/wa/manage/message-templates/",
  limits: "https://business.facebook.com/latest/whatsapp_manager/messaging_limits",
  billing: "https://business.facebook.com/latest/billing_hub/payment_methods/",
  systemUsers: "https://business.facebook.com/settings/system-users",
  apps: "https://developers.facebook.com/apps/",
};

export const day = (d: Date, tz = "UTC") => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: tz }).format(d);
export const dayTime = (d: Date, tz: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: tz }).format(d);

const LIMITS: Record<string, string> = {
  TIER_50: "50", TIER_250: "250", TIER_1K: "1,000", TIER_2K: "2,000", TIER_10K: "10,000", TIER_100K: "100,000", TIER_UNLIMITED: "unlimited",
};
export const limitLabel = (t: string | null | undefined) => (t && LIMITS[t]) ?? "unknown";
export const limitRank = (t: string) => Object.keys(LIMITS).indexOf(t);

const RESTRICTIONS: Record<string, string> = {
  RESTRICTED_BIZ_INITIATED_MESSAGING: "starting new chats",
  RESTRICTED_CUSTOMER_INITIATED_MESSAGING: "replying to customers",
  RESTRICTED_ADD_PHONE_NUMBER_ACTION: "adding phone numbers",
  RESTRICTED_BIZ_INITIATED_AND_USER_INITIATED_CALLING: "making and receiving calls",
  RESTRICTED_BUSINESS_INITIATED_CALLING: "making calls",
  RESTRICTED_USER_INITIATED_CALLING: "receiving calls",
  RESTRICTED_USER_INITIATED_CALLING_CALL_BUTTON_HIDDEN: "showing the call button",
  RESTRICTED_UTILITY_TEMPLATES: "creating utility templates",
  RESTRICTED_DIRECT_SEND_UTILITY_TEMPLATES: "sending utility templates by Direct Send",
};
export const MESSAGING_RESTRICTIONS = ["RESTRICTED_BIZ_INITIATED_MESSAGING", "RESTRICTED_CUSTOMER_INITIATED_MESSAGING"];
const list = (a: string[]) => new Intl.ListFormat("en-GB", { type: "conjunction" }).format(a);
const restricted = (d: any) => list((d.types ?? []).map((t: string) => RESTRICTIONS[t] ?? "some actions"));
const until = (i: CopyInput) => (i.deadline ? ` until ${dayTime(i.deadline, i.tz)}` : "");
const where = (d: any) => ({ PHONE_NUMBER: "this number", WABA: "the whole WhatsApp account", BUSINESS: "the whole business portfolio" })[d.entity as string] ?? "this number";
const pct = (n: number) => `${Math.round(n * 100)}%`;
const fix = (d: any, fallback: string) => (d.meta?.solution ? `Meta suggests: ${d.meta.solution.replace(/\.?$/, ".")} ` : "") + fallback;

export const RULES: Record<number, Rule> = {
  1: { key: "ban_scheduled", name: "Ban scheduled", severity: "critical", copy: (i) => ({
    summary: i.deadline ? `Meta will disable this account on ${day(i.deadline)}.` : "Meta has scheduled this account to be disabled.",
    effect: "Still working: sending and receiving, until then.",
    next: "Open Business Support Home, read the violation and request a review. Meta says reviews typically take 24 to 48 hours.",
    url: META.support }) },
  2: { key: "account_disabled", name: "Account disabled", severity: "critical", copy: () => ({
    summary: "Meta has disabled this WhatsApp account.",
    effect: "Stopped: every number on this account can no longer send or receive.",
    next: "Open Business Support Home and request a review. Tell the client now, and give their customers another way to reach them.",
    url: META.support }) },
  3: { key: "messaging_restricted", name: "Messaging restricted", severity: "critical", copy: (i) => ({
    summary: `Meta has blocked ${restricted(i.data)}${until(i)}.`,
    effect: i.data.types?.length > 1 ? "Stopped: starting chats and replying." : i.data.types?.[0] === MESSAGING_RESTRICTIONS[1]
      ? "Stopped: replies to customers." : "Stopped: new chats. Still working: replies to customers who write first.",
    next: "Pause campaigns, then open Business Support Home to read the violation. Request a review if it looks wrong.",
    url: META.support }) },
  4: { key: "other_restriction", name: "Other restriction", severity: "warning", copy: (i) => ({
    summary: `Meta has blocked ${restricted(i.data)}${until(i)}.`,
    effect: "Still working: normal messages.",
    next: "Open Business Support Home to see why, and avoid the blocked action until it lifts.",
    url: META.support }) },
  5: { key: "policy_violation", name: "Policy violation", severity: "warning", copy: (i) => ({
    summary: `Meta recorded a policy violation${i.data.violation ? ` (${String(i.data.violation).toLowerCase().replace(/_/g, " ")})` : ""}.`,
    effect: "Still working: sending and receiving. More violations can lead to a restriction or a ban.",
    next: "Open Business Support Home, find the message or template Meta objected to and stop using it.",
    url: META.support }) },
  6: { key: "account_gone", name: "Account deleted or offboarded", severity: "critical", copy: (i) => i.data.event === "ACCOUNT_OFFBOARDED" ? {
    summary: "This WhatsApp account was offboarded after a device change or re-registration.",
    effect: "Stopped: messages through the API.",
    next: "Ask the client whether someone re-registered the number on a phone, then reconnect the number in WhatsApp Manager.",
    url: META.numbers } : {
    summary: "This WhatsApp account was deleted in Meta.",
    effect: "Stopped: every number on this account.",
    next: "Ask the client who deleted it. If it was a mistake, contact Meta from Business Support Home straight away.",
    url: META.support } },
  7: { key: "number_blocked", name: "Number can't send", severity: "critical", copy: (i) => ({
    summary: `Meta is blocking messages from ${where(i.data)}.`,
    effect: "Stopped: sending messages.",
    next: fix(i.data, "Open the number in WhatsApp Manager and fix the problem shown there."),
    url: META.numbers }) },
  8: { key: "sending_limited", name: "Sending limited", severity: "warning", copy: (i) => ({
    summary: `Meta is limiting how much ${where(i.data)} can send.`,
    effect: "Still working: sending, at a reduced volume.",
    next: i.data.info ? `Meta says: ${i.data.info}` : "Open the number in WhatsApp Manager to see the reason for the limit.",
    url: META.numbers }) },
  9: { key: "quality_fell", name: "Quality fell", severity: "info", copy: (i) => i.data.quality === "RED" ? {
    summary: "This number's quality rating is now red (low).",
    effect: "Still working: sending and receiving. Low quality can lead to limits.",
    next: "Pause marketing messages for a few days and check which templates people are blocking or reporting.",
    url: META.numbers } : {
    summary: "This number's quality rating is now yellow (medium).",
    effect: "Still working: sending and receiving.",
    next: "Check recent campaigns for messages people may not have asked for.",
    url: META.numbers } },
  10: { key: "limit_fell", name: "Messaging limit fell", severity: "warning", copy: (i) => ({
    summary: `The daily messaging limit fell from ${limitLabel(i.data.from)} to ${limitLabel(i.data.to)} people.`,
    effect: "Still working: sending, up to the new limit. It is shared by every number in the business portfolio.",
    next: "Hold back large campaigns and check message quality in WhatsApp Manager.",
    url: META.limits }) },
  11: { key: "template_stopped", name: "Template stopped", severity: "warning", copy: (i) => {
    const n = `Template “${i.data.name}”`;
    if (i.data.status === "FLAGGED") return {
      summary: `${n} is at risk of being paused.`, effect: "Still working: the template can be sent.",
      next: "Read recent feedback on this template and rewrite it if people are reporting it.", url: META.templates };
    const why = i.data.recommendation ? `Meta suggests: ${i.data.recommendation} ` : "";
    if (i.data.status === "REJECTED") return {
      summary: `${n} was rejected.`, effect: "Stopped: messages that use this template.",
      next: `${why}Edit it and submit it again, or appeal in WhatsApp Manager.`, url: META.templates };
    return {
      summary: `${n} was ${i.data.status === "DISABLED" ? "disabled" : "paused"}.`, effect: "Stopped: messages that use this template.",
      next: i.data.status === "DISABLED" ? "Switch the client's flow to another approved template, then rewrite this one."
        : "Stop any flow that sends it, or switch to another approved template until Meta lifts the pause.", url: META.templates };
  } },
  12: { key: "category_change", name: "Template will change category", severity: "warning", copy: (i) => ({
    summary: `Template “${i.data.name}” becomes ${String(i.data.to).toLowerCase()}${i.deadline ? ` on ${dayTime(i.deadline, i.tz)}` : " within 24 hours"}.`,
    effect: "Still working: sending. The price per message and who can receive it may change.",
    next: "Decide before then whether to keep sending it, reword it, or request a category review in WhatsApp Manager.",
    url: META.templates }) },
  13: { key: "delivery_drop", name: "Delivery drop", severity: "warning", copy: (i) => ({
    summary: `Only ${pct(i.data.share)} of messages were delivered in the last 2 hours. Normal is ${pct(i.data.norm)}.`,
    effect: `Partly working: ${i.data.sent - i.data.delivered} of ${i.data.sent} messages did not arrive.`,
    next: "Check the error codes in the client's sending tool, and pause any large campaign running now.",
    url: META.numbers }) },
  14: { key: "traffic_stopped", name: "Traffic stopped", severity: "warning", copy: (i) => ({
    summary: `Nothing has been sent for 3 hours. About ${i.data.normal} messages is normal for this time.`,
    effect: "Unclear: Meta reports the number as healthy, so the client's own bot or tool may have stopped.",
    next: "Check that the client's bot or tool is running and that its own access token still works.",
    url: META.numbers }) },
  15: { key: "free_replies_low", name: "Free replies running out", severity: "info", copy: (i) => ({
    summary: `${i.data.used} of this month's 1,000 free service messages are used.`,
    effect: "Still working. Without a payment method on file, Meta stops delivering replies after 1,000.",
    next: "Check that the client has a payment method in Meta's Billing Hub.",
    url: META.billing }) },
  16: { key: "monitoring_lost", name: "Monitoring lost", severity: "warning", copy: (i) => i.data.reason === "token" ? {
    summary: "The monitoring token stopped working.",
    effect: "Unknown: WABA Watch can't see this account. The client's own messaging is not affected by this token.",
    next: "Generate a new token for the monitor system user in Meta, then choose Replace token.",
    url: META.systemUsers } : i.data.reason === "unsubscribed" ? {
    summary: "The monitor app is no longer subscribed to this account.",
    effect: "Partly blind: checks still run, but Meta's ban and restriction notices won't reach us.",
    next: "Open the connection page and choose Run checks again to subscribe the app.",
    url: META.apps } : {
    summary: "WABA Watch has had no good answer from Meta for 30 minutes.",
    effect: "Unknown: the number may be fine, but we can't confirm it.",
    next: "Check Meta's status page. If Meta is fine, open the connection page and choose Run checks again.",
    url: "https://metastatus.com/whatsapp-business-api" } },
};

/** A bigger problem that already explains a smaller one, so the agency gets one alert. */
export const ABSORBS: Record<number, number[]> = {
  2: [1, 7, 8, 13, 14],
  6: [7, 8, 13, 14, 16],
  7: [8, 13, 14],
};

export function clientNote(i: { summary: string; effect: string; client: string; contact: string; resolved: boolean }): string {
  const hi = `Hi ${i.contact.split(" ")[0]},`;
  const working = i.effect.replace(/^(Stopped|Still working|Partly working|Unclear|Unknown|Partly blind): ?/, (_, w) =>
    ({ Stopped: "What has stopped: ", "Still working": "What still works: ", "Partly working": "What we see: " })[w as string] ?? "What we know: ");
  return i.resolved
    ? `${hi}\n\nA quick update on ${i.client}'s WhatsApp number. The problem we told you about is fixed: ${lower(i.summary)}\n\nEverything we can see is back to normal and we are still watching it. You don't need to do anything.\n`
    : `${hi}\n\nWe spotted a problem with ${i.client}'s WhatsApp number: ${lower(i.summary)}\n\n${working}\n\nWe are already working on it and will update you as soon as it changes. You don't need to do anything right now.\n`;
}
const lower = (s: string) => (/^(Meta|WABA)/.test(s) ? s : s[0].toLowerCase() + s.slice(1));
