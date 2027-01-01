import { readFileSync, readdirSync, mkdirSync } from "node:fs";
import path from "node:path";
import { databaseUrl, mode } from "./config";

/** Pass JSON as `$n::text::jsonb` with JSON.stringify: both drivers agree on that form. */
export interface Q {
  q<T = Record<string, any>>(sql: string, params?: unknown[]): Promise<T[]>;
}
export interface Db extends Q {
  tx<T>(fn: (q: Q) => Promise<T>): Promise<T>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

const sqlDir = () => path.join(process.cwd(), "supabase");

export async function openLocal(dataDir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (dataDir) mkdirSync(path.dirname(dataDir), { recursive: true });
  const pg = await PGlite.create(dataDir);
  const wrap = (c: { query: (s: string, p?: any[]) => Promise<{ rows: unknown[] }> }): Q => ({
    q: async <T,>(s: string, p: unknown[] = []) => (await c.query(s, p as any[])).rows as T[],
  });
  const db: Db = {
    ...wrap(pg),
    tx: (fn) => pg.transaction((t) => fn(wrap(t))) as any,
    exec: async (s) => { await pg.exec(s); },
    close: () => pg.close(),
  };
  await db.exec(readFileSync(path.join(sqlDir(), "local-prelude.sql"), "utf8"));
  await migrate(db);
  return db;
}

export async function openPostgres(url: string): Promise<Db> {
  const { default: postgres } = await import("postgres");
  // prepare:false keeps this working through Supabase's transaction pooler.
  // Always encrypted, except to a database on this machine.
  // Hyperdrive's address is inside Cloudflare too; it encrypts the way out by itself.
  const ssl = /^(localhost$|127\.|\[::1\])|\.hyperdrive\.local$/.test(new URL(url).hostname) ? false : ("require" as const);
  const sql = postgres(url, { ssl, prepare: false, fetch_types: false, max: 5, idle_timeout: 10, connect_timeout: 10, onnotice: () => {} });
  const wrap = (s: any): Q => ({ q: async <T,>(t: string, p: unknown[] = []) => [...(await s.unsafe(t, p))] as T[] });
  return {
    ...wrap(sql),
    tx: (fn) => sql.begin((t) => fn(wrap(t))) as any,
    exec: async (s) => { await sql.unsafe(s); },
    close: () => sql.end(),
  };
}

export async function migrate(db: Db): Promise<string[]> {
  await db.exec(`create schema if not exists app_private;
    create table if not exists app_private.migrations (name text primary key, applied_at timestamptz default now())`);
  const done = new Set((await db.q<{ name: string }>("select name from app_private.migrations")).map((r) => r.name));
  const dir = path.join(sqlDir(), "migrations");
  const ran: string[] = [];
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(f)) continue;
    const body = readFileSync(path.join(dir, f), "utf8");
    await db.exec(`begin;\n${body}\ninsert into app_private.migrations (name) values ('${f}');\ncommit;`);
    ran.push(f);
  }
  return ran;
}

const g = globalThis as unknown as { __wwDb?: Promise<Db> };
/** On Cloudflare a connection belongs to the request that opened it, so each request gets its own. */
const perRequest = new WeakMap<object, Promise<Db>>();
const CF = Symbol.for("__cloudflare-context__");

export function getDb(): Promise<Db> {
  const m = mode();
  if (m === "unconfigured") throw new Error("No database configured. See .env.example.");
  const request = (globalThis as any)[CF]?.ctx as object | undefined;
  if (m === "live" && request) {
    let db = perRequest.get(request);
    if (!db) perRequest.set(request, (db = openPostgres(databaseUrl()!)));
    return db;
  }
  g.__wwDb ??= m === "live" ? openPostgres(databaseUrl()!) : openLocal(path.join(process.cwd(), ".data", "pg"));
  g.__wwDb.catch(() => { g.__wwDb = undefined; });
  return g.__wwDb;
}

/** Runs queries as a signed-in person, so row-level security applies. */
export function asUser<T>(db: Db, userId: string, fn: (q: Q) => Promise<T>): Promise<T> {
  return db.tx(async (q) => {
    await q.q("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role: "authenticated" })]);
    await q.q("set local role authenticated");
    return fn(q);
  });
}
