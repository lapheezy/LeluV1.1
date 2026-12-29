# H1.4 WP03 — Reasoning integration report

**Module:** `src/core/engineering/InternalEngineeringReasoner.ts`
**Connected runtime:** `vite-dev` (demonstrated) and `node-server` (same plugin)
**Provider:** Groq, free tier, `openai/gpt-oss-120b`
**Constraints honoured:** no Anthropic, no LangChain, no LangGraph, no paid API, no new
dependency.

---

## 1. What LÉLU can do with it

A single objective in, structured work out — all from inside her own process:

1. receive an engineering objective (≤ 2,000 characters, same-origin, identity-gated);
2. reason about which real files matter (she is given a bounded shortlist of real
   paths, and may only choose from it);
3. inspect those files' actual content from the isolated copy;
4. explain the issue in her own words;
5. state an implementation plan;
6. produce a structured edit set (search/replace on existing files, `create` for new
   `src/`/`tests/` files);
7. read real check output and revise once when a check fails.

Two calls per run in the normal case (selection/analysis, implementation), a third
only when a revision is needed.

---

## 2. What it is connected to

| Concern | Source of truth | Why it is hers |
| --- | --- | --- |
| Credentials | `resolveProviderCredentials("groq")` → `src/core/model/ProviderCredentials.ts` | The same `GROQ_API_KEY` / `VITE_GROQ_API_KEY` / `GROQ_API_KEYS` / `GROQ_API_KEY_1..n` slots the browser provider uses |
| Endpoint | `endpointUrl("groq", "chat/completions")` → `src/core/Endpoints.ts` | An operator who redirects Groq through the endpoint registry moves this path too |
| Model | `resolveModel("groq")` → `src/core/ProviderModels.ts` | The project's single model choice, including any operator override |

The status route reports `provider: "groq"`, `configured`, the number of credentials
(**never a value or a length**), the resolved model, and `paidProvidersUsed: []`.

Measured in this environment before the wiring was written:

- Groq reachable: `GET https://api.groq.com/openai/v1/models` → `401` (network fine,
  no anonymous access);
- a direct chat with `GROQ_API_KEY_1` and `openai/gpt-oss-120b` → `HTTP 200` in
  **466 ms**;
- `AIService.reason()` in Node → answered via OpenRouter (`nvidia/nemotron-3-ultra…`)
  in **1,733 ms** — it works, but it routes through the general chain. The mission
  names the free Groq provider and one named provider makes attribution honest, so
  this path pins Groq.

---

## 3. Why the provider *class* is not imported — and what was measured

`vite.config.ts` and `server.ts` are compiled by `tsconfig.node.json`
(`module: nodenext`, `erasableSyntaxOnly`), and **plugin code runs as plain Node**. A
module imported from a plugin is bundled statically by Vite's config loader; a runtime
`import()` is not.

Two attempts were made and both failed at runtime, not in theory:

1. a relative dynamic specifier was resolved by Vite's SSR runner against its own
   optimized-deps directory (`…/node_modules/.vite/…`), reaching the wrong path;
2. an absolute filesystem specifier loaded the file, and Node then refused the
   provider's own extensionless imports (`Cannot find module '…/src/providers/AIProvider'`).

Making the static import work would have required either rewriting the provider graph
(extensionless imports **and** parameter properties — `BrokerTransport` fails
`erasableSyntaxOnly`, `tsc_exit=2`) or weakening `tsconfig.node.json`. Neither is
acceptable for a security mission, so the boundary is: **configuration and request
shape are shared; the ~40 lines of HTTP plumbing are local.**

What is *not* duplicated: credential selection order, endpoint, model, request
semantics (OpenAI-compatible `messages` + `max_tokens`), key rotation rules.

---

## 4. Key rotation and failure semantics

Keys are tried in the order her credential chain returns them. Only a refusal that is
specific to **one key** moves to the next: `401`, `403`, `413` (per-key TPM),
`429` (rate limit). Any other status is reported immediately — a 5xx or a malformed
request must not be retried into a longer outage.

Errors never include a key. A provider failure becomes:

- `blocked` when the reason matches missing / not configured / 401 / 403 / 429 / 413 /
  TPM / rate-limit (i.e. the provider could not be used);
- `failed` otherwise (the provider answered, but not usefully).

Both are recorded in the attribution trail with the provider, and neither produces an
approval request.

---

## 5. Bounds (why this fits a free tier)

| Bound | Value | Where |
| --- | --- | --- |
| Files per run | 3 (max 5) | `DEFAULT_MAX_FILES`, `maxFiles` |
| Characters of one file sent to the model | 4,600 | `MAX_FILE_CHARS` (prompt only — the full file is kept for edits) |
| Candidate path listing | 40 | `MAX_CANDIDATE_LISTING` |
| Selection output | 1,200 tokens | selection call |
| Implementation output | 2,200 tokens | implementation call |
| Revision output | 2,600 tokens | revision call |
| Revisions | 1 (max 3) | `DEFAULT_MAX_REVISIONS` |
| Request timeout | 60 s | `REQUEST_TIMEOUT_MS` |
| Runs in flight | 1 per process | serialized queue in the API |

The largest prompt is the implementation call: three 4,600-character files plus
instructions, which is why the file cap exists. A file larger than the window is
shown truncated *for the prompt* with an explicit marker; the edit is applied to the
whole file (see the regression test named in the mission report).

---

## 6. Evidence

- Live status from the demonstrated runtime:
  `{"provider":"groq","configured":true,"credentials":3,"model":"openai/gpt-oss-120b","paidProvidersUsed":[]}`
- Live run: `provider: "Groq"`, `model: "openai/gpt-oss-120b"`, two reasoning
  attributions (`objective.analysed`, `change.proposed`).
- `docs/missions/h1-4/evidence/demo-live.json` — the full response, scanned for
  key-shaped strings (none).
