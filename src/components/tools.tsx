"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Switch } from "@astryxdesign/core/Switch";
import { TextInput } from "@astryxdesign/core/TextInput";
import { api, type Problem } from "@/lib/client-api";
import { Button } from "./button";
import { Snippet } from "./copy";
import { Segmented } from "./segmented";

type Guide = { steps: string[]; copy: { label?: string; value: string; note?: string }[]; link?: { label: string; href: string } };
const json = (v: unknown) => JSON.stringify(v, null, 2);
/** Apps that open a browser to sign in. Steps checked against each app's own documentation in January 2027. */
function signIn(tool: string, url: string): Guide {
  switch (tool) {
    case "claude": return { steps: ["Open Connectors in Claude and press Add custom connector.", "Enter the name and address below. Leave the other settings as they are and press Add.", "Press Connect. A WABA Watch page opens: check it and press Connect there too.", "On a Team or Enterprise plan, an owner first adds it under Organization settings, Connectors. Then each person presses Connect."],
      copy: [{ label: "Name", value: "WABA Watch" }, { label: "Address", value: url }], link: { label: "Open Connectors in Claude", href: "https://claude.ai/customize/connectors" } };
    case "chatgpt": return { steps: ["In ChatGPT, open Plugins. Press the plus button, then Add custom MCP server.", "Enter the name and address below and choose OAuth if it asks how to sign in.", "Accept the warning, press Create as a plugin, and sign in on the WABA Watch page that opens.", "Start a new chat, type @ and pick WABA Watch.", "Can’t see the button? Your plan or your workspace’s owner decides whether custom servers are allowed."],
      copy: [{ label: "Name", value: "WABA Watch" }, { label: "Address", value: url }], link: { label: "Open ChatGPT", href: "https://chatgpt.com/plugins" } };
    case "code": return { steps: ["Open a terminal and run the first command. “--scope user” makes it work in all your projects.", "Run the second command. Your browser opens, and you press Connect.", "Run the third command. It should say that waba-watch is connected."],
      copy: [{ label: "1. Add it", value: `claude mcp add --transport http --scope user waba-watch ${url}` }, { label: "2. Sign in", value: "claude mcp login waba-watch" }, { label: "3. Check it", value: "claude mcp list" }, { label: "To remove it later", value: "claude mcp remove --scope user waba-watch" }], link: { label: "Claude Code’s own guide", href: "https://code.claude.com/docs/en/mcp" } };
    case "cursor": return { steps: ["Press Add to Cursor below and confirm in Cursor.", "In Cursor’s settings, under MCP, press the sign-in button next to waba-watch. Your browser opens, and you press Connect.", "If the button does nothing, paste the text below into the file ~/.cursor/mcp.json instead. On Windows that is in your user folder, under .cursor."],
      copy: [{ label: "~/.cursor/mcp.json", value: json({ mcpServers: { "waba-watch": { url } } }) }], link: { label: "Add to Cursor", href: `cursor://anysphere.cursor-deeplink/mcp/install?name=waba-watch&config=${encodeURIComponent(btoa(JSON.stringify({ url })))}` } };
    case "vscode": return { steps: ["Press Add to VS Code below, then Install.", "VS Code asks whether it may sign in. Allow it. Your browser opens, and you press Connect.", "Open Copilot Chat in Agent mode. The WABA Watch tools are in the tools list.", "If the button does nothing, run “MCP: Open User Configuration” from the Command Palette and paste the text below."],
      copy: [{ label: "mcp.json", value: json({ servers: { "waba-watch": { type: "http", url } } }) }], link: { label: "Add to VS Code", href: `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: "waba-watch", type: "http", url }))}` } };
    case "codex": return { steps: ["Run the first command in a terminal.", "Run the second command. Your browser opens, and you press Connect.", "Start Codex and type /mcp. waba-watch should be in the list."], copy: [{ label: "1. Add it", value: `codex mcp add waba-watch --url ${url}` }, { label: "2. Sign in", value: "codex mcp login waba-watch" }] };
    case "gemini": return { steps: ["Run the first command in a terminal.", "Start Gemini CLI and type the second one. Your browser opens, and you press Connect."], copy: [{ label: "1. Add it", value: `gemini mcp add --transport http --scope user waba-watch ${url}` }, { label: "2. Sign in, inside Gemini CLI", value: "/mcp auth waba-watch" }] };
    default: return { steps: ["Look for “remote MCP server”, “custom connector” or “Streamable HTTP” in your app’s settings.", "Enter the address below. If it asks how to sign in, choose OAuth and leave the client ID and secret empty.", "Your browser opens, and you press Connect. If your app can’t do that, use a key instead."], copy: [{ label: "Address", value: url }] };
  }
}
/** For apps and scripts that can't open a browser. */
function withKey(tool: string, url: string, key: string): Guide {
  const bearer = `Bearer ${key}`;
  switch (tool) {
    case "code": return { steps: ["Run the first command in a terminal.", "Run the second command. It should say that waba-watch is connected."], copy: [{ label: "Add it", value: `claude mcp add --transport http --scope user waba-watch ${url} --header "Authorization: ${bearer}"` }, { label: "Check it", value: "claude mcp list" }] };
    case "claude": return { steps: ["Signing in works for everyone and is simpler. Only some organizations have this option.", "In the Add custom connector window, choose No sign-in and open Request headers.", "Add a header with the name and value below. If the window already writes Bearer in front, paste only the key."],
      copy: [{ label: "Address", value: url }, { label: "Header name", value: "Authorization" }, { label: "Header value", value: bearer }], link: { label: "Open Connectors in Claude", href: "https://claude.ai/customize/connectors" } };
    case "chatgpt": return { steps: ["ChatGPT can’t use a key. Choose “Sign in” above instead."], copy: [] };
    case "cursor": return { steps: ["Open the file ~/.cursor/mcp.json. On Windows it is in your user folder, under .cursor. Create it if it isn’t there.", "Paste this. If the file already lists other servers, add only the waba-watch part.", "In Cursor’s settings, under MCP, check that waba-watch is on."],
      copy: [{ label: "~/.cursor/mcp.json", value: json({ mcpServers: { "waba-watch": { url, headers: { Authorization: bearer } } } }) }] };
    case "vscode": return { steps: ["In VS Code, run “MCP: Open User Configuration” from the Command Palette.", "Paste this and save. Press Start above the server’s name if it doesn’t start by itself."],
      copy: [{ label: "mcp.json", value: json({ servers: { "waba-watch": { type: "http", url, headers: { Authorization: bearer } } } }), note: "Don’t put this in a project’s .vscode folder if that project is shared: the key would be shared too." }] };
    case "codex": return { steps: ["Open the file ~/.codex/config.toml and add these lines at the end.", "Restart Codex and type /mcp. waba-watch should be in the list."], copy: [{ label: "~/.codex/config.toml", value: `[mcp_servers.waba-watch]\nurl = "${url}"\nhttp_headers = { Authorization = "${bearer}" }` }] };
    case "gemini": return { steps: ["Run the first command in a terminal.", "Start Gemini CLI and type /mcp to check it."], copy: [{ label: "Add it", value: `gemini mcp add --transport http --scope user --header "Authorization: ${bearer}" waba-watch ${url}` }, { label: "Check it", value: "gemini mcp list" }] };
    default: return { steps: ["Use the address and header below in any tool that supports remote MCP servers over HTTP.", "To check the key from a terminal, run the command. It answers with the list of tools."],
      copy: [{ label: "Address", value: url }, { label: "Header", value: `Authorization: ${bearer}` }, { label: "Test on a Mac or Linux", value: `curl -s ${url} -H "Authorization: ${bearer}" -H "Content-Type: application/json" -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'` },
        { label: "Test in Windows PowerShell", value: `Invoke-RestMethod ${url} -Method Post -ContentType "application/json" -Headers @{ Authorization = "${bearer}" } -Body '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | ConvertTo-Json -Depth 8` }] };
  }
}
const TOOLS = [["claude", "Claude"], ["chatgpt", "ChatGPT"], ["code", "Claude Code"], ["cursor", "Cursor"], ["vscode", "VS Code"], ["codex", "Codex"], ["gemini", "Gemini CLI"], ["other", "Other"]].map(([id, label]) => ({ id, label }));
const TRY = ["Which of my clients need me right now?", "Explain the newest incident and what I should do first.", "Walk me through connecting a new client.", "Pause alerts for one client for 2 hours, we’re changing their templates."];

