import { createHash } from "node:crypto";
import { appUrl, mode } from "../config";
import { randomToken, redact, safeEqual, serverHash, sha256 } from "../crypto";
import { getDb, type Db, type Q } from "../db";
import { publicHost } from "../engine/safe-url";
import { allow, clientIp } from "./limit";
import type { Member } from "./session";

/** Sign-in for AI apps: OAuth 2.1 as the MCP specification describes it. Public clients only, always with PKCE. */
export const SCOPES = ["read", "write"];
const ACCESS_SECONDS = 3600, IDLE_DAYS = 60, CODE_MINUTES = 5, RETRY_SECONDS = 60;
export const issuer = () => appUrl().replace(/\/$/, "");
export const resource = () => `${issuer()}/mcp`;
const UUID = "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";

const OPEN = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type, Authorization, MCP-Protocol-Version" };
export const openJson = (body: unknown, status = 200, cache = "no-store") => Response.json(body, { status, headers: { ...OPEN, "Cache-Control": cache } });
export const preflight = () => new Response(null, { status: 204, headers: { ...OPEN, "Access-Control-Allow-Methods": "GET, POST, OPTIONS" } });
const bad = (error: string, error_description: string, status = 400) => openJson({ error, error_description }, status);

export const resourceMetadata = () => openJson({ resource: resource(), resource_name: "WABA Watch", authorization_servers: [issuer()], scopes_supported: SCOPES, bearer_methods_supported: ["header"] }, 200, "public, max-age=300");
export const serverMetadata = () => openJson({
  issuer: issuer(), authorization_endpoint: `${issuer()}/oauth/authorize`, token_endpoint: `${issuer()}/oauth/token`, registration_endpoint: `${issuer()}/oauth/register`, revocation_endpoint: `${issuer()}/oauth/revoke`,
  response_types_supported: ["code"], response_modes_supported: ["query"], grant_types_supported: ["authorization_code", "refresh_token"], token_endpoint_auth_methods_supported: ["none"], revocation_endpoint_auth_methods_supported: ["none"],
  code_challenge_methods_supported: ["S256"], scopes_supported: SCOPES, client_id_metadata_document_supported: true, authorization_response_iss_parameter_supported: true,
}, 200, "public, max-age=300");
export const challenge = (invalid: boolean) => `Bearer resource_metadata="${issuer()}/.well-known/oauth-protected-resource/mcp", scope="${SCOPES.join(" ")}"${invalid ? ', error="invalid_token"' : ""}`;

// ------------------------------------------------------------------ clients
export interface Client { id: string; name: string; redirects: string[] }
const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\])$/;
/** https, this computer, or an installed app's own link type. Never something a browser would run. */
export function okRedirect(raw: unknown): raw is string {
  if (typeof raw !== "string" || raw.length > 500 || raw.includes("#") || /[\s\\]/.test(raw)) return false;
  let u: URL; try { u = new URL(raw); } catch { return false; }
  if (u.username || u.password) return false;
  if (u.protocol === "https:") return true;
  if (u.protocol === "http:") return LOOPBACK.test(u.hostname);
  return /^(cursor|cursor-nightly|vscode|vscode-insiders|windsurf|[a-z][a-z0-9-]*(\.[a-z0-9-]+)+):$/.test(u.protocol);
}
/** Exact, except that an app on this computer may pick any free port. */
export function sameRedirect(registered: string, given: string): boolean {
  if (registered === given) return true;
  try {
    const a = new URL(registered), b = new URL(given);
    return a.protocol === "http:" && b.protocol === "http:" && LOOPBACK.test(a.hostname) && a.hostname === b.hostname && a.pathname === b.pathname && a.search === b.search && !b.username && !b.password && !b.hash;
  } catch { return false; }
}
const cleanName = (v: unknown) => (typeof v === "string" ? v.replace(/[\p{C}\s]+/gu, " ").trim().slice(0, 60) : "");

/** Reads the details an app publishes about itself. Its address is its id. */
async function published(id: string): Promise<Client | null> {
  let u: URL; try { u = new URL(id); } catch { return null; }
  if (u.protocol !== "https:" || u.pathname === "/" || u.hash || u.search || id.length > 300) return null;
  try {
    await publicHost(id);
    const r = await fetch(id, { redirect: "manual", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(5000) });
    if (r.status !== 200 || Number(r.headers.get("content-length") ?? 0) > 20_000) return null;
    const t = await r.text(); if (t.length > 20_000) return null;
    const d = JSON.parse(t), redirects = Array.isArray(d.redirect_uris) ? d.redirect_uris.filter(okRedirect) : [];
    return d.client_id === id && cleanName(d.client_name) && redirects.length ? { id, name: cleanName(d.client_name), redirects } : null;
  } catch { return null; }
}
export async function findClient(q: Q, id: string): Promise<Client | null> {
  if (id.startsWith("https://")) return published(id);
  const [c] = await q.q<any>("select * from oauth_clients where id=$1", [id]);
  return c ? { id: c.id, name: c.name, redirects: c.redirect_uris } : null;
}

