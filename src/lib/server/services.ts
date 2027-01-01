import { appUrl, GRAPH_VERSION, isLocal } from "../config";
import { redact } from "../crypto";
import type { Q } from "../db";
import { billingReady, dodo, products } from "../billing/dodo";
import { telegramApi } from "../engine/senders";
import { invited, type Member } from "./session";

export interface Service { name: string; state: "working" | "missing" | "failing"; detail: string; steps?: string[]; links?: { label: string; href: string }[] }
const list = (v?: string) => (v ?? "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
/** The person who runs WABA Watch itself: FOUNDER_EMAIL, or else the first pilot address. */
export const isFounder = (m: Member) => isLocal() || (!!m.email && m.email.toLowerCase() === (list(process.env.FOUNDER_EMAIL)[0] ?? list(process.env.PILOT_EMAILS)[0]) && invited(m.email));
const unset = (...keys: string[]) => keys.filter((k) => !process.env[k]);
const SETTINGS = { label: "Cloudflare settings", href: "https://dash.cloudflare.com/?to=/:account/workers/services/view/waba-watch/production/settings" };

type Check = () => Promise<Omit<Service, "name">>;
const get = async (url: string, headers: Record<string, string> = {}) => { const r = await fetch(url, { headers, signal: AbortSignal.timeout(8000) }); return { status: r.status, body: (await r.json().catch(() => ({}))) as any }; };

const checks = (q: Q): [string, Check][] => [
  ["Database", async () => { const [r] = await q.q<{ n: number }>("select count(*)::int n from agencies"); return { state: "working", detail: `Connected. ${r.n} ${r.n === 1 ? "agency" : "agencies"}.` }; }],
  ["Every-minute checks", async () => {
    const [h] = await q.q<{ s: number | null }>("select extract(epoch from now() - last_ok_at)::float8 s from heartbeat where id=1");
    return h?.s != null && h.s < 300 ? { state: "working", detail: `Last run ${Math.max(1, Math.round(h.s))} seconds ago.` } : { state: "failing", detail: h?.s == null ? "They have never finished a run." : `The last finished run was ${Math.round(h.s / 60)} minutes ago.`, steps: ["Check that APP_URL and CRON_SECRET are set.", "In Cloudflare, open waba-watch, Settings, Trigger events. It should list * * * * *.", "Then look for a red line under waba-watch, Logs."], links: [SETTINGS] };
  }],
  ["Sign-in (Supabase)", async () => {
    const { status, body } = await get(`${process.env.SUPABASE_URL}/auth/v1/settings`, { apikey: process.env.SUPABASE_PUBLISHABLE_KEY ?? "" });
    return status === 200 ? { state: "working", detail: `Email links are ${body.external?.email ? "on" : "off"}. Google is ${body.external?.google ? "on" : "off"}. To reach people outside your own team, Supabase also needs your own email sender.` } : { state: "failing", detail: `Supabase answered ${status}.`, steps: ["Open the project. If it is paused, press Restore."], links: [{ label: "Open Supabase", href: "https://supabase.com/dashboard/projects" }] };
  }],
  ["Email (Resend)", async () => {
    const gone = unset("RESEND_API_KEY", "ALERT_FROM_EMAIL"), links = [{ label: "Resend domains", href: "https://resend.com/domains" }, { label: "Resend keys", href: "https://resend.com/api-keys" }, SETTINGS];
    if (gone.length) return { state: "missing", detail: `Not set yet: ${gone.join(", ")}.`, steps: ["In Resend, add your domain and copy the DNS records to where you bought it. Wait until it says Verified.", "Make a key with the permission Sending access.", "In Cloudflare, add RESEND_API_KEY as a secret, and ALERT_FROM_EMAIL such as: WABA Watch <alerts@yourdomain.com>", "In Supabase, under Authentication, Email, SMTP Settings, use smtp.resend.com, port 465, username resend, and the same key as password."], links };
    const { status, body } = await get("https://api.resend.com/domains", { Authorization: `Bearer ${process.env.RESEND_API_KEY}` }), domain = /@([^>\s]+)/.exec(process.env.ALERT_FROM_EMAIL!)?.[1] ?? "";
    if (body?.name === "restricted_api_key") return { state: "working", detail: `The key is valid and can only send, as it should. To check ${domain} too, send yourself a test under Settings.` };
    const d = (body?.data ?? []).find((x: any) => domain === x.name || domain.endsWith(`.${x.name}`));
    return status === 200 && d?.status === "verified" ? { state: "working", detail: `${d.name} is verified.` } : { state: "failing", detail: status === 200 ? `${domain || "The sender's domain"} isn't verified in Resend.` : `Resend refused the key (${status}).`, links };
  }],
  ["Telegram", async () => {
    const gone = unset("TELEGRAM_BOT_TOKEN", "TELEGRAM_BOT_USERNAME", "TELEGRAM_WEBHOOK_SECRET"), links = [{ label: "Open BotFather", href: "https://t.me/BotFather" }, SETTINGS];
    if (gone.length) return { state: "missing", detail: `Not set yet: ${gone.join(", ")}.`, steps: ["In Telegram, send /newbot to BotFather and answer its two questions.", "In Cloudflare, add the token it gives you as the secret TELEGRAM_BOT_TOKEN, and the bot's name without @ as TELEGRAM_BOT_USERNAME.", "Add TELEGRAM_WEBHOOK_SECRET, a long random value of letters and digits that you make up.", "Wait two minutes and reload this page. The site connects the bot by itself."], links };
    const me = await telegramApi("getMe", {}), hook = await telegramApi("getWebhookInfo", {});
    if (me.username?.toLowerCase() !== process.env.TELEGRAM_BOT_USERNAME!.replace("@", "").toLowerCase()) return { state: "failing", detail: `The token belongs to @${me.username}, which isn't the name in TELEGRAM_BOT_USERNAME.`, links };
    if (hook.url !== `${appUrl()}/webhooks/telegram`) return { state: "failing", detail: "The bot doesn't report to this site yet. That happens by itself within two minutes.", links };
    const recent = hook.last_error_date && Date.now() / 1000 - hook.last_error_date < 3600;
    return recent ? { state: "failing", detail: `Telegram couldn't deliver to this site in the last hour: ${hook.last_error_message}`, links } : { state: "working", detail: `@${me.username} is connected.` };
  }],
  ["Meta", async () => {
    const { status, body } = await get(`https://graph.facebook.com/${GRAPH_VERSION}/me`);
    const [c] = await q.q<{ n: number; ok: number }>("select count(*)::int n, count(*) filter (where c.last_check_ok_at > now() - interval '1 hour')::int ok from connections c join agencies a on a.id=c.agency_id where not a.internal");
    if (!body?.error && status !== 200) return { state: "failing", detail: "Meta's servers didn't answer." };
    return c.n ? { state: c.ok ? "working" : "failing", detail: `${c.ok} of ${c.n} connected WhatsApp accounts were read in the last hour.` } : { state: "missing", detail: "Meta answers, but no WhatsApp account is connected yet.", steps: ["Add a client that you control, accept the agreement yourself, and follow the guide for Meta."], links: [{ label: "Connect a number", href: "/connect" }] };
  }],
  ["Payments (Dodo)", async () => {
    const links = [{ label: "Open Dodo Payments", href: "https://app.dodopayments.com" }, SETTINGS];
    if (!billingReady()) return { state: "missing", detail: `Not set yet: ${unset("DODO_API_KEY", "DODO_PRODUCTS", "DODO_WEBHOOK_SECRET").join(", ")}.`, steps: ["In Dodo, stay in test mode and make an API key under Developer.", "On your computer, put DODO_API_KEY in .env.local and run: npm run dodo:setup", `In Dodo, add a webhook to ${appUrl()}/webhooks/dodo for all subscription events.`, "In Cloudflare, add DODO_API_KEY and DODO_WEBHOOK_SECRET as secrets, and the line from step 2 as DODO_PRODUCTS."], links };
    const names = await Promise.all(Object.entries(products()).filter(([k]) => !k.startsWith("extra")).map(async ([, id]) => (await dodo("GET", `/products/${encodeURIComponent(id)}`)).name));
    return { state: "working", detail: `${names.length} plans found, in ${process.env.DODO_MODE === "live" ? "live" : "test"} mode.` };
  }],
];
/** Asks each service for a real answer. One that fails never hides the others. */
export const checkServices = (q: Q): Promise<Service[]> => Promise.all(checks(q).map(async ([name, run]): Promise<Service> => {
  try { return { name, ...(await run()) }; } catch (e) { return { name, state: "failing", detail: redact(String((e as Error)?.message ?? e)).slice(0, 200) }; }
}));
