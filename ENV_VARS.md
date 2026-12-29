# LÉLU — Environment Configuration Contract

This file documents every environment variable LÉLU reads at runtime.
It exists so the configuration contract is preserved in the versioned
repo even if `.env` itself is ever recreated.

> **Important:** the real `.env` file lives in the workspace root and is
> preserved by the workspace sync. It is **not** ignored by `.gitignore`
> or `.git/info/exclude`, so it is carried with the workspace snapshot.
> Never commit a real `.env` containing secrets to a public repository.
> For platform-managed secrets, paste values into the **Keys / API keys**
> tab instead of `.env`.

## AI chat providers (fallback priority order)

| Variable | Role | Required |
|---|---|---|
| `VITE_GROQ_API_KEY` | Groq — **primary** provider | yes |
| `VITE_GROQ_MODEL` | Groq model override | no |
| `VITE_OPENROUTER_API_KEY` | OpenRouter — fallback #1 | yes |
| `VITE_OPENROUTER_MODEL` | OpenRouter model override | no |
| `VITE_CEREBRAS_API_KEY` | Cerebras — fallback #2 | yes |
| `VITE_CEREBRAS_MODEL` | Cerebras model override | no |
| `VITE_MISTRAL_API_KEY` | Mistral — fallback #3 | yes |
| `VITE_MISTRAL_MODEL` | Mistral model override | no |
| `VITE_FIREWORKS_API_KEY` | Fireworks AI — fallback #4 | yes |
| `VITE_FIREWORKS_MODEL` | Fireworks chat model override | no |
| `FIREWORKS_CODING_MODEL` | Fireworks model for coding turns. Default `accounts/fireworks/models/kimi-k3p1-pro` (serverless). `accounts/fireworks/models/kimi-k2p7-code` works only once you have a dedicated Fireworks deployment of it | no |
| `VITE_CODING_PROVIDER` | Provider that leads coding (engineering) turns. Default `fireworks` | no |
| `LELU_ENABLE_ANTHROPIC` | `true` opts in to Anthropic (chat + managed engineering agent). **Default off**: Anthropic is unavailable and never a fallback | no |
| `VITE_GITHUB_TOKEN` | GitHub Models — fallback #5 + GitHub repo tool | yes |
| `VITE_GITHUB_MODEL` | GitHub Models model override | no |
| `VITE_ANTHROPIC_API_KEY` | Anthropic (Claude) — only used when `LELU_ENABLE_ANTHROPIC=true` | yes |
| `VITE_ANTHROPIC_MODEL` | Anthropic model override | no |
| `VITE_AI_PROXY_BASE_URL` | Custom AI proxy for GitHub Models | no |

### Unprefixed names

Provider keys are also accepted under their ordinary, unprefixed names —
`ANTHROPIC_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`,
`CEREBRAS_API_KEY`, `MISTRAL_API_KEY`, `FIREWORKS_API_KEY` — which is the
shape GitHub Codespaces secrets, Vercel, Fly, Render and a plain shell
export all produce. The runtime key bridge (`plugins/runtimeKeyBridge.ts`)
publishes them onto the `__LELU_*__` channel the providers already read,
so no renaming is needed. The `VITE_` name always wins when both are set.

`GITHUB_TOKEN` is the one exception and is deliberately **not** accepted:
dev containers, Codespaces and CI runners set an ambient one for git
tooling that is not a GitHub Models inference key. Supply
`VITE_GITHUB_TOKEN` explicitly for that provider.

## Knowledge / research providers

Server only. The browser reaches these through `/api/knowledge/relay`
(`plugins/aiProxyApi.ts`), which adds the key. Use the unprefixed names:
a `VITE_` value is handed to the browser by the dev server and inlined by
any build that reads it. The relay still accepts the old `VITE_` names, and
warns.

| Variable | Role | Required |
|---|---|---|
| `NEWS_API_KEY` | NewsAPI.org — current news lookups | yes |
| `YOUTUBE_API_KEY` | YouTube Data API v3 — video lookups | yes |
| `MESHY_API_KEY` | Meshy image-to-3D (avatar reconstruction) — **paid** | no |

## Earth Core providers (optional — the layer reports its real status without them)

