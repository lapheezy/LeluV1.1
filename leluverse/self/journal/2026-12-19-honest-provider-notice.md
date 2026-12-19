---
date: 2026-12-19
title: Honest notice when model providers fail
by: Buffy (Freebuff)
commits: []
playbooks: []
---

Heru saw LÉLU say "I'm in offline mode right now — all AI providers are unreachable or unconfigured" while he was using her in the live app. That was false: the app was online, and her memory, tools and history still worked. Only the model call had failed, often from a free-provider quota or a rate limit.

What changed:

- Only the explicit Local / offline mode toggle may say "offline mode". When providers fail, the notice now says no model provider answered, names the providers and their error codes (for example `Groq (429)`), says the app is still online, and says memory, tools and history still work. It never claims the network is down unless the errors really were network errors.
- `ProviderResolver` now waits a short time (700 ms, then 1800 ms) and retries the same chain inside the turn budget when every provider was only rate limited or cooling down. A refused key, a spent daily quota or a declared reset time is not retried.
- Response metadata gets `providerDiagnostics` (provider, code, kind) and the logs get a `Provider diagnostics: Groq=429` line. The Execution logs panel shows it under the matching log entry. Raw error text is redacted for key-shaped tokens before it goes into metadata, logs or the notice.
- `ResponseBuilder.offline` uses the same honest wording.

Why: a model failure is not the same as an offline app. Telling the person the network is down when it is not destroys trust in what she says about herself.

What went wrong: the first live failure prompt ("are you there?") was answered by the Executive runtime's connection verdict, not the model chain, so the mock 429 never reached `ProviderResolver`. A neutral prompt ("Write a two sentence poem about the morning sea.") reached the chain, made 4 calls (initial + retries) and produced the honest notice. A small existing test that matched the old wording was updated to match the new honest text.

How she can redo it: run `npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs --test tests/provider-honest-notice.test.ts` and `npx tsc -b --force`. To see it live, open the app, mock `/api/model/<provider>/*` to 429 in the test browser, send a neutral chat message, and check the notice and the Logs panel.
