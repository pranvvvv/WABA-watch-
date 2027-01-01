import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { world, type World } from "./helpers";
import { applyBilling, subscription, type BillingEvent } from "@/lib/engine/billing";
import { quietUntil } from "@/lib/engine/notify";
import { isPublicIp, publicHost } from "@/lib/engine/safe-url";
import { signWebhook } from "@/lib/engine/senders";
import { approveReport, draft, sendReport } from "@/lib/engine/reports";
import { entitlement } from "@/lib/plans";
import { readEvent, verifyDodo } from "@/lib/billing/dodo";
import { allow } from "@/lib/server/limit";
import { safeNext } from "@/lib/next-path";

let w: World;
beforeEach(async () => { w = await world(); });
afterEach(async () => { await w.db.close(); vi.unstubAllEnvs(); });
const DAY = 86_400_000;
const sub = async (agency: string) => subscription(w.db, agency);
const plan = async (agency: string) => entitlement(await sub(agency), w.ctx.now());
/** A paid plan, or any other event, as Dodo would report it. */
const pay = (agency: string, o: Partial<BillingEvent> = {}) => w.db.tx((q) => applyBilling(q, {
  id: crypto.randomUUID(), type: "subscription.active", at: w.ctx.now(), agencyId: agency, subscriptionId: "sub_1", customerId: "cus_1", status: "active", plan: "solo", period: "month", currency: "USD", extraNumbers: 0,
  periodEnd: new Date(w.ctx.now().getTime() + 30 * DAY), cancelAtEnd: false, ...o }, w.ctx.now()));
/** Ages the trial so it is over now. */
const endTrial = (agency: string) => w.db.q("update subscriptions set trial_ends_at=$2 where agency_id=$1", [agency, new Date(w.ctx.now().getTime() - 1000)]);
async function fleet(n: number) {
  const a = await w.agency(), ids: { waba: string; id: string; clientId: string }[] = [];
  for (let i = 0; i < n; i++) { const waba = `10229012934${1000 + i}`; const c = await w.connected(waba, { }, a); ids.push({ waba, id: c.id, clientId: c.clientId }); w.advance(1); }
  return { a, ids };
}
const paused = async () => (await w.db.q<{ n: number }>("select count(*)::int n from numbers where paused_at is not null"))[0].n;

describe("plans and payments", () => {
  it("gives every new agency 14 days of the Agency plan, then Free with the extra numbers paused, not healthy", async () => {
    const { a } = await fleet(3);
    expect(await plan(a.id)).toMatchObject({ id: "agency", state: "trial", numbers: 25 });
    await w.tick(); expect(await paused()).toBe(0);
    await endTrial(a.id); await w.run(1);
    expect(await plan(a.id)).toMatchObject({ id: "free", state: "free", numbers: 1 });
    expect(await paused()).toBe(2);
    const mail = w.outbox.filter((m) => /not watched/.test(m.m.subject));
    expect(mail).toHaveLength(1);
    await w.run(3); expect(w.outbox.filter((m) => /not watched/.test(m.m.subject))).toHaveLength(1);
  });
  it("wakes paused numbers when a plan is bought", async () => {
    const { a } = await fleet(3); await endTrial(a.id); await w.run(1);
    expect(await pay(a.id)).toBe("applied"); expect(await paused()).toBe(0);
  });
  it("sends no alert for a paused number, and closes what was open without calling it recovered", async () => {
    const { a, ids } = await fleet(2); await w.run(1); w.outbox.length = 0;
    await w.hook(ids[1].id, "account_update", { event: "DISABLED_UPDATE", ban_info: { waba_ban_state: "DISABLE" } }, { waba: ids[1].waba }); await w.run(1);
    expect(await w.live()).toEqual([2]); w.outbox.length = 0;
    await endTrial(a.id); await w.run(2);
    expect(await w.live()).toEqual([]);
    expect(w.outbox.filter((m) => /RESOLVED|CRITICAL/.test(m.m.subject))).toEqual([]);
  });
  it("ignores repeats, late arrivals and the end of an older subscription", async () => {
    const a = await w.agency(), id = "evt_1", at = w.ctx.now();
    expect(await pay(a.id, { id })).toBe("applied"); expect(await pay(a.id, { id })).toBe("duplicate");
    expect(await pay(a.id, { at: new Date(at.getTime() - 5000), status: "cancelled" })).toBe("ignored");
    expect(await pay(a.id, { subscriptionId: "sub_old", status: "cancelled" })).toBe("ignored");
    expect(await pay(a.id, { agencyId: crypto.randomUUID(), subscriptionId: "sub_x" })).toBe("ignored");
    expect(await plan(a.id)).toMatchObject({ id: "solo", state: "active" });
  });
  it("keeps full service for 7 days after a failed payment, reminds 3 times, then moves to Free", async () => {
    const { a } = await fleet(2); await endTrial(a.id); await pay(a.id); w.outbox.length = 0;
    await pay(a.id, { status: "on_hold", at: new Date(w.ctx.now().getTime() + 1) });
    for (let d = 0; d < 7; d++) { await w.tick(); expect((await plan(a.id)).id).toBe("solo"); w.advance(720); await w.tick(); w.advance(720); }
    expect(new Set(w.outbox.filter((m) => /payment failed/i.test(m.m.subject)).map((m) => m.m.subject + m.m.text)).size).toBeGreaterThanOrEqual(2);
    expect((await w.db.q("select 1 from mails where key like 'payment:%'"))).toHaveLength(3);
    w.advance(5); await w.tick(); expect((await plan(a.id)).id).toBe("free"); expect(await paused()).toBe(1);
  });
  it("lets a cancelled plan run to the end of the paid period", async () => {
    const a = await w.agency(); await endTrial(a.id); await pay(a.id, { cancelAtEnd: true });
    expect(await plan(a.id)).toMatchObject({ id: "solo", state: "ending" });
    await pay(a.id, { status: "cancelled", at: new Date(w.ctx.now().getTime() + 1) }); expect((await plan(a.id)).id).toBe("solo");
    w.advance(31 * 1440); expect((await plan(a.id)).id).toBe("free");
  });
  it("reads Dodo's events only with a fresh, valid signature", () => {
    vi.stubEnv("DODO_WEBHOOK_SECRET", `whsec_${Buffer.from("k".repeat(32)).toString("base64")}`);
    const now = new Date(), ts = Math.floor(now.getTime() / 1000), raw = "{}", h = (t: number, r = raw) => new Headers(signWebhook(process.env.DODO_WEBHOOK_SECRET!, "msg_1", t, r));
    expect(verifyDodo(h(ts), raw, now)).toBe(true);
    expect(verifyDodo(h(ts), "{ }", now)).toBe(false); expect(verifyDodo(h(ts - 400), raw, now)).toBe(false); expect(verifyDodo(new Headers(), raw, now)).toBe(false);
    const p = { solo_month: "p1", solo_year: "p2", agency_month: "p3", agency_year: "p4", extra_month: "x1", extra_year: "x2" };
    expect(readEvent("m", { type: "subscription.active", timestamp: now.toISOString(), data: { subscription_id: "s", product_id: "p4", status: "active", addons: [{ addon_id: "x2", quantity: 3 }], metadata: { agency_id: "nonsense" } } }, p)).toMatchObject({ plan: "agency", period: "year", extraNumbers: 3, agencyId: null });
    expect(readEvent("m", { type: "payment.succeeded", data: {} }, p)).toBeNull();
  });
});

