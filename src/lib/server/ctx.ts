import { appUrl, isLocal } from "../config";
import { getDb } from "../db";
import { MetaClient, type Fetch } from "../meta/client";
import { senders } from "../engine/senders";
import type { Ctx } from "../engine/types";
import { fakeMeta } from "../dev/fake-meta";
import { verifyChallenge } from "../engine/webhooks";

/** A new Meta client each time: it remembers the usage of its own last call. */
export async function getCtx(): Promise<Ctx> {
  const db = await getDb();
  const now = () => new Date();
  const f: Fetch = isLocal()
    ? fakeMeta(db, now, (url, p) => verifyChallenge(db, url.split("/").pop()!, p))
    : (url, init) => fetch(url, init);
  return { db, now, appUrl: appUrl(), send: senders(), meta: new MetaClient(f) };
}
