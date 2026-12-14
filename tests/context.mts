import assert from "node:assert/strict";
import {dateContext} from "../src/lib/date-context.ts";
import {weatherReply} from "../src/lib/weather.ts";

const instant = new Date("2026-12-11T02:10:00Z");
const local = dateContext("America/New_York", instant);
for (const question of ["what is todays tdate","what is today's date?", "what day is it today", "current date"]) {
	assert.match(local.answer(question) ?? "", /Thursday, December 10, 2026/);
}
assert.match(dateContext("Pacific/Port_Moresby",instant).answer("date") ?? "", /December 11/);
assert.match(dateContext("bad(zone",instant).system, /UTC/);
assert.equal(local.answer("What's the date of the next eclipse?"), undefined);

const user = (content: string) => ({role:"user", content});
const bot = (content: string) => ({role:"assistant", content});
const ask = await weatherReply([user("what is todays wearher")]);
assert.match(ask ?? "", /Which city/);
const weather = {current: {time:"2026-12-10T18:15", temperature_2m:6.9, apparent_temperature:4, weather_code:3,wind_speed_10m:8.2,relative_humidity_2m:72},
	daily: {time:["2026-12-10","2026-12-11"],temperature_2m_min:[0,2],temperature_2m_max:[9,14],precipitation_probability_max:[0,70],weather_code:[3,61]}};
globalThis.fetch = async (url) => {
	const query = new URL(String(url));
	if(query.hostname.startsWith("geocoding"))return Response.json({results:[{name:"Seattle",admin1:"Washington",latitude:47.6,longitude:-122.3}]});
	assert.equal(query.searchParams.get("timezone"),"auto");
	return Response.json(weather);
};
const first = await weatherReply([user("what is the weather in berea kentucky")]);
assert.match(first ?? "", /Berea, Kentucky/);
assert.match(first ?? "", /Overcast, \*\*44°F/);
assert.match(first ?? "", /0% chance/);
assert.match(await weatherReply([bot(ask!),user("Berea, KY")]) ?? "", /Berea, Kentucky/);
assert.match(await weatherReply([user("What's the weather forecast for Berea, KY?")]) ?? "", /Berea, Kentucky/);
assert.equal(await weatherReply([user("What's today's weather forecast?")]),ask);
const nextDay = await weatherReply([bot(first!),user("what about tomorrow?")]);
assert.match(nextDay ?? "", /Berea, Kentucky/);
assert.match(nextDay ?? "", /70% chance/);
assert.match(await weatherReply([user("weather in Seattle, WA")]) ?? "", /Seattle, Washington/);
assert.equal(await weatherReply([user("What is 17 + 25?")]),null);
assert.equal(await weatherReply([user("Explain the weather API")]),null);
globalThis.fetch = async () => Response.json({});
assert.match(await weatherReply([bot(ask!),user("Unknown City")]) ?? "", /couldn't find/);
globalThis.fetch = async () => new Response(null,{status:503});
assert.match(await weatherReply([user("weather in Berea KY")]) ?? "", /try again/);
console.log("Date, weather, follow-ups, normal conversation and failed lookups passed.");
