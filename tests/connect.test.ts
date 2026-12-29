import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { world, type World } from "./helpers";
import { acknowledge, answerKnownFirst, markNotReal } from "@/lib/engine/incidents";
import { receive, verifyChallenge, verifyToken } from "@/lib/engine/webhooks";
import { connect, disconnect, sendTestAlert } from "@/lib/engine/connect";
import { newFake, saveFake } from "@/lib/dev/fake-meta";
import { hmac, redact } from "@/lib/crypto";
import { asUser } from "@/lib/db";

let w: World, c: Awaited<ReturnType<World["connected"]>>;
const ban = { event: "DISABLED_UPDATE", ban_info: { waba_ban_state: "SCHEDULE_FOR_DISABLE", waba_ban_date: "January 4, 2027" } };
const back = { event: "DISABLED_UPDATE", ban_info: { waba_ban_state: "REINSTATE" } };
beforeEach(async () => { w = await world(); c = await w.connected(); await w.tick(); w.outbox.length = 0; });
afterEach(() => w.db.close());

describe("connecting", () => {
  it("passes every check on a good account", () => { expect(c.steps.map((s) => s.state)).toEqual(Array(6).fill("passed")); });
  it("refuses a token that can send, and stores nothing", async () => {
    const f = newFake({ id: "202290129340398", display: "+44 20 7946 0999", scopes: ["whatsapp_business_management", "whatsapp_business_messaging"] });
    await saveFake(w.db, "202290129340398", f);
    const before = await w.db.q("select count(*) from vault.secrets");
    const r = await connect(w.ctx, { agencyId: c.agency.id, clientId: c.clientId, actor: "P" }, { ...f, wabaId: "202290129340398" });
    expect(r.stored).toBe(false);
    expect(r.steps.find((s) => s.key === "safe")?.detail).toContain("can send");
    expect(await w.db.q("select count(*) from vault.secrets")).toEqual(before);
    expect((await w.db.q("select 1 from connections")).length).toBe(1);
  });
  it("names the wrong value when the app secret is bad", async () => {
    const r = await connect(w.ctx, { agencyId: c.agency.id, clientId: c.clientId, actor: "P" }, { ...c.fake, appSecret: "bad", wabaId: "1" });
    expect(r.steps[0]).toMatchObject({ state: "failed", fix: expect.stringContaining("App settings > Basic") });
  });
  it("finds a number added later within a day", async () => {
    await w.fake((f) => { f.numbers.push({ ...f.numbers[0], id: "777", display: "+44 20 7946 0777" }); });
    w.advance(1440); await w.tick();
    expect((await w.db.q("select 1 from numbers")).length).toBe(2);
  });
  it("disconnecting erases secrets and data at once", async () => {
    await w.hook(c.id, "account_update", ban); await w.tick();
    await disconnect(w.ctx, c.id, "Priya");
    for (const t of ["vault.secrets", "connections", "numbers", "webhook_events", "checks", "traffic", "templates", "incidents", "notifications"])
      expect((await w.db.q(`select 1 from ${t}`)).length, t).toBe(0);
  });
});

describe("tenants and secrets", () => {
  it("a member of one agency reads nothing from another, on every table", async () => {
    await w.hook(c.id, "account_update", ban); await w.tick();
    const other = await w.agency("Other");
    const tables = (await w.db.q<{ t: string }>("select table_name t from information_schema.columns where table_schema='public' and column_name='agency_id'")).map((r) => r.t);
    expect(tables.length).toBeGreaterThan(14);
    for (const t of [...tables, "agencies"]) {
      const col = t === "agencies" ? "id" : "agency_id";
      const read = (u: string) => asUser(w.db, u, (q) => q.q<any>(`select ${col} a from ${t}`)).catch((e) => { if (/permission denied/.test(e.message)) return []; throw e; });
      expect((await read(other.user)).filter((r) => r.a !== other.id), t).toEqual([]);
    }
    expect((await asUser(w.db, c.agency.user, (q) => q.q("select id from incidents"))).length).toBe(1);
  });
  it("a signed-in member can't write, or read secrets", async () => {
    for (const sql of ["update incidents set state='resolved'", "delete from clients", "select token_secret_id from connections", "select * from vault.decrypted_secrets", "select payload from webhook_events"])
      await expect(asUser(w.db, c.agency.user, (q) => q.q(sql)), sql).rejects.toThrow(/permission denied/);
  });
  it("no secret ends up in stored errors, checks or alerts", async () => {
    await w.fake((f) => { f.tokenValid = false; }); await w.run(13);
    const dump = JSON.stringify([await w.db.q("select * from checks"), await w.incidents(), await w.db.q("select * from notifications"), await w.db.q("select * from audit_log")]);
    expect(dump).not.toContain(c.fake.token); expect(dump).not.toContain(c.fake.appSecret);
    expect(redact(`GET ?access_token=EAABsecret99&x=1 1234567|abcDEF sha256=deadbeef`)).not.toMatch(/EAAB|abcDEF|deadbeef/);
  });
});
