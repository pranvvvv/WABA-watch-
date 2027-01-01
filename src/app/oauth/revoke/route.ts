import { oauthRoute, preflight, revoke } from "@/lib/server/oauth";
export const dynamic = "force-dynamic";
export const POST = oauthRoute(revoke);
export const OPTIONS = preflight;
