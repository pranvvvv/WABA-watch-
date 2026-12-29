/**
 * live          DATABASE_URL is set: Supabase, real Meta, real alerts.
 * local         no DATABASE_URL on a developer machine: embedded Postgres,
 *               fake Meta server, simulated alerts. Nothing leaves the machine.
 * unconfigured  deployed without a database: only the landing page and demo work.
 */
export type Mode = "live" | "local" | "unconfigured";

export function mode(): Mode {
  if (process.env.DATABASE_URL) return "live";
  if (process.env.VERCEL || process.env.DISABLE_LOCAL_MODE) return "unconfigured";
  return "local";
}

export const isLocal = () => mode() === "local";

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
