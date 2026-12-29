import { beforeEach, afterEach, describe, expect, it } from "vitest";
import { world, type World } from "./helpers";
import { trafficSignals, type Bucket } from "@/lib/engine/poll-signals";
import { normalSent } from "@/lib/dev/fake-meta";

let w: World, c: Awaited<ReturnType<World["connected"]>>;

beforeEach(async () => { w = await world(); c = await w.connected(); await w.tick(); w.outbox.length = 0; });
afterEach(() => w.db.close());


describe("traffic, usage and monitoring", () => {
  it("14: the client's bot dies while Meta says all is well", async () => {
    await w.fake((f) => { f.numbers[0].botDown = true; });
    w.advance(270); await w.run(3);
    expect((await w.incidents(14))[0]).toMatchObject({ severity: "warning", state: "open" });
    await w.fake((f) => { f.numbers[0].botDown = false; });
    await w.run(34);
    expect(await w.live()).toEqual([]);
  });
  it("13 and 14 stay quiet through three normal weeks of nights and weekends", () => {
    const start = Date.parse("2026-11-30T00:00:00Z"), all: Bucket[] = [];
    for (let i = 0; i < 35 * 48; i++) { const b = new Date(start + i * 1_800_000), s = normalSent(b, 22); if (s) all.push({ bucket: b, sent: s, delivered: Math.round(s * 0.96) }); }
    const bad: string[] = [];
    for (let t = start + 14 * 86_400_000; t < start + 35 * 86_400_000; t += 1_800_000) {
      const seen = all.filter((b) => b.bucket.getTime() < t && b.bucket.getTime() > t - 15 * 86_400_000);
      for (const s of trafficSignals("n", seen, new Date(t))) if (s.kind === "problem") bad.push(new Date(t).toISOString() + s.rule);
    }
    expect(bad).toEqual([]);
  });
  it("15: free replies running out goes to the digest, not to an alert", async () => {
    await w.fake((f) => { f.numbers[0].serviceUsed = 812; });
    w.advance(1441); await w.tick();
    expect((await w.incidents(15))[0]).toMatchObject({ severity: "info", state: "open" });
    expect(w.outbox.map((o) => o.m.subject)).toEqual(["Daily digest: 1 thing to know", "Daily digest: 1 thing to know"]);
  });
  it("16: a revoked token turns the account blind within 15 minutes, and a new token brings it back", async () => {
    await w.fake((f) => { f.tokenValid = false; });
    await w.run(13);
    expect((await w.db.q("select state, blind_reason from connections"))[0]).toEqual({ state: "blind", blind_reason: "token" });
    expect((await w.incidents(16))[0]).toMatchObject({ state: "open", severity: "warning" });
    const n = w.outbox.length;
    w.advance(1441); await w.tick();
    expect(w.outbox.length).toBeGreaterThan(n);
    await w.fake((f) => { f.tokenValid = true; f.token = "EAAFAKEnew12345"; });
    const { replaceToken } = await import("@/lib/engine/connect");
    expect((await replaceToken(w.ctx, c.id, "EAAFAKEnew12345", "Priya")).steps.every((s) => s.state === "passed")).toBe(true);
    await w.run(3);
    expect(await w.live()).toEqual([]);
    expect((await w.db.q("select count(*)::int n from vault.secrets"))[0].n).toBe(2);
  });
  it("16: Meta silent for 30 minutes means unknown", async () => {
    await w.fake((f) => { f.fail = "timeout"; });
    await w.run(45);
    expect((await w.incidents(16))[0].data.reason).toBe("silent");
    await w.fake((f) => { f.fail = null; });
    await w.run(6);
    expect(await w.live()).toEqual([]);
  });
  it("backs off when Meta's rate limit is hit", async () => {
    await w.fake((f) => { f.fail = "rate"; });
    await w.run(12);
    const [x] = await w.db.q<any>("select backoff_until from connections");
    expect(x.backoff_until.getTime()).toBeGreaterThan(w.ctx.now().getTime());
    expect(await w.live()).toEqual([]);
  });
  it("templates rejected before we connected are not news", async () => {
    expect((await w.db.q("select 1 from templates where status='REJECTED'")).length).toBe(1);
    expect(await w.incidents(11)).toEqual([]);
    await w.fake((f) => { f.templates[0].status = "PAUSED"; });
    w.advance(361); await w.tick();
    expect((await w.incidents(11)).length).toBe(1);
  });
});
