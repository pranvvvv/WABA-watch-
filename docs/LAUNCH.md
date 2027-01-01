# Launch list

Do these in order. Once sign-in works, open `/services` on the site: it asks every service for a real answer and shows what is missing, with steps and links. Only you can see it. The full list of settings is in `.env.example`.

## 1. The site works with a database
- [ ] Hyperdrive configuration `waba-watch` in Cloudflare, using Supabase's **Direct connection**, with query caching off. Its ID is in `wrangler.jsonc`.
- [ ] Secrets `APP_URL`, `SERVER_KEY`, `CRON_SECRET` and `PILOT_EMAILS`.
- Check: `/api/health` says `"ok":true`.

## 2. Email
- [ ] Verify your domain in Resend. Set `RESEND_API_KEY` and `ALERT_FROM_EMAIL`.
- [ ] In Supabase, Authentication, Emails, SMTP settings, use the same domain: host `smtp.resend.com`, port `465`, username `resend`, password a Resend key. Supabase's built-in sender only reaches your own team and a few messages an hour.
- Check: sign in, then Settings, Send test.

## 3. Telegram
- [ ] Message @BotFather, send `/newbot`, and set `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` and `TELEGRAM_WEBHOOK_SECRET`.
- Check: Settings, add a contact by Telegram. The chat appears within a minute.

## 4. Prove it with Meta
- [ ] With a test business, connect one number and finish all four checks. This proves that a second, monitor-only app gets `account_update` beside the live one. Don't sell before this works.

## 5. AI tools
- [ ] In Claude, add a custom connector with the address `https://your-address/mcp` and press Connect. Ask "Which of my clients need me right now?"
- [ ] Do the same in ChatGPT, under Plugins.
- Check: both appear under Settings, AI tools, Connected apps.

## 6. Payments
- [ ] Open a Dodo Payments account and finish their verification.
- [ ] Set `DODO_API_KEY` in `.env.local`, run `npm run dodo:setup`, and save what it prints as `DODO_PRODUCTS`.
- [ ] In Dodo, add a webhook to `/webhooks/dodo` for all subscription events. Save its secret as `DODO_WEBHOOK_SECRET`.
- Check, in test mode: buy Solo, change to Agency, cancel, and watch Settings, Billing follow each step. Then repeat the setup with `DODO_MODE=live`.

## 7. Before the first paying agency
- [ ] Workers Paid in Cloudflare. The free plan allows 10 ms of computing per request, which is too little for this app at any real size.
- [ ] Supabase Pro. Free projects pause when idle and have no daily backups.
- [ ] A lawyer has read `src/lib/agreement.ts`, the terms, privacy and refund pages.
- [ ] `src/lib/site.ts`: your business name and contact address. The pages name them.
- [ ] `FOUNDER_EMAIL` or `FOUNDER_TELEGRAM_CHAT_ID`, `SELFTEST_TELEGRAM_CHAT_ID` and `HEALTHCHECK_URL`, so you hear about it when WABA Watch itself has a problem.
- [ ] Two-step sign-in on Cloudflare, Supabase, GitHub, Resend and Dodo.

## 8. Open the doors
- [ ] `SIGNUPS=open`, and `signupsOpen: true` in `src/lib/site.ts`.
