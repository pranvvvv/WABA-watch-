import { oauthRoute, preflight, register } from "@/lib/server/oauth";
export const dynamic = "force-dynamic";
export const POST = oauthRoute(register);
export const OPTIONS = preflight;
