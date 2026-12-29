# WABA Watch

Watches clients' WhatsApp Business accounts and tells the agency what broke, what still works and what to do next. This is the pilot version: every P0 item in the PRD, a landing page and a public demo.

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

Other commands: `npm test` (the 41 rule and lifecycle tests), `npm run typecheck`, `npm run build`.

## Go live

Nothing here has run against the real services yet. Do spike S1 from the PRD first: confirm that a second, monitor-only Meta app receives `account_update` beside the client's live app.

1. **Supabase.** Create a project. Under Authentication, URL configuration, set the site URL to your address and add `https://your-address/auth/callback` as a redirect. Set up custom email sending there, because the built-in sender is heavily limited.
2. **Settings.** Copy `.env.example` to `.env.local` and fill it in. That file explains each value.
3. **Database.** Run `npm run db:migrate`.
4. **Vercel.** Import the project and add the same values. Then replace the contents of `vercel.json` with those of `vercel.live.json`, which turns on the every-minute checks. Vercel only allows that on a paid plan and refuses to deploy the file on a free one, so leave it alone until then.
5. **Telegram.** Once the site is up, run `npm run telegram:webhook`.
6. **Resend.** Verify your sending domain, then use Settings, Send test in the app.
7. **Lawyer.** The client agreement (`src/lib/agreement.ts`) and the privacy page are drafts. Have both checked before a client accepts one.

If `DATABASE_URL` is missing on Vercel, only the landing page and demo work. That is a safe way to publish the demo first.

## Where things are

| Path | What it does |
| --- | --- |
| `src/lib/rules.ts` | The 16 rules: wording, severity, next step |
| `src/lib/engine` | Reads Meta's notices and polls, opens and closes incidents, sends alerts |
| `src/lib/meta` | Calls to Meta's Graph API |
| `src/lib/dev` | The pretend Meta and the sample agency |
| `src/app` | Pages and API routes |
| `supabase/migrations` | Database tables and access rules |
| `tests` | Rules, incident lifecycle and connection checks |

## Different from the PRD

- The stored notice is also the job to process, so there is no separate Supabase queue.
- Old checks are deleted in batches instead of by table partition.
- Delivery counts are read once per number. Accounts with more than 10 numbers are read every two hours to stay inside Meta's limits.
- Sign-in is by email link only. Google sign-in is not built.
- The connect guide uses text and links, without screenshots of Meta.

## Not built yet

Monthly reports, billing and plan limits, quiet hours, outage grouping, alerts to n8n or Make, team seats, per-client thresholds, Slack, the MCP server and Embedded Signup. The PRD puts these after the pilot.
