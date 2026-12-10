import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Minimal OpenNext config: no R2 incremental cache needed for this app
// (client-rendered page + API routes only, no ISR). To enable Next.js
// caching on Cloudflare later, add an R2 bucket binding
// NEXT_INC_CACHE_R2_BUCKET in wrangler.jsonc and use
// r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache".
export default defineCloudflareConfig({});