| Variable | Role | Where it lives | Required |
|---|---|---|---|
| `VITE_FIRMS_API_KEY` | NASA FIRMS — live fire detection layer (MAP_KEY) | client (browser) | no |
| `AISSTREAM_API_KEY` | AISStream — live vessel positions layer | **server only** — never `VITE_`, never in client code | no |
| `VITE_EARTH_VESSELS_ENDPOINT` | Optional custom REST endpoint for vessel positions (must keep the key server-side too) | client (URL only, no key) | no |

**Vessels are served by a server-side bridge** (`plugins/aisBridgePlugin.ts`):
the AISStream key is read by the server process (Vite dev/preview,
the standalone runtime server `server.ts`, or the Deno entry `main.ts`),
the WebSocket connection (`wss://stream.aisstream.io/v0/stream`) is owned
server-side, and the browser only polls same-origin
`GET /api/ais/vessels?bbox=west,south,east,north` and
`GET /api/ais/status` — the key is never in the bundle, logs, URLs or
state. The layer reports `NOT CONFIGURED` / `AUTH FAILED` / `RATE
LIMITED` / `DISCONNECTED` honestly from the bridge.

## Engineering runtime (server-backed, not a static dead end)

LÉLU's self-development workflow (inspect source, run typecheck/tests/
builds, write verified candidates, roll back) runs through the
**engineering runtime** — the same middleware is mounted by every
runtime that serves the app:

| Runtime | How to start | `/api/engineer/*` availability |
|---|---|---|
| Vite dev server | `bun run dev` | ✅ (`vite-dev`) |
| Vite preview server | `bun run preview` | ✅ (`vite-dev`) |
| Standalone Node/Bun runtime | `bun run build && bun run serve` | ✅ (`node-server`) — serves `dist/` + APIs on `0.0.0.0:${PORT:-4173}` |
| Deno production entry | `deno run --allow-net --allow-read --allow-write --allow-run main.ts` | ✅ (`deno`) |
| Static-only hosting (e.g. GitHub Pages) | — | ❌ the app honestly reports `STATIC-ONLY` |

Endpoints (same-origin by default, no credentials):

- `GET /api/engineer/status` — runtime report (`runtime`, `operations`,
  `tokenRequired`, `workspaceRoot`, and `runtimeInfo`: engine, version,
  platform, cwd, start time)
- `POST /api/engineer/command` — `{ operation }`; **whitelisted** to
  `typecheck` (`npx tsc -b --force`), `test` (`npm test`),
  `build` (`npm run build`), `inspect` (`node --version && npx tsc --version && pwd`).
  (Mission 43: these were `bun …`, which exits 127 wherever Bun is not
  installed, so a validation that could not run was read as a failed change.)
  A raw `command` string is accepted only when it matches a whitelist
  entry exactly. The server never runs arbitrary shell input.
- `POST /api/engineer/read` — `{ path }`, workspace-root-bounded
- `POST /api/engineer/write` — `{ path, content }`, workspace-root-bounded
- `POST /api/engineer/list` — `{ path }`, workspace-root-bounded directory
  listing (`.git`, `node_modules`, `dist`, caches excluded), so
  self-inspection can discover real files instead of only the files that
  happened to be bundled at build time.

Safety model: command whitelist + workspace path boundary + origin
guard + a **required** access token (`LELU_ENGINEER_TOKEN`), enforced
fail-closed by `plugins/engineerAuth.ts`.

### Connecting a deployed front-end to a real development runtime

Self-inspection reads the live workspace when the engineering runtime is
reachable, and falls back to the build-time snapshot when it is not. The
two are never conflated — `SourceAccess.describe()` reports either
`REAL DEVELOPMENT RUNTIME` or `STATIC SNAPSHOT`, and every read carries
its origin. A static-only deployment therefore degrades honestly rather
than silently.

To point a deployed front-end at a real runtime instead:

| Variable | Side | Purpose |
| --- | --- | --- |
| `VITE_LELU_ENGINEER_URL` | client | Base URL of the engineering runtime. Empty (default) means same origin. |
| `VITE_LELU_ENGINEER_TOKEN` | client | Sent as `x-lelu-token`. Required only when the runtime sets `LELU_ENGINEER_TOKEN`. |
| `LELU_ENGINEER_TOKEN` | server | **Required.** Unset ⇒ the whole engineering runtime is DISABLED: every `/api/engineer/*` route and `/api/browser/capture` answers `503`. That is the correct state on a public host. |
| `LELU_ENGINEER_ALLOWED_ORIGINS` | server | Comma-separated exact origins (or `*`) permitted to call cross-origin. **Empty by default — same-origin only.** |

