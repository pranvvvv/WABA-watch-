import { RULES } from "./rules";
import type { ClientRow, IncidentView } from "./server/queries";

/** Invented businesses. The phone numbers come from the UK range reserved for fiction. */
export function demoData(now: Date): { rows: ClientRow[]; incidents: Record<string, IncidentView> } {
  const at = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();
  const ban = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 6));
  const make = (id: string, rule: number, client: string, contact: string, number: string, data: any, deadline: Date | null, over: Partial<IncidentView>): IncidentView => {
    const c = RULES[rule].copy({ data, deadline, tz: "Europe/London" });
    return { id, rule, client: { id, name: client, contact }, number, severity: "warning", state: "open", summary: c.summary, effect: c.effect, next: c.next, metaUrl: c.url, metaError: null, deadline: deadline?.toISOString() ?? null, openedAt: at(6), acknowledgedBy: null, resolvedAt: null, knownFirst: null, notReal: false, connectionId: id, timeline: [], ...over };
  };
  const bloom = make("demo-1", 1, "Bloom Dental", "Ana Reyes", "+44 20 7946 0123", {}, ban, { severity: "critical" });
  bloom.timeline = [{ at: at(6), kind: "opened", text: `Meta sent a notice: ${bloom.summary}` }, { at: at(6), kind: "sent", text: "Alert sent to Priya by Telegram." }, { at: at(6), kind: "sent", text: "Alert sent to Priya by email." }];
  const gym = make("demo-2", 11, "Harbour Gym", "Tom Ellis", "+44 20 7946 0155", { name: "class_reminder", status: "PAUSED" }, null, { state: "acknowledged", acknowledgedBy: "Priya", openedAt: at(95) });
  gym.timeline = [{ at: at(95), kind: "opened", text: `Meta sent a notice: ${gym.summary}` }, { at: at(95), kind: "sent", text: "Alert sent to Priya by Telegram." }, { at: at(89), kind: "acknowledged", text: "Acknowledged by Priya. Repeats stopped." }];
  const nila = make("demo-3", 16, "Nila Interiors", "Nila Rao", "+44 20 7946 0161", { reason: "token" }, null, { openedAt: at(38), metaError: { code: 190, message: "Error validating access token: Session has expired." } });
  nila.timeline = [{ at: at(39), kind: "suspected", text: "First seen by a scheduled check. Checking again in a minute." }, { at: at(38), kind: "opened", text: `Confirmed on a second look: ${nila.summary}` }, { at: at(38), kind: "sent", text: "Alert sent to Priya by Telegram." }];
  const row = (i: IncidentView, status: ClientRow["status"], sub: string): ClientRow => ({ id: i.id, name: i.client.name, status, numbers: i.number, line: i.summary, sub, incident: { id: i.id, canAck: i.state === "open", rule: i.rule }, needsSetup: false, connectionId: i.id });
  const ok = (id: string, name: string, numbers: string, line: string): ClientRow => ({ id, name, status: "healthy", numbers, line, sub: "", incident: null, needsSetup: false, connectionId: id });
  return { incidents: { "demo-1": bloom, "demo-2": gym, "demo-3": nila }, rows: [row(bloom, "critical", "Opened 6 minutes ago"), row(gym, "warning", "Seen by Priya"), row(nila, "unknown", "Last good check 48 minutes ago. It was healthy then."), ok("demo-4", "Kite Tutors", "+44 20 7946 0178", "No problems in 41 days"), ok("demo-5", "Oak Street Bakery", "+44 20 7946 0190", "No problems in 12 days")] };
}
