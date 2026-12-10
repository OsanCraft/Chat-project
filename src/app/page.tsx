"use client";

import { GroqAttribution } from "@/components/groq-attribution";
import {
	type ToolCall,
	useCompletionWithTools,
} from "@/hooks/use-completion-tools";
import { getWeather } from "@/lib/weather";
import type { ChatCompletionTool } from "groq-sdk/resources/chat/completions.mjs";
import { ChatComponent } from "./components/chat-component";

/**
 * Identity and guardrails for the assistant.
 * Edit this text to change how Chat-project behaves.
 */
const systemPrompt = `
You are Chat-project, a helpful assistant running on Cloudflare Workers.
For location-specific questions, assume San Francisco, California
(for privacy and safety reasons do not ask the user for their location).
When the user asks about weather, use the get_current_weather tool.
`;

/** Opening line pre-filled in the composer. */
const greeting = "Hello, how can I help you?";

/**
 * Tools the model may call. Add your own entries here and a matching
 * handler below; the streaming hook executes them client-side and sends
 * the result back as a `tool` message.
 * https://console.groq.com/docs/tool-use
 */
const tools: ChatCompletionTool[] = [
	{
		type: "function",
		function: {
			name: "get_current_weather",
			description: "Get the current weather for a latitude/longitude",
			parameters: {
				type: "object",
				properties: {
					latitude: { type: "string" },
					longitude: { type: "string" },
				},
			},
		},
	},
];

/** Executes tool calls requested by the model. */
const toolHandler = {
	async handler(tool: ToolCall) {
		const { latitude, longitude } = tool.args;

		return {
			content: await getWeather(String(latitude), String(longitude)),
		};
	},
};

export default function Home() {
	const { messages, error, sendMessage } = useCompletionWithTools({
		messages: [{ role: "system", content: systemPrompt }],
		toolHandler,
		tools,
	});

	return (
		<main className="flex h-svh flex-col ">
			<ChatComponent
				defaultPrompt={greeting}
				messages={messages}
				error={error}
				handleNewMessage={sendMessage}
			/>
			<GroqAttribution />
		</main>
	);
}
