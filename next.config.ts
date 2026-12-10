import path from "node:path";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	// Pin the tracing root to this repo (avoids wrong-root detection when a
	// stray lockfile exists in a parent directory).
	outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;

// Enables Cloudflare bindings/`process.env` integration during `next dev`
// when running via OpenNext on Cloudflare Workers. No-op outside dev.
initOpenNextCloudflareForDev();
