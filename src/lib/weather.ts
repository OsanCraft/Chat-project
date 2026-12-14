type Message = { role: string; content?: string };
type Place = {
	name: string; admin1?: string; country?: string; country_code?: string;
	latitude: number; longitude: number;
};
type Forecast = {
	current: {
		time: string; temperature_2m: number; apparent_temperature: number;
		weather_code: number; wind_speed_10m: number; relative_humidity_2m: number;
	};
	daily: {
		time: string[]; temperature_2m_min: number[]; temperature_2m_max: number[];
		precipitation_probability_max: number[]; weather_code: number[];
	};
};

const askCity = "Which city should I check? Include the state or country if needed.";
const conditions: Record<number, string> = {
	0: "Clear sky", 1: "Mostly clear", 2: "Partly cloudy", 3: "Overcast",
	45: "Fog", 48: "Freezing fog", 51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle",
	56: "Light freezing drizzle", 57: "Freezing drizzle", 61: "Light rain", 63: "Rain",
	65: "Heavy rain", 66: "Light freezing rain", 67: "Heavy freezing rain", 71: "Light snow",
	73: "Snow", 75: "Heavy snow", 77: "Snow grains", 80: "Light rain showers",
	81: "Rain showers", 82: "Heavy rain showers", 85: "Snow showers", 86: "Heavy snow showers",
	95: "Thunderstorms", 96: "Thunderstorms with hail", 99: "Thunderstorms with heavy hail",
};
const usStates = "AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming|DC District of Columbia".split("|");

async function get<T>(host: string, params: Record<string, string>): Promise<T> {
	const res = await fetch(host + "?" + new URLSearchParams(params), {
		signal: AbortSignal.timeout(8000), cache: "no-store", referrerPolicy: "no-referrer",
	});
	if (!res.ok) throw new Error("Weather source unavailable");
	return res.json() as Promise<T>;
}

async function locate(raw: string): Promise<Place | undefined> {
	const name = raw.replace(/\s*,\s*/g, " ").replace(/\s+/g, " ").trim();
	// Resolve the local campus city explicitly, including the common KY abbreviation.
	if (/^berea (?:ky|kentucky)(?: usa?)?$/i.test(name))
		return { name: "Berea", admin1: "Kentucky", country_code: "US", latitude: 37.5687, longitude: -84.2921 };
	const lower = name.toLowerCase();
	const state = usStates.find(s => [s.slice(3), s.slice(0, 2)].some(part =>
		lower.endsWith(" " + part.toLowerCase())));
	const stateName = state?.slice(3);
	const city = state ? name.slice(0, lower.endsWith(state.slice(3).toLowerCase()) ? -state.slice(3).length : -2).trim() : raw;
	const { results = [] } = await get<{ results?: Place[] }>("https://geocoding-api.open-meteo.com/v1/search", {
		name: city, count: "20", language: "en", ...(state ? { countryCode: "US" } : {}),
	});
	return results.find(p => (!state || p.admin1 === stateName) &&
		Number.isFinite(p.latitude) && Number.isFinite(p.longitude));
}

const weatherWords = /\b(weather|wearher|wether|wheather|waether|weahter|temperature|forecast|raining|snowing|wind speed|humidity|how (?:hot|cold)|need an umbrella)\b/i;
const clean = (s: string) => s.replace(/[?!.]+$/g, "").trim()
	.replace(/\b(today['’]?s?|tomorrow['’]?s?|tonight|right now|now|currently|please|this morning|this afternoon|this evening|like|outside|in (?:fahrenheit|celsius))\b/gi, " ")
	.replace(/\s+/g, " ").trim();

export function hasWeatherContext(previous?: string) {
	return previous === askCity || !!previous?.startsWith("**Weather in ");
}

