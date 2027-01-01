import { preflight, resourceMetadata } from "@/lib/server/oauth";
export const dynamic = "force-dynamic";
export const GET = () => resourceMetadata();
export const OPTIONS = preflight;
