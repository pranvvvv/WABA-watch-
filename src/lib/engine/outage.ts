import type { Q } from "../db";
import { RULES } from "../rules";
import { MIN, type IncidentRow, type OutMessage } from "./types";

/** Problems that many numbers can share. Meta's decisions about one account always get their own alert. */
const SHARED = [7, 8, 13, 14, 16];
const WINDOW = 10 * MIN, ENOUGH = 3;

/**
 * Three or more of an agency's numbers with the same problem within 10 minutes become one alert.
 * Numbers that join later are gathered into an update, sent at most every 10 minutes.
 */
export async function joinOutage(q: Q, i: IncidentRow, now: Date): Promise<{ id: string; send: boolean; step: string } | null> {
  if (!SHARED.includes(i.rule)) return null;
  await q.q("select 1 from agencies where id=$1 for update", [i.agency_id]);
  const since = new Date(now.getTime() - WINDOW);
  const [o] = await q.q<{ id: string; lead_id: string; updates: number }>(
    `select o.* from outages o where o.agency_id=$1 and o.rule=$2 and o.last_joined_at > $3
     and exists (select 1 from incidents where outage_id=o.id and state in ('open','escalated','acknowledged')) order by o.started_at desc limit 1`, [i.agency_id, i.rule, since]);
  if (o) {
    await q.q("update incidents set outage_id=$2 where id=$1", [i.id, o.id]);
    const [waiting] = await q.q("select 1 from notifications where incident_id=$1 and step like 'group#%' and state='queued'", [o.lead_id]);
    const [lead] = await q.q<IncidentRow>("select * from incidents where id=$1", [o.lead_id]);
    const m = JSON.stringify(await outageMessage(q, o.id, lead, "group"));
    if (waiting) await q.q("update notifications set message=$2::text::jsonb where incident_id=$1 and step like 'group#%' and state='queued'", [o.lead_id, m]);
    else await q.q(`insert into notifications (agency_id, incident_id, channel_id, step, message, next_attempt_at, created_at)
      select agency_id, incident_id, channel_id, $2, $3::text::jsonb, $4, $5 from notifications where incident_id=$1 and step like 'group#%:0' on conflict do nothing`, [o.lead_id, `group#${o.id}:${o.updates + 1}`, m, new Date(now.getTime() + WINDOW), now]);
    await q.q("update outages set last_joined_at=$2, updates=updates+$3 where id=$1", [o.id, now, waiting ? 0 : 1]);
    return { id: o.id, send: false, step: "" };
  }
  const near = await q.q<{ id: string }>("select id from incidents where agency_id=$1 and rule=$2 and state in ('open','escalated') and outage_id is null and opened_at > $3 and id<>$4", [i.agency_id, i.rule, since, i.id]);
  if (near.length + 1 < ENOUGH) return null;
  const [made] = await q.q<{ id: string }>("insert into outages (agency_id, rule, lead_id, started_at, last_joined_at) values ($1,$2,$3,$4,$4) returning id", [i.agency_id, i.rule, i.id, now]);
  const ids = [i.id, ...near.map((n) => n.id)].join(",");
  await q.q("update incidents set outage_id=$1 where id = any(string_to_array($2, ',')::uuid[])", [made.id, ids]);
  // The alerts that haven't left yet are replaced by the group's one.
  await q.q("delete from notifications where state='queued' and attempts=0 and incident_id = any(string_to_array($1, ',')::uuid[])", [ids]);
  return { id: made.id, send: true, step: `group#${made.id}:0` };
}

export async function outageMessage(q: Q, id: string, lead: IncidentRow, step: string): Promise<OutMessage> {
  const rows = await q.q<{ client: string; number: string }>(
    `select c.name client, coalesce(n.display_number, (select string_agg(display_number, ', ' order by display_number) from numbers where connection_id=i.connection_id)) number
     from incidents i join clients c on c.id=i.client_id left join numbers n on n.id=i.number_id where i.outage_id=$1 and i.state in ('open','escalated','acknowledged') order by c.name, 2`, [id]);
  // Our own test number failing too is the only fair hint that Meta itself is down.
  const [meta] = await q.q("select 1 from incidents i join agencies a on a.id=i.agency_id where a.internal and i.rule in (7,8,13,14,16) and i.state in ('open','escalated','acknowledged') limit 1");
  const name = RULES[lead.rule].name, again = /^(escalate|repeat)/.test(step) ? "Nobody has acknowledged this yet.\n\n" : /^daily/.test(step) ? "Daily reminder.\n\n" : "";
  const head = `${lead.severity.toUpperCase()} · ${rows.length} clients or numbers · ${name}`;
  return {
    subject: head,
    text: `${head}\n\n${again}${meta ? "Possible Meta outage: WABA Watch's own test number has a problem too.\n\n" : ""}The same problem appeared on these at about the same time:\n${rows.slice(0, 40).map((r) => `${r.client}, ${r.number}`).join("\n")}${rows.length > 40 ? `\nand ${rows.length - 40} more` : ""}\n\n${lead.effect}\nDo this now: ${lead.next_step}`,
    buttons: [{ text: "Acknowledge all", action: `ack:${lead.id}`, emailUrl: "{app}/clients" }, { text: "Open WABA Watch", url: "{app}/clients" }],
  };
}

/** The lead incident, once nothing in the group is open any more. */
export async function wholeOutageOver(q: Q, id: string): Promise<IncidentRow | null> {
  const [open] = await q.q("select 1 from incidents where outage_id=$1 and state in ('open','escalated','acknowledged') limit 1", [id]);
  return open ? null : (await q.q<IncidentRow>("select i.* from outages o join incidents i on i.id=o.lead_id where o.id=$1", [id]))[0] ?? null;
}
