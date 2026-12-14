import { bindings } from "@/lib/worker-ai";
import { getGroqApiKey } from "@/lib/groq-server";

export const dynamic = "force-dynamic";
export function GET() {
	const provider = bindings().GROQ_API_KEY || getGroqApiKey() ? "Groq" : "Cloudflare Workers AI";
	return Response.json({ provider }, { headers: { "Cache-Control": "no-store" } });
}
