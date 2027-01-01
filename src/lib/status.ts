export type Status = "critical" | "warning" | "unknown" | "setup" | "healthy" | "paused";
export const STATUS_ORDER: Status[] = ["critical", "warning", "unknown", "setup", "paused", "healthy"];
export const STATUS_LABEL: Record<Status, string> = { critical: "Critical", warning: "Warning", unknown: "Unknown", setup: "Setting up", healthy: "Healthy", paused: "Paused" };
const STALE = 30 * 60_000;

/** Being unable to see an account never counts as healthy. */
export function deriveStatus(i: { worst: "critical" | "warning" | "info" | null; blind: boolean; paused?: boolean; lastOk: Date | null; now: Date }): Status {
  if (i.paused) return "paused";
  if (i.worst === "critical") return "critical";
  if (i.blind || (i.lastOk && i.now.getTime() - i.lastOk.getTime() > STALE)) return "unknown";
  if (i.worst === "warning") return "warning";
  return i.lastOk ? "healthy" : "setup";
}

export function ago(d: Date | string, now: Date | string): string {
  const m = Math.max(0, Math.round((+new Date(now) - +new Date(d)) / 60_000));
  const u = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  return m < 1 ? "just now" : m < 60 ? `${u(m, "minute")} ago` : m < 48 * 60 ? `${u(Math.round(m / 60), "hour")} ago` : `${u(Math.round(m / 1440), "day")} ago`;
}
