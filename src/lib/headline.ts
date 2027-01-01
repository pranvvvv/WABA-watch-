import type { ClientRow } from "./server/queries";

export function headline(rows: ClientRow[]): string {
  const n = (s: string) => rows.filter((r) => r.status === s).length;
  const need = n("critical") + n("warning");
  const parts = [need && `${need} need${need === 1 ? "s" : ""} attention`, n("unknown") && `${n("unknown")} unknown`, n("setup") && `${n("setup")} setting up`, n("paused") && `${n("paused")} paused`, n("healthy") && `${n("healthy")} healthy`].filter(Boolean) as string[];
  return n("healthy") === rows.length ? (rows.length === 1 ? "Your client is healthy" : `All ${rows.length} clients are healthy`) : parts.join(", ");
}

