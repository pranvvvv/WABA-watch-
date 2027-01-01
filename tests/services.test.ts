import { afterEach, expect, it, vi } from "vitest";
import { world } from "./helpers";
import { checkServices, isFounder } from "@/lib/server/services";
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
it("reports what each service really answers, and never a key", async () => {
  const w = await world(new Date().toISOString());
  const env = { APP_URL: "https://ww.test", RESEND_API_KEY: "re_secretsecret", ALERT_FROM_EMAIL: "WABA Watch <alerts@mail.ww.test>", TELEGRAM_BOT_TOKEN: "123456:telegramsecret", TELEGRAM_BOT_USERNAME: "ww_bot", TELEGRAM_WEBHOOK_SECRET: "x", DODO_API_KEY: "dodosecret", DODO_WEBHOOK_SECRET: "whsec_x", DODO_PRODUCTS: '{"solo_month":"p1","extra_month":"a1"}' };
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const reply = (telegramUrl: string, resend: object) => vi.stubGlobal("fetch", async (u: string) => {
    if (u.includes("getMe")) return Response.json({ ok: true, result: { username: "ww_bot" } });
    if (u.includes("getWebhookInfo")) return Response.json({ ok: true, result: { url: telegramUrl } });
    if (u.includes("resend")) return Response.json(resend);
    if (u.includes("dodo")) return Response.json({ name: "Solo" });
    if (u.includes("graph")) return Response.json({ error: { code: 2500 } }, { status: 400 });
    throw new Error("no answer for 123456:telegramsecret");
  });
  reply("https://ww.test/webhooks/telegram", { data: [{ name: "ww.test", status: "verified" }] });
  let s = await checkServices(w.db); const of = (n: string) => s.find((x) => x.name.startsWith(n))!.state;
  expect([of("Database"), of("Email"), of("Telegram"), of("Payments"), of("Meta"), of("Sign-in")]).toEqual(["working", "working", "working", "working", "missing", "failing"]); expect(JSON.stringify(s)).not.toMatch(/secretsecret|telegramsecret|dodosecret/);
  reply("https://old.test/", { data: [{ name: "ww.test", status: "pending" }] }); s = await checkServices(w.db); expect([of("Email"), of("Telegram")]).toEqual(["failing", "failing"]);
  await w.db.close();
});
it("is only for the founder", () => {
  vi.stubEnv("DATABASE_URL", "postgres://x"); vi.stubEnv("PILOT_EMAILS", "me@ww.test, pilot@agency.test");
  expect(isFounder({ email: "Me@ww.test" } as any)).toBe(true); expect(isFounder({ email: "pilot@agency.test" } as any)).toBe(false); expect(isFounder({ email: "" } as any)).toBe(false);
});
