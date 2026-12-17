---
date: 2026-12-17
title: "H1.21H Part 18 — every rung clamped to its own tokens, empty choices refused, and the suite failure fixed"
by: Buffy
commits:
  - 123a58f6
  - c4ef9250
  - 2001246c
playbooks:
---

Part 17's automatic runs died on the provider: Groq qwen spent the whole 6000-token ask on hidden reasoning and returned an empty choice with `finish_reason "length"`, then the OpenRouter fallback was asked for 6000 tokens when it could afford 397. Part 18 fixes both and the suite failure Part 17 added.

- `123a58f6`: `LaneLedger` records `emptyChoices` and `emptyChoiceTokens`; an empty choice with `finish_reason length` is a lane refusal, `laneBudget` halves the next ask (6000 → 3000, floor 400) and disables whole-file asks. `ReasoningRouter` applies each rung's own model and `min(request.maxTokens, rung cap)`; `InternalEngineeringWorkflow` builds per-rung allowances from the ledger, including the OpenRouter account-wide affordable cap (397). `InternalEngineeringReasoner` reports usage, completion tokens, finish reason and actual model on failure. `tests/h1-21h-part18-rungs.test.ts` proves the fallback answers with its own model and `max_tokens` 397, never 6000.
- `c4ef9250`: routed attempt records carry `provider` mapped from `provider`/`label`/`backend`; `noteLane` records every attempt, so refusals are no longer filed under `unknown:` and the legacy 397 cap still applies.
- `2001246c`: `chooseLane` keeps the proven lane with answers today and relies on the halved ask; a dead fallback with no answers does not outrank it.
- Part 17 suite failure fixed: both pre-read loops require the path to be in `copy.list("tests")`, so the recovery fixture's unlisted stub file is treated as new. Full suite: 4263 tests, 4216 pass, 14 fail, exit 1 against the 4244/4197/14 baseline; the 14 inherited failures remain and no new failure was added.

Real app attempts with the clean build stamp `2001246`: qwen answered at 3000 but produced no-edit or refused runs, while gpt-oss and OpenRouter free models were rate-limited. No Part 18 behavior run reached awaiting-approval, so no commit landed and the zero-press auto-started cycle was not proven in this part. Evidence in `docs/missions/h1-21h/README.md` Part 18 and `part18-logs/`.