export function Keys({ url, keys }: { url: string; keys: { id: string; name: string; hint: string; write: boolean; app: boolean; person: string; used: string | null }[] }) {
  const r = useRouter(); const [name, setName] = useState(""), [write, setWrite] = useState(false), [key, setKey] = useState<string | null>(null), [busy, setBusy] = useState(""), [p, setP] = useState<Problem | null>(null), [tool, setTool] = useState("claude"), [how, setHow] = useState("sign-in");
  const byKey = how === "key", g = byKey ? withKey(tool, url, key ?? "YOUR_KEY") : signIn(tool, url);
  return <><p className="lede">Your AI tool can look up clients, read incidents, walk you through a connection and, if you allow it, acknowledge alerts. It never sees a Meta token or app secret.</p>
    {p && <div className="gap"><Banner status="error" title={p.message} description={p.fix} /></div>}
    <h3 className="step-title">1. Pick your tool</h3>
    <div className="seg-scroll"><Segmented label="Tool" value={tool} onChange={setTool} options={TOOLS} /></div>
    <h3 className="step-title">2. Connect it</h3>
    <Segmented label="How to connect" value={how} onChange={setHow} options={[{ id: "sign-in", label: "Sign in" }, { id: "key", label: "Use a key" }]} />
    {byKey && tool !== "chatgpt" && <form className="form panel top-gap" onSubmit={async (e) => { e.preventDefault(); setBusy("add"); setP(null); const x = await api("/api/keys", "POST", { name, write }); setP(x.problem ?? null); if (x.data) { setKey(x.data.key); setName(""); } setBusy(""); r.refresh(); }}>
      <p className="quiet small">A key is for tools and scripts that can’t open a browser. Anyone who has it can use it, so treat it like a password.</p>
      <TextInput label="Name" placeholder="Script on my laptop" value={name} onChange={setName} isRequired /><Switch label="May make changes" description="Add clients, acknowledge incidents and pause alerts. Leave it off to only read." value={write} onChange={setWrite} />
      <div><Button type="submit" variant={key ? "secondary" : "primary"} label="Make key" isLoading={busy === "add"} /></div>
      {key && <Banner status="success" title="Copy your key now" description="We keep only a fingerprint of it, so it can’t be shown again. The steps below already contain it." />}{key && <Snippet label="Your key" value={key} />}</form>}
    <div className="panel stack recipe"><ol className="guide">{g.steps.map((s) => <li key={s}>{s}</li>)}</ol>{g.link && <div><Button size="sm" variant={byKey ? "secondary" : "primary"} label={g.link.label} href={g.link.href} {...(g.link.href.startsWith("https:") ? { target: "_blank", rel: "noreferrer" } : {})} /></div>}{g.copy.map((c) => <Snippet key={`${how}${tool}${c.label}`} {...c} />)}
      {byKey && !key && g.copy.length > 0 && <p className="quiet small">Replace YOUR_KEY with your key. If you make a key above first, it is filled in for you.</p>}</div>
    <h3 className="step-title">3. Ask it something</h3><ul className="inset">{TRY.map((t) => <li key={t} className="row"><span>{t}</span></li>)}</ul>
    {keys.length > 0 && <><h3 className="step-title">Connected apps and keys</h3><ul className="inset">{keys.map((k) => <li key={k.id} className="row"><span><strong>{k.name}</strong><br /><span className="quiet small">{k.app ? "Signed in" : `Key ending in ${k.hint}`}. {k.write ? "Can make changes" : "Can only read"}. Added by {k.person}. {k.used ? `Used ${k.used}` : "Not used yet"}</span></span>
      <Button size="sm" variant="destructive" label={k.app ? "Disconnect" : "Delete"} isLoading={busy === k.id} onClick={async () => { setBusy(k.id); const x = await api(`/api/keys/${k.id}`, "DELETE"); setP(x.problem ?? null); setBusy(""); r.refresh(); }} /></li>)}</ul><p className="foot-note">A removed app or key stops working at once. They also stop when the person who added them leaves the team. An app that isn’t used for 60 days is signed out.</p></>}</>;
}

