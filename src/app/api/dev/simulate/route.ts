import { ApiError, assertVisible, route } from "@/lib/server/api";
import { isLocal } from "@/lib/config";
import { getCtx } from "@/lib/server/ctx";
import { loadFake, saveFake, type FakeAccount } from "@/lib/dev/fake-meta";
import { sendFakeWebhook } from "@/lib/dev/seed";
import { processEvents } from "@/lib/engine/webhooks";
import { deliver } from "@/lib/engine/notify";

const inDays = (n: number) => new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(Date.now() + n * 86_400_000));

/** Local mode only: makes the fake Meta server misbehave. */
export const POST = route(async ({ m, body }) => {
  if (!isLocal()) throw new ApiError(404, "not_found", "Not available.", "This only exists in local mode.");
  const id = String(body.connectionId ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(400, "bad_id", "Pick an account.", "Choose one from the list.");
  await assertVisible(m, "connections", id);
  const ctx = await getCtx();
  const [{ waba_id: waba }] = await ctx.db.q<any>("select waba_id from connections where id=$1", [id]);
  const f = (await loadFake(ctx.db, waba))!;
  const hook = (field: string, v: unknown, entry?: string) => sendFakeWebhook(ctx, id, waba, field, v, entry);
  const set = async (fn: (f: FakeAccount) => void) => { fn(f); await saveFake(ctx.db, waba, f); };
  switch (body.scenario) {
    case "test": await hook("account_update", { event: "ACCOUNT_VIOLATION" }, "0"); break;
    case "ban": await hook("account_update", { event: "DISABLED_UPDATE", ban_info: { waba_ban_state: "SCHEDULE_FOR_DISABLE", waba_ban_date: inDays(6) } }); break;
    case "restricted": await hook("account_update", { event: "ACCOUNT_RESTRICTION", restriction_info: [{ restriction_type: "RESTRICTED_BIZ_INITIATED_MESSAGING", expiration: Math.floor(Date.now() / 1000) + 86400 }] }); break;
    case "template": await hook("message_template_status_update", { event: "PAUSED", message_template_id: f.templates[0].id, message_template_name: f.templates[0].name, message_template_language: "en_GB", reason: "NONE" }); break;
    case "blocked": await set((x) => { x.numbers[0].health = "BLOCKED"; }); break;
    case "red": await set((x) => { x.numbers[0].quality = "RED"; }); break;
    case "token": await set((x) => { x.tokenValid = false; }); break;
    case "recover":
      await set((x) => { x.tokenValid = true; x.waba = "AVAILABLE"; x.templates[0].status = "APPROVED"; Object.assign(x.numbers[0], { health: "AVAILABLE", quality: "GREEN" }); });
      await hook("account_update", { event: "DISABLED_UPDATE", ban_info: { waba_ban_state: "REINSTATE" } });
      for (const t of await ctx.db.q<any>("select meta_template_id id, name from templates where connection_id=$1 and status in ('PAUSED','DISABLED')", [id]))
        await hook("message_template_status_update", { event: "APPROVED", message_template_id: t.id, message_template_name: t.name, message_template_language: "en_GB", reason: "NONE" });
      break;
    default: throw new ApiError(400, "bad_scenario", "Unknown scenario.", "Pick one from the list.");
  }
  // Polled problems normally take up to 10 minutes to be seen. Check now instead.
  await ctx.db.q("update numbers set next_check_at=now() where connection_id=$1", [id]);
  await processEvents(ctx); await deliver(ctx);
});
