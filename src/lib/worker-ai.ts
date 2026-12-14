import { getCloudflareContext } from "@opennextjs/cloudflare";

interface Bindings {
	AI?: { run(model: string, input: Record<string, unknown>): Promise<{
		response?: unknown;
		text?: string;
	}> };
	LIMIT?: { limit(options: { key: string }): Promise<{ success: boolean }> };
	GROQ_API_KEY?: string;
}

export function bindings(): Bindings {
	return getCloudflareContext().env as Bindings;
}

export async function guard(request: Request, max: number) {
	const origin = request.headers.get("origin");
	if (origin && new URL(request.url).origin !== origin)
		return Response.json({ error: "Invalid origin" }, { status: 403 });
	if (Number(request.headers.get("content-length")) > max)
		return Response.json({ error: "Request too large" }, { status: 413 });
	const key = request.headers.get("cf-connecting-ip") || "local";
	const limiter = bindings().LIMIT;
	if (limiter && !(await limiter.limit({ key })).success)
		return Response.json({ error: "Try again in a minute." }, { status: 429 });
}

export function reply(text: string) {
	return new Response('data: ' + JSON.stringify({text}) + '\n\ndata: {"text":"[DONE]"}\n\n', {
		headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store" }
	});
}

export async function cloudChat(messages: unknown[]) {
	const ai = bindings().AI;
	if (!ai) return Response.json({ error: "No AI binding configured" }, { status: 503 });
	const answer = await ai.run("@cf/meta/llama-3.3-70b-instruct-fp8-fast", { messages, max_tokens: 1024 });
	const value = answer.response;
	const text = typeof value === "string" ? value : value == null ? "" : JSON.stringify(value);
	if (!text?.trim()) return Response.json({ error: "The model returned no text. Please retry." }, { status: 502 });
	return reply(text);
}

export async function cloudVoice(audio: Blob) {
	const ai = bindings().AI;
	if (!ai) return Response.json({ error: "No AI binding configured" }, { status: 503 });
	const bytes = new Uint8Array(await audio.arrayBuffer());
	let binary = "";
	for (let i = 0; i < bytes.length; i += 8192)
		binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
	const result = await ai.run("@cf/openai/whisper-large-v3-turbo", { audio: btoa(binary) });
	return Response.json({ transcription: result.text ?? "" });
}
