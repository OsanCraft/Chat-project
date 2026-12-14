import assert from "node:assert/strict";
import { preparePrompt } from "../src/lib/prepare-prompt.ts";
import { weatherReply, hasWeatherContext } from "../src/lib/weather.ts";

const mock = (response: unknown) => ({run: async () => ({response})});
const base = {text: "What is today's date?", intent: "date", city: "", tomorrow: false};
const edited = await preparePrompt("wat iz todys dte", mock(JSON.stringify(base)));
assert.equal(edited.text, base.text);
assert.equal(edited.status, "corrected");
assert.equal(edited.intent, "date");
const chat = { ...base, text: "Explain recursion simply.", intent: "chat" };
assert.equal((await preparePrompt("explin recurson simple", mock(chat))).text, chat.text);
for (const raw of ["Say \"bob iz here\"", "https://example.org/foo", "`const msg = 1`", "42 + 7", "x".repeat(2401)]) {
	const preserved = await preparePrompt(raw, mock(base));
	assert.equal(preserved.status, "protected");
	assert.equal(preserved.text, raw);
}
for (const [raw, text] of [["Do not send it", "Send it."], ["What is 7 times 6?", "What is 8 times 6?"]]) {
	assert.equal((await preparePrompt(raw, mock({...chat, text}))).text, raw);
}
for (const ai of [mock("invalid"), mock({...chat, intent: "https://example.com"}), undefined,
	{run: async () => {throw new Error("unavailable")}}]) {
	assert.equal((await preparePrompt("hello", ai)).status, "fallback");
}
const forecast = {...base, text:"Will it rain tomorrow?", intent:"weather", tomorrow:true};
assert.equal((await preparePrompt("wll it rain tmrw",mock({...forecast,city:"Paris"}))).status,"fallback");
const user = (content:string) => ({role:"user",content});
const request = await preparePrompt("wll it rain tmrw", mock(forecast));
const ask = await weatherReply([user(request.text)], {city:request.city!,tomorrow:request.tomorrow!});
assert.ok(ask && hasWeatherContext(ask));
const follow = await preparePrompt("berea kentucky",mock({...forecast, text:"Berea, Kentucky", city:"Berea, Kentucky", tomorrow:false}),true);
assert.equal(follow.intent, "weather");
globalThis.fetch = async url => {
	const target = new URL(String(url));
	assert.equal(target.hostname,"api.open-meteo.com");
	assert.equal(target.searchParams.get("latitude"),"37.5687");
	return Response.json({daily:{time:["today","tomorrow"],weather_code:[1,61],
		temperature_2m_min:[10,12],temperature_2m_max:[15,20],precipitation_probability_max:[0,90]}});
};
const answer = await weatherReply([user("wll it rain tmrw"), {role:"assistant",content:ask}, user(follow.text)],
	{city:follow.city!,tomorrow:follow.tomorrow!});
assert.match(answer ?? "", /Berea, Kentucky/);
assert.match(answer ?? "", /Tomorrow/);
assert.match(answer ?? "", /90%/);
console.log("Input editing, protected text, invalid edits, weather routing and follow-ups passed.");
