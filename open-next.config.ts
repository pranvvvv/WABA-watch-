import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssets from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Public pages are built once and served from the build's own files. Nothing is revalidated.
export default defineCloudflareConfig({ incrementalCache: staticAssets, enableCacheInterception: true });