const SAMPLE = json({ id: "3f0c…", type: "incident.opened", created_at: "2026-12-29T09:14:00.000Z", text: "The whole alert as text", incident: { id: "9b1e…", rule: "ban_scheduled", severity: "critical", state: "open", client: "Bloom Dental", number: "+44 20 7946 0123", summary: "What broke", effect: "What still works", next_step: "What to do now", deadline_at: null, url: "https://…" } });
const VERIFY = `import { createHmac, timingSafeEqual } from "node:crypto";

// raw must be the untouched request body
export function isFromWabaWatch(headers, raw, secret) {
  const id = headers["webhook-id"], time = headers["webhook-timestamp"];
  if (Math.abs(Date.now() / 1000 - Number(time)) > 300) return false;
  const key = Buffer.from(secret.replace("whsec_", ""), "base64");
  const mine = Buffer.from("v1," + createHmac("sha256", key).update(\`\${id}.\${time}.\${raw}\`).digest("base64"));
  const theirs = Buffer.from(headers["webhook-signature"] ?? "");
  return mine.length === theirs.length && timingSafeEqual(mine, theirs);
}`;
const HOOK: Record<string, string[]> = {
  n8n: ["In n8n, add a Webhook node. Set HTTP Method to POST and copy its Production URL.", "Turn the workflow on. The Test URL only works while you watch it.", "Paste the address below, add it, then press Send test. The test shows up in n8n under Executions.", "Use body.incident.severity in an IF node to split critical alerts from warnings."],
  make: ["In Make, create a scenario that starts with Webhooks, Custom webhook, and copy its address.", "Paste the address below and add it.", "In Make, press Run once, then press Send test here. Make learns the fields from the test.", "Turn the scenario on."],
  code: ["Give us an https address that accepts POST requests and answers 2xx within 10 seconds. If it doesn’t, we try again for a while.", "Keep the signing secret and check the signature, so nobody else can send you alerts.", "Use the webhook-id header to skip an alert you have already handled. The same one can arrive twice."],
};
export function Webhooks({ hooks, allowed, local }: { hooks: { id: string; label: string; address: string; tested: boolean | null }[]; allowed: boolean; local: boolean }) {
  const r = useRouter(); const [label, setLabel] = useState(""), [address, setAddress] = useState(""), [secret, setSecret] = useState<string | null>(null), [busy, setBusy] = useState(""), [msg, setMsg] = useState<{ status: "error" | "success"; title: string; text?: string } | null>(null), [how, setHow] = useState("n8n");
  const run = async (n: string, path: string, method: string, body: unknown, ok: (d: any) => void) => { setBusy(n); setMsg(null); const x = await api(path, method, body); if (x.problem) setMsg({ status: "error", title: x.problem.message, text: x.problem.fix }); else ok(x.data); setBusy(""); r.refresh(); };
  if (!allowed) return <div className="panel row-btns"><p>Webhooks come with the Solo and Agency plans.</p><Button size="sm" label="See plans" href="/settings/billing" /></div>;
  return <>{msg && <div className="gap"><Banner status={msg.status} title={msg.title} description={msg.text} /></div>}
    {hooks.length > 0 && <ul className="inset gap">{hooks.map((h) => <li key={h.id} className="row"><span><strong>{h.label}</strong><br /><span className="quiet small">{h.address}. {h.tested === null ? "Not tested yet" : h.tested ? "Last test worked" : "Last test failed"}</span></span>
      <span className="row-btns"><Button size="sm" label="Send test" isLoading={busy === h.id} onClick={() => run(h.id, `/api/channels/${h.id}`, "POST", {}, () => setMsg({ status: "success", title: local ? "Test recorded" : "Test sent", text: local ? "Local mode doesn’t send anything." : undefined }))} /><Button size="sm" variant="destructive" label="Remove" isLoading={busy === `x${h.id}`} onClick={() => run(`x${h.id}`, `/api/channels/${h.id}`, "DELETE", {}, () => {})} /></span></li>)}</ul>}
    <Segmented label="Where to" value={how} onChange={setHow} options={[{ id: "n8n", label: "n8n" }, { id: "make", label: "Make" }, { id: "code", label: "Your code" }]} />
    <div className="panel stack recipe"><ol className="guide">{HOOK[how].map((s) => <li key={s}>{s}</li>)}</ol></div>
    <form className="form panel top-gap" onSubmit={(e) => { e.preventDefault(); setSecret(null); run("add", "/api/channels", "POST", { kind: "webhook", label, address }, (d) => { setSecret(d.secret); setLabel(""); setAddress(""); }); }}><h3>Add a webhook</h3>
      <TextInput label="Name" placeholder="n8n alerts" value={label} onChange={setLabel} isRequired /><TextInput label="Address" type="url" placeholder="https://" value={address} onChange={setAddress} isRequired /><div><Button type="submit" variant="primary" label="Add webhook" isLoading={busy === "add"} /></div>
      {secret && <><Banner status="success" title="Added. Copy the signing secret now" description="It isn’t shown again. You only need it if you check signatures." /><Snippet label="Signing secret" value={secret} /></>}</form>
    <details className="panel top-gap"><summary>What we send</summary><div className="stack"><p className="quiet small">Types: incident.opened, incident.updated, incident.escalated, incident.repeated, incident.resolved, digest and test. The incident is empty for a digest and a test.</p><Snippet value={SAMPLE} /></div></details>
    <details className="panel top-gap"><summary>Check the signature in Node.js</summary><div className="stack"><p className="quiet small">We follow the Standard Webhooks format, so its ready-made libraries work too.</p><Snippet value={VERIFY} /></div></details></>;
}
