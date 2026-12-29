import { notFound, route } from "@/lib/server/api";
import { getIncident } from "@/lib/server/queries";
export const GET = route(async ({ m, id }) => {
  const i = await getIncident(m, id);
  if (!i) throw notFound();
  return i;
});
