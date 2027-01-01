import { randomToken, sha256 } from "../crypto";
import { MetaError, type Creds, type TokenInfo } from "../meta/client";
import { checkDaily, checkNumber, checkSubscription, checkTemplates, checkTraffic, creds, getConnection, syncNumbers } from "./poller";
import { deliver, queueTest } from "./notify";
import { verifyToken } from "./webhooks";
import type { ConnectionRow, Ctx, NumberRow } from "./types";

export type StepState = "passed" | "failed" | "waiting";
export interface Step { key: string; title: string; state: StepState; detail: string; fix?: string; metaCode?: number | null }
export interface ConnectResult { stored: boolean; connectionId?: string; steps: Step[] }
export interface ConnectInput { appId: string; appSecret: string; token: string; wabaId: string }

const TITLES = { token: "Token works", safe: "Token can only watch, not send", numbers: "Numbers found", health: "Health can be read", webhook: "Meta's notices point to WABA Watch", subscribed: "Monitor app is subscribed" } as const;
type Key = keyof typeof TITLES;
const pass = (key: Key, detail: string): Step => ({ key, title: TITLES[key], state: "passed", detail });
const fail = (key: Key, detail: string, fix: string, metaCode?: number | null): Step => ({ key, title: TITLES[key], state: "failed", detail, fix, metaCode });
const wait = (key: Key): Step => ({ key, title: TITLES[key], state: "waiting", detail: "Runs after the steps above pass." });
const code = (e: unknown) => (e instanceof MetaError ? e.code : null);

export const callbackUrl = (ctx: Ctx, id: string) => `${ctx.appUrl}/webhooks/meta/${id}`;

async function tokenSteps(ctx: Ctx, k: Creds): Promise<{ steps: Step[]; ok: boolean; info?: TokenInfo }> {
  const rest = (...keys: Key[]) => keys.map(wait);
  const later: Key[] = ["numbers", "health", "webhook", "subscribed"];
  let info: TokenInfo;
  try { info = await ctx.meta.debugToken(k); }
  catch (e) {
    const net = e instanceof MetaError && (e.kind === "network" || e.kind === "rate");
    return { ok: false, steps: [fail("token", net ? "Meta did not answer." : "Meta rejected the app ID and app secret.",
      net ? "Wait a minute and try again." : "In the monitor app, open App settings > Basic and copy the App ID and App secret again.", code(e)), ...rest("safe", ...later)] };
  }
  if (!info.valid) return { ok: false, steps: [fail("token", "Meta says this token is not valid.", "In Business settings > System users, open the monitor user and generate a new token for the monitor app.", 190), ...rest("safe", ...later)] };
  if (info.appId && info.appId !== k.appId) return { ok: false, steps: [fail("token", "This token belongs to a different app.", "Generate the token again and pick the monitor app in the first drop-down list."), ...rest("safe", ...later)] };
  const works = pass("token", info.expiresAt ? `Expires on ${info.expiresAt.toISOString().slice(0, 10)}.` : "It does not expire.");
  if (info.scopes.includes("whatsapp_business_messaging")) return { ok: false, steps: [works, fail("safe", "This token can send WhatsApp messages, so we refused it and stored nothing.",
    "Generate a new token for the monitor system user with only whatsapp_business_management ticked."), ...rest(...later)] };
  if (!info.scopes.includes("whatsapp_business_management")) return { ok: false, steps: [works, fail("safe", "This token can't read WhatsApp accounts.",
    "Generate a new token for the monitor system user and tick whatsapp_business_management."), ...rest(...later)] };
  return { ok: true, info, steps: [works, pass("safe", "It has read access and no permission to send.")] };
}

