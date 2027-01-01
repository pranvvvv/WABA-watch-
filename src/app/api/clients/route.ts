import { route } from "@/lib/server/api";
import { listClients } from "@/lib/server/queries";
import { getCtx } from "@/lib/server/ctx";
import { createClient } from "@/lib/server/ops";

export const GET = route(({ m }) => listClients(m));
export const POST = route(async ({ m, body }) => createClient(await getCtx(), m, body));