export async function weatherReply(history: Message[], target?: { city: string; tomorrow: boolean }): Promise<string | null> {
	const latest = history.at(-1);
	if (latest?.role !== "user") return null;
	const q = latest.content?.trim() ?? "";
	const prev = history.at(-2)?.content ?? "";
	const previous = [...history].reverse().find(m =>
		m.role === "assistant" && m.content?.startsWith("**Weather in "))?.content?.match(/^\*\*Weather in (.+?)\*\*/)?.[1];
	const pendingTomorrow = prev === askCity && /\b(?:tomorrow|tmrw)\b/i.test(history.at(-3)?.content ?? "");
	if (target) {
		return forecast(target.city || previous || "", target.tomorrow || pendingTomorrow);
	}
	// Keep basic weather available if the editor is unavailable.
	const followup = prev === askCity && q.split(/\s+/).length <= 5 && !weatherWords.test(q) && !/^(what|how|why|who|when|tell|write|can|do|is|explain|help|give|my|hi|hello|thanks|never|no|stop|cancel|forget|please)\b/i.test(q);
	const more = prev.startsWith("**Weather in ") && /^(?:and |what about |how about )?(?:tomorrow|today|tonight|in .+)\??$/i.test(q);
	if (!weatherWords.test(q) && !followup && !more) return null;
	if (/^(?:explain|define|write|describe|why|how does|how do|translate|compare)\b/i.test(q) ||
		/\b(weathering|weather api|weather app|body temperature|temperature of|model temperature|climate change)\b/i.test(q)) return null;
	const text = clean(q.replace(/^(?:what about|how about|and)\s+/i, ""));
	const match = text.match(weatherWords);
	const after = match ? text.slice((match.index ?? 0) + match[0].length) : text;
	let city = clean(after).replace(/^forecast(?:\s+|$)/i, "")
		.replace(/^(?:is it |is the |is |will it be )?(?:in|at|for|near|around)\s+/i, "")
		.replace(/^(?:is it|is|it|here|near me|my location|in my area|in my city|in|for|at)$/i, "").trim();
	if (!city && match && match.index) {
		const before = clean(text.slice(0,match.index));
		if (!/^(what|how|tell|show|give|can|could|check|will|is|do|the|current|get|local|any|i)\b/i.test(before)) city = before;
	}
	if (!city) city = previous ?? "";
	return forecast(city, /\btomorrow/i.test(q) || (followup && pendingTomorrow));
}

async function forecast(city: string, tomorrow: boolean) {
	if (!city || city.length > 90 || !/^[\p{L}\p{M}\d ,.'’()-]+$/u.test(city)) return askCity;
	try {
		const place = await locate(city);
		if (!place) return "I couldn't find that location. Try the city and state or country.";
		const label = [place.name,place.admin1 || place.country].filter(Boolean).join(", ");
		const data = await get<Forecast>("https://api.open-meteo.com/v1/forecast", {
			latitude: String(place.latitude), longitude: String(place.longitude),
			timezone: "auto", forecast_days: "2",
			current: "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m",
			daily: "temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code",
		});
		const { current: c, daily: d } = data;
		const index = tomorrow ? 1 : 0;
		const temp = (v: number) => {
			if (!Number.isFinite(v)) throw new Error("Missing temperature");
			return Math.round(v * 1.8 + 32) + "°F (" + Math.round(v) + "°C)";
		};
		const lines = ["**Weather in " + label + "**"];
		if (!tomorrow) {
			lines.push([conditions[c.weather_code], "**" + temp(c.temperature_2m) + "**",
				Number.isFinite(c.apparent_temperature) && "feels like " + temp(c.apparent_temperature)]
				.filter(Boolean).join(", ") + ".");
			lines.push([Number.isFinite(c.wind_speed_10m) && "Wind " + Math.round(c.wind_speed_10m / 1.609344) + " mph",
				Number.isFinite(c.relative_humidity_2m) && "Humidity " + c.relative_humidity_2m + "%"].filter(Boolean).join(" · "));
		}
		const chance = d.precipitation_probability_max[index];
		lines.push((tomorrow ? "**Tomorrow**" : "**Today**") + " · " + [conditions[d.weather_code[index]],
			"High " + temp(d.temperature_2m_max[index]), "Low " + temp(d.temperature_2m_min[index]),
			Number.isFinite(chance) && chance + "% chance of precipitation"].filter(Boolean).join(" · "));
		lines.push("[Open-Meteo](https://open-meteo.com/) · " + (tomorrow ? d.time[index] : c.time.replace("T", " ") + " local time"));
		return lines.filter(Boolean).join("\n\n");
	} catch {
		return "I couldn't reach live weather data. Please try again in a moment.";
	}
}