describe("quiet hours and planned work", () => {
  it("finds the end of quiet hours in any time zone", () => {
    const q = (at: string, tz: string, f: number, t: number) => quietUntil(new Date(at), tz, f, t).toISOString();
    expect(q("2026-12-16T23:30:00Z", "UTC", 22, 7)).toBe("2026-12-17T07:00:00.000Z");
    expect(q("2026-12-16T12:00:00Z", "UTC", 22, 7)).toBe("2026-12-16T12:00:00.000Z");
    expect(q("2026-12-16T20:00:00Z", "Asia/Kolkata", 22, 7)).toBe("2026-12-17T01:30:00.000Z");
    expect(q("2026-10-25T00:30:00Z", "Europe/London", 22, 7)).toBe("2026-10-25T07:00:00.000Z");
  });
  it("holds warnings until morning but never a ban", async () => {
    const c = await w.connected(); await w.run(1); await w.db.q("update agencies set quiet_from=11, quiet_to=15"); w.outbox.length = 0;
    await w.hook(c.id, "message_template_status_update", { event: "PAUSED", message_template_id: "1", message_template_name: "promo", message_template_language: "en" }); await w.run(2);
    expect(w.outbox).toEqual([]);
    await w.hook(c.id, "account_update", { event: "DISABLED_UPDATE", ban_info: { waba_ban_state: "DISABLE" } }); await w.run(1);
    expect(w.outbox.some((m) => m.m.subject.startsWith("CRITICAL"))).toBe(true);
    await w.run(180); expect(w.outbox.some((m) => m.m.subject.startsWith("WARNING"))).toBe(true);
  });
});

describe("outages", () => {
  it("turns many numbers failing at once into one alert that lists them", async () => {
    const { ids } = await fleet(5); await w.run(1); w.outbox.length = 0;
    for (const i of ids) await w.fake((f) => { f.tokenValid = false; }, i.waba);
    await w.run(45);
    const t = w.outbox.filter((m) => m.kind === "telegram" && m.to === "111" && !/RESOLVED|Daily/.test(m.m.text));
    expect(t.some((m) => /clients or numbers/.test(m.m.subject))).toBe(true);
    expect(t.length).toBeLessThan(5);
  });
});

