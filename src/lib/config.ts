/**
 * live          there is a database address: Supabase, real Meta, real alerts.
 * local         no address on a developer machine: embedded Postgres,
 *               fake Meta server, simulated alerts. Nothing leaves the machine.
 * unconfigured  deployed without a database: only the landing page and demo work.
 */
export type Mode = "live" | "local" | "unconfigured";

const cloudflare = () => (globalThis as any)[Symbol.for("__cloudflare-context__")];

/** On Cloudflare the database is reached through Hyperdrive, because Workers don't accept Supabase's own certificate. */
export const databaseUrl = (): string | undefined => cloudflare()?.env?.HYPERDRIVE?.connectionString ?? process.env.DATABASE_URL;

export function mode(): Mode {
  if (databaseUrl()) return "live";
  if (process.env.VERCEL || process.env.DISABLE_LOCAL_MODE) return "unconfigured";
  return "local";
}

export const isLocal = () => mode() === "local";
export const telegramReady = () => isLocal() || !!(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_BOT_USERNAME && process.env.TELEGRAM_WEBHOOK_SECRET);

export function need(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return v;
}

export function appUrl(): string {
  const u = process.env.APP_URL ?? (isLocal() ? "http://localhost:3000" : need("APP_URL"));
  return u.replace(/\/$/, "");
}

export function serverKey(): string {
  return isLocal() ? "local-development-only" : need("SERVER_KEY");
}

export const GRAPH_VERSION = "v27.0";
