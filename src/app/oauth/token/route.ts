import { oauthRoute, preflight, token } from "@/lib/server/oauth";
export const dynamic = "force-dynamic";
export const POST = oauthRoute(token);
export const OPTIONS = preflight;
