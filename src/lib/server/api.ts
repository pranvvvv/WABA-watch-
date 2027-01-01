import { appUrl } from "../config";
import { asUser, getDb } from "../db";
import { redact } from "../crypto";
import { currentMember, type Member } from "./session";
import { allow } from "./limit";

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly fix: string, readonly metaCode: number | null = null) { super(message); }
}
const reply = (e: ApiError) => Response.json({ error: { code: e.code, message: e.message, fix: e.fix, meta_code: e.metaCode } }, { status: e.status });
export const notFound = () => new ApiError(404, "not_found", "We couldn't find that.", "Go back to the client list and open it again.");
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const planLimit = (message: string) => new ApiError(402, "plan_limit", message, "The owner can choose a bigger plan under Billing.");
export const tooMany = () => new ApiError(429, "too_many", "That was a lot of requests.", "Wait a few minutes and try again.");
/** For actions that send something or cost a call to Meta. */
export async function throttle(key: string, max: number, seconds: number) {
  if (!(await allow(await getDb(), key, max, seconds))) throw tooMany();
}

type Handler = (a: { m: Member; id: string; body: any; req: Request }) => Promise<unknown>;

/** Signed-in JSON route: one error shape, same-origin writes only, viewers can't write. */
export function route(fn: Handler, opt: { owner?: boolean } = {}) {
  return async (req: Request, c: { params: Promise<Record<string, string>> }): Promise<Response> => {
    try {
      const m = await currentMember();
      if (!m) throw new ApiError(401, "signed_out", "You are signed out.", "Sign in again.");
      if (m.locked) throw new ApiError(402, "no_seat", "Your agency's plan has no seat for you right now.", "Ask the owner to choose a bigger plan.");
      if (opt.owner && m.role !== "owner") throw new ApiError(403, "owner_only", "Only the owner can do this.", "Ask the owner of your agency.");
      const write = req.method !== "GET";
      if (write) {
        const o = req.headers.get("origin");
        if (o !== new URL(appUrl()).origin && o !== new URL(req.url).origin) throw new ApiError(403, "bad_origin", "This request came from another site.", "Open WABA Watch directly and try again.");
        if (m.role === "viewer") throw new ApiError(403, "read_only", "Your account can only view.", "Ask the owner to make this change.");
        await throttle(`write:${m.userId}`, 120, 60);
      }
      const { id = "" } = (await c.params) ?? {};
      if (id && !UUID.test(id)) throw notFound();
      const body = write ? await req.json().catch(() => ({})) : {};
      return Response.json((await fn({ m, id, body: body && typeof body === "object" ? body : {}, req })) ?? { ok: true });
    } catch (e) {
      if (e instanceof ApiError) return reply(e);
      console.error("api", redact(String((e as Error)?.stack ?? e)));
      return reply(new ApiError(500, "server_error", "Something went wrong on our side.", "Try again. If it keeps happening, contact support."));
    }
  };
}

/** Confirms, under row-level security, that this member may see the row. */
export async function assertVisible(m: Member, table: "clients" | "connections" | "incidents" | "channels" | "templates" | "numbers" | "reports", id: string) {
  const rows = await asUser(await getDb(), m.userId, (q) => q.q(`select id from ${table} where id=$1`, [id]));
  if (!rows.length) throw notFound();
}

export function text(body: any, key: string, label: string, max = 200): string {
  const v = typeof body[key] === "string" ? body[key].trim() : "";
  if (!v) throw new ApiError(400, "missing_field", `${label} is missing.`, `Fill in ${label.toLowerCase()}.`);
  if (v.length > max) throw new ApiError(400, "too_long", `${label} is too long.`, `Use at most ${max} characters.`);
  return v;
}
export function email(body: any, key: string, label: string): string {
  const v = text(body, key, label).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new ApiError(400, "bad_email", `${label} doesn't look right.`, "Check the address, for example name@agency.com.");
  return v;
}
export function numeric(body: any, key: string, label: string): string {
  const v = text(body, key, label, 32);
  if (!/^\d{5,}$/.test(v)) throw new ApiError(400, "bad_id", `${label} should be a long number.`, `Copy ${label} from Meta again. It contains digits only.`);
  return v;
}
