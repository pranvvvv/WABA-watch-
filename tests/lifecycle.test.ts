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

describe("webhooks", () => {
  it("the same notice delivered 5 times sends one alert per channel", async () => {
    const at = w.ctx.now();
    for (let i = 0; i < 5; i++) expect((await w.hook(c.id, "account_update", ban, { at })).status).toBe(200);
    await w.run(3);
    expect(w.outbox.map((o) => o.kind).sort()).toEqual(["email", "telegram"]);
  });
  it("refuses a bad signature and stores nothing", async () => {
    expect((await w.hook(c.id, "account_update", ban, { secret: "wrong" })).status).toBe(401);
    expect(await w.db.q("select 1 from webhook_events")).toEqual([]);
  });
  it("ignores message content and Meta's sample events, but notes that the pipe works", async () => {
    await w.hook(c.id, "messages", { messages: [{ text: { body: "private" } }] });
    await w.hook(c.id, "account_update", ban, { waba: "0", secret: c.fake.appSecret });
    await w.tick();
    expect(JSON.stringify(await w.db.q("select * from webhook_events"))).not.toContain("private");
    expect(await w.live()).toEqual([]);
    expect((await sendTestAlert(w.ctx, c.id)).ok).toBe(true);
  });
  it("a late, older notice can't undo a newer one", async () => {
    const t = w.ctx.now().getTime();
    await w.hook(c.id, "account_update", back, { at: new Date(t) }); await w.tick();
    await w.hook(c.id, "account_update", ban, { at: new Date(t - 60_000) }); await w.tick();
    expect(await w.live()).toEqual([]);
  });
  it("takes a 1,000-update batch and refuses more than 3 MB", async () => {
    const raw = Buffer.from(JSON.stringify({ entry: [{ id: "102290129340398", time: 1, changes: Array.from({ length: 1000 }, (_, i) => ({ field: "account_alerts", value: { i } })) }] }));
    expect(await receive(w.ctx, c.id, raw, `sha256=${hmac(c.fake.appSecret, raw)}`)).toEqual({ status: 200, saved: 1000 });
    expect((await receive(w.ctx, c.id, Buffer.alloc(3 * 1024 * 1024 + 1), "x")).status).toBe(413);
  });
  it("answers Meta's challenge only for the right verify token", async () => {
    const p = (t: string) => new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": t, "hub.challenge": "42" });
    expect(await verifyChallenge(w.db, c.id, p(verifyToken(c.id)))).toBe("42");
    expect(await verifyChallenge(w.db, c.id, p("nope"))).toBeNull();
  });
});

describe("alert lifecycle", () => {
  const open = async () => { await w.hook(c.id, "account_update", ban); await w.tick(); return (await w.incidents(1))[0]; };
  it("reads like the PRD's example", async () => {
    await open();
    expect(w.outbox[0].m.text).toBe("CRITICAL · Bloom Dental · +44 20 7946 0123\n\nMeta will disable this account on 4 January.\n\nStill working: sending and receiving, until then.\nDo this now: Open Business Support Home, read the violation and request a review. Meta says reviews typically take 24 to 48 hours.");
  });
  it("reaches the backup at 15 minutes and repeats every 30", async () => {
    await open();
    await w.run(14);
    expect(w.outbox.some((o) => o.to === "222")).toBe(false);
    await w.run(1);
    expect(w.outbox.filter((o) => o.to === "222").length).toBe(1);
    expect((await w.incidents(1))[0].state).toBe("escalated");
    await w.run(60);
    expect(w.outbox.filter((o) => o.to === "222").length).toBe(3);
  });
  it("one tap stops repeats, twice is harmless, and recovery tells everyone", async () => {
    const i = await open();
    await acknowledge(w.db, i.id, "Priya", w.ctx.now());
    const again = await acknowledge(w.db, i.id, "Sam", w.ctx.now());
    expect(again).toMatchObject({ state: "acknowledged", acknowledged_by: "Priya" });
    const n = w.outbox.length;
    await w.run(60);
    expect(w.outbox.length).toBe(n);
    await w.hook(c.id, "account_update", back); await w.tick();
    const last = w.outbox.slice(n);
    expect(last.length).toBe(2);
    expect(last[0].m.text).toContain("Did you know before the client did?");
    await answerKnownFirst(w.db, i.id, true, "Priya", w.ctx.now());
    expect((await w.incidents(1))[0].known_first).toBe(true);
  });
  it("a false alarm goes quiet but stays open until recovery", async () => {
    const i = await open(); await markNotReal(w.db, i.id, "Priya", w.ctx.now());
    const n = w.outbox.length; await w.run(60);
    expect(w.outbox.length).toBe(n);
    expect(await w.live()).toEqual([1]);
  });
  it("comes back as the same incident, and after 3 returns waits for 2 healthy hours", async () => {
    await open();
    for (let k = 0; k < 3; k++) { w.advance(1); await w.hook(c.id, "account_update", back); await w.tick(); w.advance(1); await w.hook(c.id, "account_update", ban); await w.tick(); }
    expect((await w.incidents(1)).map((i) => i.cycle)).toEqual([4]);
    w.advance(1); await w.hook(c.id, "account_update", back); await w.tick();
    expect(await w.live()).toEqual([1]);
    w.advance(121); await w.tick();
    expect(await w.live()).toEqual([]);
  });
  it("one dead channel doesn't silence the other, and it retries", async () => {
    w.down.telegram = true;
    await open();
    expect(w.outbox.map((o) => o.kind)).toEqual(["email"]);
    w.down.telegram = false;
    await w.run(2);
    expect(w.outbox.map((o) => o.kind)).toEqual(["email", "telegram"]);
  });
});