`LELU_ENGINEER_ALLOWED_ORIGINS` is what makes the cross-origin case work
at all: without it the origin guard rejects a front-end served from a
different host, which is the correct default. Set it deliberately, to
the specific origin, and pair it with `LELU_ENGINEER_TOKEN` — this
endpoint reads and writes real workspace files and runs real commands.

#### The two real frontend/runtime relationships

| Deployment | Frontend origin | Runtime origin | Correct configuration |
| --- | --- | --- | --- |
| Vite dev (`bun run dev`), standalone runtime (`bun run serve` → `server.ts`), Deno entry (`main.ts`) | same as runtime | same | **Leave `LELU_ENGINEER_ALLOWED_ORIGINS` unset.** The frontend and `/api/engineer/*` are served by one origin, so the origin guard already permits it. Widening the allowlist here would only weaken the boundary. |
| Capacitor Android shell (`capacitor.config.ts`, `androidScheme: "https"`) pointed at a hosted runtime | `https://localhost` (the WebView) | the runtime host | `LELU_ENGINEER_ALLOWED_ORIGINS=https://localhost` **and** `LELU_ENGINEER_TOKEN=<secret>`, with the shell built carrying `VITE_LELU_ENGINEER_URL` and `VITE_LELU_ENGINEER_TOKEN`. |

Set the allowlist to the exact origin. Never `*` on a reachable host:
that endpoint reads and writes workspace files and runs commands.

The two checks are independent and both are enforced — verified against
the standalone runtime:

- same-origin + token → `200`
- non-allowlisted origin **with a valid token** → `403` (the token does
  not buy you past the origin guard)
- allowlisted origin **without a token** → `401` (the allowlist does not
  buy you past the token gate)
- allowlisted origin + token → `200`
- CORS headers are echoed only for an allowlisted origin

`GET /api/engineer/status` is token-gated like every other route. A
client that has no token gets `401` with `tokenRequired: true` and
nothing else — no workspace path, no operation list, no engine or
version. All capability detail (including `workspaceRoot` and
`runtimeInfo`) is returned only to a caller that presents the token.

With `LELU_ENGINEER_TOKEN` **unset** every route answers `503` and
reports `disabled: true`. Fail-closed is the default on purpose: this
surface reads source, runs commands, spawns preview servers and drives
a headless browser, so a host that has not configured a token must
expose none of it instead of all of it.

There is **no loopback exemption.** Behind a reverse proxy every
request arrives from `127.0.0.1`, so exempting local addresses would
be a total bypass on exactly the deployment this protects.

**Working locally.** The token is required in development too, so a
development shell needs the pair in `.env.local` (never committed):

```
LELU_ENGINEER_TOKEN=dev-local-only
VITE_LELU_ENGINEER_TOKEN=dev-local-only
```

The client value must be present at **build** time (`VITE_` names are
inlined by Vite); the server value is read at run time. They must
match. Only the `VITE_` name reaches the browser — `scripts/verify-bundle-secrets.ts`
asserts the server-side name never does.

Fires are real NASA VIIRS NRT hotspots via the FIRMS area CSV API
(bbox-bounded around the camera focus, with acquisition timestamps,
confidence, brightness and fire radiative power preserved).

Key-less Earth layers that work out of the box: aircraft (adsb.lol),
satellites (CelesTrak TLEs — positions labeled ESTIMATED), earthquakes
(USGS), weather (Open-Meteo), place search / reverse geocoding
(Open-Meteo), and terrain (Mapzen Terrarium via the existing GeoPipeline).

## Providers that need no key

Wikipedia, Wikidata, Wikimedia, GDELT, OpenMeteo, Hacker News, NASA,
arXiv, CrossRef, OpenAlex, OpenStreetMap/Nominatim, and RSS.

## Env-file loading boundary (how the runtimes read the files)

The project's environment lives in `.env` (base) and `.env.local`
(overrides — both gitignored). Every runtime must resolve the SAME
value, so loading is deterministic:

