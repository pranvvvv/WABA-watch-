import { createHash } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { world, WABA, type World } from "./helpers";
import * as o from "@/lib/server/oauth";
import { handleMcp } from "@/lib/server/mcp";
import { memberOf } from "@/lib/server/session";
import { safeNext } from "@/lib/next-path";
vi.mock("next/server", async (orig) => ({ ...(await orig<object>()), after: () => {} }));

let w: World, user: string;
const B = "http://localhost:3000", V = "v".repeat(50), S256 = createHash("sha256").update(V).digest("base64url");
beforeEach(async () => { w = await world(new Date().toISOString()); (globalThis as any).__wwDb = Promise.resolve(w.db); user = (await w.connected(WABA)).agency.user; });
afterEach(async () => { (globalThis as any).__wwDb = undefined; await w.db.close(); vi.unstubAllGlobals(); });
const post = (body: string, type: string) => new Request(`${B}/x`, { method: "POST", headers: { "content-type": type }, body });
const reg = async (redirect_uris: unknown, client_name = "Test app") => { const r = await o.register(w.db, post(JSON.stringify({ client_name, redirect_uris }), "application/json")); return { status: r.status, ...(await r.json() as any) }; };
const tok = async (f: Record<string, string>) => { const r = await o.token(w.db, post(new URLSearchParams(f).toString(), "application/x-www-form-urlencoded")); return { status: r.status, ...(await r.json() as any) }; };
const mcp = (t: string | null, method = "tools/list") => handleMcp(new Request(`${B}/mcp`, { method: "POST", headers: { ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method }) }));
const ask = (id: string, redirect = "https://app.test/cb", more: object = {}) => ({ client_id: id, redirect_uri: redirect, response_type: "code", code_challenge: S256, code_challenge_method: "S256", state: "s t/1", resource: `${B}/mcp`, ...more });
async function connect(write = false) {
  const { client_id } = await reg(["https://app.test/cb"]), a = await o.readAsk(w.db, ask(client_id));
  if ("problem" in a) throw new Error(a.problem);
  const back = new URL(await o.approve(w.db, (await memberOf(w.db, user))!, a, write));
  return { client_id, back, form: { grant_type: "authorization_code", code: back.searchParams.get("code")!, redirect_uri: "https://app.test/cb", client_id, code_verifier: V, resource: `${B}/mcp` } };
}

