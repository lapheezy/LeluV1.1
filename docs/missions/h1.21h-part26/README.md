# Part 26 — live approval and auto-start run (real app)

Clock: started 2026-12-19T00:05:36Z, hard stop 2026-12-19T00:30:36Z.
Branch `h1-21g-lelu-c2`, starting head `8be893a5`, final app head `a4a42f4e`.

## Live probes (one call each, start of window)

- OpenRouter `https://openrouter.ai/api/v1/chat/completions`, model `nvidia/nemotron-3-ultra-550b-a55b:free`, `max_tokens: 3000`, `reasoning_effort: low`: **HTTP 200**, 1133 ms, `finish_reason: "stop"`, content `"Hello!"`, reasoning 21 tokens (daily limit had reset).
- Groq `https://api.groq.com/openai/v1/chat/completions`, model `qwen/qwen3.8-27b`, `max_tokens: 3000`: **HTTP 200**, 101 ms, `finish_reason: "stop"`, content `"Hello!"`.
- Raw bodies and summary: `part26-logs/part26-probe-openrouter-raw.txt`, `part26-logs/part26-probe-groq-raw.txt`, `part26-logs/part26-probe-summary.txt`.

## Real-app flow (no page reload after the run started)

Vite rebuilt from head `8be893a` (`[build] LÉLU 8be893a ... at 2026-12-19T00:06:18.971Z`), page opened at
`/self-engineering` in the browser panel. Loop state showed `loop ready · identity · reasoning OpenRouter nvidia/nemotron-3-ultra-550b-a55b:free`.

1. Task field cleared, then `Hand her the goal` pressed once for cycle 1.
2. Cycle 1 (`internal-mxtnqveb-kjfcs8`) failed: picked `src/core/avatar/outfitCommand.ts` and `tests/outfit-switching.test.ts`; refused before checks for a duplicate function `realWardrobe` in the test file, and earlier check output showed a `ReferenceError: look is not defined` and typecheck `TS6133 'normalizedLook' is declared but its value is never read`. Screenshot: `part26-attempt1-failed.png`.
3. Retry 1 (`internal-mxtnu7o3-zurzzy`, started 00:09:47Z) reached **awaiting your approval** on `scripts/measure-behaviour.ts` + `tests/measure-behaviour-no-arg.test.ts`, with the task field empty. Checks: syntax ok, first test run refused `[no-test-file]`, typecheck ok in 56.075s; second round syntax ok, test passed in 1.183s, typecheck ok in 55.251s. Screenshot: `part26-before-approve.png`.
4. `Approve and apply 2 file(s)` pressed **once**, no reload. Result: `Applied 2 file(s) and committed a4a42f4e`, commit `a4a42f4eac98d2bbd065f558005e90291d7ef940`, approval `local-dev:owner (local-development, ui-press)`. No 409 was returned.
5. The app started the next run by itself. Vite log line: `[self-engineering] auto cycle triggered at 2026-12-19T00:13:08.296Z after commit a4a42f4eac98d2bbd065f558005e90291d7ef940 (run internal-mxtnu7o3-zurzzy); task field empty, no button pressed`. Page state: `next cycle started by the loop after commit a4a42f4e — she is choosing and reading`, task field empty, no start button pressed.

## Auto-started run `internal-mxtnyiy6-b6jon3`

- Trigger record: `kind: "auto-after-commit"`, `previousCommit: a4a42f4e...`, `previousRunId: internal-mxtnu7o3-zurzzy`, `taskFieldEmpty: true`, `pressed: false`.
- Started 2026-12-19T00:13:08.334Z, ended 2026-12-19T00:24:59Z (about 11m50s), provider `OpenRouter`, model `nvidia/nemotron-3-ultra-550b-a55b:free`.
- Issue it chose: "ChatExpandStore may not notify listeners when expanded state changes"; file `src/app/scene/genesis/chat/chatExpand.ts`.
- Result: **status `failed`**, `error: "checks failed: syntax, syntax, syntax, syntax, syntax"`, `revisions: 4`, summary "The change did not pass its checks after 4 revision(s): syntax, syntax, syntax, syntax, syntax."
- Exact child syntax-check errors (`npx tsx scripts/syntax-check.mjs src/app/scene/genesis/chat/chatExpand.ts`, exit 1):
  - round 1: `src/app/scene/genesis/chat/chatExpand.ts:82:1: Unexpected token. A constructor, method, accessor, or property was expected. | 1 syntax error(s) in 1 file(s)`
  - rounds 2–5: `src/app/scene/genesis/chat/chatExpand.ts:89:1: Declaration or statement expected. | 1 syntax error(s) in 1 file(s)`
