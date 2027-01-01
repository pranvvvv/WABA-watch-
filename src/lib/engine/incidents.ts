import type { Q } from "../db";
import { ABSORBS, RULES, dayTime, limitRank } from "../rules";
import { queueAlert, queueInfo } from "./notify";
import { wholeOutageOver } from "./outage";
import { DAY, HOUR, MIN, type ConnectionRow, type IncidentRow, type Severity, type Signal } from "./types";

export const LIVE = "('open','escalated','acknowledged')";
/** Slightly under a minute, so a check scheduled 60 seconds later always counts. */
const CONFIRM = 55_000;
const RANK: Record<Severity, number> = { info: 0, warning: 1, critical: 2 };

export const dedupeKey = (c: ConnectionRow, s: Pick<Signal, "rule" | "scope" | "scopeId" | "suffix">) =>
  [s.scope === "portfolio" ? c.agency_id : c.id, s.scope, s.scopeId ?? "", `r${s.rule}`, s.suffix].filter(Boolean).join(":");

export const logEvent = (q: Q, i: { id: string; agency_id: string }, type: string, message: string, at: Date, actor: string | null = null) =>
  q.q("insert into incident_events (agency_id, incident_id, type, message, actor, at) values ($1,$2,$3,$4,$5,$6)", [i.agency_id, i.id, type, message, actor, at]);

/** False when a newer event about the same subject was already applied. */
export async function advanceClock(q: Q, conn: ConnectionRow, subject: string, at: Date): Promise<boolean> {
  const rows = await q.q(
    `insert into event_clock (agency_id, connection_id, subject, last_event_time) values ($1,$2,$3,$4)
     on conflict (connection_id, subject) do update set last_event_time = excluded.last_event_time
       where event_clock.last_event_time <= excluded.last_event_time returning 1`, [conn.agency_id, conn.id, subject, at]);
  return rows.length > 0;
}

export interface Applied { /** Look again about a minute from now to confirm. */ recheck: boolean; incidentId?: string }

/** Applies one signal. Call inside a transaction. */
export async function applySignal(q: Q, conn: ConnectionRow, s: Signal, now: Date): Promise<Applied> {
  const key = dedupeKey(conn, s);
  await q.q("select pg_advisory_xact_lock(hashtext($1))", [conn.id]);
  const [live] = await q.q<IncidentRow>(`select * from incidents where dedupe_key = $1 and state in ${LIVE}`, [key]);
  const [suspect] = await q.q<IncidentRow>("select * from incidents where dedupe_key = $1 and state = 'suspected'", [key]);
  return s.kind === "clear" ? clear(q, s, live, suspect, now) : problem(q, conn, s, key, live, suspect, now);
}