export async function connect(ctx: Ctx, who: { agencyId: string; clientId: string; actor: string }, input: ConnectInput): Promise<ConnectResult> {
  const k: Creds = { appId: input.appId, appSecret: input.appSecret, token: input.token };
  const t = await tokenSteps(ctx, k);
  if (!t.ok) return { stored: false, steps: t.steps };
  let account;
  try { account = await ctx.meta.account(k, input.wabaId); }
  catch (e) {
    return { stored: false, steps: [...t.steps, fail("numbers", "Meta won't show this WhatsApp account to the token.",
      "Check the WhatsApp Business account ID, then give the monitor system user view access to that account in Business settings.", code(e)), wait("health"), wait("webhook"), wait("subscribed")] };
  }
  const id = await ctx.db.tx(async (q) => {
    const secret = async (v: string, n: string) => (await q.q<{ id: string }>("select vault.create_secret($1, $2) id", [v, `${n}-${randomToken(9)}`]))[0].id;
    const cid = crypto.randomUUID();
    await q.q(`insert into connections (id, agency_id, client_id, meta_app_id, waba_id, business_id, token_secret_id, app_secret_id, verify_token_hash, token_ok, token_expires_at, next_token_check_at, next_daily_at, next_templates_at, created_at)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,true,$10,$11,$11,$11,$11)`,
      [cid, who.agencyId, who.clientId, input.appId, input.wabaId, account.businessId, await secret(input.token, "token"), await secret(input.appSecret, "app-secret"), sha256(verifyToken(cid)), t.info!.expiresAt, ctx.now()]);
    await q.q("insert into audit_log (agency_id, actor, action, target, at) values ($1,$2,'connection.created',$3,$4)", [who.agencyId, who.actor, cid, ctx.now()]);
    return cid;
  });
  return { stored: true, connectionId: id, steps: [...t.steps, ...(await setupSteps(ctx, (await getConnection(ctx.db, id))!, k))] };
}

/** Repeats every check on a stored connection. */
export async function verify(ctx: Ctx, id: string): Promise<ConnectResult> {
  const c = (await getConnection(ctx.db, id))!;
  const k = await creds(ctx.db, c);
  const t = await tokenSteps(ctx, k);
  return { stored: true, connectionId: id, steps: t.ok ? [...t.steps, ...(await setupSteps(ctx, c, k))] : t.steps };
}

async function setupSteps(ctx: Ctx, c: ConnectionRow, k: Creds): Promise<Step[]> {
  const steps: Step[] = [];
  let numbers: NumberRow[] = [];
  try {
    const n = await syncNumbers(ctx, c);
    const all = await ctx.db.q<NumberRow>("select * from numbers where connection_id=$1", [c.id]);
    numbers = all.filter((x) => !x.paused_at);
    const over = all.length - numbers.length;
    steps.push(n ? pass("numbers", all.map((x) => x.display_number).join(", ") + (over ? `. ${over} of them ${over === 1 ? "is" : "are"} paused, because your plan doesn't cover ${over === 1 ? "it" : "them"}.` : "")) : fail("numbers", "This account has no phone numbers yet.", "Add a number in WhatsApp Manager, then run the checks again."));
  } catch (e) { steps.push(fail("numbers", "Meta would not list the numbers.", "Give the monitor system user view access to the WhatsApp account and the Messaging account.", code(e))); }

  let read = 0;
  for (const n of numbers) if (await checkNumber(ctx, n, c)) read++;
  steps.push(!numbers.length ? wait("health") : read === numbers.length ? pass("health", `Read for ${read} number${read > 1 ? "s" : ""}.`)
    : fail("health", `Meta refused ${numbers.length - read} of ${numbers.length} numbers.`, "In Business settings > System users, give the monitor user view access to each WhatsApp account, then run the checks again."));

  const by = `Callback URL: ${callbackUrl(ctx, c.id)}\nVerify token: ${verifyToken(c.id)}`;
  try {
    // Saved first, because Meta calls back during the next line. It only differs after SERVER_KEY has changed.
    await ctx.db.q("update connections set verify_token_hash=$2 where id=$1", [c.id, sha256(verifyToken(c.id))]);
    await ctx.meta.setCallback(k, callbackUrl(ctx, c.id), verifyToken(c.id));
    await ctx.db.q("update connections set callback_set=true where id=$1", [c.id]);
    steps.push(pass("webhook", "Set in the monitor app."));
  } catch (e) { steps.push(fail("webhook", "Meta would not let us set the callback address.", `In the monitor app, open WhatsApp > Configuration and paste these two values:\n${by}`, code(e))); }

  try {
    const on = await checkSubscription(ctx, c);
    steps.push(on ? pass("subscribed", "Ban, restriction and template notices will arrive.") : fail("subscribed", "Meta did not subscribe the app.", "Ask a portfolio admin to subscribe the monitor app to this WhatsApp account, then run the checks again."));
  } catch (e) { steps.push(fail("subscribed", "Meta did not subscribe the app.", "Ask a portfolio admin to subscribe the monitor app to this WhatsApp account, then run the checks again.", code(e))); }
  return steps;
}