- During selection, OpenRouter returned HTTP 200 with an empty choice at 6000-requested tokens (`finish_reason length`); the Part 25 retry and provider fallback ran (Groq was in TPD cooldown, HTTP 429 `openai/gpt-oss-120b` tokens per day), then the workflow retried through half-open recovery and eventually produced an edit on the third attempt.
- **The auto-started run did not reach awaiting approval.** The goal screenshot of an auto-started awaiting-approval screen could not be taken because the run failed on syntax checks. The screenshot taken shows the failed auto-run with the task field empty and "Started by the loop itself after commit a4a42f4e · 2026-12-19T00:13:08.296Z · task field empty · no button pressed": `part26-auto-run-failed.png`. In-progress screenshots: `part26-auto-running.png`, `part26-auto-in-progress-top.png`.

## Checks on final head `a4a42f4e`

- `npx tsc -b --force`: **exit 0** (`part26-logs/part26-tsc.txt`).
- `npm test`: started 00:19:45Z on head `a4a42f4e` and finished 00:33:07Z (second window). **4270 tests, 4223 pass, 14 fail, 33 skipped, exit 1** (`part26-logs/part26-full.txt`).
- The 14 failures are exactly the inherited set from `docs/missions/h1.21h-part20/README.md`; no new failure:
  1. no workflow hands a provider credential to a build
  2. the coat and catsuit handbags are their own nodes
  3. the three sources are ordered per component, not per source
  4. GenesisInterface does not render the placeholder overlay UI
  5. GenesisInterface renders interactive controls for the living scene
  6. the Universe composer passes documents to GenesisChat's real send path
  7. each chat window owns one expandable control tab
  8. V2's committed evidence matches the source as it is now
  9. journal entries are well-formed and name playbooks that exist
  10. every playbook step is runnable or an explicit instruction, and its script exists
  11. the deltas do land, on their own, without anyone flushing
  12. a finished turn is durable immediately, not in 250ms
  13. streaming writes are coalesced, and a finished turn is durable
  14. skipping is a remembered, first-class answer
- The test count is 4269 + 1: the new test from LÉLU's applied commit `a4a42f4e` (`tests/measure-behaviour-no-arg.test.ts`) passes. No code or test edits were made by hand; the only source commit in this window pair is `a4a42f4e`.

## Slowest step

Slowest step: the full suite, about 13m22s (00:19:45Z to 00:33:07Z, slower while the live run was active). The auto-started run `internal-mxtnyiy6-b6jon3` took about 11m50s (00:13:08Z to 00:24:59Z), including OpenRouter empty-answer retries/cooldown and 4 syntax-failing revision loops.

## Second window — live auto-start proof attempt

Second window clock: started 2026-12-19T00:31:05Z, hard stop 2026-12-19T00:56:05Z. Vite rebuilt on head `0a2f1b03` (`[build] LÉLU 0a2f1b0 on h1-21g-lelu-c2 (development) at 2026-12-19T00:35:00.199Z`), log `part26-logs/part26-w2-vite.log`.

### Probes (one call each)

- OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free`, `reasoning_effort: low`, `max_tokens: 3000`: HTTP 200, 1386 ms, `"Hello!"`.
- Groq `openai/gpt-oss-120b`, `max_tokens: 3000`: HTTP 200, 391 ms, `"Hello!"`.
- Raw bodies: `part26-logs/part26-w2-probe-openrouter-raw.txt`, `part26-logs/part26-w2-probe-groq-raw.txt`, summary `part26-logs/part26-w2-probe-summary.txt`.

### Runs in the page (no reload after the first start)

1. `internal-mxtorbic-1505uo`: failed with `no edits` (issue: `LOOK_ALIASES` case-sensitive matching; provider Groq `qwen/qwen3.8-27b`).
2. `internal-mxtotuwa-nmuaeg`: reached **awaiting your approval** on `plugins/integration/opencode.ts` with the task field empty, but its diff was empty (`diff: []`, `patch: ""`) and the page said `(no diff)`. `Approve and apply 1 file(s)` was pressed once; the app refused: `Run "internal-mxtotuwa-nmuaeg" has no changed files to apply.` No commit happened, and this run was the newest run (no newer active run existed). Screenshot: `part26-w2-before-approve.png`.
3. `internal-mxtoyb5f-mjq8q6`: reached awaiting approval on `src/app/scene/genesis/chat/chatExpand.ts` with a real 242-byte patch (`return this.state` → `return { ...this.state }`) from Groq `openai/gpt-oss-120b`, task field empty. Screenshot: `part26-w2-awaiting-approval-apply.png`. `Approve and apply 1 file(s)` was pressed once with no reload. Result: `Applied 1 file(s) and committed d3248d75` (`d3248d750138c31fb82ddd2522a6e86884893504`), approval `local-dev:owner (local-development, ui-press)`. No 409.
4. Auto-started run `internal-mxtp0yu8-k22jkr`: Vite log line `[self-engineering] auto cycle triggered at 2026-12-19T00:43:01.828Z after commit d3248d750138c31fb82ddd2522a6e86884893504 (run internal-mxtoyb5f-mjq8q6); task field empty, no button pressed`. The page showed `next cycle started by the loop after commit d3248d75 — she is choosing and reading`, task field empty, only the two normal buttons visible. Groq `openai/gpt-oss-120b` hit its daily token limit again at 00:43 (`Rate limit reached ... tokens per day (TPD): Limit 200000, Used 199193 ... try again in 7m17s`). The auto run edited `src/core/avatar/outfitCommand.ts` in its isolated copy at 00:43:31Z, then waited a long time on the model. Screenshot while it was still running: `part26-w2-auto-in-progress.png`.

_Second-window outcome is appended at the very end of this file just before the stop._

## Needs from Heru

- The auto-run provider behavior: OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free` still returns empty choices at 6000 tokens on real selection prompts, and Groq `openai/gpt-oss-120b` hits its daily token limit (TPD) during selection.
- A run can show `awaiting your approval` with `(no diff)` / empty `patch`, and then the apply refuses with `has no changed files to apply` (`internal-mxtotuwa-nmuaeg`); the run file still lists `filesChanged` and `status: awaiting-approval`.

### Second-window end state at the 25-minute stop

- Late probes (one call each, 00:54Z): OpenRouter HTTP 200 `"Hello!"` in 1222 ms; Groq `openai/gpt-oss-120b` HTTP 200 `"Hello!"` in 324 ms. Raw bodies: `part26-logs/part26-w2-late-probe-openrouter-raw.txt`, `part26-logs/part26-w2-late-probe-groq-raw.txt`, summary `part26-logs/part26-w2-late-probe-summary.txt`.
- Auto-started run `internal-mxtp0yu8-k22jkr` was **still running** at 00:54:38Z, so it had not reached awaiting approval by the stop. During it, OpenRouter returned HTTP 200 with empty choices after one retry (twice: normal and half-open recovery), and Groq `openai/gpt-oss-120b` was in daily token-limit cooldown (HTTP 429 TPD, used 199193 of 200000, retry in 7m17s at 00:43). The live auto-started awaiting-approval proof is **blocked on the providers**: OpenRouter gives empty choices on the real prompts while Groq has no daily tokens left. No screenshot of an auto-started awaiting-approval screen exists yet.
- What is proven: approval applied once without reload (`d3248d75`), and the loop auto-started the next run by itself with the task field empty and no button pressed (`trigger.kind: "auto-after-commit"`, `taskFieldEmpty: true`, `pressed: false`).
- Commits in this window: `a4a42f4e` (previous applied), `0a2f1b03` (full suite log and totals), `d3248d75` (LÉLU applied `chatExpand.ts`), `b6eea8f7` (second-window evidence).