async function problem(q: Q, conn: ConnectionRow, s: Signal, key: string, live: IncidentRow | undefined, suspect: IncidentRow | undefined, now: Date): Promise<Applied> {
  // The plan doesn't cover this number, so nobody is told about it.
  if (s.scope === "number" && (await q.q("select 1 from numbers where id=$1 and paused_at is not null", [s.scopeId])).length) return { recheck: false };
  const parents = Object.entries(ABSORBS).filter(([, kids]) => kids.includes(s.rule)).map(([r]) => Number(r));
  if (parents.length) {
    const numberId = s.scope === "number" ? s.scopeId! : null;
    const [parent] = await q.q<IncidentRow>(
      `select * from incidents where connection_id = $1 and state in ${LIVE} and rule in (${parents.join(",")})
       and (number_id is null or number_id = $2) order by rule limit 1`, [conn.id, numberId]);
    if (parent) {
      if (live) await merge(q, live, parent, now);
      if (suspect) await q.q("update incidents set state='dropped' where id=$1", [suspect.id]);
      return { recheck: false, incidentId: parent.id };
    }
  }

  if (live) return refresh(q, conn, s, live, now);

  if (s.source === "poll" && !s.immediate) {
    if (!suspect) {
      const i = await insert(q, conn, s, key, "suspected", now);
      await logEvent(q, i, "suspected", "First seen by a scheduled check. Checking again in a minute.", now);
      return { recheck: true, incidentId: i.id };
    }
    if (now.getTime() - suspect.first_seen_at.getTime() < CONFIRM) return { recheck: true, incidentId: suspect.id };
  }

  // The same problem coming back within a day continues the earlier incident.
  const [earlier] = await q.q<IncidentRow>(
    "select * from incidents where dedupe_key=$1 and state='resolved' and merged_into is null and resolved_at > $2 order by resolved_at desc limit 1",
    [key, new Date(now.getTime() - DAY)]);
  let i: IncidentRow;
  if (earlier) {
    if (suspect) await q.q("delete from incidents where id=$1", [suspect.id]);
    [i] = await q.q<IncidentRow>(
      `update incidents set state='open', cycle=cycle+1, resolved_at=null, recovering_since=null, acknowledged_by=null,
       acknowledged_at=null, known_first=null, not_real=false, alert_count=0, outage_id=null, opened_at=$2, last_signal_at=$2 where id=$1 returning *`, [earlier.id, now]);
    i = await rewrite(q, conn, s, i);
    await logEvent(q, i, "reopened", `Back again: ${i.summary}`, now);
  } else if (suspect) {
    [i] = await q.q<IncidentRow>("update incidents set state='open', opened_at=$2, last_signal_at=$2 where id=$1 returning *", [suspect.id, now]);
    i = await rewrite(q, conn, s, i);
    await logEvent(q, i, "opened", `Confirmed on a second look: ${i.summary}`, now);
  } else {
    i = await insert(q, conn, s, key, "open", now);
    await logEvent(q, i, "opened", s.source === "webhook" ? `Meta sent a notice: ${i.summary}` : i.summary, now);
  }
  await absorbChildren(q, i, now);
  await queueAlert(q, i, `open#${i.cycle}`, "primary", now);
  const next = i.severity === "critical" ? now.getTime() + 15 * MIN : i.rule === 16 ? now.getTime() + DAY : null;
  await q.q("update incidents set next_alert_at=$2 where id=$1", [i.id, next ? new Date(next) : null]);
  return { recheck: false, incidentId: i.id };
}

async function refresh(q: Q, conn: ConnectionRow, s: Signal, live: IncidentRow, now: Date): Promise<Applied> {
  const before = live;
  let i = await rewrite(q, conn, s, live);
  await q.q("update incidents set last_signal_at=$2, recovering_since=null where id=$1", [i.id, now]);
  if (before.recovering_since) await logEvent(q, i, "signal", "Not recovered after all. Still open.", now);
  const worse = RANK[i.severity] > RANK[before.severity];
  const moved = (i.deadline_at?.getTime() ?? 0) !== (before.deadline_at?.getTime() ?? 0);
  if (worse) {
    [i] = await q.q<IncidentRow>(
      `update incidents set state = case when severity='critical' then 'open' else state end,
         next_alert_at = case when severity='critical' then $2::timestamptz else next_alert_at end where id=$1 returning *`, [i.id, new Date(now.getTime() + 15 * MIN)]);
    await logEvent(q, i, "worse", `Now ${i.severity}: ${i.summary}`, now);
    await queueAlert(q, i, `worse#${i.cycle}:${i.severity}`, "primary", now);
  } else if (moved) {
    await logEvent(q, i, "signal", `Meta updated the date: ${i.summary}`, now);
    await queueAlert(q, i, `date#${i.cycle}:${i.deadline_at?.getTime() ?? 0}`, "primary", now);
  } else if (s.source === "webhook") {
    await logEvent(q, i, "signal", "Meta sent another notice about the same problem.", now);
  }
  return { recheck: false, incidentId: i.id };
}

