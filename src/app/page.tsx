"use client";

import { useEffect, useState } from "react";
import { useCompletion } from "@/hooks/use-completion";
import { ChatComponent } from "./components/chat-component";
import { GroqAttribution } from "@/components/groq-attribution";

export default function Home() {
	const { messages, error, sendMessage, loading } = useCompletion();
	const [provider, setProvider] = useState("");
	useEffect(() => {
		fetch("/api/provider").then(res => res.json())
			.then(data => setProvider(data.provider)).catch(() => setProvider(""));
	}, []);
	return (
		<main className="flex h-svh flex-col">
			<ChatComponent defaultPrompt="" messages={messages} error={error}
				loading={loading} handleNewMessage={sendMessage} />
			{provider === "Groq" ? <GroqAttribution /> :
				<div className="text-center py-4 text-sm text-muted-foreground">
					{provider ? "Powered by " + provider : "GroqChat"}
				</div>}
		</main>
	);
}