export async function register(q: Q, req: Request): Promise<Response> {
  if (!(await allow(q, `oauth-reg:${clientIp(req.headers)}`, 300, 3600))) return bad("temporarily_unavailable", "Too many registrations. Try again later.", 429);
  const raw = await req.text(); let b: any = null; try { b = raw.length < 20_000 ? JSON.parse(raw) : null; } catch { /* answered below */ }
  if (!b || typeof b !== "object") return bad("invalid_client_metadata", "Send the client details as JSON.");
  const uris = b.redirect_uris;
  if (!Array.isArray(uris) || !uris.length || uris.length > 10 || !uris.every(okRedirect)) return bad("invalid_redirect_uri", "redirect_uris must be https addresses, addresses on this computer, or an app's own link type.");
  const id = `wwc_${randomToken(18)}`, name = cleanName(b.client_name) || "Unnamed app";
  await q.q("insert into oauth_clients (id, name, redirect_uris) values ($1,$2,$3::text::jsonb)", [id, name, JSON.stringify(uris)]);
  return openJson({ client_id: id, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: name, redirect_uris: uris, grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none", scope: SCOPES.join(" ") }, 201);
}

// ------------------------------------------------------------------ consent
export interface Ask { client: Client; redirect: string; challenge: string; state: string | null }
export type AskProblem = { problem: string };
const str = (v: unknown, max = 3000) => (typeof v === "string" && v.length <= max ? v : "");

/** Checks a request to connect. Nothing is sent back to the app until the person has decided. */
export async function readAsk(q: Q, p: Record<string, unknown>): Promise<Ask | AskProblem> {
  const id = str(p.client_id, 300), redirect = str(p.redirect_uri, 500);
  if (!id || !redirect) return { problem: "The app didn't say who it is. Start again from the app." };
  const client = await findClient(q, id);
  if (!client) return { problem: "We couldn't check which app this is. Remove WABA Watch from the app, add it again and retry." };
  if (!okRedirect(redirect) || !client.redirects.some((r) => sameRedirect(r, redirect))) return { problem: "The app asked us to send you to an address it isn't registered for, so we stopped. Don't continue unless you started this yourself." };
  if (p.response_type !== "code" || p.code_challenge_method !== "S256" || !/^[\w-]{43}$/.test(str(p.code_challenge))) return { problem: "This app uses a sign-in method we don't support. Update the app, or use a key instead." };
  const target = str(p.resource);
  if (target && target.replace(/\/$/, "").toLowerCase() !== resource().toLowerCase()) return { problem: `This app asked for access to another address. In the app, use exactly ${resource()}` };
  return { client, redirect, challenge: str(p.code_challenge), state: typeof p.state === "string" ? p.state.slice(0, 3000) : null };
}
/** The address that takes the person back to the app, with the answer. */
export function answer(a: Ask, v: Record<string, string>): string {
  const u = new URL(a.redirect);
  for (const [k, x] of Object.entries({ ...v, ...(a.state !== null ? { state: a.state } : {}), iss: issuer() })) u.searchParams.set(k, x);
  return u.toString();
}
export async function approve(q: Q, m: Member, a: Ask, write: boolean): Promise<string> {
  const code = randomToken(32);
  await q.q("insert into oauth_codes (code_hash, agency_id, user_id, client_id, client_name, redirect_uri, challenge, can_write, expires_at) values ($1,$2,$3,$4,$5,$6,$7,$8, now() + $9 * interval '1 minute')",
    [sha256(code), m.agencyId, m.userId, a.client.id, a.client.name, a.redirect, a.challenge, write, CODE_MINUTES]);
  return answer(a, { code });
}

// ------------------------------------------------------------------- tokens
/* Tokens are derived from the server key, so an app that lost our answer can ask again and get the same pair. */
const access = (id: string, n: number) => `wwa_${serverHash(`access:${id}:${n}`)}`;
const refresh = (id: string, n: number) => `wwr_${id}.${n}.${serverHash(`refresh:${id}:${n}`)}`;
function readRefresh(t: string): { id: string; n: number } | null {
  const x = new RegExp(`^wwr_(${UUID})\\.(\\d{1,9})\\.[0-9a-f]{64}$`).exec(t);
  return x && safeEqual(t, refresh(x[1], Number(x[2]))) ? { id: x[1], n: Number(x[2]) } : null;
}
const pair = (k: { id: string; generation: number; can_write: boolean; left: number }) => openJson({ access_token: access(k.id, k.generation), token_type: "Bearer", expires_in: Math.max(1, Math.floor(k.left)), refresh_token: refresh(k.id, k.generation), scope: k.can_write ? "read write" : "read" });
const LEFT = "id, generation, can_write, extract(epoch from expires_at - now())::float8 as left";

export async function token(db: Db, req: Request): Promise<Response> {
  if (!(await allow(db, `oauth-token:${clientIp(req.headers)}`, 1200, 60))) return bad("temporarily_unavailable", "Too many requests. Wait a minute.", 429);
  const f = await form(req);
  if (!f) return bad("invalid_request", "Send the values as a form.");
  const target = f.get("resource");
  if (target && target.replace(/\/$/, "").toLowerCase() !== resource().toLowerCase()) return bad("invalid_target", `The resource must be ${resource()}`);
  const client = f.get("client_id") ?? "";

  if (f.get("grant_type") === "authorization_code") {
    const hash = sha256(f.get("code") ?? ""), no = bad("invalid_grant", "This code is wrong, used or expired. Connect again.");
    const r = await db.tx(async (q) => {
      const [c] = await q.q<any>("update oauth_codes set used=true where code_hash=$1 and not used returning *, expires_at > now() as fresh", [hash]);
      if (!c) {
        // Somebody else may have used a stolen code first, so whatever came of it ends here.
        await q.q("delete from api_keys k using oauth_codes c where c.code_hash=$1 and k.id=c.grant_id", [hash]);
        return null;
      }
      const verifier = f.get("code_verifier") ?? "";
      if (!c.fresh || c.client_id !== client || c.redirect_uri !== f.get("redirect_uri") || !/^[\w.~-]{43,128}$/.test(verifier) || !safeEqual(createHash("sha256").update(verifier).digest("base64url"), c.challenge)) return null;
      const t = access(c.grant_id, 0);
      const [k] = await q.q<any>(`insert into api_keys (id, agency_id, user_id, name, key_hash, hint, can_write, client_id, rotated_at, expires_at) values ($1,$2,$3,$4,$5,$6,$7,$8, now(), now() + $9 * interval '1 second') returning ${LEFT}`,
        [c.grant_id, c.agency_id, c.user_id, c.client_name, sha256(t), t.slice(-4), c.can_write, c.client_id, ACCESS_SECONDS]);
      await q.q("update oauth_clients set used_at=now() where id=$1", [c.client_id]);
      // The same person rarely needs more than this. The one unused for longest makes room.
      await q.q("delete from api_keys where id in (select id from api_keys where agency_id=$1 and user_id=$2 and client_id is not null order by coalesce(last_used_at, rotated_at) desc offset 20)", [c.agency_id, c.user_id]);
      return k;
    });
    return r ? pair(r) : no;
  }

  if (f.get("grant_type") === "refresh_token") {
    const g = readRefresh(f.get("refresh_token") ?? ""), no = bad("invalid_grant", "This sign-in has ended. Connect again.");
    if (!g) return no;
    const t = access(g.id, g.n + 1);
    const [next] = await db.q<any>(`update api_keys set generation=generation+1, key_hash=$4, hint=$5, rotated_at=now(), expires_at=now() + $6 * interval '1 second'
      where id=$1 and client_id=$2 and generation=$3 and rotated_at > now() - $7 * interval '1 day' returning ${LEFT}`, [g.id, client, g.n, sha256(t), t.slice(-4), ACCESS_SECONDS, IDLE_DAYS]);
    if (next) return pair(next);
    const [k] = await db.q<any>(`select ${LEFT}, rotated_at > now() - $3 * interval '1 second' as recent from api_keys where id=$1 and client_id=$2`, [g.id, client, RETRY_SECONDS]);
    if (k?.recent && k.generation === g.n + 1) return pair(k);
    // An old token coming back later means that two parties hold it. End it for both.
    if (k) await db.q("delete from api_keys where id=$1", [g.id]);
    return no;
  }
  return bad("unsupported_grant_type", "Use authorization_code or refresh_token.");
}

export async function revoke(db: Db, req: Request): Promise<Response> {
  const t = (await form(req))?.get("token") ?? "", g = readRefresh(t);
  if (g) await db.q("delete from api_keys where id=$1 and client_id is not null", [g.id]);
  else if (t.startsWith("wwa_")) await db.q("delete from api_keys where key_hash=$1 and client_id is not null", [sha256(t)]);
  return openJson({});
}
async function form(req: Request): Promise<URLSearchParams | null> {
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/x-www-form-urlencoded")) return null;
  const t = await req.text();
  return t.length < 20_000 ? new URLSearchParams(t) : null;
}

export const redirectHost = (raw: string) => { const u = new URL(raw); return u.protocol === "https:" ? u.hostname : u.protocol === "http:" ? "this computer" : `an app on this computer (${u.protocol.slice(0, -1)})`; };
export const oauthRoute = (fn: (db: Db, req: Request) => Promise<Response>) => async (req: Request): Promise<Response> => {
  if (mode() === "unconfigured") return bad("temporarily_unavailable", "WABA Watch isn't open yet.", 503);
  try { return await fn(await getDb(), req); } catch (e) { console.error("oauth", redact(String((e as Error)?.stack ?? e))); return bad("server_error", "Something went wrong on our side. Try again.", 500); }
};
