# WABA Watch

Watches clients' WhatsApp Business accounts and tells the agency what broke, what still works and what to do next. It has plans and payments, teams, monthly reports, webhooks, an MCP server for AI tools, and a setup guide for every connection.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22.12 or newer. Open a terminal in this folder:

```
npm install
npm run dev
```

Open http://localhost:3000 and press **Sign in**, then **Open the sample agency**. No accounts or keys are needed. The app uses an embedded database, sample clients and a pretend Meta. Alerts are recorded, never sent.

Things to try:

- **Simulator** makes the pretend Meta schedule a ban, pause a template or kill a token. The real rules react.
- **Connect a number** walks through the whole client setup. Use the "Fill in" button for the four values.
- Delete the `.data` folder while the app is stopped to start again.

This folder is in OneDrive, which will try to sync the many thousands of files in `node_modules`. If installs are slow or fail with "file in use", pause OneDrive or move the project to a folder such as `C:\dev\waba-watch`.

Other commands: `npm test`, `npm run typecheck`, `npm run build`.

## Go live

The live site runs on Cloudflare Workers with a Supabase database. Every push to `main` is built and published by Cloudflare. [docs/LAUNCH.md](docs/LAUNCH.md) is the list to work through before you sell it, and [docs/RUNBOOK.md](docs/RUNBOOK.md) says what to do when something breaks.

Nothing has run against the real Meta, Telegram, Resend or Dodo Payments yet.

To try the Cloudflare build on your own computer: `npm run cf:preview`.

## Where things are

| Path | What it does |
| --- | --- |
| `src/lib/rules.ts` | The 16 rules: wording, severity, next step |
| `src/lib/engine` | Reads Meta's notices and polls, opens and closes incidents, sends alerts |
| `src/lib/plans.ts` | Plans, prices and limits |
| `src/lib/setup.ts` | The setup list and the guide for Meta |
| `src/lib/server/mcp.ts` | The server for AI tools, at `/mcp` |
| `src/lib/server/oauth.ts` | Sign-in for AI apps such as Claude and ChatGPT |
| `src/lib/server/services.ts` | The live check of every service, at `/services` |
| `src/lib/meta` | Calls to Meta's Graph API |
| `src/lib/dev` | The pretend Meta and the sample agency |
| `src/app` | Pages and API routes |
| `supabase/migrations` | Database tables and access rules |
| `tests` | Rules, incident lifecycle and connection checks |

## Different from the PRD

- The stored notice is also the job to process, so there is no separate Supabase queue.
- Old checks are deleted in batches instead of by table partition.
- Delivery counts are read once per number. Accounts with more than 10 numbers are read every two hours to stay inside Meta's limits.
- Google sign-in is built but off until `GOOGLE_SIGN_IN=1`.
- The connect guide uses text and links, without screenshots of Meta.

## Not built

Slack alerts and Meta's Embedded Signup.
