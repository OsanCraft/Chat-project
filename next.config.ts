import path from "node:path";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	// Pin the tracing root to this repo (avoids wrong-root detection when a
	// stray lockfile exists in a parent directory).
	outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;

// Only next dev needs a remote proxy for Workers AI bindings.
if (process.env.NODE_ENV === "development") {
	initOpenNextCloudflareForDev();
}
