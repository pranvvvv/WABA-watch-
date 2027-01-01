import { readdirSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { world, WABA, type World } from "./helpers";
import { asUser } from "@/lib/db";
import type { Member } from "@/lib/server/session";

let who: { id: string } | null = null;
vi.mock("@/lib/server/session", async (orig) => { const s: any = await orig(); return { ...s, currentMember: async () => (who ? s.memberOf(await (await import("@/lib/db")).getDb(), who.id) : null), signOut: async () => {} }; });
vi.mock("next/server", async (orig) => ({ ...(await orig<object>()), after: () => {} }));

const WABA_B = "102290129340397";
let w: World, a: Awaited<ReturnType<World["connected"]>>, b: typeof a;
beforeEach(async () => {
  w = await world(new Date().toISOString()); (globalThis as any).__wwDb = Promise.resolve(w.db);
  a = await w.connected(WABA); b = await w.connected(WABA_B); await w.tick();
  await w.db.q("update members set created_at=now() - interval '1 day'");
});
afterEach(async () => { who = null; (globalThis as any).__wwDb = undefined; await w.db.close(); vi.restoreAllMocks(); });

const ROUTES: Record<string, () => Promise<unknown>> = import.meta.glob("../src/app/api/**/route.ts");
const call = async (file: string, method: string, id: string | null, body: unknown = {}, origin = "http://localhost:3000") => {
  const mod: any = await ROUTES[`../src/app/${file}/route.ts`]();
  return mod[method](new Request(`http://localhost:3000/${file}`, { method, headers: { origin, "content-type": "application/json" }, ...(method === "GET" ? {} : { body: JSON.stringify(body) }) }), { params: Promise.resolve(id ? { id } : {}) }) as Promise<Response>;
};
const one = async (sql: string, p: unknown[] = []) => (await w.db.q<any>(sql, p))[0];

/** One row of agency B in every table that agency A could try to reach. */
async function fillB() {
  const g = b.agency.id;
  await w.hook(b.id, "account_update", { event: "DISABLED_UPDATE", ban_info: { waba_ban_state: "DISABLE" } }, { waba: WABA_B }); await w.run(1);
  const incident = (await one("select id from incidents where agency_id=$1 limit 1", [g])).id;
  const report = (await one("insert into reports (agency_id, client_id, month, state, data, token) values ($1,$2,'2026-11-01','draft','{}','tok-b') returning id", [g, b.clientId])).id;
  const key = (await one("insert into api_keys (agency_id, user_id, name, key_hash, hint) values ($1,$2,'k','h','x') returning id", [g, b.agency.user])).id;
  const invite = (await one("insert into invites (agency_id, email, role, invited_by, expires_at) values ($1,'new@x.test','viewer','B', now() + interval '1 day') returning id", [g])).id;
  const template = (await one("select id from templates where agency_id=$1 limit 1", [g]))?.id ?? crypto.randomUUID();
  return { incident, report, key, invite, template, member: (await one("select id from members where agency_id=$1", [g])).id, channel: (await one("select id from channels where agency_id=$1 limit 1", [g])).id, number: (await one("select id from numbers where agency_id=$1", [g])).id, connection: b.id, client: b.clientId };
}

describe("one agency can't reach another", () => {
  it("through any route that takes an id", async () => {
    const x = await fillB(); who = { id: a.agency.user };
    const tries: [string, string, string, unknown?][] = [
      ["api/clients/[id]", "POST", x.client, { action: "mute", hours: 2 }], ["api/clients/[id]", "POST", x.client, { action: "resend" }], ["api/clients/[id]", "PATCH", x.client, { name: "x", contactName: "x", contactEmail: "x@x.test", deliveryDrop: 20 }], ["api/clients/[id]", "DELETE", x.client],
      ["api/incidents/[id]", "GET", x.incident], ["api/incidents/[id]/acknowledge", "POST", x.incident], ["api/incidents/[id]/not-real", "POST", x.incident], ["api/incidents/[id]/known-first", "POST", x.incident, { yes: true }],
      ["api/channels/[id]", "POST", x.channel], ["api/channels/[id]", "DELETE", x.channel], ["api/templates/[id]", "PATCH", x.template, { important: true }], ["api/numbers/[id]", "POST", x.number],
      ["api/connections/[id]", "DELETE", x.connection], ["api/connections/[id]/verify", "POST", x.connection], ["api/connections/[id]/token", "PUT", x.connection, { token: "t".repeat(40) }], ["api/connections/[id]/test-alert", "POST", x.connection],
      ["api/reports/[id]", "POST", x.report, { action: "approve" }], ["api/reports/[id]", "PATCH", x.report, { note: "x" }], ["api/keys/[id]", "DELETE", x.key], ["api/team/[id]", "PATCH", x.member, { role: "viewer" }], ["api/team/[id]", "DELETE", x.member], ["api/team/[id]", "DELETE", x.invite],
    ];
    for (const [f, m, id, body] of tries) { const r = await call(f, m, id, body); expect(r.status, `${m} ${f}`).toBe(404); }
    // Every route file with an id must be in the list above.
    const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${d}/${e.name}`) : e.name === "route.ts" && d.includes("[id]") ? [d.replace("src/app/", "")] : []));
    expect(files("src/app/api").filter((f) => !tries.some(([t]) => t === f))).toEqual([]);
    expect((await call("api/connections", "POST", null, { clientId: x.client, appId: "12345", appSecret: "s", token: "t", wabaId: "12345" })).status).toBe(404);
    expect((await one("select count(*)::int n from clients where agency_id=$1", [b.agency.id])).n).toBe(1);
  });
  it("in the database itself, for every table", async () => {
    await fillB();
    const tables = (await w.db.q<{ t: string }>("select table_name t from information_schema.columns where table_schema='public' and column_name='agency_id' and table_name not in ('connection_health')")).map((r) => r.t);
    expect(tables.length).toBeGreaterThan(12);
    for (const t of tables) {
      const seen = await asUser(w.db, a.agency.user, (q) => q.q<{ n: number }>(`select count(agency_id)::int n from ${t} where agency_id=$1`, [b.agency.id])).then((r) => r[0].n, (e) => { expect(String(e), t).toMatch(/permission denied/); return 0; });
      expect(seen, t).toBe(0);
      await expect(asUser(w.db, a.agency.user, (q) => q.q(`delete from ${t} where agency_id=$1`, [b.agency.id])), t).rejects.toThrow(/permission denied/);
    }
    for (const sql of ["select agreement_token from clients", "select token from reports", "select secret_id from channels", "select token_secret_id from connections", "select * from api_keys", "select * from heartbeat", "select * from rate_limits"]) await expect(asUser(w.db, a.agency.user, (q) => q.q(sql)), sql).rejects.toThrow(/permission denied/);
  });
  it("through the AI tools", async () => {
    const x = await fillB(); who = { id: a.agency.user };
    const { key } = await (await call("api/keys", "POST", null, { name: "k", write: true })).json() as { key: string };
    for (const [name, args] of [["get_client", { client_id: x.client }], ["get_incident", { incident_id: x.incident }], ["connect_guide", { client_id: x.client }], ["acknowledge_incident", { incident_id: x.incident }], ["pause_alerts", { client_id: x.client, hours: 1 }], ["resend_agreement", { client_id: x.client }]] as const) {
      const r: any = await (await mcp(key, "tools/call", { name, arguments: args })).json(); expect(r.result?.isError, name).toBe(true); }
    const l: any = await (await mcp(key, "tools/call", { name: "list_clients" })).json(); expect(l.result.structuredContent.clients.map((c: any) => c.id)).toEqual([a.clientId]);
  });
});

const mcp = async (key: string | null, method: string, params: unknown = {}, h: Record<string, string> = {}) => (await import("@/lib/server/mcp")).handleMcp(new Request("http://localhost:3000/mcp", { method: "POST", headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), "content-type": "application/json", ...h }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }));

describe("the AI tools server", () => {
  const key = async (write = false) => { who = { id: a.agency.user }; return ((await (await call("api/keys", "POST", null, { name: "k", write })).json()) as any).key as string; };
  it("speaks the current and the older protocol", async () => {
    const k = await key(), v = { _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28" } };
    const d: any = await (await mcp(k, "server/discover", v, { "mcp-protocol-version": "2026-07-28" })).json(); expect(d.result).toMatchObject({ resultType: "complete", supportedVersions: expect.arrayContaining(["2026-07-28"]) });
    const old: any = await (await mcp(k, "initialize", { protocolVersion: "2025-06-18" })).json(); expect(old.result).toMatchObject({ protocolVersion: "2025-06-18", serverInfo: { name: "waba-watch" } }); expect(old.result.resultType).toBeUndefined();
    const bad = await mcp(k, "tools/list", { _meta: { "io.modelcontextprotocol/protocolVersion": "1999-01-01" } }); expect(bad.status).toBe(400); expect(((await bad.json()) as any).error.code).toBe(-32022);
    expect((await mcp(k, "tools/list", v, { "mcp-protocol-version": "2025-06-18" })).status).toBe(400); expect((await mcp(k, "nope", v)).status).toBe(404);
  });
  it("needs a key, and a key does no more than its person", async () => {
    expect((await mcp(null, "tools/list")).status).toBe(401); expect((await mcp(`ww_${"x".repeat(40)}`, "tools/list")).status).toBe(401);
    const k = await key(), names = async (q: string) => ((await (await mcp(q, "tools/list")).json()) as any).result.tools.map((t: any) => t.name);
    expect(await names(k)).not.toContain("acknowledge_incident");
    const r: any = await (await mcp(k, "tools/call", { name: "add_client", arguments: {} })).json(); expect(r.error.message).toMatch(/only read/);
    const full = await key(true); expect(await names(full)).toContain("add_client");
    await w.db.q("update members set role='viewer' where user_id=$1", [a.agency.user]); expect(await names(full)).not.toContain("add_client");
    await w.db.q("delete from members where user_id=$1", [a.agency.user]); expect((await mcp(full, "tools/list")).status).toBe(401);
  });
  it("runs every reading tool", async () => {
    const k = await key();
    for (const [name, args] of [["list_clients", {}], ["get_client", { client_id: a.clientId }], ["list_incidents", { include_resolved: true }], ["setup_status", {}], ["connect_guide", { client_id: a.clientId }]] as const) { const r: any = await (await mcp(k, "tools/call", { name, arguments: args })).json(); expect(r.result.isError, name).toBeUndefined(); }
  });
});

describe("roles, seats and limits", () => {
  it("lets a viewer look but not change, and a technician not touch owner matters", async () => {
    who = { id: a.agency.user }; await w.db.q("update members set role='viewer' where user_id=$1", [a.agency.user]);
    expect((await call("api/clients", "POST", null, { name: "x" })).status).toBe(403);
    await expect(asUser(w.db, a.agency.user, async (q) => q.q("select id from connections"))).resolves.toEqual([]);
    await w.db.q("update members set role='technician' where user_id=$1", [a.agency.user]);
    for (const [f, m] of [["api/billing", "POST"], ["api/team", "POST"], ["api/agency", "PATCH"], ["api/agency", "DELETE"]]) expect((await call(f, m, null)).status, f).toBe(403);
  });
  it("refuses requests from other sites and people who are signed out", async () => {
    who = { id: a.agency.user }; expect((await call("api/clients", "POST", null, {}, "https://evil.test")).status).toBe(403);
    who = null; expect((await call("api/clients", "POST", null)).status).toBe(401);
  });
  it("keeps to the seats, and always leaves an owner", async () => {
    who = { id: a.agency.user };
    for (const [e, s] of [["1@x.test", 200], ["2@x.test", 200], ["2@x.test", 200], ["3@x.test", 402]] as const) expect((await call("api/team", "POST", null, { email: e, role: "viewer" })).status, e).toBe(s);
    const me = await one("select id from members where user_id=$1", [a.agency.user]); await w.db.q("update members set role='owner' where id=$1", [me.id]);
    expect((await call("api/team/[id]", "DELETE", me.id)).status).toBe(409); expect((await call("api/team/[id]", "PATCH", me.id, { role: "viewer" })).status).toBe(409);
    const extra = crypto.randomUUID(); await w.db.q("insert into members (agency_id, user_id, role, name, email) values ($1,$2,'technician','T','t@x.test')", [a.agency.id, extra]);
    await w.db.q("update subscriptions set trial_ends_at=now() - interval '1 day' where agency_id=$1", [a.agency.id]);
    who = { id: extra }; expect((await call("api/clients", "POST", null)).status).toBe(402); who = { id: a.agency.user }; expect((await call("api/channels", "POST", null, { kind: "webhook", address: "https://a.com", label: "x" })).status).toBe(402);
  });
  it("never writes a secret to the log", async () => {
    const said: string[] = []; for (const k of ["log", "error", "warn", "info"] as const) vi.spyOn(console, k).mockImplementation((...x) => { said.push(x.map(String).join(" ")); });
    who = { id: a.agency.user }; const { fake } = a;
    await call("api/connections/[id]/verify", "POST", a.id); await call("api/connections/[id]/token", "PUT", a.id, { token: "EAAsecrettoken1234567890" }); await call("api/connections", "POST", null, { clientId: a.clientId, appId: fake.appId, appSecret: fake.appSecret, token: fake.token, wabaId: WABA });
    await w.hook(a.id, "account_update", { event: "x" }, { secret: "wrong" }).catch(() => {}); await w.run(2);
    const all = said.join("\n"); for (const s of [fake.token, fake.appSecret, "EAAsecrettoken1234567890"]) expect(all).not.toContain(s);
  });
});
it("uses no production secret in the repository", () => { expect(readFileSync(".env.example", "utf8")).not.toMatch(/=(re_|sk_|whsec_|postgres)/); });