| Runtime | Loader | Precedence |
|---|---|---|
| Vite dev/preview | Vite `loadEnv(mode, cwd, "")` | process env → `.env.local` → `.env` |
| Standalone server (`server.ts`) | `plugins/loadEnvFiles.ts` → `process.env` | process env → `.env.local` → `.env` |
| Deno entry (`main.ts`) | `plugins/loadEnvFiles.ts` → merged `Deno.env` lookup | `Deno.env` → `.env.local` → `.env` |

Rules implemented by `plugins/loadEnvFiles.ts`:

- A key already present in the process/platform env is **never
  overwritten** — deployment platforms that inject secrets keep working.
- `.env.local` overrides `.env` when both define a key (Vite's
  convention, mirrored by the shared loader).
- `KEY=VALUE` lines with optional `export ` prefix and surrounding
  quotes are parsed; comments and blanks are skipped.
- The startup log reports only key names and `SET`/`absent` — never
  values.

`GET /api/env-check` reports presence (length, never the value) for
`VITE_GROQ_API_KEY`, `VITE_OPENROUTER_API_KEY`, `VITE_FIRMS_API_KEY`
and `AISSTREAM_API_KEY`. `GET /api/provider-health` runs live probes:
Groq/OpenRouter chat completions, a real NASA FIRMS hotspot fetch
(hotspot count, not the key), and the AIS bridge's actual state
(configured / connected / vesselCount).

## Security rules

- Every `VITE_` variable is readable from the browser bundle — use only
  public-facing client credentials there.
- Server-only secrets must never be prefixed with `VITE_` and must stay
  out of frontend code.
- Never hardcode keys, log secret values, or return credentials through
  API responses.


## External service endpoints

Every outbound base URL is a named setting resolved by
`src/core/Endpoints.ts`, through the same four rungs as credentials
(`VITE_` name → `__LELU_*__` global → `process.env`). Each defaults to
the URL the code used before it was configurable, so leaving one unset is
never a behaviour change. Set one to point at a mirror, a self-hosted
instance, a gateway, or a proxy.

### Wired to live code

| Variable | Default |
|---|---|
| `ANTHROPIC_BASE_URL` | `https://api.anthropic.com/v1` |
| `GROQ_BASE_URL` | `https://api.groq.com/openai/v1` |
| `CEREBRAS_BASE_URL` | `https://api.cerebras.ai/v1` |
| `OPENROUTER_BASE_URL` | `https://openrouter.ai/api/v1` |
| `MISTRAL_BASE_URL` | `https://api.mistral.ai/v1` |
| `FIREWORKS_BASE_URL` | `https://api.fireworks.ai/inference/v1` |
| `GITHUB_MODELS_BASE_URL` | `https://models.github.ai/inference` |
| `NOMINATIM_API_URL` | `https://nominatim.openstreetmap.org` |
| `OPENSTREETMAP_API_URL` | `https://www.openstreetmap.org` |
| `OSRM_API_URL` | `https://router.project-osrm.org` |
| `OPEN_METEO_API_URL` | `https://api.open-meteo.com` |
| `OPEN_METEO_GEOCODING_API_URL` | `https://geocoding-api.open-meteo.com` |
| `FIRMS_API_URL` | `https://firms.modaps.eosdis.nasa.gov` |
| `USGS_EARTHQUAKE_API_URL` | `https://earthquake.usgs.gov` |
| `CELESTRAK_API_URL` | `https://celestrak.org` |
| `NASA_IMAGES_API_URL` | `https://images-api.nasa.gov` |
| `NEWSAPI_URL` | `https://newsapi.org/v2` |
| `YOUTUBE_API_URL` | `https://www.googleapis.com/youtube/v3` |
| `INSTAGRAM_API_URL` | `https://graph.instagram.com` |
| `META_GRAPH_API_URL` | `https://graph.facebook.com` |
| `GITHUB_API_URL` | `https://api.github.com` |
| `ARXIV_API_URL` | `https://export.arxiv.org` |
| `CROSSREF_API_URL` | `https://api.crossref.org` |
| `OPENALEX_API_URL` | `https://api.openalex.org` |
| `GDELT_API_URL` | `https://api.gdeltproject.org` |
| `HACKERNEWS_API_URL` | `https://hn.algolia.com/api/v1` |
| `DICTIONARY_API_URL` | `https://api.dictionaryapi.dev` |
| `OPENLIBRARY_API_URL` | `https://openlibrary.org` |
| `FRANKFURTER_API_URL` | `https://api.frankfurter.dev` |
| `MESHY_API_URL` | `https://api.meshy.ai` |