async function clear(q: Q, s: Signal, live: IncidentRow | undefined, suspect: IncidentRow | undefined, now: Date): Promise<Applied> {
  if (suspect) {
    await q.q("update incidents set state='dropped' where id=$1", [suspect.id]);
    await logEvent(q, suspect, "dropped", "Fine on the second look. No alert sent.", now);
  }
  if (!live) return { recheck: false };
  // Another account in the portfolio may have a lower starting point.
  if (s.rule === 10 && s.data?.to && limitRank(s.data.to) < limitRank(live.data.from)) return { recheck: false };
  if (s.rule === 16 && s.data?.reason && live.data.reason !== s.data.reason) return { recheck: false };

  const [{ n }] = await q.q<{ n: number }>("select count(*)::int n from incident_events where incident_id=$1 and type='reopened' and at > $2", [live.id, new Date(now.getTime() - DAY)]);
  const hold = n >= 3 ? 2 * HOUR : s.source === "poll" && !s.immediate ? CONFIRM : 0;
  const since = live.recovering_since ?? now;
  if (!live.recovering_since && hold) {
    await q.q("update incidents set recovering_since=$2 where id=$1", [live.id, now]);
    await logEvent(q, live, "recovering", hold > HOUR ? "Looks healthy, but it has come back 3 times today. Waiting for 2 healthy hours." : "Looks healthy. Checking once more to be sure.", now);
  }
  if (now.getTime() - since.getTime() < hold) return { recheck: hold === CONFIRM, incidentId: live.id };
  await resolve(q, live, now);
  return { recheck: false, incidentId: live.id };
}

export async function resolve(q: Q, live: IncidentRow, now: Date, why = "Recovery confirmed.") {
  const [i] = await q.q<IncidentRow>(
    `update incidents set state='resolved', resolved_at=$2, recovering_since=null, next_alert_at=null where id=$1 and state in ${LIVE} returning *`, [live.id, now]);
  if (!i) return;
  await logEvent(q, i, "resolved", why, now);
  // A grouped problem is reported as over once, when the last number is back.
  const over = i.outage_id ? await wholeOutageOver(q, i.outage_id) : i;
  if (over && i.severity !== "info") await queueInfo(q, over, `resolved#${over.cycle}`, "resolved", now);
}

async function merge(q: Q, child: IncidentRow, parent: IncidentRow, now: Date) {
  await q.q("update incidents set state='resolved', resolved_at=$2, merged_into=$3, next_alert_at=null where id=$1", [child.id, now, parent.id]);
  await logEvent(q, child, "merged", `Part of a bigger problem: ${parent.summary}`, now);
  await logEvent(q, parent, "merged", `Took in a related problem: ${child.summary}`, now);
}

async function absorbChildren(q: Q, parent: IncidentRow, now: Date) {
  const kids = ABSORBS[parent.rule];
  if (!kids) return;
  const rows = await q.q<IncidentRow>(
    `select * from incidents where connection_id=$1 and id<>$2 and rule in (${kids.join(",")}) and state in ('suspected','open','escalated','acknowledged')
     and ($3::uuid is null or number_id=$3)`, [parent.connection_id, parent.id, parent.number_id]);
  for (const c of rows)
    if (c.state === "suspected") await q.q("update incidents set state='dropped' where id=$1", [c.id]);
    else await merge(q, c, parent, now);
}

async function copyFor(q: Q, conn: ConnectionRow, rule: number, data: any, deadline: Date | null) {
  const [a] = await q.q<{ timezone: string }>("select timezone from agencies where id=$1", [conn.agency_id]);
  return RULES[rule].copy({ data, deadline, tz: a.timezone });
}

