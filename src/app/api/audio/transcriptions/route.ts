import { NextResponse } from "next/server";
import {
	GROQ_API_BASE,
	getGroqApiKey,
	groqErrorMessage,
	missingApiKeyResponse,
} from "@/lib/groq-server";

const DEFAULT_TRANSCRIPTION_MODEL = "whisper-large-v3-turbo";

/**
 * POST /api/audio/transcriptions
 *
 * Runs on Cloudflare Workers (OpenNext). Forwards the uploaded audio
 * Blob straight to Groq's REST transcription endpoint — no Node
 * `Buffer` round-trip (the original implementation) is needed.
 * Response shape is unchanged: `{ "transcription": "<text>" }`.
 */
export async function POST(request: Request) {
	const apiKey = getGroqApiKey();
	if (!apiKey) {
		return missingApiKeyResponse();
	}

	try {
		const formData = await request.formData();
		const audioFile = formData.get("audio");

		if (!audioFile || !(audioFile instanceof Blob)) {
			return NextResponse.json(
				{ error: "No audio file provided" },
				{ status: 400 },
			);
		}

		const upstreamForm = new FormData();
		upstreamForm.append("file", audioFile, "audio.webm");
		upstreamForm.append(
			"model",
			process.env.GROQ_TRANSCRIPTION_MODEL ?? DEFAULT_TRANSCRIPTION_MODEL,
		);
		upstreamForm.append("response_format", "text");
		upstreamForm.append("language", "en");

		const upstream = await fetch(`${GROQ_API_BASE}/audio/transcriptions`, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${apiKey}`,
			},
			body: upstreamForm,
		});

		if (!upstream.ok) {
			const message = await groqErrorMessage(upstream);
			console.error("Groq transcription error:", upstream.status, message);
			return NextResponse.json(
				{ error: `Groq API error (${upstream.status}): ${message}` },
				{ status: 502 },
			);
		}

		const transcription = await upstream.text();

		return NextResponse.json({
			transcription,
		});
	} catch (error) {
		console.error("Error processing audio:", error);
		return NextResponse.json(
			{ error: (error as Error).message || "Failed to process audio file" },
			{ status: 500 },
		);
	}
}
