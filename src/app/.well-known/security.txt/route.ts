import { SITE } from "@/lib/site";
import { appUrl } from "@/lib/config";
export function GET() {
  if (!SITE.contactEmail) return new Response(null, { status: 404 });
  return new Response(`Contact: mailto:${SITE.contactEmail}\nExpires: 2027-12-01T00:00:00.000Z\nPolicy: ${appUrl()}/security\nPreferred-Languages: en\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