/** First full read, so the client page isn't empty while it waits for the schedule. */
export async function firstRead(ctx: Ctx, id: string) {
  const c = await getConnection(ctx.db, id);
  if (!c) return;
  await checkTemplates(ctx, c);
  await checkDaily(ctx, c);
  for (const n of await ctx.db.q<NumberRow>("select * from numbers where connection_id=$1 and paused_at is null", [id])) await checkTraffic(ctx, n, c);
}

export async function replaceToken(ctx: Ctx, id: string, token: string, actor: string): Promise<ConnectResult> {
  const c = (await getConnection(ctx.db, id))!;
  const k = { ...(await creds(ctx.db, c)), token };
  const t = await tokenSteps(ctx, k);
  if (!t.ok) return { stored: false, connectionId: id, steps: t.steps };
  try { await ctx.meta.account(k, c.waba_id); }
  catch (e) { return { stored: false, connectionId: id, steps: [...t.steps, fail("numbers", "This token can't see the connected WhatsApp account.", "Give the monitor system user view access to it, then generate the token again.", code(e))] }; }
  await ctx.db.tx(async (q) => {
    const [s] = await q.q<{ id: string }>("select vault.create_secret($1, $2) id", [token, `token-${randomToken(9)}`]);
    await q.q("update connections set token_secret_id=$2, token_ok=true, token_expires_at=$3, backoff_until=null where id=$1", [id, s.id, t.info!.expiresAt]);
    await q.q("delete from vault.secrets where id=$1", [c.token_secret_id]);
    await q.q("insert into audit_log (agency_id, actor, action, target, at) values ($1,$2,'token.replaced',$3,$4)", [c.agency_id, actor, id, ctx.now()]);
  });
  const fresh = (await getConnection(ctx.db, id))!;
  return { stored: true, connectionId: id, steps: [...t.steps, ...(await setupSteps(ctx, fresh, k))] };
}

/** Secrets and everything we stored about the account go at once. */
export async function disconnect(ctx: Ctx, id: string, actor: string) {
  const c = await getConnection(ctx.db, id);
  if (!c) return;
  try { await ctx.meta.unsubscribe(await creds(ctx.db, c), c.waba_id); } catch { /* A dead token must not stop the deletion. */ }
  await ctx.db.tx(async (q) => {
    await q.q("delete from vault.secrets where id in ($1,$2)", [c.token_secret_id, c.app_secret_id]);
    await q.q("delete from connections where id=$1", [id]);
    await q.q("insert into audit_log (agency_id, actor, action, target, at) values ($1,$2,'connection.deleted',$3,$4)", [c.agency_id, actor, id, ctx.now()]);
  });
}

/** Last of the four checks: a real test alert, sent only after Meta's own test event arrived. */
export async function sendTestAlert(ctx: Ctx, id: string): Promise<{ ok: boolean; error?: string; simulated?: boolean }> {
  const c = (await getConnection(ctx.db, id))!;
  if (!c.last_webhook_at) return { ok: false, error: "No event from Meta yet. Press Test in Meta's dashboard first." };
  const chans = await ctx.db.q<{ id: string }>("select id from channels where agency_id=$1 and role='primary' and kind<>'webhook'", [c.agency_id]);
  if (!chans.length) return { ok: false, error: "Add a Telegram chat or an email address in Settings first." };
  const [cl] = await ctx.db.q<{ name: string }>("select name from clients where id=$1", [c.client_id]);
  const ids: string[] = [];
  for (const ch of chans) ids.push(await queueTest(ctx.db, c.agency_id, ch.id, `${cl.name} is connected. Real alerts will arrive here.`, ctx.now()));
  await deliver(ctx, ids);
  const [r] = await ctx.db.q<{ n: number; sim: boolean }>("select count(*)::int n, bool_or(simulated) sim from notifications where state='accepted' and id = any(string_to_array($1, ',')::uuid[])", [ids.join(",")]);
  if (!r.n) return { ok: false, error: "The test alert could not be delivered. Check the channel in Settings, then try again." };
  await ctx.db.q("update connections set test_alert_at=$2 where id=$1", [id, ctx.now()]);
  return { ok: true, simulated: r.sim };
}
