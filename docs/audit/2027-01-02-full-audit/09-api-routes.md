# 09 API routes

- Distinct `/api/...` path literals in `server.ts`, `plugins/` and `src/`: **161** (`data/api-routes.txt`).
- Server plugins: **77** entries in `plugins/`.
- Main route files: `plugins/acquisitionApi.ts`, `aiProxyApi.ts`, `asreApi.ts`, `browseApi.ts`, `accessGate.ts`, `productPipelineApi.ts` and others.

## Call sheet (2027-01-02, server on port 3000, no session)
- Method: `GET` on every path literal with `:param` / `${...}` / `*` replaced by `test`; no cookie, no owner session (sign-in is removed on purpose, no test may need one). Script: `scripts/proof/api-routes-sheet.mjs`. Raw rows: `data/api-routes-sheet.json`.
- **161 called, 161 answered**:
  - **40 × 2xx** (status pages, `/api/health`, `/api/self/*`, `/api/lab/*`, `/api/ai/status`-style status routes, `/api/for…` world reads, `/api/voice/resources`, `/api/env-check`, `/api/ui-log`, etc.).
  - **95 × 4xx** — 67 `404 No API route answers GET <path>` (literal exists for another method or is a prefix, not a GET route), 5 `404 unknown /api/self route`, 4 `404 There is nothing by that name.`, 3 `404 foundry/chat/compare not a route`, 2 `404 build output missing`, 7 other `404` (asset/job/name), 1 `405 POST only.`, rest path-shape 404s.
  - **26 × 5xx** — 19 `503 This runtime cannot verify who is asking: neither a LÉLU owner session …` (`/api/ai`, `/api/ai/providers`, `/api/ai/relay-raw`, `/api/browse`, `/api/browser/capture`, `/api/knowledge/relay`, `/api/integration/*` × 12) — **expected without a session; not tested with one**. 2 `503 disabled` (`/api/engineer/status`, `/api/self/engineering/status`) — off in this runtime. 2 `503 not configured` (`/api/instagram/media` token missing, `/api/model/groq/audio/transcriptions` no groq credential) — server keys absent. 1 `502 /api/neko/inspect` Neko DevTools not reachable. 1 **real inconsistency**: `GET /api/products/jobs` without `?name=` answers `500` with body `{"ok":true,"jobs":[]}`; with `?name=test` it answers `200` and lists jobs. The route needs `name` on GET and should say 400, not 500, when it is missing.

## Verdict
- **Called one by one and recorded:** all 161 literals; raw status + body in `data/api-routes-sheet.json`.
- **Expected without session:** 19 owner-session 503 refusals; not called with a session by rule.
- **Needs config, not code:** Instagram token, Groq key, Neko DevTools (`502`), engineering routes disabled.
- **Minor fault, next step:** `GET /api/products/jobs` with no `name` returns HTTP 500 + ok body; return `400` naming the missing `name` query (or default to listing when absent).
