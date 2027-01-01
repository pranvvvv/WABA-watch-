import { readFileSync } from "node:fs";
import { migrate, openLocal, openPostgres } from "@/lib/db";
import { fakeMeta, loadFake, newFake, saveFake, type FakeAccount } from "@/lib/dev/fake-meta";
import { MetaClient } from "@/lib/meta/client";
import { connect } from "@/lib/engine/connect";
import { receive, verifyChallenge } from "@/lib/engine/webhooks";
import { tick } from "@/lib/engine/poller";
import { hmac } from "@/lib/crypto";
import type { Ctx, IncidentRow, OutMessage } from "@/lib/engine/types";

export const WABA = "102290129340398";

/** Runs the same tests through the production driver: set TEST_DATABASE_URL to a throwaway server. */
async function freshPostgres(url: string) {
  const admin = await openPostgres(url), name = `ww_test_${crypto.randomUUID().slice(0, 8)}`;
  await admin.exec(`create database ${name}`); await admin.close();
  const u = new URL(url); u.pathname = `/${name}`;
  const db = await openPostgres(u.toString());
  await db.exec(readFileSync("supabase/local-prelude.sql", "utf8"));
  await migrate(db);
  return db;
}

export async function world(start = "2026-12-16T12:00:00Z") {
  const db = process.env.TEST_DATABASE_URL ? await freshPostgres(process.env.TEST_DATABASE_URL) : await openLocal();
  let t = new Date(start).getTime();
  const outbox: { to: string; kind: string; m: OutMessage }[] = [];
  const down = { telegram: false, email: false, webhook: false };
  const hooks: { url: string; secret: string; id: string; body: any }[] = [];
  const ctx: Ctx = {
    db, now: () => new Date(t), appUrl: "https://ww.test",
    meta: new MetaClient(fakeMeta(db, () => new Date(t), (url, p) => verifyChallenge(db, url.split("/").pop()!, p))),
    send: {
      telegram: async (to, m) => { if (down.telegram) throw new Error("down"); outbox.push({ to, kind: "telegram", m }); return { providerId: "1", simulated: false }; },
      email: async (to, m) => { if (down.email) throw new Error("down"); outbox.push({ to, kind: "email", m }); return { providerId: "2", simulated: false }; },
      webhook: async (url, secret, id, body) => { if (down.webhook) throw new Error("down"); hooks.push({ url, secret, id, body }); return { providerId: null, simulated: false }; },
    },
  };
  const w = {
    db, ctx, outbox, down, hooks,
    advance: (min: number) => { t += min * 60_000; },
    /** Runs the scheduler once a minute, as production does. */
    async run(min: number) { for (let i = 0; i < min; i++) { t += 60_000; await tick(ctx); } },
    tick: () => tick(ctx),
    async agency(name = "Agency") {
      const [a] = await db.q<{ id: string }>("insert into agencies (name, last_digest_on) values ($1, '2026-12-16') returning id", [name]);
      const user = crypto.randomUUID();
      await db.q("insert into members (agency_id, user_id, name, email) values ($1,$2,'Priya','p@x.test')", [a.id, user]);
      await db.q("insert into channels (agency_id, kind, role, label, address) values ($1,'telegram','primary','Priya','111'), ($1,'email','primary','Priya','p@x.test'), ($1,'telegram','backup','Sam','222')", [a.id]);
      return { id: a.id, user };
    },
    async client(agencyId: string, name = "Bloom Dental") {
      return (await db.q<{ id: string }>("insert into clients (agency_id, name, contact_name, contact_email, agreement_token) values ($1,$2,'Ana Reyes','a@x.test',$3) returning id", [agencyId, name, crypto.randomUUID()]))[0].id;
    },
    async connected(waba = WABA, over: Partial<FakeAccount> = {}, agency?: { id: string; user: string }) {
      const a = agency ?? (await w.agency());
      const clientId = await w.client(a.id);
      const f = newFake({ id: waba, display: "+44 20 7946 0123", ...over });
      await saveFake(db, waba, f);
      const r = await connect(ctx, { agencyId: a.id, clientId, actor: "Priya" }, { appId: f.appId, appSecret: f.appSecret, token: f.token, wabaId: waba });
      return { agency: a, clientId, id: r.connectionId!, steps: r.steps, fake: f };
    },
    async fake(fn: (f: FakeAccount) => void, waba = WABA) { const f = (await loadFake(db, waba))!; fn(f); await saveFake(db, waba, f); },
    async hook(id: string, field: string, value: any, opt: { at?: Date; waba?: string; secret?: string } = {}) {
      const waba = opt.waba ?? WABA;
      const raw = Buffer.from(JSON.stringify({ object: "whatsapp_business_account", entry: [{ id: waba, time: Math.floor((opt.at ?? ctx.now()).getTime() / 1000), changes: [{ field, value }] }] }));
      return receive(ctx, id, raw, `sha256=${hmac(opt.secret ?? `secret${waba}`, raw)}`);
    },
    incidents: (rule?: number) => db.q<IncidentRow>(`select * from incidents ${rule ? `where rule=${rule}` : ""} order by first_seen_at, id`),
    live: async () => (await db.q<IncidentRow>("select * from incidents where state in ('open','escalated','acknowledged') order by rule")).map((i) => i.rule),
  };
  return w;
}
export type World = Awaited<ReturnType<typeof world>>;