### All endpoints have consumers

Every endpoint in the registry is read by real calling code. The providers
added for the previously-unconsumed ones are: Gemini (AI chat, priority 8),
NASA APOD / NeoWs / DONKI / EONET / EPIC / Exoplanet Archive / OSDR /
InSight, SpaceX, NOAA, Geoapify, GNews, Guardian and NewsData.

`NASA_API_URL` is a ROOT: setting it moves APOD, NeoWs, DONKI, EPIC and
InSight together, while a specific name (`NASA_APOD_API_URL`) still wins
for its own endpoint.

`NEWSDATA_WEBSOCKET_URL` configures `newsDataWebsocketUrl()` rather than a
Provider — a socket is a subscription, not a search, and nothing in LÉLU
consumes a push stream today.

`bun run scripts/verify-endpoints.ts` prints the current split.

### A note on version segments

`ANTHROPIC_BASE_URL` and the other inference bases are ambiguous in the
wild: the Anthropic SDK documents the host alone (`https://api.anthropic.com`,
appending `/v1` itself) while the API reference shows `.../v1`. The two
differ by one path segment and guessing wrong is a silent 404 on every
request, so the registry appends the version segment when a configured
base omits it. Both spellings work.

### RSS feed names

Both orderings resolve — `SAPIOLINGO_RSS_URL` and `RSS_SAPIOLINGO_URL`,
and likewise for `ELPHERU`, `GOOGLE_NEWS` (`RSS_GOOGLE_NEWS_URL`) and the
alternate feed (`GOOGLE_NEWS_RSS_URL_2` / `RSS_GOOGLE_NEWS_ALT_URL`). The
two are easy to transpose and a wrong one is silent, so both are accepted.


## Provider API keys added alongside the endpoint registry

| Variable | Provider | Behaviour without it |
|---|---|---|
| `GEMINI_API_KEY` (or `GOOGLE_API_KEY`) | Gemini chat | Reports unavailable; chain skips it |
| `NASA_API_KEY` | NASA science family | Works on shared `DEMO_KEY`, heavily rate-limited |
| `GEOAPIFY_API_KEY` | Geoapify geocoding | Declines; Nominatim serves geocoding |
| `GNEWS_API_KEY` | GNews | Declines; other news sources serve |
| `GUARDIAN_API_KEY` | The Guardian | Declines; other news sources serve |
| `NEWSDATA_API_KEY` | NewsData.io | Declines; other news sources serve |

Keyed providers return no results rather than throwing when unconfigured,
so an unset key never blocks the fallback chain.

### Coverage limits worth knowing

**NOAA is United States only.** `api.weather.gov` has no data elsewhere,
so the provider returns nothing for a non-US location and Open-Meteo
answers instead. That is a real answer, not a failure.

**NASA InSight is archival.** The lander's mission ended in December 2022,
so this feed is a fixed historical record. The provider says so in every
result rather than presenting it as current Mars weather.


## Verifying the wiring

| Script | Answers |
|---|---|
| `bun run scripts/verify-secrets.ts` | Which credentials are declared, which are read by real code, and which are set here — never prints a value |
| `bun run scripts/verify-endpoints.ts` | Every base URL's default, that each variable really redirects, and that nothing is declared without a consumer |
| `bun run scripts/verify-providers.ts` | Provider contracts: fallback order, request shape, auth headers, response parsing, error-throws-so-fallback-advances |

`verify-secrets` is the one to run **where your keys actually live**.
Codespaces secrets do not propagate to other machines or containers, so
running it elsewhere proves the code path, not any particular key.

### Anthropic prompt caching

The Anthropic system block is sent as the array form carrying
`cache_control: {type: "ephemeral"}`. The identity prompt is ~430 tokens
and `contextMessages()` hoists memory and live-retrieval results into the
same block, so it is both the largest and the most repeated content LÉLU
sends. Below Anthropic's minimum cacheable length the marker is ignored;
above it, measured on a 3163-token context, a follow-up turn billed 13
fresh input tokens instead of 3163.

### Anthropic request behaviour

