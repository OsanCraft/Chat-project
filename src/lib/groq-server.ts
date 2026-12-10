// Server-only helpers for talking to Groq from Cloudflare Workers
// (via OpenNext). Uses plain `fetch` instead of the Node-oriented
// groq-sdk runtime, so the API routes run identically in workerd
// and in `next dev`. The frontend only imports groq-sdk *types*.

export const GROQ_API_BASE = "https://api.groq.com/openai/v1";

/**
 * Reads the Groq key from the environment. OpenNext populates
 * `process.env` from Worker secrets/vars in production, from
 * `.dev.vars` during `pnpm preview`, and Next.js loads `.env.local`
 * during `pnpm dev`.
 */
export function getGroqApiKey(): string | undefined {
	const key = process.env.GROQ_API_KEY;
	return key ? key : undefined;
}

export function missingApiKeyResponse(): Response {
	return new Response(
		JSON.stringify({
			error: "GROQ_API_KEY not found on environment variables.",
		}),
		{ status: 500, headers: { "Content-Type": "application/json" } },
	);
}

/** Extracts a human-readable message from a failed Groq API response. */
export async function groqErrorMessage(response: Response): Promise<string> {
	try {
		const data = (await response.json()) as {
			error?: { message?: string } | string;
		};
		const err = data.error;
		if (typeof err === "string") {
			if (err) return err;
		} else if (err?.message) {
			return err.message;
		}
	} catch {
		// Not JSON — fall through to status-only message below.
	}
	return `Groq API request failed with status ${response.status}`;
}