async function insert(q: Q, conn: ConnectionRow, s: Signal, key: string, state: "suspected" | "open", now: Date): Promise<IncidentRow> {
  const c = await copyFor(q, conn, s.rule, s.data ?? {}, s.deadline ?? null);
  const [i] = await q.q<IncidentRow>(
    `insert into incidents (agency_id, client_id, connection_id, number_id, template_id, dedupe_key, rule, severity, state, source, data,
       summary, effect, next_step, meta_url, deadline_at, first_seen_at, last_signal_at, opened_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::text::jsonb,$12,$13,$14,$15,$16,$17,$17,$18) returning *`,
    [conn.agency_id, conn.client_id, conn.id, s.scope === "number" ? s.scopeId : null, s.scope === "template" ? s.scopeId : null, key, s.rule,
      s.severity, state, s.source, JSON.stringify(s.data ?? {}), c.summary, c.effect, c.next, c.url, s.deadline ?? null, now, state === "open" ? now : null]);
  return i;
}

/** Keeps the wording and severity in step with the newest signal. */
async function rewrite(q: Q, conn: ConnectionRow, s: Signal, i: IncidentRow): Promise<IncidentRow> {
  const data: Record<string, any> = { ...i.data, ...(s.data ?? {}), ...(s.rule === 10 && i.data.from ? { from: i.data.from } : {}) };
  // A restriction can grow: keep every type Meta has named.
  if (i.data.types && s.data?.types) data.types = [...new Set([...i.data.types, ...s.data.types])];
  const deadline = s.deadline ?? null;
  const c = await copyFor(q, conn, s.rule, data, deadline);
  const [r] = await q.q<IncidentRow>(
    `update incidents set data=$2::text::jsonb, severity=$3, summary=$4, effect=$5, next_step=$6, meta_url=$7, deadline_at=$8 where id=$1 returning *`,
    [i.id, JSON.stringify(data), s.severity, c.summary, c.effect, c.next, c.url, deadline]);
  return r;
}

// ------------------------------------------------------------------ people

/** Stops repeats. Safe to call twice. */
export async function acknowledge(q: Q, id: string, by: string, now: Date): Promise<IncidentRow | null> {
  const [i] = await q.q<IncidentRow>(
    "update incidents set state='acknowledged', acknowledged_by=$2, acknowledged_at=$3, next_alert_at = case when rule=16 then next_alert_at end where id=$1 and state in ('open','escalated') returning *", [id, by, now]);
  if (i) {
    await logEvent(q, i, "acknowledged", `Acknowledged by ${by}. Repeats stopped.`, now, by);
    // One answer covers every number in the group.
    if (i.outage_id) for (const o of await q.q<{ id: string }>("select id from incidents where outage_id=$1 and id<>$2 and state in ('open','escalated')", [i.outage_id, id])) await acknowledge(q, o.id, by, now);
    return i;
  }
  return (await q.q<IncidentRow>("select * from incidents where id=$1", [id]))[0] ?? null;
}

/** Records a false alarm. The incident itself still closes only on recovery. */
export async function markNotReal(q: Q, id: string, by: string, now: Date) {
  const [i] = await q.q<IncidentRow>(
    `update incidents set not_real=true, next_alert_at=null, state = case when state in ('open','escalated') then 'acknowledged' else state end,
     acknowledged_by=coalesce(acknowledged_by,$2), acknowledged_at=coalesce(acknowledged_at,$3) where id=$1 and not not_real returning *`, [id, by, now]);
  if (i) await logEvent(q, i, "not_real", `${by} marked this as not a real problem.`, now, by);
}

export async function answerKnownFirst(q: Q, id: string, yes: boolean, by: string, now: Date) {
  const [i] = await q.q<IncidentRow>("update incidents set known_first=$2 where id=$1 and state='resolved' and known_first is distinct from $2 returning *", [id, yes]);
  if (i) await logEvent(q, i, "known_first", yes ? "The agency knew before the client did." : "The client noticed first.", now, by);
}

// ------------------------------------------------------------- time passing

