import type { Health, NumberReading } from "../meta/client";
import { limitSignal } from "./webhook-signals";
import { HOUR, DAY, type ConnectionRow, type Signal } from "./types";

const RANK: Record<Health, number> = { AVAILABLE: 0, LIMITED: 1, BLOCKED: 2 };

/**
 * The APP line describes our own monitor app, not the client's live app, so it
 * is ignored. So is Meta's overall status, because it includes that line.
 */
export function healthOf(r: NumberReading): Health {
  return r.entities.filter((e) => e.entity_type !== "APP")
    .reduce<Health>((w, e) => (RANK[e.can_send_message] > RANK[w] ? e.can_send_message : w), "AVAILABLE");
}

export function readingSignals(conn: ConnectionRow, numberId: string, r: NumberReading): Signal[] {
  const out: Signal[] = [];
  const scopes = [
    { scope: "number" as const, scopeId: numberId, ents: r.entities.filter((e) => e.entity_type === "PHONE_NUMBER") },
    { scope: "connection" as const, scopeId: undefined, ents: r.entities.filter((e) => e.entity_type === "WABA" || e.entity_type === "BUSINESS") },
  ];
  for (const { scope, scopeId, ents } of scopes) {
    if (!ents.length) continue;
    const worst = ents.reduce((a, b) => (RANK[b.can_send_message] > RANK[a.can_send_message] ? b : a));
    const base = { scope, scopeId, source: "poll" as const };
    const err = worst.errors?.[0];
    const blocked = worst.can_send_message === "BLOCKED", limited = worst.can_send_message === "LIMITED";
    out.push({ ...base, rule: 7, severity: "critical", kind: blocked ? "problem" : "clear",
      data: blocked ? { entity: worst.entity_type, meta: err && { code: err.error_code, message: err.error_description, solution: err.possible_solution } } : undefined });
    if (!blocked) out.push({ ...base, rule: 8, severity: "warning", kind: limited ? "problem" : "clear",
      data: limited ? { entity: worst.entity_type, info: worst.additional_info?.[0] ?? null } : undefined });
  }
  const q = r.quality;
  if (q === "GREEN" || q === "YELLOW" || q === "RED")
    out.push({ rule: 9, scope: "number", scopeId: numberId, source: "poll", severity: q === "RED" ? "warning" : "info", kind: q === "GREEN" ? "clear" : "problem", data: { quality: q } });
  const l = r.limit && limitSignal(conn, r.limit, "poll");
  if (l) out.push(l);
  return out;
}

export interface Bucket { bucket: Date; sent: number; delivered: number }
const HALF = HOUR / 2;

/** Rules 13 and 14, from half-hour counts. `end` is the newest time Meta should have published. */
export function trafficSignals(numberId: string, buckets: Bucket[], end: Date, client: { drop: number; silence: boolean } = { drop: 0.2, silence: true }): Signal[] {
  const stop = Math.floor(end.getTime() / HALF) * HALF;
  const sum = (from: number, to: number) => {
    let sent = 0, delivered = 0;
    for (const b of buckets) { const t = b.bucket.getTime(); if (t >= from && t < to) { sent += b.sent; delivered += b.delivered; } }
    return { sent, delivered };
  };
  const base = { scope: "number", scopeId: numberId, source: "poll" } as const;
  const out: Signal[] = [];

  const recent = sum(stop - 2 * HOUR, stop);
  const norm = sum(stop - 14 * DAY, stop - 2 * HOUR);
  if (recent.sent >= 50 && norm.sent >= 200) {
    const share = recent.delivered / recent.sent, usual = norm.delivered / norm.sent;
    const bad = usual - share >= client.drop;
    out.push({ ...base, rule: 13, kind: bad ? "problem" : "clear", severity: bad && share < 0.5 ? "critical" : "warning", data: { share, norm: usual, ...recent } });
  }

  const quiet = sum(stop - 3 * HOUR, stop).sent;
  if (quiet > 0 || !client.silence) out.push({ ...base, rule: 14, kind: "clear", severity: "warning" });
  else {
    // Same weekday and time in both past weeks, so nights and weekends stay quiet.
    const past = [7, 14].map((d) => sum(stop - d * DAY - 3 * HOUR, stop - d * DAY).sent);
    if (Math.min(...past) >= 30) out.push({ ...base, rule: 14, kind: "problem", severity: "warning", data: { normal: Math.round((past[0] + past[1]) / 2) } });
  }
  return out;
}

export function freeReplySignal(numberId: string, used: number, month: string): Signal {
  return { rule: 15, scope: "number", scopeId: numberId, suffix: month, source: "poll", immediate: true, severity: "info", kind: used >= 800 ? "problem" : "clear", data: { used, month } };
}
