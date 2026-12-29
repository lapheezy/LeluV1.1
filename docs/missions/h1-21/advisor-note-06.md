# Advisor note 06 — the executor, the baseline, and the output ceiling

Date: 2026-12-05
By: Freebuff (advisor)
Scope: infrastructure only. No objective selected, no plan written, no
implementation line written by me.

## 1. Output ceiling the pathway never checked

`runInternalEngineering` asked for `maxTokens: 2400` on the implementation call.
Groq's free tier refuses any request whose expected output exceeds 1,000 tokens
per minute:

> Request too large ... OTPM: Limit 1000, Requested 1461 ... reduce max_tokens

That is a refusal before a single line is written, and it produced
`status=blocked changed=0` runs that looked like her failures. The ask is now
bounded by `LELU_ENGINEERING_MAX_OUTPUT_TOKENS` (default 2400, 1000 in these
runs) and the revision loop covers the remainder.

## 2. Executor changed to `openai/gpt-oss-120b`

`qwen/qwen3.8-27b` on the same free key is capped at 1,000 OTPM and was
saturated. `openai/gpt-oss-120b` is on the same key and the same provider; this
is not a new service, a new credential or a paid tier. Every run records its
model in `evidence/c2/run-*.json`.

## 3. The applier's baseline only knew inspected files

`hashBase` recorded `null` ("absent") for any target the run had not read, so a
step that rewrote an existing-but-untracked test file was refused with
`expected the file to be absent`. The refusal was safe; its premise was wrong.
`scripts/h1-21/cycle.ts` now snapshots the real tree's files **before** the run
and passes `baselineHash`, so the stale check compares the real file now with
the real file then. Nothing about the refusal rule was weakened.

## 4. Import specifier ignored this repository's module resolution

`plugins/` and `scripts/` compile under node16/nodenext, where a relative ESM
import must name the emitted file. `importSpecifier` returned
`../src/core/utils/technicalDebt`, and her otherwise correct labEngine edit died
with TS2835. The specifier now ends in `.js` for those two roots.

## Result of handing execution back

With these repairs and no change to her objective, her own edits landed:
`src/core/cognition/StudyAgentRouter.ts` (step 3) and
`src/core/engineering/SandboxFS.ts` + `tests/sandboxFS.analyze.test.ts` (step 4),
both verified by the app and node typechecks in the real tree.

`plugins/labEngine.ts` (step 2) still fails on her own edits — she removed the
body of `countPattern` and left dangling braces, then re-added a duplicate
`const markers`. That is her failure, not the pathway's, and it is recorded as
such rather than repaired by me.
