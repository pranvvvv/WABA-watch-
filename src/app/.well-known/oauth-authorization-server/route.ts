import { preflight, serverMetadata } from "@/lib/server/oauth";
export const dynamic = "force-dynamic";
export const GET = () => serverMetadata();
export const OPTIONS = preflight;
