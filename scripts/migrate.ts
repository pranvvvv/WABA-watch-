import { migrate, openPostgres } from "../src/lib/db";
const url = process.env.DATABASE_URL;
if (!url) { console.error("Set DATABASE_URL first. Local mode needs no migration step."); process.exit(1); }
const db = await openPostgres(url);
const ran = await migrate(db);
console.log(ran.length ? `Applied: ${ran.join(", ")}` : "Already up to date.");
await db.close();