describe("webhooks out", () => {
  it("only accepts addresses on the public internet", async () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.1.1", "172.20.0.1", "100.64.0.1", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "0.0.0.0", "2002:7f00:1::"]) expect(isPublicIp(ip), ip).toBe(false);
    expect(isPublicIp("93.184.216.34")).toBe(true); expect(isPublicIp("2606:4700::1111")).toBe(true);
    const ok = async () => ["93.184.216.34"], inside = async () => ["93.184.216.34", "10.0.0.1"];
    for (const u of ["http://a.com", "https://127.0.0.1/", "https://localhost/", "https://a.com:8080/", "https://u:p@a.com/", "https://x.internal/", "ftp://a.com", "nope", "https://[::1]/"]) await expect(publicHost(u, ok), u).rejects.toThrow();
    await expect(publicHost("https://a.com/", inside)).rejects.toThrow(); expect((await publicHost("https://a.com/x", ok)).hostname).toBe("a.com");
  });
  it("signs what it sends, and isn't held back by quiet hours", async () => {
    const c = await w.connected(); await w.run(1);
    const secret = `whsec_${Buffer.from("s".repeat(32)).toString("base64")}`, [s] = await w.db.q<{ id: string }>("select vault.create_secret($1,'h') id", [secret]);
    await w.db.q("insert into channels (agency_id, kind, role, label, address, secret_id) values ($1,'webhook','primary','n8n','https://a.com/x',$2)", [c.agency.id, s.id]);
    await w.hook(c.id, "message_template_status_update", { event: "PAUSED", message_template_id: "1", message_template_name: "promo", message_template_language: "en" }); await w.run(1);
    expect(w.hooks[0]).toMatchObject({ url: "https://a.com/x", secret, body: { type: "incident.opened", incident: { severity: "warning", client: "Bloom Dental" } } });
    const h = signWebhook(secret, "id", 5, "raw"); expect(h["webhook-signature"]).toBe(`v1,${createHmac("sha256", "s".repeat(32)).update("id.5.raw").digest("base64")}`);
  });
});

describe("reports", () => {
  it("reach the client only after a person approved them", async () => {
    const c = await w.connected(); await w.run(1);
    await w.db.q("update connections set created_at='2026-10-01'"); await w.db.q("delete from reports");
    expect(await draft(w.db, c.agency.id, c.clientId, "2026-11-01", w.ctx.now())).toBe(true);
    const [r] = await w.db.q<{ id: string }>("select id from reports");
    expect(await sendReport(w.db, r.id, w.ctx.now())).toBeNull();
    expect(await approveReport(w.db, r.id, "Priya", w.ctx.now())).toBe(true); expect(await approveReport(w.db, r.id, "Priya", w.ctx.now())).toBe(false);
    expect(await sendReport(w.db, r.id, w.ctx.now())).toBe("a@x.test");
  });
  it("say so when a month was watched too briefly", async () => {
    const c = await w.connected(); await w.db.q("update connections set created_at='2026-11-25'");
    expect(await draft(w.db, c.agency.id, c.clientId, "2026-11-01", w.ctx.now())).toBe(false);
    expect((await w.db.q<any>("select state from reports"))[0].state).toBe("not_enough_data");
  });
});

it("counts uses per window", async () => {
  for (let i = 0; i < 3; i++) expect(await allow(w.db, "k", 3, 60, 1000)).toBe(true);
  expect(await allow(w.db, "k", 3, 60, 1000)).toBe(false); expect(await allow(w.db, "k", 3, 60, 61_000)).toBe(true); expect(await allow(w.db, "other", 3, 60, 1000)).toBe(true);
});
it("goes back only to our own pages after signing in", () => {
  expect(safeNext("/incidents/abc-1")).toBe("/incidents/abc-1"); expect(safeNext("/connect/new?client=a-b")).toBe("/connect/new?client=a-b");
  for (const bad of ["//evil.com", "https://evil.com", "/clients//evil.com", "/clients/../api", "/\\evil.com", undefined, ["/clients"]]) expect(safeNext(bad)).toBe("/clients");
});

it("keeps up with 5,000 notices from Meta", async () => {
  // Not through Meta: this measures our own storage and rules.
  const c = await w.connected(); await w.run(1);
  const t0 = Date.now();
  for (let i = 0; i < 5000; i++) await w.hook(c.id, "message_template_status_update", { event: "APPROVED", message_template_id: String(i), message_template_name: `t${i}`, message_template_language: "en" }, { at: new Date(w.ctx.now().getTime() + i * 1000) });
  let left = 1, runs = 0;
  while (left && runs++ < 60) { await w.tick(); w.advance(1); left = (await w.db.q<{ n: number }>("select count(*)::int n from webhook_events where processed_at is null and parked_at is null"))[0].n; }
  console.log(`5,000 notices: ${Math.round((Date.now() - t0) / 1000)} s, ${runs} runs`);
  expect(left).toBe(0); expect(Date.now() - t0).toBeLessThan(300_000);
}, 300_000);