| Variable | Default | Effect |
| --- | --- | --- |
| `ANTHROPIC_MODEL` / `VITE_ANTHROPIC_MODEL` | `claude-opus-5-5` | Model id for every Anthropic call. |
| `ANTHROPIC_REFUSAL_FALLBACK` | on | `off` stops sending `fallbacks: "default"` + `anthropic-beta: server-side-fallback-2026-07-01`. Only sent for models that take it (Opus 5 / 5.5, Fable 5.1, Sonnet 5.5). Bridged to the page — a switch, not a secret. |
| `LELU_BROKER_RATE_PER_MIN` | `120` | Credentialed broker requests per client address per minute; `0` disables. Over the limit: `429` + `Retry-After`. |

What the provider does with each kind of reply (`src/providers/AnthropicProvider.ts`,
pinned by `tests/anthropic-integration.test.ts`):

- **Sampling params** (`temperature`) are sent only to models that still accept
  them (Claude 3.x and the 4.0–4.6 family). Current models reject them with a 400.
- **429 / 529 / 5xx / 408 / 409** are retried up to twice on Anthropic itself
  (honouring `retry-after`, capped at 8s) before the fallback chain moves on.
  400/401/403/404 are not retried. A timeout is not retried.
- **`stop_reason: "refusal"`** is returned as LÉLU's answer, not thrown. A throw
  would send the same request to the next vendor in the chain. A streamed
  refusal replaces the partial text on screen.
- **`stop_reason: "max_tokens"` during a tool call**: the last (truncated) call
  is dropped and never executed (`metadata.truncatedToolCall` names it).
- **Tool loop replay**: an assistant tool turn is replayed from its raw blocks
  (`AIResponse.providerBlocks`), so thinking blocks survive between rounds.
  History is sent back unchanged on every round, including the closing round
  where the router withholds tools (verified live: the API accepts that).
- **Streams**: `stop_reason` and final usage are read from `message_delta`. An
  `error` event fails the turn (the chain moves on) instead of returning partial
  text as a finished answer.

The broker forwards one page-supplied header for Anthropic, `anthropic-beta`,
and only when its value is a comma-separated list of beta names. It aborts the
upstream request when the client disconnects, so an abandoned stream stops
billing.

The origin check stops other websites from driving the broker through a
visitor's browser. It cannot stop a non-browser client on the network, which
can forge `Origin`. The rate limit caps what such a client can spend. Real
protection for a server exposed beyond localhost means putting authentication
in front of `/api/model/*`. That is not implemented here.

---

## Model credentials are server-owned

Remote AI provider credentials are read by the SERVER ONLY. The browser never
holds one, never sends one, and no longer decides whether a provider is
configured.

```
Browser/UI → AIService → cognition/router → ProviderResolver
          → AIProviderRegistry → provider → BrokerTransport
          → /api/model/<provider>/<path> → server broker → provider API
```

### Where the server reads them

One contract decides this for every consumer — the server broker
(`plugins/modelApi.ts`), the key ring, the providers, voice transcription,
`Environment.ts`, `ConfigStatus.ts` and `/api/env-check`:
`src/core/model/ProviderCredentials.ts`. First usable match wins; numbered
slots and lists add further keys for rotation.

| Provider | Canonical (set this) | Also accepted, in order | Never adopted |
| --- | --- | --- | --- |
| `groq` | `GROQ_API_KEY` | `VITE_GROQ_API_KEY` (legacy, first), `GROQ_API_KEY_1`…`_4`, lists `GROQ_API_KEYS`, `GROQ_KEYS` | — |
| `openrouter` | `OPENROUTER_API_KEY` | `VITE_OPENROUTER_API_KEY` (legacy, first), `OPEN_ROUTER_API_KEY`, `OPENROUTER_API_KEY_1`…`_4`, list `OPENROUTER_API_KEYS` | — |
| `cerebras` | `CEREBRAS_API_KEY` | `VITE_CEREBRAS_API_KEY` (legacy, first) | — |
| `fireworks` | `FIREWORKS_API_KEY` | `VITE_FIREWORKS_API_KEY` (legacy, first) | — |
| `mistral` | `MISTRAL_API_KEY` | `VITE_MISTRAL_API_KEY` (legacy, first) | — |
| `gemini` | `GEMINI_API_KEY` | `VITE_GEMINI_API_KEY` (legacy, first), `GOOGLE_GENERATIVE_AI_API_KEY`, `GOOGLE_API_KEY` (generic Google key: last) | — |
| `githubModels` | `GITHUB_MODELS_TOKEN` | `VITE_GITHUB_TOKEN` (legacy, first) | `GITHUB_TOKEN`, `GITHUB_CODESPACE_TOKEN` (ambient CI tokens) |
| `anthropic` (opt-in, `LELU_ENABLE_ANTHROPIC=true`) | `ANTHROPIC_API_KEY` | `VITE_ANTHROPIC_API_KEY`, `LELU_ANTHROPIC_API_KEY`, `CLAUDE_API_KEY` | — |

