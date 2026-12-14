# Chat-project

[Open GroqChat](https://groqchat.feonamusi.workers.dev/) · [Original GroqChat template](https://github.com/CodeHarryson/groqchat)

The Next.js app runs on Cloudflare Workers. It uses Workers AI for chat and transcription unless a Groq key is configured. The public API allows approximately ten requests per minute per IP per Cloudflare location. This limit does not cap total usage.

## Table of Contents

- [Chat-project](#chat-project)
  - [Features](#features)
  - [How it works](#how-it-works)
  - [Getting Started](#getting-started)
    - [1. Clone the repository](#1-clone-the-repository)
    - [2. Install dependencies](#2-install-dependencies)
    - [3. Set up environment variables](#3-set-up-environment-variables)
    - [4. Run the development server](#4-run-the-development-server)
  - [Deploy on Cloudflare Workers](#deploy-on-cloudflare-workers)
  - [Project Structure](#project-structure)
  - [Environment Variables](#environment-variables)
  - [License](#license)

## Features

- **Chat** — Llama 3.3 70B on Workers AI or streaming Groq replies.
- **Voice input** — hold the mic button, your speech is transcribed by
  Whisper and dropped into the composer.
- **Live context** — local dates, current conditions and today’s or tomorrow’s forecast.
- **Markdown replies** — code blocks highlighted, tables and lists rendered.
- **Dark / light themes** — system-aware, toggle in the corner.
- **Cloudflare Workers hosting** — pages and API routes run on Workers via
  OpenNext (`@opennextjs/cloudflare`).

## How it works

The browser displays the original message. Before routing a request, the Worker asks Llama 3.3 on Workers AI to correct spelling and grammar and identify the intent. The editor receives just the latest message and a flag indicating a weather follow-up. Code, links, quoted content, and prompts longer than 2,400 characters bypass editing. Invalid edits or editor timeouts fall back to the original input. The response headers `X-Prompt-Processing` and `X-Chat-Route` report the processing status and destination without exposing prompt text.

The Worker answers date and time questions from its clock and the browser time zone. It asks for missing cities and retrieves weather from [Open-Meteo](https://open-meteo.com/) using a place name for geocoding and coordinates for the forecast. No GPS permission is needed. Other requests go to the configured chat model with recent conversation history. The model cannot supply arbitrary API URLs.

Run `node tests/context.mts` and `node tests/editor.mts` with Node 24 to test time zones, input editing, weather reports, and failure handling with simulated services.

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/OsanCraft/Chat-project.git
cd Chat-project
```

### 2. Install dependencies

This project uses [pnpm](https://pnpm.io/). To install dependencies:

```bash
pnpm install
```

Make sure Node.js is installed.

### 3. Set up environment variables

For optional Groq inference, copy the example environment file and add your Groq API key.

```bash
cp .env.local.example .env.local
```

Then edit `.env.local` to add your API key from https://console.groq.com/keys

```bash
GROQ_API_KEY=your_api_key
```

### 4. Run the development server

```bash
pnpm dev
```

The app will be available at [http://localhost:3000](http://localhost:3000).

---

## Deploy on Cloudflare Workers

The whole server — pages **and** the API routes under `src/app/api/` —
runs on **Cloudflare Workers** via [OpenNext](https://opennext.js.org/cloudflare)
(`@opennextjs/cloudflare`). The Groq API calls in the API routes use plain
`fetch` (Workers-native, no Node `Buffer`/SDK runtime) and read
`GROQ_API_KEY` from the Worker environment.

Worker config lives in `wrangler.jsonc` (Worker name: `groqchat`).

### Preview locally in the Workers runtime

```bash
cp .dev.vars.example .dev.vars   # fill in GROQ_API_KEY (never commit .dev.vars)
pnpm preview                     # opennextjs-cloudflare build + local preview
```

### Deploy

```bash
pnpm exec wrangler login                         # once, opens your browser
pnpm exec wrangler secret put GROQ_API_KEY        # optional Groq secret (prompted)
pnpm deploy                                       # build + deploy to Cloudflare
```

The first deploy creates the `groqchat` Worker and prints its
`*.workers.dev` URL. `GROQ_MODEL` / `GROQ_TRANSCRIPTION_MODEL` are plain
(non-secret) vars in `wrangler.jsonc` — edit them there to change models.

> Optional: this repo ships without an R2 incremental cache (the app has no
> ISR). See the OpenNext caching docs to add one later.

> Windows note: OpenNext's local build can fail on Windows with pnpm
> (`EPERM symlink` while copying Next.js standalone traces). Run
> `pnpm preview`/`pnpm deploy` inside WSL2, or via Cloudflare's Git builds.

---

## Project Structure

```
.
├── public/                # Static assets
├── src/
│   ├── app/               # Next.js App Router (pages, layout, API routes)
│   │   ├── api/           # Groq chat + transcription endpoints (Workers)
│   │   └── page.tsx       # Chat page (system prompt, tools, wiring)
│   ├── components/        # UI primitives (buttons, markdown, theme toggle)
│   ├── hooks/             # Streaming completion, tools, microphone, audio
│   ├── lib/               # Utilities (cn, weather, Groq server helpers)
│   └── providers/         # Theme provider
├── .env.local             # Environment variables (not committed; local dev)
└── (config files: wrangler.jsonc, open-next.config.ts, tailwind, biome)
```

---

## Environment Variables

Local development expects `GROQ_API_KEY` in `.env.local`:

```bash
GROQ_API_KEY=your_api_key_here
# Optional (defaults shown; in production these live in wrangler.jsonc "vars")
# GROQ_MODEL=llama-3.3-70b-versatile
# GROQ_TRANSCRIPTION_MODEL=whisper-large-v3-turbo
```

- **GROQ_API_KEY**: authenticates requests to the Groq API. Never commit this
  key. Locally it lives in `.env.local` (`pnpm dev`) or `.dev.vars`
  (`pnpm preview`); in production it is a Cloudflare Worker secret
  (`wrangler secret put GROQ_API_KEY`), never a committed `vars` entry.

---

## License

This project is licensed under the MIT License. You're free to use and modify
this code for your own purposes.
