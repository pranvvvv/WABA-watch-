import { beforeEach, afterEach, describe, expect, it } from "vitest";
import { world, type World } from "./helpers";

let w: World, c: Awaited<ReturnType<World["connected"]>>;

beforeEach(async () => { w = await world(); c = await w.connected(); await w.tick(); w.outbox.length = 0; });
afterEach(() => w.db.close());


describe("health, quality and delivery", () => {
  it("7: a block is alerted within 15 minutes, seen twice, and carries Meta's error", async () => {
    await w.fake((f) => { f.numbers[0].health = "BLOCKED"; });
    let m = 0;
    while (!w.outbox.length && m < 20) { await w.run(1); m++; }
    expect(m).toBeLessThanOrEqual(15);
    const [i] = await w.incidents(7);
    expect(i.state).toBe("open");
    expect(w.outbox[0].m.text).toContain("Meta error 141000");
    await w.fake((f) => { f.numbers[0].health = "AVAILABLE"; });
    await w.run(13);
    expect(await w.live()).toEqual([]);
  });
  it("7: one bad reading is dropped without an alert", async () => {
    await w.fake((f) => { f.numbers[0].health = "BLOCKED"; });
    while (!(await w.incidents(7)).length) await w.run(1);
    await w.fake((f) => { f.numbers[0].health = "AVAILABLE"; });
    await w.run(3);
    expect((await w.incidents(7)).map((i) => i.state)).toEqual(["dropped"]);
    expect(w.outbox).toEqual([]);
  });
  it("8: limited sending", async () => {
    await w.fake((f) => { f.numbers[0].health = "LIMITED"; });
    await w.run(13);
    expect((await w.incidents(8))[0].next_step).toContain("display name has not been approved");
  });
  it("9: yellow is info, red is a warning, green closes", async () => {
    await w.fake((f) => { f.numbers[0].quality = "YELLOW"; }); await w.run(13);
    expect((await w.incidents(9))[0].severity).toBe("info");
    expect(w.outbox).toEqual([]);
    await w.fake((f) => { f.numbers[0].quality = "RED"; }); await w.run(12);
    expect((await w.incidents(9))[0].severity).toBe("warning");
    expect(w.outbox.length).toBe(2);
    await w.fake((f) => { f.numbers[0].quality = "GREEN"; }); await w.run(13);
    expect(await w.live()).toEqual([]);
  });
  it("13: delivery drop, critical under half", async () => {
    await w.fake((f) => { f.numbers[0].deliveryRate = 0.4; });
    await w.run(34);
    expect((await w.incidents(13))[0]).toMatchObject({ severity: "critical", state: "open" });
    await w.fake((f) => { f.numbers[0].deliveryRate = 0.96; });
    await w.run(34);
    expect(await w.live()).toEqual([]);
  });
});
