import type { NextRequest } from "next/server";
import {
	GROQ_API_BASE,
	getGroqApiKey,
	groqErrorMessage,
	missingApiKeyResponse,
} from "@/lib/groq-server";

// Default chat model (see GROQ_MODEL in wrangler.jsonc to override).
const DEFAULT_MODEL = "llama-3.3-70b-versatile";

interface GroqStreamChunk {
	choices?: Array<{
		delta?: {
			content?: string;
			tool_calls?: unknown[];
		};
	}>;
}

/**
 * POST /api/chat/completions
 *
 * Runs on Cloudflare Workers (OpenNext). Proxies a streaming Groq chat
 * completion and re-emits it in this app's SSE wire format:
 *   data: {"text": "..."}\n\n
 *   data: {"tool_calls": [...]}\n\n
 *   data: {"text": "[DONE]"}\n\n
 * so existing client hooks (useCompletion) work unchanged.
 */
export async function POST(req: NextRequest) {
	const apiKey = getGroqApiKey();
	if (!apiKey) {
		return missingApiKeyResponse();
	}

	try {
		const body = (await req.json()) as {
			messages?: unknown;
			tools?: unknown;
			model?: string;
		};
		const { messages, tools } = body;
		if (!messages || !Array.isArray(messages)) {
			return new Response(JSON.stringify({ error: "Missing prompt" }), {
				status: 400,
				headers: { "Content-Type": "application/json" },
			});
		}

		const upstream = await fetch(`${GROQ_API_BASE}/chat/completions`, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${apiKey}`,
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				model: body.model ?? process.env.GROQ_MODEL ?? DEFAULT_MODEL,
				messages,
				stream: true,
				temperature: 0.5,
				tools,
			}),
		});

		if (!upstream.ok) {
			const message = await groqErrorMessage(upstream);
			console.error("Groq chat error:", upstream.status, message);
			return new Response(
				JSON.stringify({
					error: `Groq API error (${upstream.status}): ${message}`,
				}),
				{ status: 502, headers: { "Content-Type": "application/json" } },
			);
		}

		if (!upstream.body) {
			return new Response(
				JSON.stringify({ error: "No response body from Groq API" }),
				{ status: 502, headers: { "Content-Type": "application/json" } },
			);
		}

		const encoder = new TextEncoder();
		const decoder = new TextDecoder();
		const reader = upstream.body.getReader();

		const readableStream = new ReadableStream({
			async start(controller) {
				let buffer = "";

				const emitLine = (line: string) => {
					if (!line.startsWith("data: ")) return;
					const payload = line.slice("data: ".length).trim();
					if (!payload || payload === "[DONE]") return;

					let chunk: GroqStreamChunk;
					try {
						chunk = JSON.parse(payload) as GroqStreamChunk;
					} catch {
						console.error("Failed to parse Groq stream chunk:", payload);
						return;
					}

					const text = chunk.choices?.[0]?.delta?.content ?? "";
					if (text) {
						controller.enqueue(
							encoder.encode(`data: ${JSON.stringify({ text })}\n\n`),
						);
					}
					const toolCalls = chunk.choices?.[0]?.delta?.tool_calls ?? [];
					if (toolCalls.length > 0) {
						controller.enqueue(
							encoder.encode(
								`data: ${JSON.stringify({ tool_calls: toolCalls })}\n\n`,
							),
						);
					}
				};

				try {
					for (;;) {
						const { done, value } = await reader.read();
						if (done) break;
						buffer += decoder.decode(value, { stream: true });
						const lines = buffer.split("\n\n");
						buffer = lines.pop() ?? "";
						for (const line of lines) emitLine(line);
					}
					if (buffer) emitLine(buffer);
				} catch (error) {
					console.error("API error while streaming:", error);
					controller.error(error);
					return;
				}

				controller.enqueue(
					encoder.encode(`data: ${JSON.stringify({ text: "[DONE]" })}\n\n`),
				);
				controller.close();
			},
			cancel() {
				reader.cancel().catch(() => undefined);
			},
		});

		return new Response(readableStream, {
			headers: {
				"Content-Type": "text/event-stream",
				"Cache-Control": "no-cache, no-transform",
				Connection: "keep-alive",
				"X-Accel-Buffering": "no",
			},
		});
	} catch (error) {
		console.error("API error:", error);
		return new Response(JSON.stringify({ error: "Something went wrong" }), {
			status: 500,
			headers: { "Content-Type": "application/json" },
		});
	}
}