/** Everything that depends only on the clock. */
export async function sweep(q: Q, now: Date) {
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const live = (where: string, p: unknown[]) => q.q<IncidentRow>(`select * from incidents where state in ${LIVE} and (${where}) for update skip locked`, p);

  // Held webhook incidents have no later check to finish them.
  for (const i of await live("source='webhook' and recovering_since < $1", [ago(2 * HOUR)])) await resolve(q, i, now, "Healthy for 2 hours.");
  // Meta sends no "restriction lifted" notice, only an end time.
  for (const i of await live("rule in (3,4) and deadline_at < $1", [now])) await resolve(q, i, now, "The end time Meta gave has passed.");
  for (const i of await live("rule = 5 and last_signal_at < $1", [ago(7 * DAY)])) await resolve(q, i, now, "No further violations for 7 days.");
  for (const i of await live("rule = 10 and opened_at < $1", [ago(7 * DAY)])) {
    await q.q("update connections set limit_reference=$2 where coalesce(business_id, waba_id) = (select coalesce(business_id, waba_id) from connections where id=$1) and agency_id=$3", [i.connection_id, i.data.to, i.agency_id]);
    await resolve(q, i, now, "The lower limit has held for 7 days and is now treated as normal.");
  }
  for (const i of await live("rule = 12 and deadline_at < $1", [ago(DAY)])) await resolve(q, i, now, "The planned change date has passed.");
  for (const i of await live("rule = 13 and last_signal_at < $1", [ago(DAY)])) await resolve(q, i, now, "Not seen again for 24 hours.");
  for (const i of await live("rule = 15 and data->>'month' <> $1", [now.toISOString().slice(0, 7)])) await resolve(q, i, now, "A new month started, so the free allowance reset.");

  // Unanswered critical alerts: backup at 15 minutes, then everyone every 30.
  const due = await q.q<IncidentRow>("select * from incidents where next_alert_at <= $1 and not not_real and severity='critical' and state in ('open','escalated') for update skip locked", [now]);
  for (const i of due) {
    const [{ until }] = await q.q<{ until: Date | null }>("select muted_until until from clients where id=$1", [i.client_id]);
    if (until && until > now && ![1, 2].includes(i.rule)) { await q.q("update incidents set next_alert_at=$2 where id=$1", [i.id, new Date(until.getTime() + 15 * MIN)]); continue; }
    if (i.outage_id && (await q.q("select 1 from outages where id=$1 and lead_id<>$2", [i.outage_id, i.id])).length) { await q.q("update incidents set next_alert_at=null where id=$1", [i.id]); continue; }
    const n = i.alert_count + 1;
    if (i.state === "open") {
      await q.q("update incidents set state='escalated' where id=$1", [i.id]);
      const backups = await queueAlert(q, i, `escalate#${i.cycle}:${n}`, "all", now);
      await logEvent(q, i, "escalated", backups ? "Nobody acknowledged within 15 minutes. Backup contact alerted." : "Nobody acknowledged within 15 minutes, and no backup contact was reached. Alerted the primary contact again.", now);
    } else {
      await queueAlert(q, i, `repeat#${i.cycle}:${n}`, "all", now);
      await logEvent(q, i, "repeated", "Still not acknowledged. Alert sent again.", now);
    }
    await q.q("update incidents set alert_count=$2, next_alert_at=$3 where id=$1", [i.id, n, new Date(now.getTime() + 30 * MIN)]);
  }
  for (const i of await live("rule = 16 and next_alert_at <= $1 and not not_real", [now])) {
    await queueAlert(q, i, `daily#${i.cycle}:${i.alert_count + 1}`, "primary", now);
    await logEvent(q, i, "repeated", "Still can't see this account. Daily reminder sent.", now);
    await q.q("update incidents set alert_count=alert_count+1, next_alert_at=$2 where id=$1", [i.id, new Date(now.getTime() + DAY)]);
  }
}
export { dayTime };
