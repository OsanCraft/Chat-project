import { dateContext } from "@/lib/date-context";
import { preparePrompt } from "@/lib/prepare-prompt";
import { hasWeatherContext, weatherReply } from "@/lib/weather";
import { bindings, guard, cloudChat, reply } from "@/lib/worker-ai";
import type { NextRequest } from "next/server";
import {
	GROQ_API_BASE,
	getGroqApiKey,
	groqErrorMessage,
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
	try {
		const blocked = await guard(req, 65536);
		if (blocked) return blocked;
		const body = (await req.json()) as { messages?: unknown; timeZone?: unknown };
		const history = body.messages;
		if (!Array.isArray(history) || !history.length)
			return Response.json({ error: "Missing prompt" }, { status: 400 });
		if (JSON.stringify(body).length > 65536)
			return Response.json({ error: "Start a new conversation." }, { status: 413 });
		const clock = dateContext(body.timeZone);
		const turns = history.filter(m => (m?.role === "user" || m?.role === "assistant") &&
			typeof m.content === "string" && m.content.trim()).slice(-24)
			.map(({role, content}) => ({role, content}));
		const last = turns.at(-1);
		if (last?.role !== "user") return Response.json({ error: "Missing prompt" }, { status: 400 });
		const prepared = await preparePrompt(last.content, bindings().AI, hasWeatherContext(turns.at(-2)?.content));
		last.content = prepared.text;
		const finish = (response: Response, route: string) => {
			response.headers.set("X-Prompt-Processing", prepared.status);
			response.headers.set("X-Chat-Route", route);
			return response;
		};
		const text = clock.answer(last.content) ??
			(prepared.intent === "date" ? clock.answer("date") :
				prepared.intent === "time" ? clock.answer("current time") : undefined);
		if (text) return finish(reply(text), "clock");
		if (prepared.intent === "weather" || prepared.status === "fallback") {
			const weather = await weatherReply(turns, prepared.intent === "weather" ?
				{ city: prepared.city ?? "", tomorrow: !!prepared.tomorrow } : undefined);
			if (weather !== null) return finish(reply(weather), "weather");
		}
		const apiKey = bindings().GROQ_API_KEY || getGroqApiKey();
		const messages = [{role:"system", content:clock.system}, ...turns];
		if (!apiKey) return finish(await cloudChat(messages), "chat");

		const upstream = await fetch(`${GROQ_API_BASE}/chat/completions`, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${apiKey}`,
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				max_tokens: 1024,
				model: process.env.GROQ_MODEL ?? DEFAULT_MODEL,
				messages,
				stream: true,
				temperature: 0.5,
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

		return finish(new Response(readableStream, {
			headers: {
				"Content-Type": "text/event-stream",
				"Cache-Control": "no-cache, no-transform",
				Connection: "keep-alive",
				"X-Accel-Buffering": "no",
			},
		}), "chat");
	} catch (error) {
		console.error("API error:", error);
		return new Response(JSON.stringify({ error: "Something went wrong" }), {
			status: 500,
			headers: { "Content-Type": "application/json" },
		});
	}
}
