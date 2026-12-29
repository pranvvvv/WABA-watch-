import { beforeEach, afterEach, describe, expect, it } from "vitest";
import { world, type World } from "./helpers";

let w: World, c: Awaited<ReturnType<World["connected"]>>;
const ban = (s: string) => ({ event: "DISABLED_UPDATE", ban_info: { waba_ban_state: s, waba_ban_date: "January 4, 2027" } });
const tpl = (event: string, extra = {}) => ({ event, message_template_id: 8102, message_template_name: "class_reminder", message_template_language: "en_GB", reason: "NONE", ...extra });
const restriction = (types: string[], hours = 24) => ({ event: "ACCOUNT_RESTRICTION", restriction_info: types.map((restriction_type) => ({ restriction_type, expiration: Math.floor(w.ctx.now().getTime() / 1000) + hours * 3600 })) });

beforeEach(async () => { w = await world(); c = await w.connected(); await w.tick(); w.outbox.length = 0; });
afterEach(() => w.db.close());

async function send(field: string, v: any, at?: Date) { w.advance(1); await w.hook(c.id, field, v, { at }); await w.tick(); }

describe("webhook rules open and close", () => {
  it("healthy account stays quiet, even though Meta blocks our own monitor app", async () => {
    await w.run(30);
    expect(await w.incidents()).toEqual([]);
    expect(w.outbox).toEqual([]);
  });
  it("1: ban scheduled, with its deadline; reinstated", async () => {
    await send("account_update", ban("SCHEDULE_FOR_DISABLE"));
    const [i] = await w.incidents(1);
    expect(i).toMatchObject({ severity: "critical", state: "open", summary: "Meta will disable this account on 4 January." });
    expect(i.deadline_at?.toISOString()).toBe("2027-01-04T00:00:00.000Z");
    await send("account_update", ban("REINSTATE"));
    expect(await w.live()).toEqual([]);
  });
  it("2: disabled takes over from the scheduled ban and from blocked health", async () => {
    await send("account_update", ban("SCHEDULE_FOR_DISABLE"));
    await send("account_update", ban("DISABLE"));
    await w.fake((f) => { f.waba = "BLOCKED"; });
    await w.run(15);
    expect(await w.live()).toEqual([2]);
    await w.fake((f) => { f.waba = "AVAILABLE"; });
    await send("account_update", ban("REINSTATE"));
    await w.run(15);
    expect(await w.live()).toEqual([]);
  });
  it("3 and 4: one notice with two kinds of restriction, lifted when the end time passes", async () => {
    await send("account_update", restriction(["RESTRICTED_BIZ_INITIATED_MESSAGING", "RESTRICTED_ADD_PHONE_NUMBER_ACTION"], 1));
    const [a] = await w.incidents(3), [b] = await w.incidents(4);
    expect([a.severity, b.severity]).toEqual(["critical", "warning"]);
    expect(a.effect).toContain("Still working: replies");
    w.advance(61); await w.tick();
    expect(await w.live()).toEqual([]);
  });
  it("5: violation closes after a quiet week", async () => {
    await send("account_update", { event: "ACCOUNT_VIOLATION", violation_info: { violation_type: "ADULT" } });
    expect(await w.live()).toEqual([5]);
    w.advance(8 * 1440); await w.tick();
    expect(await w.live()).not.toContain(5);
  });
  it("6: offboarded, then reconnected", async () => {
    await send("account_update", { event: "ACCOUNT_OFFBOARDED" });
    expect(await w.live()).toEqual([6]);
    await send("account_update", { event: "ACCOUNT_RECONNECTED" });
    expect(await w.live()).toEqual([]);
  });
  it("10: limit fell by webhook, one incident per portfolio, and throughput upgrades are ignored", async () => {
    await send("phone_number_quality_update", { event: "THROUGHPUT_UPGRADE", current_limit: "TIER_UNLIMITED", max_daily_conversations_per_business: "TIER_250" });
    expect(await w.live()).toEqual([]);
    await w.fake((f) => { f.numbers[0].limit = "TIER_2K"; });
    await send("business_capability_update", { max_daily_conversations_per_business: 2000 });
    await w.run(12);
    const rows = await w.incidents(10);
    expect(rows.map((r) => r.summary)).toEqual(["The daily messaging limit fell from 10,000 to 2,000 people."]);
    await w.fake((f) => { f.numbers[0].limit = "TIER_10K"; });
    await w.run(13);
    expect(await w.live()).toEqual([]);
  });
  it("11: paused warns, important templates are critical, flagged is info only", async () => {
    await send("message_template_status_update", tpl("FLAGGED"));
    expect((await w.incidents(11))[0].severity).toBe("info");
    expect(w.outbox).toEqual([]);
    await send("message_template_status_update", tpl("PAUSED", { other_info: { title: "FIRST_PAUSE" } }));
    expect((await w.incidents(11))[0]).toMatchObject({ severity: "warning", summary: "Template “class_reminder” was paused." });
    expect(w.outbox.length).toBe(2);
    await send("message_template_status_update", tpl("APPROVED"));
    expect(await w.live()).toEqual([]);
    await w.db.q("update templates set important=true where name='class_reminder'");
    await send("message_template_status_update", tpl("DISABLED"));
    expect((await w.incidents(11))[0]).toMatchObject({ severity: "critical", state: "open", cycle: 2 });
  });
  it("12: category change is announced, then done", async () => {
    const base = { message_template_id: 9, message_template_name: "welcome", message_template_language: "en" };
    await send("template_category_update", { ...base, new_category: "UTILITY", correct_category: "MARKETING", category_update_timestamp: Math.floor(w.ctx.now().getTime() / 1000) + 86400 });
    expect((await w.incidents(12))[0].summary).toContain("“welcome” becomes marketing on 17 Dec");
    await send("template_category_update", { ...base, previous_category: "UTILITY", new_category: "MARKETING" });
    expect(await w.live()).toEqual([]);
  });
});

