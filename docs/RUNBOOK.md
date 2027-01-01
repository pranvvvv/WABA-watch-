# When something goes wrong

Start with `/services` on the site, or `/api/health` if you can't sign in, then Cloudflare, waba-watch, Logs.

## Meta is down
Signs: many clients alert at once in one grouped message, maybe with "Possible Meta outage". Check metastatus.com. Don't change anything: numbers turn grey, and checks slow down by themselves. When Meta is back, they recover without help.

## Alerts don't arrive
1. Is the bot or Resend blocked? Settings, Send test shows it.
2. Is the every-minute run alive? Cloudflare, waba-watch, Settings, Trigger events.
3. `select state, count(*), max(last_error) from notifications where created_at > now() - interval '1 day' group by 1;`

Failed alerts are tried again for an hour.

## A client's Meta token leaked
1. In the client's Business settings, System users, select the monitor user and press Revoke tokens. This ends all tokens of that user.
2. Generate a new one and paste it under Manage connection, Replace token.
3. The token can't send messages, so the damage is limited to reading account health. Tell the client anyway.

## SERVER_KEY leaked
Changing it also changes each connection's verify token. Set the new value, then open each connection and press Run checks again, which sets the callback again. Apps connected by signing in, such as Claude, have to connect again. CRON_SECRET can be changed at any time.

## The database password leaked
Supabase, Database settings, Reset password. Then put the new one in the Hyperdrive configuration.

## A release broke the site
Cloudflare, waba-watch, Deployments, pick the version before, Rollback. Database changes only ever add things, so an older version keeps working. Then revert the commit on GitHub, or the next push brings the problem back.

## The database is lost
1. Supabase Pro: Database, Backups, restore the newest one.
2. The newest "Open deadlines" email in the FOUNDER_EMAIL inbox lists every open deadline. Call those agencies first.
3. Without a backup, create a project, run `npm run db:migrate`, point Hyperdrive at it, and ask agencies to connect again. Tokens can't be recovered.

## Somebody asks for their data to be deleted
An owner can do it under Settings, Close account. For one client: the client's page, Delete client. Backups follow when they expire.
