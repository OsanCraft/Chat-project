export function dateContext(zone: unknown, now = new Date()) {
	let timeZone = "UTC";
	if (typeof zone === "string" && zone.length <= 80) {
		try {
			timeZone = new Intl.DateTimeFormat("en-US", { timeZone: zone }).resolvedOptions().timeZone;
		} catch { /* Invalid client time zone. Keep UTC. */ }
	}
	const date = new Intl.DateTimeFormat("en-US", { timeZone, dateStyle: "full" }).format(now);
	const time = new Intl.DateTimeFormat("en-US", { timeZone, timeStyle: "short" }).format(now);
	return {
		system: "You are a helpful assistant. The user's local date is " + date +
			" and the time is " + time + " (" + timeZone + "). Use this clock for relative dates. Never invent live data.",
		answer(prompt: string): string | undefined {
			const q = prompt.toLowerCase().replace(/[’']/g, "").replace(/\btdate\b/g, "date")
				.replace(/[?!.,]/g, "").replace(/\s+/g, " ").trim();
			if (/^(?:(?:what is|what|whats|tell me|give me|show me|can you tell me) )?(?:the )?(?:(?:todays?|current) (?:date|day)|(?:day|date)(?: is it| is)?(?: today| right now)?)$/.test(q))
				return "Today is **" + date + "**.";
			if (/^(?:what time is it|whats the time|what is the time|current time)(?: right now| now)?$/.test(q))
				return "It's **" + time + "** (" + timeZone + ").";
		},
	};
}