it("tells an app where to sign in", async () => {
  const r = await mcp(null); expect(r.status).toBe(401);
  expect(r.headers.get("www-authenticate")).toContain(`resource_metadata="${B}/.well-known/oauth-protected-resource/mcp"`);
  const p: any = await o.resourceMetadata().json(), s: any = await o.serverMetadata().json();
  expect(p.resource).toBe(`${B}/mcp`); expect(p.authorization_servers[0]).toBe(s.issuer);
  expect(s).toMatchObject({ code_challenge_methods_supported: ["S256"], client_id_metadata_document_supported: true, authorization_response_iss_parameter_supported: true, token_endpoint_auth_methods_supported: ["none"] });
});
it("connects, reads, renews and disconnects", async () => {
  const c = await connect(); expect(c.back.searchParams.get("state")).toBe("s t/1"); expect(c.back.searchParams.get("iss")).toBe(B);
  const t = await tok(c.form); expect(t).toMatchObject({ status: 200, token_type: "Bearer", scope: "read" }); expect(t.expires_in).toBeGreaterThan(3500);
  const l: any = await (await mcp(t.access_token)).json(); expect(l.result.tools.map((x: any) => x.name)).toContain("list_clients"); expect(l.result.tools.map((x: any) => x.name)).not.toContain("add_client");
  const again = { grant_type: "refresh_token", refresh_token: t.refresh_token, client_id: c.client_id };
  const n = await tok(again); expect(n.status).toBe(200); expect((await mcp(t.access_token)).status).toBe(401); expect((await mcp(n.access_token)).status).toBe(200);
  // A lost answer may be asked for again, and gives the same pair.
  expect((await tok(again)).access_token).toBe(n.access_token);
  await w.db.q("update api_keys set expires_at=now() - interval '1 second'"); expect((await mcp(n.access_token)).status).toBe(401);
  const last = await tok({ ...again, refresh_token: n.refresh_token }); expect((await mcp(last.access_token)).status).toBe(200);
  await o.revoke(w.db, post(new URLSearchParams({ token: last.refresh_token }).toString(), "application/x-www-form-urlencoded")); expect((await mcp(last.access_token)).status).toBe(401);
});
it("ends a connection when an old renewal token or a used code comes back", async () => {
  const c = await connect(true), t = await tok(c.form); expect(t.scope).toBe("read write");
  const n = await tok({ grant_type: "refresh_token", refresh_token: t.refresh_token, client_id: c.client_id });
  await w.db.q("update api_keys set rotated_at=now() - interval '5 minutes'");
  expect(await tok({ grant_type: "refresh_token", refresh_token: t.refresh_token, client_id: c.client_id })).toMatchObject({ status: 400, error: "invalid_grant" }); expect((await mcp(n.access_token)).status).toBe(401);
  const d = await connect(), u = await tok(d.form); expect((await mcp(u.access_token)).status).toBe(200);
  expect(await tok(d.form)).toMatchObject({ error: "invalid_grant" }); expect((await mcp(u.access_token)).status).toBe(401);
});
it("refuses a code from the wrong hands", async () => {
  for (const wrong of [{ code_verifier: "x".repeat(50) }, { client_id: "other" }, { redirect_uri: "https://evil.test/" }]) { const c = await connect(); expect(await tok({ ...c.form, ...wrong }), JSON.stringify(wrong)).toMatchObject({ error: "invalid_grant" }); expect((await tok(c.form)).status).toBe(400); }
  const c = await connect(); expect(await tok({ ...c.form, resource: "https://other.test/mcp" })).toMatchObject({ error: "invalid_target" });
  await w.db.q("update oauth_codes set expires_at=now()"); expect((await tok(c.form)).status).toBe(400);
  const t = await tok((await connect()).form), forged = t.refresh_token.replace(/.$/, (x: string) => (x === "a" ? "b" : "a")); expect((await tok({ grant_type: "refresh_token", refresh_token: forged, client_id: "x" })).status).toBe(400); expect((await mcp(t.access_token)).status).toBe(200);
});
it("never sends anyone to an address the app didn't register", async () => {
  const { client_id } = await reg(["http://localhost/callback", "https://app.test/cb"]);
  const ok = async (r: string, more = {}) => !("problem" in (await o.readAsk(w.db, ask(client_id, r, more))));
  expect(await ok("http://localhost:3118/callback")).toBe(true); expect(await ok("https://app.test/cb")).toBe(true);
  for (const r of ["http://localhost:3118/other", "http://127.0.0.1:1/callback", "https://app.test/cb?x=1", "https://app.test:444/cb", "https://app.test.evil.com/cb", "https://app.test/cb#x", "http://localhost@evil.com/callback"]) expect(await ok(r), r).toBe(false);
  expect(await ok("https://app.test/cb", { code_challenge_method: "plain" })).toBe(false); expect(await ok("https://app.test/cb", { response_type: "token" })).toBe(false); expect(await ok("https://app.test/cb", { resource: "https://other.test" })).toBe(false);
  for (const u of ["javascript:alert(1)", "data:text/html,x", "http://app.test/cb", "file:///x", "https://u:p@app.test/", "ftp://x.y/z"]) expect((await reg([u])).status, u).toBe(400);
  expect((await reg(["cursor://anysphere.cursor-mcp/oauth/callback"])).status).toBe(201);
});
it("only trusts published details that name their own address", async () => {
  expect("problem" in (await o.readAsk(w.db, ask("https://127.0.0.1/client.json")))).toBe(true);
  expect("problem" in (await o.readAsk(w.db, ask("https://metadata.internal/client.json")))).toBe(true);
});
it("remembers the app while the person signs in, and nothing else", () => {
  const u = `/oauth/authorize?${new URLSearchParams(ask("https://claude.ai/oauth/x", "http://localhost:1/callback"))}`; expect(safeNext(u)).toBe(u);
  for (const x of ["//evil.test/oauth/authorize?a=1", "/oauth/authorize?a=1\nx", "/oauth/token?a=1", "https://evil.test"]) expect(safeNext(x)).toBe("/clients");
});
it("goes when the person leaves the team", async () => { const t = await tok((await connect()).form); await w.db.q("delete from members where user_id=$1", [user]); expect((await mcp(t.access_token)).status).toBe(401); });