A value is **invalid** — reported as such and never sent — when it holds
whitespace, is shorter than 8 characters, is a template value
(`your-key-here`, `<key>`, `changeme`, `${...}`), or carries another
provider's key prefix (`gsk_`, `sk-or-`, `csk-`, `AIza`, `sk-ant-`).
`/api/env-check` → `providers` shows each provider's state
(`configured` / `missing` / `invalid`), the name its key came from, and why
any present value was rejected — names and counts only.

The `VITE_` names are accepted for continuity with the previous
configuration — but they are no longer injected into the bundle, so a
`VITE_`-named model key is now just a server-side variable like any other.
Setting the unprefixed name is preferable and does the same thing.

Note `ANTHROPIC_API_KEY` is reserved by some hosting runtimes (a managed
Claude Code container strips it, since it is what the session itself
authenticates with). Where that applies, use `LELU_ANTHROPIC_API_KEY`: it is
read by the same broker and, having no `VITE_` prefix, is never exposed by the
Vite dev server.

### Verifying without exposing anything

```
GET /api/model/status
→ {"ok":true,"providers":{"anthropic":false,"groq":true,"fireworks":true, ...}}
```

Booleans only. No keys, no prefixes, no lengths, no headers. This is also what
the browser uses to decide provider availability — `providerConfigured()` in
`src/core/model/BrokerTransport.ts` asks the server rather than inspecting a
key it no longer has.

### What the browser still receives

Non-secret runtime configuration only, via `plugins/runtimeKeyBridge.ts`:
model names, endpoint base URLs, and `SUPABASE_PUBLISHABLE_KEY` — which is
designed to be public, because RLS and not key secrecy protects that data. The
Supabase SERVICE ROLE key is never bridged.

Knowledge/data providers (news, YouTube, Geoapify, Guardian, NewsData, NASA)
still read their keys in the browser. They call those APIs directly from the
page and have no broker; moving them behind one is a separate change.

## 3D Forge (Meshy) — server-owned

Character and asset generation runs through `plugins/meshyForge.ts`, mounted at
`/api/forge` by both `vite.config.ts` (dev/preview) and `server.ts`. It is the
only code that holds the Meshy credential; the page talks to `/api/forge` and
never sees it. (Before this, avatar reconstruction called Meshy from the
browser with `VITE_MESHY_API_KEY`, and the runtime key bridge published
`MESHY_API_KEY` into every page. Both paths are gone.)

| Variable | Purpose | Without it |
|---|---|---|
| `MESHY_API_KEY` (or `MESHY_API`) | Meshy API key (paid plan). Read server-side only. | Jobs can be planned and priced; approving one fails with "MESHY_API_KEY is not set on the server". |
| `MESHY_API_URL` | API base, default `https://api.meshy.ai` | Default is used |
| `FORGE_ASSET_ROOT` | Where references, outputs and the ledger live, default `leluverse/assets` | Default is used |
| `FORGE_AUTO_APPROVE_CREDITS` | Jobs estimated at or under this many credits submit without approval. Default `0`: every spend is approved. | Every job waits for approval |

`VITE_MESHY_API_KEY` is still read as a fallback name so an existing setup
keeps working, but `/api/forge/status` reports it with a warning: Vite's dev
server exposes every `VITE_` variable to the page. Rename it and rotate it.

Deno (`main.ts`) does not mount the Forge: its ledger and asset store are
files on disk, and a Deno Deploy filesystem is read-only.

### Supabase keys: what is accepted

- `SUPABASE_PUBLISHABLE_KEY` (and its aliases) must be a **publishable** key (`sb_publishable_…`) or a legacy **anon** JWT.
- Admin credentials are refused and are never written into the page:
  - `sbp_…` personal access tokens
  - `sb_secret_…` keys
  - `service_role` JWTs
- When nothing usable is set, the project's public URL and publishable key in `src/core/config/supabasePublic.ts` apply. They are only used as a pair.
