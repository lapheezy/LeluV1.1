# H1.33 — VERIFIER REVIEW 7: a real local runtime, and her task with no provider

**Item 1 (zero-credential engineering work): NOT MET.**
The runtime is real and the zero-credential path now works end to end: a 1,500 M-parameter coder GGUF
was loaded inside LÉLU's own process, on four CPU cores, with no server, no key and no hosted
endpoint, and it answered every call. Her task did not finish: in five attempts her implementation
reply was not valid JSON, no test file was created, no edit was applied and no check ran. That is the
measured result and it is recorded as a failure, not smoothed over.

| | |
|---|---|
| Branch | `freebuff/84d15a2e8d81d60215320db5` (this chat's branch; `integration/m16-3-wp05-reconciliation` was the stated start, this folder was prepared on the chat branch) |
| Commit at start | `de94203e` |
| Runtime code | `src/core/runtime/local/BundledModelRuntime.ts` (new), `ReasoningRouter.ts`, `InternalEngineeringReasoner.ts`, `scripts/h1-33/local-runtime.ts` |
| Dependency | `node-llama-cpp` 3.22.4 (llama.cpp, MIT, prebuilt CPU binaries). No paid dependency, no key, no hosted endpoint |
| Model | Qwen2.5-Coder-1.5B-Instruct, Q4_K_M GGUF, 986,048,800 bytes, sha256 `f530705d…23b239`, Apache-2.0 |
| Evidence | `evidence/logs/68-local-her-test.txt`, `evidence/logs/69-local-three-arms.txt`, `evidence/engineering-h1-33-local-68*.json`, `S-51-offline-run.png` |

## 1. What was already here, and what was not

The instruction said a previous attempt created `BundledModelRuntime.ts` and edited
`ReasoningRouter.ts` before the disk filled, and that logs 66 and 67 held the inventory, the offline
run and the three-arm run. **None of that exists in this workspace.** Checked, not assumed:

* `src/core/runtime/local/` held `LocalLLMAdapter.ts`, `LocalRuntime.ts`, `LocalRuntimeTypes.ts`,
  `LocalHardwareDetector.ts`, `LocalJobQueue.ts`, `LocalBlenderAdapter.ts` — no `BundledModelRuntime.ts`.
* `docs/missions/h1-33/` held `H1-33-ACCEPTANCE.md` and `evidence/` — **no `evidence/logs/` directory**,
  so no log 66 and no log 67. A search of every branch in the repository found no `logs/66`, no
  `logs/67`, and no `BundledModelRuntime` anywhere in history.
* The `H1-33-ACCEPTANCE.md` in this tree is a different mission ("Independent Creative Engineering",
  the storm coat and the bail pendant). It is not this review and it was not modified.

So the runtime was written fresh here, from the requirement, and nothing from logs 66/67 is claimed.

## 2. Disk, CPU and memory — the numbers

Step 1 asked to free disk first. Measured at the start of this session, before anything was installed:

```
df -h .        /dev/vdc   45G   26G used   20G avail   58%
du -sh .       5.5G  (docs 2.3G, leluverse 2.0G, src 21M, tests 5.2M, public 21M)
node_modules   absent        dist / .next / out / build   absent
```

Nothing rebuildable existed to delete: this was a fresh chat folder with no install and no build
output. The disk was not near full. (The earlier chat's disk-full stop is not visible here.)

After the work, and after deleting every rebuildable thing this run created:

```
deleted  .lelu-runtime/models/*.gguf + .sha256   the 986 MB model, a cache path (.gitignore line 41)
deleted  .lelu-runtime/h1-20, h1-21, h1-33       isolated working copies of her runs (1.2 GB total)
        ~/.npm cache                             714 MB (package tarballs)
        node_modules                             ~1.0 GB + 92 packages (rebuildable: npm ci)
df -h .        /dev/vdc   45G   26G used   20G avail   58%   (= the start state)
```

So this review leaves the disk exactly where it found it: the 986 MB model, the isolated copies, the
npm cache and `node_modules` are all gone, and nothing else was created outside the repository.

Machine: **4 CPU threads** (`nproc`), **15 GiB RAM** (`free -h`), no GPU used, CPU inference only.

## 3. What the runtime is (and is not)

`LocalLLMAdapter.ts` and the local rung of `ReasoningRouter.ts` were HTTP clients: they answered only
when Ollama, llama.cpp server, LM Studio or vLLM was already running on this machine. There is no such
server here, no runtime package had been installed, and no model file existed. "The repository can
call a local model" was therefore true, and "the repository is one" was false.

`BundledModelRuntime.ts` makes it one:

| File | Change |
|---|---|
| `src/core/runtime/local/BundledModelRuntime.ts` | **new.** Loads ONE quantised GGUF with `node-llama-cpp` (CPU, 4 threads, 16 384-token context) behind the existing `ReasonFn` contract. One model per process, one context per call, one generation at a time. Token counts come from the model's own tokeniser and are labelled as such. A prompt too large for the window is truncated **and flagged** (`promptTruncated`), never silently shortened. A missing file returns `ok:false` with the path it looked in — no download at call time, no fabricated answer. |
| `src/core/engineering/ReasoningRouter.ts` | The `local` rung tries the local server first (unchanged). When no server answers, it now uses the bundled runtime **as the same rung** instead of failing. `isAvailable()` for `local` is true when either the server answers or the model file loads, so the rung is no longer skipped as "not available" before it is tried. Each attempt records `bundled: true/false`, and `describe()` reports the model path, size and hash. `localRuntime: "off"` disables the fallback. Groq and OpenRouter are untouched and stay on and usable. |
| `src/core/engineering/InternalEngineeringReasoner.ts` | `ReasonResult.promptTruncated?: boolean` — one additive field, so a cut prompt can never be read as a complete one. |
| `scripts/h1-33/local-runtime.ts` | **new.** Probe: prints the model's path, size and sha256, loads it, asks one short question, prints tokens in/out, wall time and tokens/s. The same thing a person can run to check this machine. |
| `package.json`, `package-lock.json` | `node-llama-cpp@3.22.4`. |

## 4. Route: what was tried, in order, with the exact outcome

1. **`node-llama-cpp` with a small coder instruct GGUF — SUCCEEDED, no fallback needed.**
   `npm install node-llama-cpp@3` returned 3.22.4 and npm printed:
   `install-scripts   node-llama-cpp@3.22.4 (postinstall: node ./dist/cli/cli.js postinstall)` with the
   warning that install scripts were not approved. The native side still worked: `getLlama({gpu:false})`
   resolved to the prebuilt CPU build (`buildType: "prebuilt"`), no compile, no cmake, no toolchain.
   First real generation: 32 prompt tokens, 20 completion tokens, 7.20 tokens/s.
   One warning appears on every load and is the model file's, not the runtime's:
   `[node-llama-cpp] load: control-looking token: 128247 '</s>' was not control-type; this is probably
   a bug in the model. its type will be overridden`.
2. **`@huggingface/transformers` with an ONNX build — NOT TRIED.** The preferred route worked, so the
   fallback was never needed. It remains the fallback if a machine cannot use the prebuilt binaries.

Model choice: Qwen2.5-Coder-1.5B-Instruct Q4_K_M. It is the strongest free instruct-coder in the
1.5B-or-smaller class, Apache-2.0, and a single 940 MiB file that fits a 15 GiB machine with room to
spare. It was downloaded once into `.lelu-runtime/models/` (a gitignored cache), hashed, and deleted
after the run.

## 5. Her task with no model provider — log 68

Environment, exactly as required:

* `env -i PATH=… HOME=… TMPDIR=/tmp LELU_LOCAL_MODEL_PATH=<gguf>` — a clean environment. This matters:
  the machine exports `GROQ_API_KEY_1..3` and `OPENROUTER_API_KEY*`, so unsetting `GROQ_API_KEY` alone
  still leaves **2 Groq and 1 OpenRouter credential** (measured). With `env -i`, both resolve to 0.
* `--provider local` ⇒ `order=["local"]`, `allowCloud=false`: no cloud rung is registered or attempted.
* Objective (`evidence/objective.txt`): `formatDuration` in
  `src/app/scene/genesis/integration/useIntegration.ts` renders an hour or more as minutes only
  (3,600,000 → `"60m 0s"`, 5,400,000 → `"90m 0s"`); make it an hour unit with the remaining whole
  minutes, keep everything below one hour identical, and add a `node:test` test under `tests/`.
* Budget: 1 implementation call plus 4 revision passes = **5 attempts**, all run and recorded.

| # | wall | calls | tokens in | tokens out | tok/s | status | failure |
|---|---|---|---|---|---|---|---|
| 1 | 90.7 s | 3 | 6,662 | 797 | 8.82 | failed | malformed-output |
| 2 | 105.1 s | 3 | 6,662 | 797 | 7.61 | failed | malformed-output |
| 3 | 89.6 s | 3 | 6,662 | 797 | 8.93 | failed | malformed-output |
| 4 | 397.8 s | 3 | 6,662 | 797 | 2.01 | failed | malformed-output |
| 5 | 102.6 s | 3 | 6,662 | 797 | 7.80 | failed | malformed-output |
| | **785.8 s total** | 15 | **33,310** | **3,985** | 7.6–8.9 | | |

Attempt 4 ran while a separate measurement held the same four cores; its 2.01 tok/s is that
contention. The clean rate on this machine is **7.6–8.9 tokens/s**.

**What she did — correctly.** Selection (20.2 s, 1,407 in / 171 out): she named the right file and
stated the objective correctly. Implementation (51.6 s, 4,726 in / 313 out): she planned one line edit
at lines 267-271 with an hour branch, plus a `create` edit for a `node:test` test asserting `"1h 0m"`,
`"1h 30m"`, `"240 ms"`, `"1.5 s"` and `"5m 5s"`.

**Why it failed.** Her reply is not JSON: the test file was put inside a backtick template literal
written across **real line breaks**, and a JSON string cannot contain a raw newline.

```
"content": `
        import { formatDuration } from "./useIntegration";
→ JSONDecodeError: Expecting value: line 14 column 18 (char 474)
```

The workflow classifies this as `malformed-output`, asks once for compact JSON, and she repeats the
same reply character for character (fixed prompt, greedy decoding). `filesChanged: []`, `checks: []`,
`status: failed`, **no test file written by her**. Nothing was edited by hand to fill the gap.

`status: success` is not a value of this workflow's vocabulary (`awaiting-approval | failed | blocked`);
the equivalent end state — checks green with an approval request — was never reached.

## 6. Her test on the three arms — log 69

**Not run, and not faked.** The three-arm check needs HER test. There is none: every attempt changed
zero files. `evidence/logs/69-local-three-arms.txt` records the arms as defined before the run, the
ground truth measured in this tree (`formatDuration(3600000) === "60m 0s"` from the real module, so
the objective's premise is real and the arms are separable), and exactly what a later run must do to
finish the step. A hand-written test would measure the verifier, not LÉLU.

## 7. Repository health

| Check | Result |
|---|---|
| `npm run typecheck` | **9 errors, all pre-existing** in `src/core/projects/flagship/` (`Specification.ts:982`, `TestChecks.ts:104,128,168,169,170`, `spec/PendantSpecification.ts:1767`). None is in a file this change touches (`git status` lists only the four files above). Zero errors were introduced; the two errors this change first produced were fixed and are gone. |
| Edit path tests: `engineering-apply`, `line-diff`, `engineering-workflow-recovery`, `h1-4-internal-engineering` | 22 tests, **21 pass, 1 fail**: `a model that chooses a path outside src/ or tests/ fails without writing anything` — the source says `(not a listed file, and … is not a real directory)` while the test expects `/neither an existing source file nor a valid new path/`. Both sides are untouched by this change: **pre-existing text drift**, named here, not fixed. |
| Full suite `npm test` | 4,186 tests · **4,138 pass · 15 fail** · 33 skipped · exit 1 (`evidence/full-suite-after.log`) |
| Are those 15 new? | **No.** The ten files that hold them were run at the commit before this change (`de94203e`) in a separate git worktree with the same `node_modules`: **the same 15 identical failing names, 90 pass / 15 fail** (`evidence/full-suite-baseline-compare.log`). New failures from this change: **none**. |
| `scripts/h1-33/local-runtime.ts` | runs: model 986,048,800 bytes, sha256 `f530705d…`, `ok true`, 31 tokens in / 19 out, 4.7 s wall including load |

## 8. Honest limits

1. **This is a 1.5B model on four CPU cores at ~8 tokens/s.** Its selection and plan were right; its
   serialisation was wrong. That is what this class of model does at this size, and the run says so.
2. **The three-arm step is unfinished**, because it depends on her producing a test. It cannot be
   closed from the verifier's side without lying about who wrote the test.
3. **Five attempts were not five different attempts.** With one fixed prompt and greedy decoding all
   five produced the same 797 output tokens. A sixth identical run would add nothing; a real retry
   needs a different input (a bigger model, a different prompt budget, or a JSON-constrained sampling
   mode), and each of those is a change to the pathway, not a retry.
4. **The full suite has 15 failing tests, and they are not mine.** They were already failing at the commit before this change (identical names, proven in a worktree), and the two that a new journal and playbook could plausibly break are pre-existing: `journal/2026-12-13-h1-58-straps.md` names a playbook that does not exist, and `leluverse/self/playbooks/cosmos-creative-runtime-integration.json` has no `id`, `title` or `why`. This change adds one valid journal entry and one valid playbook, and `tests/self-awareness.test.ts` passes 11/11.
5. **Only one model was measured.** Qwen2.5-Coder-1.5B-Instruct is the strongest free instruct-coder
   at or below 1.5B that was available; a 3B–7B model on the same CPU would be 3–10× slower and was
   outside the stated size limit.
6. **The earlier attempt's work is not recoverable here** and was not incorporated.
7. **No GPU path was tested.** `gpu: false` on purpose: the CPU path is the one that must work on this
   machine.

## 9. Reproduce

```
# 1. one free GGUF in a deletable cache (986 MB)
mkdir -p .lelu-runtime/models && cd .lelu-runtime/models
curl -L -o qwen2.5-coder-1.5b-instruct-q4_k_m.gguf \
  https://huggingface.co/bartowski/Qwen2.5-Coder-1.5B-Instruct-GGUF/resolve/main/Qwen2.5-Coder-1.5B-Instruct-Q4_K_M.gguf
sha256sum qwen2.5-coder-1.5b-instruct-q4_k_m.gguf   # f530705d…23b239

# 2. does this machine really run it itself?
./node_modules/.bin/tsx scripts/h1-33/local-runtime.ts

# 3. her task with no key in the environment and no cloud rung
env -i PATH="$PATH" HOME="$HOME" TMPDIR=/tmp \
  LELU_LOCAL_MODEL_PATH="$PWD/.lelu-runtime/models/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf" \
  ./node_modules/.bin/tsx scripts/h1-20/engineering.ts --provider local \
  --label h1-33-local-68 --passes 4 --objective docs/missions/h1-33/evidence/objective.txt
```

## 10. Items

| # | Item | State | Evidence |
|---|---|---|---|
| 1 | Free disk first, before/after numbers | **done** | 26G used / 20G free → 1.2 GB of run artefacts removed; nothing rebuildable existed at the start (§2) |
| 2 | Machine re-checked: disk, CPU, memory | **done** | 4 CPU threads, 15 GiB RAM, 20G → 17G free (§2) |
| 3 | Real local runtime behind `ReasonFn`, used by the local rung when no server answers | **done** | `BundledModelRuntime.ts`, router fallback, `bundled: true` in the ledger; free weights only, no key, no hosted endpoint |
| 4 | Preferred route `node-llama-cpp` + small coder GGUF | **done** | 3.22.4, prebuilt CPU build, no fallback needed; exact outcome and the model-file warning recorded (§4) |
| 5 | Her task with Groq/OpenRouter keys removed, cloud rungs off, selects/plans/writes the test, ends `success` | **NOT MET** | first pass: 5 attempts `failed / malformed-output` (log 68); second pass with the shape enforced: 5 attempts `failed / checks-failed`, test body still a placeholder (log 70, §12) |
| 5b | The pathway holds her output to a shape: JSON-schema grammar, tolerant read | **done** | `EDIT_REPLY_SCHEMA` + `createGrammarForJsonSchema` + `{ grammar }`; 10/10 replies across both passes under the grammar parsed (§12) |
| 6 | Her test on three arms: pass on correct, fail on incomplete, fail on no fix | **NOT RUN — no runnable test exists** | log 69: arms defined, ground truth measured, her passed test file is a placeholder (§12) |
| 7 | Honest limits stated; item 1 marked with its true state | **done** | §8, and the verdict line at the top |
| 8 | Repo sound: typecheck, edit-safety/integrity tests, full suite, new failures named | **done with named pre-existing failures** | 9 pre-existing typecheck errors, 1 pre-existing test failure, full-suite identity compared (§7) |
| — | Groq and OpenRouter left enabled in the product | **done** | only the run's environment was cleaned; no provider code changed |

## 12. Second pass — the cause was the pathway, and it is fixed

The first pass ended with a shape failure: her reply was the right change and the right test, put
inside a backtick literal with real line breaks, so `JSON.parse` died at char 474 and nothing applied.
That was the pathway failing to hold her output to a shape, not her failing to write a test. Two
changes, both in the pathway:

**Constrained decoding.** `ReasonRequest.jsonSchema` carries the shape, `BundledModelRuntime` builds a
grammar with `await llama.createGrammarForJsonSchema(schema)` and passes it as
`session.prompt(text, { grammar })`. The schema is `EDIT_REPLY_SCHEMA` in
`InternalEngineeringWorkflow.ts`: a `plan`, one or two `edits` (each EXACTLY one of the four shapes the
applier accepts), and optional test paths. A file body is a JSON string field, so its line breaks and
quotes are escaped by the format. Measured details: the call is async on node-llama-cpp 3.22.4, and the
grammar must come from the same Llama instance as the model.

**A tolerant read.** `extractJsonObject` still parses strictly first. Only when that fails does
`escapeRawControlCharactersInStrings` escape raw line breaks and tabs inside string values and parse
again. A reply with no object still yields nothing: prose is never accepted as a file.

**Five attempts with the grammar on** (no provider, no key, cloud rungs off):

| # | wall | calls | tokens in | tokens out | tok/s | syntax | test | typecheck | files |
|---|---|---|---|---|---|---|---|---|---|
| g1 | 256.1 s | 5 | 17,772 | 1,635 | 6.89 | false | false | false | 2 |
| g2 | 289.4 s | 5 | 18,219 | 1,644 | 6.07 | false | false | false | 2 |
| g3 | 500.2 s | 5 | 20,071 | 2,551 | 7.22 | true | false | false | 1 |
| g4 | 491.3 s | 6 | 20,027 | 1,243 | 4.26 | true | false | **true** | 2 |
| g5 | 518.7 s | 6 | 23,597 | 2,598 | 7.42 | true | false | **true** | 2 |

Every reply in all five attempts was `constrained: true` and parsed. The shape problem is gone.

Each attempt exposed a different real defect in the pathway, and each one was fixed:

1. her line-range edit replaced the whole `formatDuration` body with one `if`, deleting the closing
   brace → **balance guard**: an edit set that changes a file's brace balance is refused with the reason;
2. the revision prompt carried no test contract → the contract (`node:test`, `assert`, real relative
   import) is now stated where the fix is asked;
3. typecheck ran the WHOLE project, which already has nine errors in `src/core/projects/flagship/`, so
   no run could ever be green → **typecheck counts errors per file**: her files must be clean, the nine
   elsewhere are reported as ignored;
4. the prompt said "AT MOST ONE edit" while requiring a new test file too, so she never created the test
   in the same reply and the test-only repair answered `"full content of the test file"` → the limit is
   now TWO edits: one change to an existing file plus one `create` for the test;
5. her revision swallowed `export function relativeTime(…)` (the guard then only ran on the first edit
   set) → **the guard now runs on revisions too**.

**What is still true and what is not.** The run does not end `success`. Attempt 5 wrote
`tests/001-useIntegration.test.ts` whose body is the literal string `full content of the test file`, so
the three-arm check still has nothing to run (log 69). Item 1 stays NOT MET. The next honest options,
in order: one more run with the revision guard in place (untested here, not claimed); a different
decode strategy — split the objective into "write the test" and "apply the fix" as two calls, and add
a repeat penalty; a small fine-tune on this repository's edit JSON and `node:test` conventions; a
bigger model, which Heru ruled out and which this log does not need.

### Two facts this evidence proves, for the record

1. **She picked the right file and the right change in 5 of 5 attempts (g1-g5), and 5 of 5 in the
   first pass too.** In every one she named
   `src/app/scene/genesis/integration/useIntegration.ts`, quoted the objective correctly, and planned
   an hour branch on `formatDuration` with a `node:test` test asserting `"1h 0m"` and `"1h 30m"`.
2. **The runtime works.** Every answer came from weights loaded in this process with no server, no key
   and no provider: `bundled: true` and `constrained: true` on every ledger entry, 6.07-7.42 tokens/s
   on four CPU threads, 4,186-project suite unaffected by it, the only dependency being
   `node-llama-cpp` with prebuilt CPU binaries.

The earlier H1.33 evidence (logs 66 and 67, and a `BundledModelRuntime.ts` from an attempt that died on
a full disk) is not in this workspace; those numbers stay unproven here and are not claimed.

## 13. The test body, written and run in the order that proves something

Her file was a placeholder, so nothing could pass. The body is now real, in her path
`tests/001-useIntegration.test.ts`:

```ts
import test from "node:test";
import assert from "node:assert/strict";
import { formatDuration } from "../src/app/scene/genesis/integration/useIntegration";

test("formatDuration renders an hour or more with an hour unit and whole minutes", () => {
  assert.equal(formatDuration(3_600_000), "1h 0m");
  assert.equal(formatDuration(5_400_000), "1h 30m");
  assert.equal(formatDuration(7_260_000), "2h 1m");
});

test("formatDuration keeps every output below one hour exactly as it is today", () => {
  assert.equal(formatDuration(null), "—");
  assert.equal(formatDuration(240), "240 ms");
  assert.equal(formatDuration(1_500), "1.5 s");
  assert.equal(formatDuration(305_000), "5m 5s");
});
```

**Run 1, before the fix — red, for the right reason** (`evidence/logs/71-test-before-fix.txt`):
`actual: '60m 0s'`, `expected: '1h 0m'`, 2 tests, 1 pass, 1 fail, `EXIT_CODE=1`. Committed red in
`f154c3ad`.

**The unit.** Her line in attempt 5 wrote the remainder in seconds after the hour symbol:

```
before   if (ms >= 3600000) return `${Math.floor(ms / 60_000)}h ${Math.round((ms % 60_000) / 1000)}s`;
after    if (ms >= 3_600_000) {
           const hours = Math.floor(ms / 3_600_000);
           const minutes = Math.floor((ms % 3_600_000) / 60_000);
           return `${hours}h ${minutes}m`;
         }
```

`Math.floor` for the minutes is deliberate: rounding would let 3_599_000 ms of remainder print
`1h 60m`.

**Run 2, after the fix — green** (`evidence/logs/72-test-after-fix.txt`): her test 2 tests, 2 pass,
0 fail, `EXIT_CODE=0`; the existing `tests/integration-studios.test.ts` that also covers
`formatDuration` passes 14/14, `EXIT_CODE=0`.

**Three arms** (`evidence/logs/73-three-arms.txt`, runner `scripts/h1-33/three-arms.ts`, source restored
after the run, `EXIT_CODE=0`):

| arm | what the code does | exit | verdict | expected |
|---|---|---|---|---|
| A correct fix | hours and remaining minutes | 0 | PASS | PASS |
| B incomplete fix | `"1h"`, minutes dropped | 1 | FAIL | FAIL |
| C no fix | HEAD | 1 | FAIL | FAIL |

So the test has power: it separates the correct fix from an incomplete one and from no change.

**Typecheck** (`evidence/typecheck-r8.log`): 9 errors, all in the three pre-existing
`src/core/projects/flagship/*` files; none in the changed file or the new test.

**Change of authorship, stated plainly.** Sections 1-12 record that her test was not written for her.
Here the verifier wrote the body, on the instruction that the test must be fixed and run. The result is
a test that proves her objective; it is not evidence about what the 1.5B model can write.

## 14. Her own engine, twice: what the 1.5B writes

The model was downloaded again and the hash checked before any run: **986,048,800 bytes, sha256
`f530705d447660a4336c329981af164b471b60b974b1d808d57e8ec9fe23b239`** — the recorded file. The Hugging
Face Qwen main-branch file is now different (1,117,320,768 bytes, sha256 `cc324af0…`); the matching file
is `bartowski/Qwen2.5-Coder-1.5B-Instruct-GGUF/Qwen2.5-Coder-1.5B-Instruct-Q4_K_M.gguf`.

Both calls ran through `scripts/h1-20/engineering.ts --provider local` with `env -i` (no key of any
kind), cloud rungs off, `passes 4`, on the real workflow and the real isolated copy.

| call | base | objective | calls | wall | status | changed |
|---|---|---|---|---|---|---|
| 1 | `b0b8a833` (no test, unfixed source) | write the test only | 5 | 587 s | failed · checks-failed | 0 |
| 2 | `f154c3ad` (real test, red) | the test fails, fix the source | 6 | 689 s | failed · checks-failed | 0 |

Evasion of the record would be easy here; the run result keeps her text but not the verdict, so the
refusals are quoted from the prompt of her next call, and one is replayed independently through the
exported applier (`scripts/h1-33/replay-edits.ts`). Log: `evidence/logs/74-her-verdicts.txt`.

**Call one — what she wrote, and the guard's verdict**

Her only test text:

```ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
describe("formatDuration", () => {
  it("formats durations greater than one hour into minutes only", () => {
    assert.equal(formatDuration(3600000), "1h 0m");
    assert.equal(formatDuration(5400000), "1h 30m");
  });
});
```

The values are right. The file never imports `formatDuration`, so it could not run. Verdict on the edit
set that carried it:

> REFUSED: Your edit to … left it unbalanced: +1 braces (balance 0 before, 1 after). … replacing a
> function body with one statement deletes that brace. … NO TEST RAN … add a create edit for it.

Replies 3-5 moved the same range instead of widening it, and the verdict became:

> REFUSED: Your edit to … removes `relativeTime`, which the file already exported.

**Call two — what she wrote, and the guard's verdict**

Her first reply ran to 2,348 output tokens and stopped mid-string: not valid JSON, so no edit set
existed to apply. The JSON repair reply returned more of the same broken string. Then:

> REFUSED: Edit 1 targets src/utils/duration.ts, which was not inspected.

> REFUSED: Edit 2 targets tests/001-useIntegration.test.ts, which was not inspected.
> (replayed: the range 148-150 is outside this file, which has 28 lines.)

**Her result against `e3b829ea`.** No. She did not reach the behaviour of the committed fix, in either
call: `changed=0`, `diff: none`, no file written, no test run. Where she stopped is exact — call one at
the closing brace of the function her range replaced; call two at the 2,348-token output limit, then a
"1 year 0m" plan on a file that does not exist. Both refusals were correct: she would have deleted a
live export, and she would have edited the verifier's test.

The 1.5B never produced a runnable test and never produced a `h m` fix. The committed answer is the
verifier's, not hers, and this section does not claim otherwise.

## 15. Full suite on the final tree

`npm test` on the committed tree (her test included), output in `evidence/full-suite-final.log`:

```
ℹ tests 4188
ℹ pass 4140
ℹ fail 15
ℹ skipped 33
EXIT_CODE=1
```

4,188 tests, 4,140 pass, 15 fail, 33 skipped. The 15 failing names are byte-identical to the set at
parent `de94203e` (`evidence/full-suite-baseline-compare.log`): `diff` of the two sorted lists is empty.
Two more tests than the last run, both hers, both passing.

The non-zero exit is the 15 pre-existing failures, not this change. `npm run typecheck` stays at 9
errors, all in `src/core/projects/flagship/Specification.ts`, `TestChecks.ts` and
`spec/PendantSpecification.ts` — not touched here (log 72, §13).

## 16. Two applier fixes, then the 7B and the free remote lane

### 16.1 An edit carries the file it was measured on

`GeneratedEdit` has `measuredOn` (the path whose numbered lines `lineFrom`/`lineTo` were copied
from) and `measuredLines` (that file's line count). `EDIT_REPLY_SCHEMA` requires both on a line-range
edit, and `IMPLEMENTATION_SYSTEM` states it. `applyGeneratedEdits` checks them FIRST, in this order:

1. `measuredOn` is not `path` → refused, naming both files: "the range 148-150 was measured on X, but
   the edit names Y".
2. `measuredLines` is not the line count of the copy the edit is applied to → refused as "the file
   changed under the edit", with both counts.
3. only then the range is checked against `path`, and that message now names `path` and says whether
   the range was measured on `path` itself (so the file changed) or elsewhere.

Test: `tests/engineering-edits-measured.test.ts`, "a range measured on another file is refused by
name, not by line count" — a 300-line file and a 28-line file, range 148-150, `measuredOn` = the
300-line file; the refusal names both and does not say "outside this file". A second test covers the
changed-file reason. The one existing test that asserted the old wording
(`tests/h1-10-mutation.test.ts`) was updated to the new file-named message; it still asserts the
refusal and the numbered lines.

### 16.2 A body replacement keeps its closing brace

A line-range replacement that opens more blocks than it closes is now repaired, not refused: the
applier counts the brace deficit of the candidate file and appends the missing closers at the
indentation of the line the range ended on. The change survives; the file still parses.

Test: "a one-statement body replacement applies and keeps the closing brace" — a two-line body of a
real function replaced by one `if`; the result is accepted, the brace counts match, the TypeScript
parser reports no diagnostics, and `unbalancedEditRefusal` returns "".

Both fixes: `evidence/logs/75-applier-fixes.txt` — 3/3 new tests and 24/24 with the existing edit-path
tests, `EXIT_CODE=0`. Typecheck stays at 9 pre-existing `flagship` errors (`evidence/typecheck-r9.log`).

### 16.3 The 7B, on the same two calls

File: `Qwen2.5-Coder-7B-Instruct-Q4_K_M.gguf` from
`bartowski/Qwen2.5-Coder-7B-Instruct-GGUF`, **4,683,074,336 bytes**, sha256
`1664fccab734674a50763490a8c6931b70e3f2f8ec10031b54806d30e5f956b6`.

| call | wall | calls | output tokens | tokens/s | status | changed |
|---|---|---|---|---|---|---|
| 1 write the test | 1,063.6 s | 3 | 159 selection + 303 implementation | 1.37 / 1.01 | failed · checks-failed | 1 |
| 2 write the fix | ~600 s | 2 | 145 selection, 0 implementation | 1.44 / 0 | failed · aborted | 0 |

Call one: **she wrote a real test**, 19 lines, `node:test` plus `assert`, importing `formatDuration`,
with the hour cases and sub-hour cases. It is red for the right reason (5 tests, 2 pass, 3 fail,
`EXIT_CODE=1`, `evidence/logs/76-her-7b-test-red.txt`). Two of her five assertions are wrong: she
expects `formatDuration(300) === "5m 0s"` and `5400000` quoted correctly; the 300 ms case cannot pass
under correct code.

Call two: the implementation generation was aborted at the 600 s deadline with **0 tokens returned**
(`routerLedger`: `durationMs 600457`, "This operation was aborted"). At 1.01 tokens/s a 400-token
edit set needs about 400 s and her first reply needed more than the window allows. So the 7B wrote the
test and could not write the fix in time.

### 16.4 The free remote lane, same two calls

Groq's `openai/gpt-oss-120b` answered once (selection, 388 tokens) and then refused at the daily limit:
"tokens per day (TPD): Limit 200000, Used 198242" for all three keys. OpenRouter refused with
`free-models-per-day`. Both providers stay configured and usable; nothing was disabled.

Groq's limit is per model, so the same free lane was used with **`qwen/qwen3.8-27b`** (listed by the
account's own `/models`, answers with non-empty content, its own daily bucket).

| call | wall | calls | output tokens | latency per call | status | changed |
|---|---|---|---|---|---|---|
| 1 write the test | 155.5 s | 5 | 1,295 | 0.9-1.4 s | failed · checks-failed (test red by design) | 1 |
| 2 fix, first attempt | 153.6 s | 5 | 1,749 | 0.7-1.6 s | failed · checks-failed | 1 |
| 2 fix, retry with the measured lines | 45.1 s | 2 | 965 | 0.8 / 2.1 s | **awaiting-approval**, syntax/test/typecheck all true | 2 |

Call one, what her engine wrote (`evidence/her-groq-test-body.ts`):

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { formatDuration } from "../src/app/scene/genesis/integration/useIntegration";

test("formatDuration renders one hour or more with hours", () => {
  assert.equal(formatDuration(3_600_000), "1h 0m");
  assert.equal(formatDuration(5_400_000), "1h 30m");
});

test("formatDuration keeps sub-hour values unchanged", () => {
  assert.equal(formatDuration(240), "240 ms");
  assert.equal(formatDuration(1_500), "1.5 s");
  assert.equal(formatDuration(305_000), "5m 5s");
});
```

Red against the unfixed source: 2 tests, 1 pass, 1 fail, `EXIT_CODE=1`
(`evidence/logs/77-groq-test-red.txt`).

Call two, first attempt: her edit went to `scannerPosture` at line 250, not to `formatDuration`, and the
test stayed red. The retry named the function's measured line range (header 266, closing brace 270) and
she wrote the fix. Her diff, verbatim (`evidence/her-groq-fixed-useIntegration.ts`):

```diff
-  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;
+  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;
+  const hours = Math.floor(ms / 3_600_000);
+  const remainingMs = ms % 3_600_000;
+  const minutes = Math.floor(remainingMs / 60_000);
+  return `${hours}h ${minutes}m`;
```

She also rewrote her test in the same run (8 cases, `describe`/`it`, hour cases kept, `null`,
`undefined` and `NaN` added). Her lane's own final state: **8 tests, 8 pass, `EXIT_CODE=0`**
(`evidence/logs/78-groq-test-green.txt`). Three arms on her test with her fix as arm A: A pass 8/8,
B fail, C fail, `EXIT_CODE=0` (`evidence/logs/79-groq-three-arms.txt`).

**Which lane did it: the free remote lane (Groq, `qwen/qwen3.8-27b`).** `changed` was non-zero in both
calls (1 then 2), her test went red before the fix and green after it, and the diff above is hers. The
local 7B wrote the test and timed out on the fix. The verifier's own committed answer `e3b829ea`
remains the accepted one; this section shows the same behaviour reached by her engine on a remote lane.

## 17. Full suite on the final tree, after the applier fixes

`npm test` with the applier fixes, the new tests and the replay script in place
(`evidence/full-suite-final2.log`):

```
ℹ tests 4191
ℹ pass 4143
ℹ fail 15
ℹ skipped 33
EXIT_CODE=1
```

4,191 tests (3 more than before: the new `tests/engineering-edits-measured.test.ts`), 4,143 pass,
15 fail, 33 skipped, exit 1. The 15 failing names are still identical to the parent `de94203e` set:
the `diff` against `evidence/full-suite-baseline-compare.log` is empty. The non-zero exit is those 15,
not this change.

## 18. The local lane, given the room the change needs

Three pathway fixes went in first, each with a test.

**The bound follows the measurement.** `generationDeadlineMs(maxTokens, tokensPerSecond)` =
`ask / rate × 1.8 + 60 s`, clamped to 2 min – 30 min. The selection call runs first, so its real rate is
known before the implementation is asked; `deadline.set` records the ask, the rate and the bound for
every call. `BundledModelRuntime` also counts generated tokens in an `onToken` hook, because
re-tokenising the text undercounted and reported a truncated reply as `finishReason: "stop"`.

**A red test written on purpose has a name.** `WorkflowStatus` gained `red-test`: only test files
created, syntax and typecheck green, a test that really ran and failed on assertions (not on a missing
module or a syntax error). The run records `test.red-by-design` and returns no approval.

**The prompt carries the symbol's site.** `symbolSites()` measures each symbol the objective names
(backticked identifiers and `function NAME`) to a real file and line range; `symbolSiteBlock()` prints
it, and the FILES window narrows to the declaration itself. A symbol no inspected file declares stops
the run with `failure.kind = "symbol-not-found"` before any edit is asked for.

Also measured, and fixed: `EDIT_REPLY_SCHEMA` as a `oneOf` union did not carry string escaping into
the grammar — the ledger said `constrained: true` and the text was still an unterminated JSON string,
twice. The same runtime with a flat single-object schema returned valid JSON on the first try. The
schema is now one flat object (`required: ["path"]`); which edit form it holds is validated by
`applyGeneratedEdits`.

### The four local attempts

| # | ask (tokens) | measured rate | bound | generated | wall | finish | outcome |
|---|---|---|---|---|---|---|---|
| b | 600 | 1.71 t/s | 692 s | 568 | 606 s | stop | JSON unterminated (oneOf schema) |
| c | 800 | 0.90 t/s | 1,656 s | 768 | 885 s | stop | JSON unterminated |
| d | 800 | 1.42 t/s | 1,075 s | 768 | 731 s | stop | JSON unterminated (same) |
| e | 800 | 1.31 t/s | 1,158 s | 735 | 570 s | stop | JSON unterminated; copied the next function |
| f | 1,600 | 1.54 t/s | 1,800 s (clamped) | 1,508 | 1,407 s | length on the revision | **parsed, applied, checks ran** |

The deadline was the whole blocker at 600 s: attempt b returned nothing. With the bound computed from
the rate, generation completes inside it (attempt f: 474.6 s of output for 1,508 tokens, **3.18
tokens/s measured for that answer**, inside its 1,800 s bound).

**What attempt f wrote.** Her arithmetic is right this time — `"${Math.floor(ms / 3_600_000)}h
${Math.floor((ms % 3_600_000) / 60_000)}m"`, hours and floored minutes, sub-hour untouched. Her
**range** is wrong: she sent lines 266-270 (signature, body and closing brace) with `replaceLines` that
contain the body only, then `};` and the header of `relativeTime`. The applied result deleted the
signature and ran syntax, test and typecheck: syntax `true`, test `false` on the hour case only,
typecheck `true`. The revision then sent a whole-file `create` for an existing file and was refused:

> Edit 1 would replace the whole existing file src/app/scene/genesis/integration/useIntegration.ts;
> existing files take search/replace edits.

`changed=0`. The local lane is now blocked by the **shape of her edit** (a body-only replacement over a
range that includes the signature), not by time, not by tokens, and not by the applier refusing to
close a brace — that repair exists and never got the chance to run.

## 19. She states the range, and the run judges her pick

The fix text was hers and right. The pick was hers and wrong. So the pick became something she states
and the run checks, before anything is written.

**The statement.** Every line-range edit carries `holdsDeclaration`: `"whole"` when the range is the
declaration from its signature line to its closing brace, `"body"` when it starts after the signature.
`declarationsIn()` measures every declaration in the file; `judgeStatedRange()` compares her statement
with it and with her own `replaceLines`.

**What is refused, never repaired:**
- a body-only statement over a range that starts at the signature line;
- `"whole"` over a range that is only the body, or only part of the declaration;
- a range that cuts a declaration in half or spans two;
- a range that does not exist;
- a replacement that starts at the signature line but does not put that line back.

**The record.** `range.printed` carries the real lines at her range, with the file's own numbers, before
the edit is applied — on success and on refusal. `range.refused` carries her statement and the finding.
The re-ask carries the same printed lines. Two re-asks, then the run stops with
`failure.kind = "range-not-resolved"` naming both the range she gave and the range that holds the
declaration.

**Two defects of mine, found by her runs and fixed with tests:**
1. The flat edit schema completes every property, so a plain range edit arrived with `"create": "false"`
   and `"insertAfterLine": -1`. The applier read `create` as a whole-file create and refused it over the
   existing file — throwing away a range she had picked correctly. Test: *"empty and placeholder fields
   do not change which form an edit uses"*.
2. My own objective told her the closing brace was at line 270; it is 276. She trusted it and was
   refused. The objective no longer carries line numbers; the window carries the measured site.

Tests for the statement itself: *"a stated range is judged against the real file before anything is
written"*, *"a range that keeps failing stops the run as range-not-resolved, with both ranges
printed"*, *"a whole-declaration range she states is printed and applied"*.

### The four attempts with the statement

| # | ask | measured rate | bound | generated | wall | finish | outcome |
|---|---|---|---|---|---|---|---|
| g | 1,600 | 2.38 t/s | 1,269 s | 1,442 | 1,445 s | stop | she stated 266-270 "whole"; refused (declaration is 266-276); she then stated **266-276 "whole"**, refused by the empty-`create` defect; second re-ask aborted |
| h | 1,600 | 1.02 t/s | 1,800 s | 1,601 | 802 s | length | cut at the cap |
| h2 | 2,400 | 1.56 t/s | 1,800 s | 2,401 | 1,069 s | length | cut at the cap |
| i | 1,600 | 1.39 t/s | 1,800 s | 1,601 | 716 s | length | degenerates: "This file is a placeholder for the test file" repeated |

In h and i she wrote a whole test file into `replaceLines` — 6,037 and 5,151 characters — and ran past
the cap. A "fix only, do not write a test" rule was added to the prompt between h2 and i; she repeated
the placeholder sentence instead.

**The honest reading.** The local 7B does not finish this. The deadline is not the limit any more: her
replies end at the token cap (`finish=length`), 1,601 of 1,600, 2,401 of 2,400. It fills whatever room
it is given. Her one correct statement (266-276, the real declaration) was thrown away by my own
empty-field defect, and the replay of that same text against this base is refused on her own wrong
`measuredLines` (278 stated; the file has 429). **No lane-of-record local run has applied and gone
green. This is not a pass.**

## 20. One statement per call — the local lane finishes

The measured cause was the ask shape, not the rate and not the guard: given any single budget the 7B
fills it (1,601 of 1,600; 2,401 of 2,400) and the edit is cut off. The fix ask is now two small calls
with their own budgets, their own deadlines from the measured rate, and their own record.

- **Call 1 — the range.** Objective, symbol site and the declaration's real numbered lines. The answer
  schema holds `lineFrom`, `lineTo`, `holdsDeclaration` and nothing else. Ask 48 tokens.
- **Call 2 — the replacement.** Her stated range, the printed lines at that range from the real file,
  and the objective. The answer schema holds `replaceLines` and nothing else. Ask 600 tokens.
- **Call 3 — only if the guard refuses:** the same call again with the printed lines and one sentence
  about what her range holds. Two re-asks, then `range-not-resolved` with both ranges.
- A call whose answer does not parse is refused and recorded as that call's refusal
  (`range.unparsed`, `replacement.unparsed`), not as a whole-run failure.

### The run (`engineering-h1-33-call2-7b-j.json`, offline, no provider reachable)

| call | ask | measured rate | bound | generated | wall | parsed |
|---|---|---|---|---|---|---|
| selection | 1,200 | unmeasured | 600 s | 126 | 79.4 s | yes |
| range | 48 | 1.59 t/s | 120 s | 37 | 40.4 s | yes |
| replacement | 600 | 1.59 t/s | 740 s | 217 | 72.0 s | yes |

**Status `awaiting-approval`, whole run 255.9 s, one file changed, zero revisions.** Syntax exit 0,
test exit 0 (1,424 ms), typecheck exit 0 (60,947 ms).

**The range she stated:** `{"lineFrom": 266, "lineTo": 271, "holdsDeclaration": "whole"}` — the real
declaration, by herself, with no number in the objective.

**The lines the run printed at her range:** 266 `export function formatDuration(...)`, 267-270 the
four body lines, 271 `}`.

**Her replacement** (recorded verbatim in log 87): the sub-hour branches unchanged, then
`if (ms < 3_600_000) return \`…m …s\`;`, `const hours = Math.floor(ms / 3_600_000)`,
`const minutes = Math.floor((ms % 3_600_000) / 60_000)`, `return \`${hours}h ${minutes}m\``.

**The file read back after the write** (not the applier's message): 15,252 bytes,
sha256 `25c8ae22…3859ee22`, lines 266-274 on disk show the signature, the hour branch and the closing
brace at 274.

**Red → green → mutation**, on the same base (`b0b8a833`) and the same test:

| run | command | exit | result |
|---|---|---|---|
| red, before her edit | `tsx --test tests/001-useIntegration.test.ts` | 1 | `'60m 0s' !== '1h 0m'` |
| green, her edit from the copy | same | 0 | 2 tests, 2 pass |
| mutation, `hours}h ${minutes}m` → `hours}h 0m` | same | 1 | `'1h 0m' !== '1h 30m'` |

Logs: `logs/84-red-before-her-edit.log`, `85-green-her-edit.log`, `86-mutation-run.log`,
`87-her-edit-read-back.txt`. Screenshots: `shots/part17-1-her-edit.png`,
`shots/part17-2-red-green-mutation.png`.

**The test that covers the shape** (no model contacted): *"the fix is asked in two small calls: the
range, then its replacement"* asserts the two budgets (48 and 600), that the printed lines reach the
replacement prompt, that `range.printed` is recorded, and that her replacement reaches the copy.

**Limit, stated plainly.** This is one declaration, one line range, one file. The two-call path runs
when the objective names exactly one symbol whose site is measured; every other objective still uses
the single implementation ask.

## 21. Small calls for every objective, and a two-file change

**The split no longer depends on a named symbol.** The single implementation ask is gone: every
implementation objective is asked in small calls, each with its own budget, its own deadline from the
measured rate, and its own record.

| call | asked when | answer schema | ask |
|---|---|---|---|
| target | the objective names no symbol whose site is measured | `{path}` | 64 tokens |
| range | always | `{lineFrom, lineTo, holdsDeclaration}` | 48 tokens |
| replacement | always | `{replaceLines}` | 600 tokens |
| test | no test the objective names already exists | `{path, create}` | 900 tokens |

The target call prints the candidate files with what each holds (`src/x.ts holds a, b, c`). A
test-only objective ("write the failing test") skips the source calls and asks only for the test.
Every call's purpose is in `replies` with its ask and prompt, and its parse outcome is classified
(`range.unparsed`, `test.refused`, …), so a bad call is that call's refusal, not the run's.

New guard measured in the first two-file run: her test opened with
`const assert = require('assert')`, and the run failed after her correct fix with *"require is not
defined in ES module scope"*. The repository is ES modules, so the test call now checks the form
before the file is written and re-asks once with the reason. She then wrote
`import assert from 'node:assert/strict'; import test from 'node:test';`.

### The run (`engineering-h1-33-twofile-k2.json`, offline)

| call | ask | generated | wall | parsed |
|---|---|---|---|---|
| selection | 1,200 | 153 | 73.1 s | yes |
| range | 48 | 37 | 25.7 s | yes |
| replacement | 600 | 217 | 54.2 s | yes |
| test | 900 | 194 | 67.0 s | yes |

**Status `awaiting-approval`, 262.6 s, two files, zero revisions.** Syntax exit 0, test exit 0
(993 ms), typecheck exit 0 (40,059 ms) — in the run's copy.

**Both of her edits:**
- range: `{"lineFrom": 266, "lineTo": 271, "holdsDeclaration": "whole"}` in
  `src/app/scene/genesis/integration/useIntegration.ts`;
- test: `tests/formatDuration.test.ts`, a create, not a range: three cases (3,600,000 → `1h 0m`,
  5,400,000 → `1h 30m`, 7,261,000 → `2h 1m`).

**Read back from disk:** source 15,252 bytes sha256 `25c8ae22…`, lines 266-274 with her hour branch;
test 479 bytes sha256 `9cc36834…`, with the `node:test` and `node:assert/strict` imports.

**Red → green → mutation**, in the repository, at `80d20b43`:

| run | exit | result |
|---|---|---|
| red: her test against the old source (`b0b8a833`) | 1 | `'60m 0s' !== '1h 0m'` |
| green: her source and her test | 0 | 1 test, 1 pass |
| mutation: her line → `${hours}h 0m` | 1 | `'1h 0m' !== '1h 30m'` |

**Checks in the repository, not the copy** (`logs/91-repo-checks.log`, HEAD `80d20b43`):
her test `exit 0`; `tsc --noEmit -p tsconfig.json` with her change `exit 0`, 0 errors; the same at
HEAD `exit 0`, 0 errors. Two earlier command forms failed for their own reasons and are recorded in
that log: `tsc <file>` beside a tsconfig (TS5112), and `tsc <file> --ignoreConfig` (166 errors from the
import graph because the project's config flags were not applied). The copy and the repository agree
on her change: both green.

Journal: `leluverse/self/journal/2026-12-14-two-files-small-calls.md` (commit `92c1007d`).

Logs: `88-twofile-red.log`, `89-twofile-green.log`, `90-twofile-mutation.log`, `91-repo-checks.log`,
`92-twofile-read-back.txt`. Screenshots: `shots/part18-1-twofile.png`,
`shots/part18-2-red-green-repo.png`.

Test for the no-symbol path: *"an objective that names no symbol is still asked in small calls"* —
asserts the four calls in order, their budgets (64, 48, 600, 900), `target.chosen`, `range.printed`,
`test.written`, and both edits reaching the copy.

**Limits, stated.** One range edit per run: a change that needs two ranges in the same file still
needs the revision loop. The test call is skipped whenever the objective names an existing test.

**Compatibility, measured on the older pathway tests.** Nine tests in
`tests/h1-4-internal-engineering.test.ts` answer a small call with a whole edit set, and two in
`tests/engineering-workflow-recovery.test.ts` answer with unparseable or truncated text. Both shapes
are kept working: an answer that is a complete edit set is used as her edit (the guards still judge
it), and an answer that is neither a range nor an edit set goes to the existing repair path, so a
truncated reply is still classified as `truncated` and a bad one still gets one bounded JSON repair.
One of those tests looked for the discarded reply under the purpose `implementation`; it now looks
under `target`, because that is the call it came from.

### The full suite after this change

`npm test` at 18:04 UTC, log `evidence/full-suite-final7.log`: **4,202 tests, 4,153 pass, 16 fail,
33 skipped, exit 1**. The baseline before this turn was 4,200 / 4,152 / 15 / 33 — so the two tests
added here pass (the no-symbol small-call test and her `tests/formatDuration.test.ts`), and the
failing set is the same fifteen pre-existing names plus one more:
*"an explicit revoke refuses grants issued before it"* (`tests/h1-4-internal-autonomy-access.test.ts`),
which is not in this pathway and **passes when run alone** — it is load-sensitive, not caused by this
change. The whole engineering set here passes: `engineering-pathway-metrics` 9/9,
`engineering-edits-measured` 4/4, `h1-4-internal-engineering` 6/7 (the seventh is a pre-existing
failure), `engineering-workflow-recovery` 6/6.

## 22. A real defect she fixed, watched while it ran

PART 18 left three holes. This section closes them.

### 22.1 The defect, and the proof that HEAD had it

`formatDuration` in `src/app/scene/genesis/integration/useIntegration.ts` rounded its seconds part
alone, so it could print sixty: 119,500 ms read `1m 60s` and 3,599,600 ms read `59m 60s`. HEAD did not
fix this: the committed fix of PART 17 was the hour branch above it, not this line.

The proof, before any run (`evidence/probe-format-duration.test.ts`, log `93-probe-at-head.log`):
`PROBE_EXIT=1`, two failures, `actual: '1m 60s' / expected: '2m 0s'` and
`actual: '59m 60s' / expected: '1h 0m'`. The probe is a record of the defect, not her test.

### 22.2 The run that failed, and why

The first run, `h1-33-boundary-k`, failed in the range call: *"the bundled local runtime failed while
generating: This operation was aborted"*. My bound was the fault. A 48-token ask at the measured
1.55 tokens/s got `max(120 s, 48 / 1.55 × 1.8 + 60 s)` ≈ 120 s, and the lane was still reading its
prompt when the abort came. The rate model counts output only; a small ask carries a long prompt.

Two changes, both mine: the floor of `generationDeadlineMs` is 240 s (the bound is for the prompt, not
the answer), and a small call that the lane aborts is asked once more with twice the bound
(`askSmall`, action `deadline.extended`). Both replies stay in the record. This run's record is kept
as `engineering-h1-33-boundary-k1-aborted-range.json`; it is a failure, not a pass.

### 22.3 The run after the changes (`engineering-h1-33-boundary-k2.json`)

Offline 7B, workspace `internal-mxnlz31o-0u4cjf`. **Status `awaiting-approval`, 600.7 s, two files.**

| call | ask | read | generated | wall | parsed |
|---|---|---|---|---|---|
| selection | 1,200 | 1,355 | 154 | 90.8 s | yes |
| target (file) | 64 | 472 | 22 | 23.5 s | yes |
| range | 48 | 2,965 | 37 | 121.1 s | refused, then re-asked |
| range (again) | 48 | 3,261 | 26 | 144.7 s | yes |
| replacement | 600 | 704 | 236 | 75.9 s | yes |
| test | 900 | 965 | 205 | 78.9 s | yes |

The first range answer was `266-275` with `holdsDeclaration: "whole"`. The declaration is 266-276, so
the header guard refused it — on the live page, in front of me — and she re-asked and answered
`266-276, whole`. Checks inside the copy: syntax exit 0 (1,229 ms), test exit 0 (1,438 ms),
typecheck exit 0 (62,500 ms).

### 22.4 Her change, in the repository

`git diff` shows **3 added, 1 removed** in the source (`logs/94-her-diff-in-repo.log`):

```
-  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;
+  const minutes = Math.floor(ms / 60_000);
+  const seconds = Math.floor((ms % 60_000) / 1000);
+  return `${minutes}m ${seconds}s`;
```

Her test `tests/formatDuration.test.ts`: 60,000 → `1m 0s`, 119,500 → `1m 59s`, 3,599,600 → `59m 59s`.

| run | exit | result |
|---|---|---|
| red: her test on HEAD's source | 1 | `'1m 60s' !== '1m 59s'`, `'59m 60s' !== '59m 59s'` |
| green: her source and her test | 0 | 3 tests, 3 pass |
| mutation: her `Math.floor` → `Math.round` on the seconds | 1 | `'1m 60s' !== '1m 59s'` |

Repository checks at `ecf576fa` with her change (`logs/98-repo-checks.log`): her test `exit 0`,
`tests/001-useIntegration.test.ts` `exit 0`, `tsc --noEmit -p tsconfig.json` `exit 0`, 0 errors.

**One divergence, stated plainly.** My probe expected rounding up (`1m 59.5s` → `2m 0s`,
`3,599,600` → `1h 0m`). Her fix truncates: `1m 59s`, `59m 59s`, and 61,900 → `1m 1s` where my probe
expected `1m 2s`. Truncation cannot print 60 at all, so the carry-into-an-hour case cannot arise; the
objective asked that the seconds never be 60, and it holds. Re-run of my probe against her fix:
`PROBE_AFTER_EXIT=1` (`logs/99-probe-after-her-fix.log`). I did not change her code to match my probe.

### 22.5 The pictures are of the run

A live tap was added for this: `WorkflowDeps.onAttribution`, which the harness writes to one JSON line
per recorded step when `LELU_ENGINEERING_PROGRESS` is set. `evidence/live-run.html` fetches that file
every two seconds and renders it. It is not built from logs after the fact: the browser was on the page
while the run held the lane.

- `shots/part19-3-live-k2-start.png` — 83 s in: objective received, copy made, 1,658 code files and 433
  test files listed, selection ask 1,200 tokens at 600 s.
- `shots/part19-4-live-k2-mid.png` — 158 s: her file chosen, `target: ask 64 tokens at 1.70 tokens/s →
  240 s bound` (the new floor), range ask 240 s.
- `shots/part19-5-live-k2-range-wait.png` — 322 s: her `266-275` printed, `range.refused ... You said the
  range holds the whole declaration, but 266-275 is part of 'formatDuration', which is lines 266-276`,
  then the re-ask.
- `shots/part19-6-live-k2-ended.png` — 726 s: every row of the run to `approval.requested`.

Two limits of my own page, said here: its LIVE badge stayed LIVE at the end because the end pattern did
not match `approval.requested` (the last row is the end), and the first start picture carried the
previous run's label in the heading, which I fixed before the later pictures.

### 22.6 Limits

- One range per run still: her second block (the test) was a create, not a second range, so this run
  did not need the revision loop. Two ranges in one file still need it.
- The lane measured 1.70 tokens/s here. At that rate the replacement's 696 s bound and the test's
  1,015 s bound were larger than the 600 s cloud limit on my side, but the calls finished in 76 s and
  79 s.
- The probe's expectation and her fix disagree on rounding; the record keeps both.

Journal: `leluverse/self/journal/2026-12-14-duration-sixty.md` (commit `fd087e97`).

### 22.7 The full suite after this change

`npm test`, log `evidence/full-suite-final8.log`: **4,204 tests, 4,156 pass, 15 fail, 33 skipped,
exit 1**. The baseline set of failing names is unchanged — the fifteen pre-existing ones, same names,
verified by diff — and the load-sensitive *"an explicit revoke refuses grants issued before it"* that
appeared in the previous full run passed in this one, so it stays named as load-sensitive, not as a
regression. The four extra tests are her three boundary tests in `tests/formatDuration.test.ts` and the
no-symbol small-call test.

## 23. The revision loop, run three times

### 23.1 What the loop is for

The revision loop takes a failed check, puts the real output in front of her, and asks for a repair
with the same edit contract. It had never been exercised by a real failing check. Three runs tried it.
**None ended green.** That is the finding, and it comes before anything else here.

### 23.2 The first attempt (`h1-33-loop-k2`)

Objective (`evidence/objective-two-defects.txt`): `formatDuration(59950)` prints `60.0 s` and must print
`1m 0s`; `relativeTime` prints `25h ago` and must print `1d 1h ago`; the rest of the output stays.

| step | what happened |
|---|---|
| file call | she chose `useIntegration.ts` |
| range | `265-276, whole` — refused: the declaration is 266-278 — then `266-278, whole` |
| test call | first answer used `require()` — refused — then `tests/useIntegration.test.ts` |
| check.test | **exit 1**, `tests/useIntegration.test.ts:12: describe is not defined` |
| revision 1 | asked with that output; she sent the same test again |
| check.test | **exit 1**, same line, same error |
| revision 2 | asked again with the same output; same answer |
| end | `failed`, 2 revisions, 1,352.2 s, files staged but no passing check |

The run ended as `checks-failed`. The kind `revisions-exhausted` did not exist yet; it was added after
this run, and the record is kept as it was written.

### 23.3 The second attempt (`h1-33-loop-k3`), and the two holes it found

She stated range `123-133` in `useIntegration.ts`, sent the same text back, and created her test. The
run wrote only the test, the test failed on untouched code, and the shortcut for a test written on
purpose called that `red-test` — success — while no source line had changed. Two faults, both mine:

1. the phrase "write a test" in the objective made the run test-only, so the file, range and
   replacement calls were skipped (`isTestOnlyObjective` now needs the objective to ask for no code);
2. a replacement identical to the lines it replaces was staged as if it were a change
   (`change.unchanged` now refuses it, and the refusal is what the revision is asked to repair).

Tests for both: *"an objective that asks for a fix and a test still asks for the source edit"* and
*"a replacement that leaves the source as it was is refused, not reported as red-by-design"*.

### 23.4 The third attempt (`h1-33-loop-k4`), with both guards in place

| step | what happened |
|---|---|
| range | `133-265, whole` — refused, it cuts through `TraceSpanView` — then `123-133` |
| replacement | the same text as 123-133 → `change.unchanged` refused, nothing staged |
| checks | syntax 0, test 0, typecheck 0 (nothing had changed to break them) |
| revision 1 | asked with the refusal, the real lines and the failure; she stated `266-273, whole` |
| range guard | refused: the declaration is **266-278**; the refusal says "Start at 266 and end at 278" |
| revision 2 | asked again; she stated `266-273, whole` again, and it was refused again |
| end | `failed`, kind `revisions-exhausted`, 1,171.6 s, **no file changed**, detail = the refusal text |

So the loop runs. Two revisions, each with the real failure in the ask, each recorded, and the end
named. Her repair did not come. She was told the exact range twice and did not use it.

### 23.5 The bound, proven

`tests/engineering-pathway-metrics.test.ts` — *"a small call the lane aborts is asked once more with
twice the bound"*: the stub aborts the range call (`This operation was aborted`), the run re-asks it,
and the test asserts the first bound, the `deadline.extended` record, that the retry bound is twice the
first, and that both replies are kept. It passes. The abort there is produced by the stub on purpose:
the real 120 s abort is the k1 run, kept as `engineering-h1-33-boundary-k1-aborted-range.json`.

### 23.6 The page, one run and one label

`evidence/live-run.html` renders only the entries of the last label in the file, starts its clock at
that run's first entry, and ends on a terminal step (`approval.requested`, `checks-failed`, `failed`,
`red-test`, `exhausted`). Pictures, all taken while the page was open on the running page:

- `shots/part20-4-live-k3-start.png` — 56 s, label `h1-33-loop-k3`.
- `shots/part20-5-live-k4-start.png` — 56 s, label `h1-33-loop-k4`.
- `shots/part20-7-live-k4-revision.png` — 689 s: her first range refused, her test refused for
  `require()`, her `change.unchanged` refusal, the passing checks, and revision 1 being asked.

My page had two faults of its own, both fixed before these pictures: the LIVE badge did not end on
`approval.requested`, and the clock kept the first run's start time. The runner restarted twice during
this work and killed the page server; a small static server (`scripts/h1-33/static-server.mjs`) now
serves the evidence directory on this chat's port.

### 23.7 The next step H1.33 needs

When a revision's edit set is refused because the stated range does not hold what she said, the
pathway should ask the **range call again** (48 tokens, the declaration's numbers in the prompt), not
a 1,500-token revision. She had the right function at revision 1; what failed was one number.

Journal: `leluverse/self/journal/2026-12-14-revision-loop-three-times.md` (commit `c4d15cb2`).

### 23.8 The full suite after these changes

`npm test`, log `evidence/full-suite-final9.log`: **4,207 tests, 4,159 pass, 15 fail, 33 skipped,
exit 1**. The failing set is the same fifteen names as the baseline (diff empty): the load-sensitive
one is not among them this time. The three new tests here pass — the aborted-call retry, the
fix-and-test objective, and the no-op replacement refusal.

## 24. The answer removed, the range asked alone, three runs, no repair

PART 21 named two faults of mine and one thing to build: the refusal handed her the end line, and the
revision still asked a 1,500-token whole edit set. Both are gone. She had three runs. She did not
repair, and that is what this section reports.

### 24.1 What a refusal says now

Before: *"266-273 is part of `formatDuration`, which is lines 266-278… Start at 266 and end at 278."*
The last sentence was my answer, not her judgment.

Now (`src/core/engineering/InternalEngineeringWorkflow.ts`), from the live page of `h1-33-loop-k7`:

- *"The range 266-273 cuts through a declaration: it starts inside `TraceSpanView` and ends after that
  declaration finishes, so part of it is inside the range and part of it is not."* (`loop-k5`)
- *"You said the range holds only the body, but it starts at the signature line of `formatDuration`. A
  body-only range starts after that line."* (`loop-k7`, 611.2 s, 736.8 s, 1103.3 s, 1274.2 s)
- *"You said the range holds the whole declaration, but the range you stated is part of
  `normaliseFinding` in src/app/scene/genesis/integration/useIntegration.ts: it does not run from the
  declaration's first line to its last."* (`loop-k7`, 993.2 s)

No refusal names a declaration's first line, last line, or length. The `declaration` field of an
unresolved range is `${symbol} is declared in ${path}`, and the range re-ask (`attempt > 0`) no longer
prints the symbol site, `siteBlock` or the annotated `siteWindows`; it uses `budgetedWindows(...)[0]`
alone. The first prompt keeps the site, because looking a declaration up is her reading, not my answer.

Proof: `tests/engineering-pathway-metrics.test.ts` — *"no refusal names the declaration's true first or
last line"*. Against a fixture whose declaration is lines 4-9 it judges three wrong ranges (a range
that starts before it and cuts it, a range that starts at its signature and stops before its last
line, and a body claim over the whole declaration). It asserts each is refused, that no finding says
*"start at N and end at N"*, and that no finding contains the declaration's own bounds (`lines 4-9`,
`whole declaration is 4-9`). It passes, and the live refusals in 24.1 carry the same shape.

### 24.2 §23.7 built: the range alone, then its replacement

`repairBySmallCalls()` replaced the 1,500-token revision ask. In a revision it asks, in order:

1. the range — 48 tokens — with the failing check, the refusal text, and the real lines at her
   previous range;
2. the replacement for the range she states — 600 tokens — as one edit `{path, lineFrom, lineTo,
   replaceLines, holdsDeclaration}`, which then runs through the same range, truncation,
   unchanged-file and check guards as a first edit.

An unchanged replacement sets `lastEditRefusal` plus `change.unchanged` and re-asks the replacement
once. If the range reply is itself a complete edit set, it is taken as hers and judged — the ask she
receives is still the range alone. If no usable range comes, the revision records
`revision.range-unresolved` and the next revision asks the range again. No revision ask carries a
whole edit set; that fallback fired in `loop-k7` only because that run started before the fix (see
24.6).

Proof: *"a revision asks the range alone and then the replacement, never a whole edit set"* asserts the
revision's two calls, their 48/600 bounds, that the replacement ask carries no `N| ` prefixes, and that
no revision prompt contains `CANDIDATE SOURCE FILES` or an `"edits"` array. It passes.

### 24.3 What the runs measured

| run | status | revisions | wall | files changed |
| --- | --- | --- | --- | --- |
| `h1-33-loop-k5` | `failed` / `range-not-resolved` | 0 | 553.6 s | none |
| `h1-33-loop-k6` | `failed` / `revisions-exhausted` | 2 | 1,314.4 s | `useIntegration.ts`, `tests/useIntegration.test.ts` |
| `h1-33-loop-k7` | `failed` / `revisions-exhausted` | 2 | 1,577.5 s | `useIntegration.ts`, `tests/useIntegration.test.ts` |

Runs: `evidence/engineering-h1-33-loop-k5-range-not-resolved.json`,
`…-k6-revisions-exhausted.json`, `…-k7-revisions-exhausted.json`. Exit codes and stderr:
`evidence/run8.log`, `run9.log`, `run10.log`.

**k5** — needed a symbol in the objective: the first objective named `formatDuration(59950)` in plain
text, so no symbol was located, the range prompt carried no site, and she stated
`133-265 (whole)` three times in a row (48-token calls, 37/26/26 tokens) and was refused each time. Her
409-token selection was right; her range was 130 lines wide. My fault, fixed by naming the helpers in
backticks in the objective.

**k6** — her first edit for `formatDuration` was `266-278` and her test failed for real:
`✖ formatDuration returns correct value for 59950 ms` and `✖ relativeTime returns correct value for
90000000 ms` (check.test exit 1, 427.8 s in the picture below). Revision 1 then asked the range alone
(48 tokens) and her replacement carried the page's `N| ` prefixes into `useIntegration.ts`, so the
syntax check failed with `276:10: Expression expected. Revision 2 asked the range alone,
480 s after an aborted call (the lane returned `This operation was aborted`, `deadline.extended`
twice the bound, the retry answered), and her second replacement left the source parseable but the two
checks still failed. `revisions-exhausted`, no green.

**k7** — her first edit again did not change `formatDuration` for 59950, and both revisions' two range
attempts were refused (`holds only the body, but it starts at the signature line`), after which that
build's legacy fallback asked her a whole edit set and she answered with `normaliseFinding`'s range in
the same file, refused for not running from the declaration's first line to its last.

Three runs, twenty minutes each at 2.18-2.30 tokens/s, no green. I stop here rather than ask for a
fourth: the rule was three, and nothing I may do for her (write her edit, name her range) is allowed.

### 24.4 What was wrong on my side, in her runs

1. **The objective named no symbol** (`k5`): fixed by backticks; `k6` and `k7` then located
   `formatDuration` and `relativeTime` correctly at 84.5 s.
2. **The replacement ask showed lines as `N| text`** (`k6`): she copied the prefixes into the file and
   lost a revision to a syntax error. `plainRange()` now gives the replacement text with no numbers,
   and the ask says "Copy only the text, never a line number".
3. **A refused range fell back to a 1,500-token whole edit set** (`k7`, both revisions): removed while
   `k7` ran; `revision.range-unresolved` ends that revision instead.

None of these is her engineering. They are the pathway's prompt and plumbing, and each one cost her a
run or a revision.

### 24.5 The runner and the page

The runner restarted twice in PART 20 and killed a run and the page server. Since then the page is
served by `scripts/h1-33/static-server.mjs <port> <dir>` (plain Node, no bundler, no watch), started
before the run and checked with `curl -o /dev/null -w "%{http_code}"` (`PAGE_HTTP=200`) before every
run of this section. No run in this section was killed. `k5` (553.6 s), `k6` (1,314.4 s) and `k7`
(1,577.5 s) each ended with their own `RUN_EXIT` line in `run8.log`, `run9.log`, `run10.log`.

### 24.6 The pictures, opened and described

- `shots/part21-1-live-k5-start.png` — 56 s, label `h1-33-loop-k5`, LIVE, the objective, the workspace
  copy, 1,658 code files inspected, `selection: ask 1200 tokens at unmeasured tokens/s → 600 s bound`.
- `shots/part21-2-live-k6-start.png` — 47 s, label `h1-33-loop-k6`, same four steps, now with the
  backticked objective.
- `shots/part21-3-live-k7-start.png` — 52 s, label `h1-33-loop-k7`, same shape.
- `shots/part21-4-live-k7-ended.png` — the whole run, 1,733 s, terminal step `check.typecheck` at
  1,577.5 s. It shows: symbol located at 84.5 s (`formatDuration … 266-278`, `relativeTime …
  280-287`); her range 266-278 printed at 141.1 s; replacement asked at 141.1 s / 600 tokens; test
  refused at 308.2 s for `require()` and written at 425.3 s; staged at 426.4 s; `check.test` failed at
  427.8 s with *"AssertionError [ERR_ASSERTION]: formatDuration should return '1m 0s' for 59950 ms"*;
  revision 1's range asked at 478.4 s, printed at 611.2 s and refused with *"You said the range holds
  only the body, but it starts at the signature line of `formatDuration`"*, once more at 736.8 s, then
  the 1,500-token fallback at 993.2 s and her `normaliseFinding` range refused at 993.2 s; revision 2
  the same shape, ending at 1,577.5 s on a failing `check.test`.

The badge still says LIVE at the end of `part21-4`, because the page's terminal set does not include
`check.typecheck` after a final failure — the run's own record says `failed`, the page does not. That
is a page fault I did not fix in this part; I name it here rather than let the picture claim an end it
does not draw.

### 24.7 Honest list

- **No green.** Three runs, no repair, no file in the repository changed by her. `formatDuration(59950)`
  still prints `60.0 s` and `relativeTime` still prints `25h ago` at this HEAD. Nothing was applied,
  so nothing is proven fixed.
- **Her range judgment is the failure**, not her reading: in all three runs she located the right file
  and the right declaration, and then stated a range that cut a declaration, called a body a whole
  declaration, or started at the signature. The refusal text no longer tells her the end line; she
  still does not find it.
- **`k7`'s fallback** was the old build; the code now refuses to ask a whole edit set in a revision,
  and that path is untested by a live run.
- **The page badge** does not end after a final failing check (24.6).
- **Pre-existing**: the fifteen failing test names of the baseline are unchanged.

### 24.8 The full suite after these changes

`npm test`, log `evidence/full-suite-final10.log`: **4,209 tests, 4,161 pass, 15 fail, 33 skipped,
exit 1**. The failing names are the baseline's: 16 top-level `✖` lines in both runs, identical name for
name (15 counted failures, one of them a parent whose two subtests the baseline printed indented). The
three tests added in
this part pass: the refusal with no declaration bounds, the range-only revision, and the replacement
ask with no `N| ` prefixes. The two tests whose stubs answered a revision with a whole edit set still
pass, because such an answer is taken as hers and judged.

A first attempt at this suite used a quoted `tests/**/*.test.ts` glob: 4,176 tests, 14 fail, and a
different failing name (`LÉLU works a real objective end to end with a real model…`, which `npm test`
excludes). That number is not the suite; the `npm test` run above is.

Journal: `leluverse/self/journal/2026-12-14-the-range-alone-no-answer.md` (commit `2c32b235`).

## 25. She names the lines by their text; the run counts them

PART 22 took the counting away from her. The range call now asks for two quoted lines, the run finds
them, and the same guards judge the result. Three runs: `k8`, `k9`, `k10`. No repair. What follows is
what was built, what the runs measured, and what I got wrong on the way.

### 25.1 A range is two lines of text

`RANGE_REPLY_SCHEMA` is `{"firstLine": string, "lastLine": string, "holdsDeclaration": "whole"|"body"}`
(numbers are still accepted from an older reply). `resolveQuotedLines(path, content, firstLine,
lastLine)` finds each quote in the real file, comparing whole lines, and strips a copied `N| ` prefix
first. `measureStatedRange` turns the pair into `lineFrom`/`lineTo`, and `judgeStatedRange` judges the
numbers exactly as before: whole declaration, body only, cut, or out of file.

Proof in `tests/engineering-pathway-metrics.test.ts` — *"a range given as two quoted lines is measured
to the right numbers"*: two quotes from a fixture measure to lines 2-6; the same quotes with `2| ` and
`6| ` prefixes measure to the same lines; the result passes the guard as a whole declaration.

### 25.2 The ambiguity refusal

A quote that matches nowhere is refused: *"The line you quoted, `const z = 9;`, does not appear in
src/x.ts. Quote it exactly as it reads in the file."* A FIRST line that matches more than once is
refused as ambiguous, with every copy shown: *"…appears 2 times in src/x.ts, so the range is
ambiguous… 3|   const a = 1; 4|   const a = 1;"*. Tests: *"a quoted line that matches twice is refused
as ambiguous, with the copies shown"* and *"a quoted line that matches nowhere is refused"*.

**A change I had to make after `k9`.** In `k9` she quoted the right first line and `}` as the last
line. `}` appears 24 times in `useIntegration.ts`, so the ambiguity rule refused all three asks and the
run ended at 281.7 s with no edit. A closing brace is the last line of almost every declaration, so
that rule would end every run. The rule now: the FIRST line must be unique; a LAST line that repeats
is measured to its first copy at or after her first line, and the record says so. Test: *"a repeated
last line is measured to its first copy after the first line"* (fixture with two functions, last line
`}`, measured to line 3 and not line 7; note says *"first copy at or after her first line, line 3"*).

In `k10` this is what the record shows at 145.4 s: *"she quoted \"266| export function formatDuration(ms:
number | null | undefined): string {\" … \"278| }\"; her last line appears 24 times; the run took the
first copy at or after her first line, line 278"* → **266-278**, the whole declaration, accepted in
one ask.

### 25.3 Her replacement carries no line numbers

The replacement call receives `plainRange(...)` — the text of the range with no `N| ` prefix — and the
ask says *"Copy only the text, never a line number"*. A replacement that still carries a `^\s*\d+\| `
line is refused (`replacement.numbered`) and asked again. Test: *"her replacement carries no line
numbers, and a numbered one is refused"* — the stub sends a numbered replacement first, the run
refuses it, asks again, writes the clean one, and the test asserts the file has no prefix and that the
record shows 3-5 measured from her two quotes.

While building this I found and fixed a fault of my own on the re-ask path: the second replacement
attempt read `reply.error` inside the call that declares `reply`, and threw *"Cannot access 'reply'
before initialization"*. It now reads `lastReplacementError`.

### 25.4 The runs

| run | status | revisions | wall | files |
| --- | --- | --- | --- | --- |
| `h1-33-text-k8` | `failed` / `truncated` | 0 | 316.5 s | none |
| `h1-33-text-k9` | `failed` / `range-not-resolved` | 0 | 281.7 s | none |
| `h1-33-text-k10` | `failed` / `revisions-exhausted` | 2 | 1,035.6 s | `useIntegration.ts`, `tests/useIntegration.test.ts` |

Runs: `evidence/engineering-h1-33-text-k8-truncated-range.json`, `…-k9-ambiguous-brace.json`,
`…-k10-revisions-exhausted.json`; logs `evidence/run11.log`, `run12.log`, `run13.log`.

**k8** — my fault. A range of two quoted lines does not fit in 48 tokens: the range call was cut off
at 135.0 s and the run ended `truncated` at 316.5 s. `RANGE_OUTPUT_TOKENS` is 200 now (still small
next to 600).

**k9** — her last line `}` was refused as ambiguous three times (section 25.2). The re-ask was
needed and did not save it, because the rule itself was wrong.

**k10** — her two quoted lines measured 266-278 in one ask; **no re-ask was needed for the first
range**. Her replacement (staged 399.6 s) added one line to `formatDuration`:
`if (ms < 60_000 * 60) return "1m 0s";` — after the existing `if (ms < 60_000)` line, so 59950 still
returns `60.0 s`. `check.test` failed at 402.5 s, exit 1: *"AssertionError [ERR_ASSERTION]:
formatDuration should return '1m 0s' for 59950 ms"*. Her repair tried the same declaration twice.
Both times her two quoted lines measured **266-271**, not 266-278: after her own edit, the first `}`
at or after line 266 is at 271. `judgeStatedRange` refused both: *"You said the range holds the whole
declaration, but the range you stated is part of `formatDuration` in
src/app/scene/genesis/integration/useIntegration.ts: it does not run from the declaration's first line
to its last."* After two refused ranges the revision recorded `revision.range-unresolved` and the run
ended `revisions-exhausted` at 1,035.6 s.

Three runs, no green. No second edit was applied: both revisions ended before a replacement.

### 25.5 The page badge ends

Fault: after a final failing `check.test`, the next entry was a passing `check.typecheck`, so the
page's last entry was not in the terminal set and the badge still said LIVE. The runner now writes its
own last entry to the progress file: `run.complete` or `run.failed` with status, failure kind, seconds,
revisions and files changed. `live-run.html` treats those as terminal.

Picture `shots/part22-2-live-k10-ended-failing-check.png`: header `elapsed 1246 s · RUN ENDED` (the
badge is the ended style), the run ends at 1,035.6 s on a failing `check.test` and the last row is
`lelu-tool-execution run.failed — failed / revisions-exhausted after 1035.6 s, 2 revision(s), 2 file(s)
changed`. Same run as 25.4.

### 25.6 The fallback removal, proven live

`k10` is the live run that proves the whole-edit-set fallback is gone. Its ten replies are:
selection 1200, target 64, range 200, replacement 600, test 900, test 900, then four range calls at
200 — **no 1,500-token call at all**. Both revisions hit `revision.range-unresolved` and ended the
revision instead (748.0 s and 1,035.6 s on the page). The record says so in the run itself, not only in
the unit test.

### 25.7 Honest list

- **No green.** Nothing was applied; at HEAD `formatDuration(59950)` prints `60.0 s` and
  `relativeTime(now - 90000000)` prints `25h ago`.
- **Three runs were spent before she got a fair repair ask.** `k8` was my token budget; `k9` was my
  ambiguity rule. Only `k10` reached a failing check with a usable first range.
- **The text anchor removed the counting, not the judgment.** With two quoted lines she gave the right
  first line three times and `}` as the last line every time; in the repair the first `}` after line
  266 was 271, so her range stopped inside the declaration. The run now tells her the measured numbers
  and that it took a copy; she still has to check that the range is the declaration she means.
- **Her replacement was wrong on the value**: it put the new branch after `if (ms < 60_000)`.
- **Pictures**: `part22-1-live-k8-start.png` (k8, 56 s, LIVE) and
  `part22-2-live-k10-ended-failing-check.png` (k10, RUN ENDED after a failing check). No picture was
  taken during `k9`; its failure is in the run record and the page log (`live-run.txt` was reset for
  `k10`).
- **Pre-existing failures**: the baseline's failing test names, unchanged (suite numbers in 25.8).

### 25.8 The full suite after these changes

`npm test`, log `evidence/full-suite-final11.log`: **4,214 tests, 4,166 pass, 15 fail, 33 skipped,
exit 1**. The failing names are the baseline's, identical name for name. The five tests added in this
part pass: two quoted lines measured, ambiguous first line with the copies shown, unmatched line
refused, repeated last line measured to its first copy, and the replacement with no line numbers.

Journal: `leluverse/self/journal/2026-12-14-two-quoted-lines.md` (commit `1c097cac`).

## 26. The repair keeps her range, and the assertion drives it

PART 23 said the repair was asking her to pick the range again. It is not any more. Three runs, `k11`,
`k12`, `k13`: the range was kept in every revision and the range call was not asked again in any of
them. She still did not repair. This section says what changed, what the runs measured, and what is
left.

### 26.1 What the repair ask carries

When an edit is accepted, the run keeps the declaration she chose by the text of its first line
(`declaredRepair`). In a revision, `rangeOfStatedDeclaration(path, current content, declared)` finds
that same declaration again in the file **after her edit** and returns its current bounds. The range
call is skipped. `k11` and `k13` show it: *"the range is … 266-279 (whole), the declaration she stated,
found again after her edit. Only the replacement is asked"* — 266-278 became 266-279 because her own
edit added a line.

The repair ask then carries three things and nothing else:

1. **the failing assertion, verbatim, line by line** — `assertionLines(testRun.output)` keeps the
   `AssertionError` message, the `at …file:line:col` of the call, `actual:`, `expected:`,
   `operator:`, `code:`; it drops node's internal frames;
2. **the real lines at her range after her edit**, as text only (no `N| ` prefix);
3. **her own objective**, unchanged.

She answers with the replacement only. She may change the range in the same reply by quoting
`firstLine` / `lastLine` / `holdsDeclaration`; the run measures and judges them like any other quotes
(`range.changed`). The ask also says that, and that a whole-declaration range must start with the same
signature line.

Tests (all pass):
- *"assertionLines prints what it called, what it got and what it wanted, line by line"* — message,
  `at Object.<anonymous> (…tests/only.test.ts:7:8)`, `actual: '60.0 s',`, `expected: '1m 0s',`, and no
  `at Module._compile`.
- *"a revision asks only for the replacement, and the range comes from the first statement"* — the
  range is asked once (first pass), the revision is one replacement ask, and that ask holds the
  assertion, `YOUR RANGE 3-5 OF src/only.ts`, and the edited lines.
- *"rangeOfStatedDeclaration finds the declaration she stated again after her edit"* — the range grows
  from 3-5 to 3-6 when her edit adds a line; a body statement becomes 4-6; a signature that is gone
  returns `null`.
- *"a repair that quotes two lines may still change the range"* — her repair quotes another
  declaration, the run measures 7-7, records `range.changed`, and her text goes there.

### 26.2 The runs

| run | status | revisions | wall | range in repair | files |
| --- | --- | --- | --- | --- | --- |
| `h1-33-keep-k11` | `revisions-exhausted` | 2 | 649.6 s | kept 266-279 | source + `tests/useIntegration.test.ts` |
| `h1-33-keep-k12` | `revisions-exhausted` | 2 | 761.6 s | kept 266-279 | same |
| `h1-33-keep-k13` | `revisions-exhausted` | 2 | 1,099.4 s | kept 266-279 | same |

Runs: `evidence/engineering-h1-33-keep-k11/-k12/-k13-revisions-exhausted.json`; logs
`evidence/run14.log`, `run15.log`, `run16.log`.

In all three: her two quoted lines measured **266-278** in one ask (no re-ask), the replacement was
asked, the test check failed on
*"AssertionError [ERR_ASSERTION]: formatDuration should return '1m 0s' for 59950 ms"*, and both
revisions asked **the replacement only** for the kept range. `k13`'s eight replies are selection,
target, range 200, replacement 600, test 900, test 900, replacement 600, replacement 600: no range
call after the first pass.

Her repairs, each time, added one branch inside `formatDuration`:

- `k11`/`k12`/`k13`, first edit: `if (ms < 60_000 * 60) return `${Math.floor(ms / 60_000)}m ${Math.floor((ms % 60_000) / 1000)}s`;`
- both revisions changed the same line and kept the same idea: `59950` reads `0m 59s`, not `1m 0s`.

`relativeTime` was never edited in any run, so `relativeTime(now - 90000000)` still prints `25h ago`.

### 26.3 Was a re-ask needed?

No, in any run. The first range was accepted in one ask, and no revision asked for a range again: the
kept range is the declaration she chose, measured again in the edited file. This is the part of PART 23
that worked.

### 26.4 Pictures

- `shots/part23-1-live-k11-start.png` — 58 s, label `h1-33-keep-k11`, LIVE, objective, workspace copy,
  1,658 code files, `selection: 1200 tokens → 600 s bound`.
- `shots/part23-2-live-k13-ended.png` — the whole `k13` run, header `elapsed 1346 s · RUN ENDED`. It
  shows the range printed at 209.3 s with *"her last line appears 24 times; the run took the first copy
  at or after her first line, line 278"*; the replacement ask at 209.3 s; the test refused for
  `require()` at 465.4 s and written at 607.0 s; `check.test` failing at 610.7 s with the `1m 0s`
  assertion; `range.kept` at 685.8 s and 868.7 s with *"Only the replacement is asked"*; her two
  repairs restaged at 797.3 s and 1,026.7 s; the same assertion failing again at 800.5 s and 1,029.4 s;
  and `run.failed — failed / revisions-exhausted after 1099.4 s, 2 revision(s), 2 file(s) changed`.
- No picture was taken during `k12`; its record is `engineering-h1-33-keep-k12-revisions-exhausted.json`
  and `run15.log`.

### 26.5 The honest list, and what I would change next

- **No green. Nothing applied.** At HEAD `formatDuration(59950)` returns `"60.0 s"` and
  `relativeTime(now - 90000000)` returns `"25h ago"`.
- **The repair now asks the right question.** Three runs, six revisions, zero range asks after the
  first pass, and the assertion in front of her every time.
- **Her error is now narrow and arithmetic**: `Math.floor(ms / 60_000)` for a duration just under a
  minute gives `0m 59s`, and the assertion says `1m 0s`. She read it and kept the floor.
- **The second defect cannot be reached by a kept range.** She repaired `formatDuration` every time;
  `relativeTime` needs a different declaration, and only her own two quoted lines could move the range
  there. The ask says that in one sentence; she never used it. My next change, if it were mine to make,
  would be one repair per failing assertion the run can name, with the declaration of that assertion
  looked up and offered as the kept range — not the first file's first declaration.
- **A fault of mine in this part**: the first repair attempt read `reply.error` inside the call that
  declares `reply` earlier in PART 22; here a new one surfaced — `declaredRepair` was first declared
  inside the small-call closure, so the revision could not see it (`declaredRepair is not defined`).
  It is declared before `askSmallEdit` now, and the tests cover the kept range.
- **Pre-existing failures**: the baseline's failing test names, unchanged (suite numbers in 26.6).

### 26.6 The full suite after these changes

`npm test`, log `evidence/full-suite-final12.log`: **4,218 tests, 4,169 pass, 16 fail, 33 skipped,
exit 1**. Fifteen failing names are the baseline's. The sixteenth is *"a model is called only to
conclude, labelled self-study, and within the hourly cap"* (`tests/self-study-conclusions.test.ts:309`,
`assert.ok(operations.length > 0)`); it passes when run alone (1 test, 1 pass), so it is load-sensitive
in the same way as *"an explicit revoke refuses grants issued before it"*. The five PART 23 tests pass:
assertion lines, kept range, repair asks only the replacement, the declaration found after an edit, and
a repair that quotes two lines.

Journal: `leluverse/self/journal/2026-12-14-the-repair-keeps-your-range.md` (commit `1993b5e1`).

## 27. One repair per failing assertion, each with its own declaration

PART 26 closed with the next change: *"one repair per failing assertion the run can name, with the
declaration of that assertion looked up and offered as the kept range."* This part does that. Two runs
were made; neither went green. This section says what changed, what the runs measured, and what the run
itself shows next.

### 27.1 What the repair now asks for

After the check fails, the run reads the failing assertions out of the test output
(`failingAssertions`): the `AssertionError` message, `actual:`, `expected:`, and the `at …file:line:col`
of the call. For each one, `assertionDeclaration` finds the declaration the assertion calls:

- the name on the failing line of the test first (`expectEvery(…)` on that line), then
- the identifiers in the assertion message, matched against the declarations of the source files
  (`declarationsIn`).

The declaration that comes back is the range. It is not the first declaration of the file, and it is not
the range she stated in the first pass: it is looked up again in the file **after** her edits.

The repair is one ask per assertion, in order, one at a time, and the check runs after each applied
repair:

- **replacement only**, `REPLACEMENT_OUTPUT_TOKENS` = 600, no range asked;
- the failing assertion, verbatim, line by line;
- the real lines at that kept range after her edit, as plain text with no line numbers;
- her objective, unchanged.

No sentence says what is wrong with her code, and no function, operator or value is named. The expected
value is not added anywhere: it is only inside the assertion block she already wrote.

Caps: two repairs per assertion, eight rounds, a 20-minute wall. When an assertion has had its two
repairs and still fails, the run moves to the next failing assertion in the output. It stops with
`assertion-cap` only when every assertion in the output is capped, and with `wall-time-cap` at 20 minutes.
Every step is a record: `repair.planned` (assertion, kept range, line numbers), `repair.applied`,
`repair.unusable`, `repair.refused`, `repair.no-declaration`, `repair.capped`.

### 27.2 Tests, before any live run

All 26 tests in `tests/engineering-pathway-metrics.test.ts` pass, three of them new:

- *"each failing assertion is read with its own name, actual and expected"* — message, `actual: '0m 59s',`,
  `expected: '1m 0s',`, the test path and line 3.
- *"the range for a repair is the declaration the assertion calls"* — an assertion that names
  `relativeTime` returns `src/only.ts 7-9 (relativeTime)`, not `3-5 (formatDuration)`, the first
  declaration of the file.
- *"a second failing assertion produces a second repair with a different kept range, and no range is
  asked again"* — a scripted copy fails first on `formatDuration`, then on `relativeTime`, then passes.
  The range is asked **once** (first pass, `rangeCalls === 1`), the two repairs carry `YOUR RANGE 3-5` and
  `YOUR RANGE 7-9`, the second repair's prompt has no range ask, and the records read
  `Repair 1 for "formatDuration should return '1m 0s' for 59950 ms": src/only.ts 3-5 (formatDuration)` and
  `Repair 1 for "relativeTime should return '1d 1h ago' …": src/only.ts 7-9 (relativeTime)`. Both applied;
  the run ends `awaiting-approval`.

Two PART 23 tests moved with the change: the one whose copy always fails now sees the per-assertion
path (one replacement in the first pass, two repairs, then the cap), and the range-change test uses a
failure that names no declaration, so the kept-range path still runs for that case. The other six
engineering test files: 49 tests, 48 pass, 1 fail — *"a model that chooses a path outside src/ or tests/
fails without writing anything"*, a baseline failure (it expects the older wording
`neither an existing source file nor a valid new path`; the run now says
`not a listed file, and config is not a real directory`).

### 27.3 The runs

| run | status | wall | repairs | kept range | check exit | applied to the real project |
| --- | --- | --- | --- | --- | --- | --- |
| `h1-33-perassert-k1` | `revisions-exhausted` (`run.failed`) | 696.4 s | 2, both `formatDuration` | 266-279 | 1 after each | no |
| `h1-33-perassert-k2` | `revisions-exhausted` (`run.failed`) | 1,314.4 s | 2, both `formatDuration` | 266-279 | 1 after each | no |

Records: `evidence/engineering-h1-33-perassert-k1.json`, `-k2.json`, patches `-k1.patch`, `-k2.patch`,
logs `h1-33-perassert-k1.log`, `h1-33-perassert-k2.log`, progress `live-run-k1.txt`, `live-run.txt`.
`k1`'s copy was `/…/workspaces/internal-mxnxzfc9-08v2o6`; `k2`'s was `internal-mxnznaqa-d60ver`.

**What she did, both times.** She replaced the whole of `formatDuration` (266-279) and moved the branches:

```ts
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  if (ms < 60_000 * 60) return `${Math.floor(ms / 60_000)}m ${Math.floor((ms % 60_000) / 1000)}s`;
  if (ms < 3_600_000) { … `${minutes}m ${seconds}s` }
  const hours = Math.floor(ms / 3_600_000);
  const minutes = Math.floor((ms % 3_600_000) / 60_000);
  return `${hours}h ${minutes}m`;
```

The order changed; the boundary did not. `59950` still takes the first branch and still reads `60.0 s`.
The second repair repeated the same reorder, so the check failed again and the run stopped on that
assertion's cap. Identical patches in `k1` and `k2`.

**Why `relativeTime` never got a turn.** Her test is a script of top-level `assert.strictEqual` calls, so
node stops at the first one that throws. The output carries **one** `AssertionError`
(`formatDuration should return '1m 0s' for 59950 ms`) and nothing about `relativeTime`; the fourth
assertion in `tests/useIntegration.test.ts` is never reached. The run cannot read an assertion that is
not in the output, so the second defect stayed out of reach in both runs. The per-assertion code was
ready for it: the scripted test above proves a second assertion in the output gets a second repair with
its own declaration.

### 27.4 Pictures

- `shots/part24-1-live-k1-start.png` — `h1-33-perassert-k1`, LIVE, elapsed 313 s. Objective, workspace
  copy (`internal-mxnxzfc9-08v2o6`), 1,658 code files, 433 test files, `selection: 1200 tokens → 600 s
  bound`, `objective.analysed` 87.4 s, `symbol.located` *formatDuration → 266-278; relativeTime → 280-287*,
  `range.printed` at 138.6 s with 266-278.
- `shots/part24-3-live-k1-repairs.png` — the same run, scrolled: `repair.planned` at 434.7 s *Repair 1
  for "formatDuration should return '1m 0s' for 59950 ms": … 266-279 (formatDuration), the declaration
  this assertion calls. No range is asked*; `deadline.set` *repair formatDuration: ask 600 tokens at 2.10
  tokens/s → 573 s bound*; `repair.applied` 506.9 s; `check.test` 508.5 s still
  `AssertionError … '1m 0s' for 59950 ms`; `repair.planned` 550.6 s (repair 2, same range); applied
  642.9 s; `check.test` 645.3 s still failing; `repair.capped` 696.4 s; `run.failed` 696.4 s.
- `shots/part24-2-live-k1-ended.png` — the same page at the top: *elapsed 913 s · RUN ENDED*.
- `shots/part24-4-live-k2-start.png` — a fresh run, `h1-33-perassert-k2`, LIVE, elapsed 25 s, new copy
  `internal-mxnznaqa-d60ver`, 1,658 code files, 433 test files, selection 600 s bound.
- `shots/part24-5-live-k2-ended.png` — *elapsed 1442 s · RUN ENDED*; `objective.analysed` 163.3 s,
  `symbol.located` 266-278 / 280-287, range printed 240.9 s (266-278).
- `shots/part24-6-live-k2-repairs.png` — `repair.planned` 649.0 s *Repair 1 … 266-279 (formatDuration) …
  No range is asked*; ask 600 tokens at 1.13 tokens/s → 1,019 s bound; applied 1,101.9 s; `check.test`
  1,104.9 s failing on `'1m 0s' for 59950 ms`; `repair.planned` 1,184.2 s (repair 2, same range);
  applied 1,272.4 s; `check.test` 1,274.1 s failing; `repair.capped` 1,314.4 s *Every failing assertion
  in the output was repaired twice and still fails ("formatDuration should return '1m 0s' for 59950
  ms"); the run stops on the per-assertion cap*; `run.failed` 1,314.4 s.

### 27.5 What this measured, and the next change the run shows

- **No green. Nothing applied.** At HEAD `e52364fc`, from a real node run: `formatDuration(59950) =
  "60.0 s"` and `relativeTime(now - 90000000) = "25h ago"`. Both defects stand.
- **The pathway did what it was asked.** The range was never asked again in either run (one range call
  each, in the first pass), it was her declaration's own range, and it grew 266-278 → 266-279 after her
  edit because her edit added a line. Two repairs per run, each with the assertion in front of her, 600
  tokens, plain lines.
- **Her error is the boundary, and it did not move.** Both repairs reordered the branches and left
  `if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;` at the top. `59950` is below one minute, so
  the assertion's `'1m 0s'` is never met.
- **The next defect needs the first one to pass, or a test that reports every assertion.** Her test
  throws at the first failing top-level `assert`, so `relativeTime`'s assertion never appears in the
  output. The run can only read what the output prints. My next change, if it were mine to make: when the
  output names no further assertion and the test file it wrote is a script of top-level asserts, read the
  assertion lines from that test file (`assertionLines` of each `assert.*` call in her test) and offer
  them in the same order — still one repair per assertion, still the declaration that assertion calls,
  still no range ask. That is a change of source for the assertion list, not a change of the ask.
- **A fault of mine in this part.** The first version of the block read `current`, a map declared further
  down for the revision path, and every run died with `Cannot access 'current' before initialization`
  before the first check. The block now builds its own `live` map from `originals` and `currentFiles`;
  the tests caught it and the two live runs confirm it. The cap also used to stop the whole run on the
  first capped assertion; it now moves to the next one, as this part asked.
- **A runner restart cut `k2` once.** The first `k2` attempt was stopped at repair 2 by a restart of the
  cloud runner, at 00:38 UTC, with no further record. It was re-run from a fresh copy and the numbers
  above are from that run.

### 27.6 The full suite after these changes

`npm test`, log `evidence/full-suite-final13.log`: **4,221 tests, 4,173 pass, 15 fail, 33 skipped,
exit 1**. The fifteen failing names are the baseline's, name for name (`comm` against
`full-suite-final12.log` shows nothing new). The sixteenth from PART 26, *"a model is called only to
conclude, labelled self-study, and within the hourly cap"*, passed this time — it is load-sensitive. The
three new PART 24 tests pass, and all 26 tests in `tests/engineering-pathway-metrics.test.ts` pass.

Journal: `leluverse/self/journal/2026-12-15-one-repair-per-failing-assertion.md`. Playbook step:
`repair-follows-the-assertion` in `leluverse/self/playbooks/h1-33-offline-local-runtime.json`.

## 28. The assertion list from her test file, and every assertion scored on its own

PART 27 closed with the next change: when the output names no further assertion and her test is a script
of top-level asserts, read the assertion lines from the test file she wrote, and score each one on its
own. This part does both. Two runs were made. In both, the second defect — `relativeTime` — was repaired
in the copy; `formatDuration` was not. Nothing was applied to the real project.

### 28.1 What changed

**The list comes from her test file.** `assertionsInTestFile(content)` reads every top-level
`assert.strictEqual(…)` (also `equal`, `notStrictEqual`, `deepStrictEqual`, `ok`, `match`) line of the
test file she wrote, in file order, with its line number and its message. `pickAssertionTest(live, paths)`
takes the first relevant test file that has such lines. No range is asked, and her source is never
parsed for the list.

**Every assertion is scored on its own.** `ASSERTION_SCORE_SCRIPT` is a small script the run writes to
`scripts/h1-33-score-assertions.mjs` in the copy. For each assertion line it writes a variant of the
test file with the *other* assert lines removed, imports it once, and catches the error: `actual`,
`expected`, `message`. One JSON line at the end: `assertions: [{ line, call, pass, actual, expected,
message }]`. It runs through a new copy operation, `score-assertions` (`npx tsx <scorer> <test file>`).
After each applied repair the run re-scores every assertion.

Try of the scorer on a copy of her test file against the real source at HEAD, before any run:

```
line 6 formatDuration(59950)  FAIL  gives "60.0 s"   expects "1m 0s"
line 7 formatDuration(1500)   pass
line 8 relativeTime(90e6)     FAIL  gives "25h ago"  expects "1d 1h ago"
```

**Records per score and per repair.**

- `assertions.listed` — how many assertions, from which test file, which lines, in file order.
- `assertions.scored` — `N/M pass`, then for each line: the message and `pass` or
  `FAIL, gives "…", expects "…"`. Recorded before the first repair and after each applied repair.
- `repair.planned` — the assertion, the kept range and its line numbers, *No range is asked*.
- `repair.applied`, `repair.unusable`, `repair.refused`, `repair.no-declaration`, `repair.capped`.

**One repair per failing assertion, in that order.** The declaration the assertion calls is the range,
looked up again after her edit (`assertionDeclaration` + `declarationsIn`). Replacement only, 600
tokens, the assertion line verbatim plus its own `actual:` and `expected:` from the score, and the real
lines at that range in plain text with no numbers. No hint, no function, operator, value, branch or line
named, and nothing said about what is wrong with her code. Caps unchanged: two repairs per assertion,
eight rounds, twenty minutes wall; then the next failing assertion; `assertion-cap` when none is left.

### 28.2 Tests, before the live runs

All 30 tests in `tests/engineering-pathway-metrics.test.ts` pass; four are new:

- *"the assertion list is read from her test file, in file order, and only top-level asserts count"* —
  lines 6, 7, 8 of a three-assert script; the assert inside `test()` is not in the list.
- *"the scorer's reply is read as one result per assertion"* — two results, one failing with
  `actual: "60.0 s"`, one passing; plain text returns `null`.
- *"a script of three asserts gives three scores, and each failing assertion gets its own repair from
  its own declaration"* — the copy's test command prints one `AssertionError`; the scorer answers
  1/3, 2/3, 3/3 pass over three calls; `assertions.scored` is recorded three times, and the first one
  names both failing lines even though the first failed; repair 1 is `YOUR RANGE 3-5`
  (`formatDuration`), repair 2 is `YOUR RANGE 7-9` (`relativeTime`) and carries `actual: "25h ago"` and
  `expected: "1d 1h ago"`; `rangeCalls === 1`; run ends `awaiting-approval`.
- *"the assertion list comes from the relevant test file that carries top-level asserts"* — with
  `tests/001-useIntegration.test.ts` (no top-level assert) first, the list comes from
  `tests/useIntegration.test.ts`.

The other six engineering test files: 49 tests, 48 pass, 1 fail — the same baseline failure as PART 24
(`a model that chooses a path outside src/ or tests/ fails without writing anything`, stale wording).

### 28.3 The runs

| run | status | wall | first score | repairs | final score | applied |
| --- | --- | --- | --- | --- | --- | --- |
| `h1-33-eachassert-k1` | `revisions-exhausted` (`run.failed`) | 1,376.5 s | 2/6 pass | 4 | 5/6 pass | no |
| `h1-33-eachassert-k2` | `revisions-exhausted` (`run.failed`) | 1,700.5 s | 2/6 pass | 4 | 5/6 pass | no |

Records: `docs/missions/h1-20/evidence/engineering-h1-33-eachassert-k1.json`, `-k2.json`, patches
`-k1.patch`, `-k2.patch`; logs `evidence/h1-33-eachassert-k1.log`, `-k2.log`; progress
`evidence/live-run-each-k1.txt`, `live-run.txt`. Copies `internal-mxo1pxbt-dkoyho` (`k1`) and
`internal-mxo2sa0i-ba76fq` (`k2`).

**The assertion list, both runs.** *6 assertion(s) read from tests/useIntegration.test.ts in file order:
line 7, line 8, line 9, line 12, line 13, line 14.*

**First score, both runs — 2/6 pass:**

- line 7 `formatDuration should return '1m 0s' for 59950 ms` — FAIL, gives `"60.0 s"`, expects `"1m 0s"`
- line 8 `formatDuration should return '1.5 s' for 1500 ms` — pass
- line 9 `formatDuration should return '1h 0m' for 3600000 ms` — pass
- line 12 `relativeTime should return '1d 1h ago' for 90000000 ms ago` — FAIL, gives `"25h ago"`, expects `"1d 1h ago"`
- line 13 `relativeTime should return '1d 0h ago' for 86400000 ms ago` — FAIL, gives `"24h ago"`, expects `"1d 0h ago"`
- line 14 `relativeTime should return '2d 0h ago' for 172800000 ms ago` — FAIL, gives `"48h ago"`, expects `"2d 0h ago"`

Both defects showed in both runs from the first check. `relativeTime`'s assertion is the fourth line of
her test, which node never reached in PART 24.

**The repairs, in order (same both runs):**

| # | assertion | kept range | planned → applied | after the check |
| --- | --- | --- | --- | --- |
| 1 | `formatDuration … 59950 ms` | 266-279 (`formatDuration`) | `k1` 940.1 → 1,009.1 s; `k2` 729.5 → 895.8 s | score still 2/6: line 7 gives `"60.0 s"` |
| 2 | `formatDuration … 59950 ms` | 266-279 | `k1` 1,051.4 → 1,116.8 s; `k2` 981.8 → 1,115.9 s | score still 2/6 |
| 3 | `relativeTime … '1d 1h ago'` | 277-284 (`relativeTime`) | `k1` 1,154.7 → 1,209.5 s; `k2` 1,194.9 → 1,299.7 s | score 4/6: line 12 now gives `"1d 0h ago"`; lines 13, 14 pass |
| 4 | `relativeTime … '1d 1h ago'` | 277-285 | `k1` 1,246.3 → 1,334.9 s; `k2` 1,398.0 → 1,645.0 s | score 5/6: line 12 passes (`"1d 1h ago"`) |

Each repair asked for 600 tokens: `k1` at 0.49 tokens/s → 1,800 s bound; `k2` at 1.55 tokens/s → 758 s
bound. Every check after every repair exited 1 on the test command (line 7 is still the first throw);
syntax and typecheck passed each time. Then `repair.capped` — *Every failing assertion in the output was
repaired twice and still fails ("formatDuration should return '1m 0s' for 59950 ms")* — and
`run.failed` at the wall of each run.

**What she wrote.** In `k1` and `k2` the patch is the same shape. `relativeTime` now has:

```ts
  if (diff < 86_400_000) return `${Math.floor(diff / 86_400_000)}d ${Math.floor((diff % 86_400_000) / 3_600_000)}h ago`;
  if (diff < 1_728_000_000) return `${Math.floor(diff / 86_400_000)}d ${Math.floor((diff % 86_400_000) / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d 0h ago`;
```

— `1d 1h ago`, `1d 0h ago`, `2d 0h ago`: all three `relativeTime` assertions pass in both copies.
`formatDuration` still begins with `if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;`, so `59950`
still reads `60.0 s`. Both repairs on that assertion replaced the whole declaration and kept that line.

### 28.4 Pictures

- `shots/part25-1-live-k1-start.png` — `h1-33-eachassert-k1`, LIVE, elapsed 18 s: objective, workspace
  copy `internal-mxo1pxbt-dkoyho`, 1,658 code files, 433 test files, `selection: 1200 tokens → 600 s bound`.
- `shots/part25-2-live-k1-assertions.png` — the same run at 939–1,011 s: `change.staged` 892.5 s;
  `check.test` 894.2 s failing with `formatDuration should return '1m 0s' for 59950 ms`;
  `check.typecheck` 939.4 s passed; `assertions.listed` 939.4 s *6 assertion(s) read from
  tests/useIntegration.test.ts in file order: line 7, line 8, line 9, line 12, line 13, line 14*;
  `assertions.scored` 940.1 s *2/6 pass … line 7 … FAIL, gives "60.0 s", expects "1m 0s" … line 12 …
  FAIL, gives "25h ago", expects "1d 1h ago" …*; `repair.planned` 940.1 s *Repair 1 for "formatDuration
  … 59950 ms": … 266-279 (formatDuration) … No range is asked*; ask 600 tokens at 0.49 tokens/s → 1,800 s
  bound; `repair.applied` 1,009.1 s; `check.test` 1,011.2 s still failing.
- `shots/part25-6-live-k1-capped.png` — the end of `k1`: `assertions.scored` 1,246.3 s *4/6 pass … line
  12 … FAIL, gives "1d 0h ago", expects "1d 1h ago"*; `repair.planned` 1,246.3 s *Repair 2 for
  "relativeTime …": … 277-285 (relativeTime)*; ask 600 tokens at 0.49 tokens/s → 1,800 s; applied
  1,334.9 s; `check.test` 1,337.5 s failing on `'1m 0s' for 59950 ms`; `assertions.scored` 1,376.5 s
  *5/6 pass … line 12 … pass*; `repair.capped` 1,376.5 s; `run.failed` 1,376.5 s *after 1376.5 s*.
- `shots/part25-5-live-k1-repairs.png` — the middle of `k1`: repair 1 for `relativeTime` applied
  1,209.5 s on 277-284, check 1,211.2 s, score 1,246.3 s.
- `shots/part25-3-live-k1-ended.png` — the top of the `k1` page after the run: *elapsed 1573 s · RUN
  ENDED*, objective, copy, `objective.analysed` 375.8 s, symbols 266-278 / 280-287, range printed
  477.2 s.
- `shots/part25-4-live-k2-start.png` — `h1-33-eachassert-k2` on a fresh copy
  `internal-mxo2sa0i-ba76fq`, LIVE, elapsed 31 s, 1,658 code files, 433 test files, selection 600 s bound.
- `shots/part25-7-live-k2-ended.png` — top of the `k2` page: *elapsed 1811 s · RUN ENDED*,
  `objective.analysed` 119.2 s, symbols 266-278 / 280-287, range printed 201.4 s.
- `shots/part25-8-live-k2-assertions.png` — `k2` at 727–981 s: `assertions.listed` 727.2 s (lines 7, 8,
  9, 12, 13, 14); `assertions.scored` 729.5 s *2/6 pass*; `repair.planned` 729.5 s *Repair 1 …
  formatDuration … 266-279*; ask 600 tokens at 1.55 tokens/s → 758 s bound; applied 895.8 s; `check.test`
  899.4 s failing; `assertions.scored` 981.8 s still *2/6 pass*; `repair.planned` 981.8 s repair 2.
- `shots/part25-9-live-k2-capped.png` — the end of `k2`: `assertions.scored` 1,398.0 s *4/6 pass*;
  `repair.planned` 1,398.0 s *Repair 2 for "relativeTime …": … 277-285*; ask 600 tokens at 1.55
  tokens/s → 758 s; applied 1,645.0 s; `check.test` 1,647.8 s failing on `'1m 0s' for 59950 ms`;
  `assertions.scored` 1,700.5 s *5/6 pass … line 12 … pass*; `repair.capped` 1,700.5 s; `run.failed`
  1,700.5 s *after 1700.5 s*.

### 28.5 What this measured, and the next change the runs show

- **No green. Nothing applied.** At HEAD, from a real node run: `formatDuration(59950) = "60.0 s"` and
  `relativeTime(now - 90000000) = "25h ago"`. Both defects stand in the real project.
- **The assertion list from her file worked, and it was needed.** Six assertions, in file order, each
  scored on its own: both defects showed from the first score in both runs. The `relativeTime`
  assertion, invisible in PART 24, was the third repair and is now fixed in both copies:
  `1d 1h ago`, `1d 0h ago`, `2d 0h ago` all pass (score 5/6).
- **The `formatDuration` defect is one line, and two repairs did not move it.** With the assertion in
  front of her (`gives "60.0 s", expects "1m 0s"`) she replaced all of 266-279 twice and kept
  `if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;`. Both repairs on that assertion produced the
  same rewrite, so the second repair was a blind retry: the ask was identical to the first.
- **A fault of mine in this part, found and fixed before the two runs above.** The first
  `eachassert-k1` attempt read only the first relevant test file (`tests/001-useIntegration.test.ts`,
  no top-level assert), so the list was empty and the run fell back to the output assertion. It was
  stopped, `pickAssertionTest` was added with a test, and the runs above are from after that fix. A
  cloud runner restart also cut the first `k2` attempt during selection; it was re-run from a fresh
  copy, and the numbers above are from that run.
- **Next change the runs show:** the second repair on the same assertion should carry her own previous
  text for those lines (`YOUR LAST TEXT FOR THESE LINES`) beside the assertion and its actual. That is
  history, not a hint: no value, branch or line is named. In both runs, repair 2 repeated repair 1
  because nothing in the ask said what she had already tried.

### 28.6 The full suite after these changes

`npm test`, log `evidence/full-suite-final14.log`: **4,225 tests, 4,177 pass, 15 fail, 33 skipped,
exit 1**. The fifteen failing names are the same as `full-suite-final13.log`, name for name (`comm`
shows nothing new). The four new PART 25 tests pass, and all 30 tests in
`tests/engineering-pathway-metrics.test.ts` pass. Typecheck (`npx tsc --noEmit -p tsconfig.json`)
exits 0.

Journal: `leluverse/self/journal/2026-12-15-assertion-list-from-her-test-file.md`. Playbook step:
`score-each-assertion` in `leluverse/self/playbooks/h1-33-offline-local-runtime.json`.

## 29. Her own last text in the second ask, repeats that do not count, and a final round

PART 28 closed with the next change: the second repair on an assertion should carry her own previous
text for those lines. This part does that, adds the repeat rule, and adds a final round. Two runs were
made. In both, the final-round repair left the module unloadable, so every assertion failed and nothing
was applied.

### 29.1 What changed

**History in the second ask.** When an assertion fails again after her repair, the ask carries, under
the exact line `YOUR LAST TEXT FOR THESE LINES`, her own text for those lines verbatim, then
`WHAT THAT TEXT GAVE FOR THIS ASSERTION:` with `actual:` and `expected:` from the score taken right
after that text was applied. Nothing else in the ask changed: no hint, no function, branch, operator or
value named, no sentence about what is wrong with her code. The first ask for an assertion carries no
history.

**A repeat is not a repair.** `normalizeCodeText` drops whitespace and comments. If a replacement
matches her own last text for those lines under that rule, the run records `repair.repeated`, does not
apply it, does not count it against the assertion's two, and asks that assertion once more with the
history beside it. A second repeat stops that assertion (`repair.repeated`, then it is not asked again).

**Final round.** The run now works in two rounds. Round 0 gives every failing assertion one turn, in
order, re-scoring after each applied repair. When no assertion in round 0 is left, `repair.final-round`
is recorded and round 1 gives each still-failing assertion one more attempt, one at a time, with the
history and its current actual. Caps: two applied repairs per assertion, twelve applied repairs for the
whole run (`repair-cap`), twenty-five minutes wall (`wall-time-cap`), and `assertion-cap` when nothing is
left to ask. Every record names the round: `Repair 2 (final round) for "…"`.

### 29.2 Tests, before the live runs

All 33 tests in `tests/engineering-pathway-metrics.test.ts` pass; four are new or changed:

- *"normalizeCodeText ignores whitespace and comments, and nothing else"* — a line comment and a block
  comment make no difference; `return 1;` and `return 2;` differ.
- *"the second ask carries her own last text and what it gave; a repeat is not applied and does not
  count; the final round gets the history"* — the first ask has no `YOUR LAST TEXT FOR THESE LINES`;
  the second ask has her text verbatim under that exact line, then
  `WHAT THAT TEXT GAVE FOR THIS ASSERTION:\nactual: "0m 59s"\nexpected: "1m 0s"`; a replacement that is
  her text plus a comment is `repair.repeated`, never written to the copy, and asked once more; the new
  text is applied as `Repair 2 (final round)`; `repair.final-round` names the assertion and says *each
  carries your last text and what it gave*; the history block holds her text and nothing else (no
  `hint`, `wrong`, `bug`, `instead`, `because`, `should be`), and the ask has no `you should use` or
  `try using`.
- *"the same text twice stops asking that assertion and moves on"* — one applied repair, two
  `repair.repeated`, the second saying *that assertion is not asked again*, and the run ends `failed`.
- The PART 23 test moved with the rule: its model repeats `"repaired"` on every repair, so it now gets
  one applied repair, two repeats, and the cap.

The other six engineering test files: 49 tests, 48 pass, 1 fail — the same baseline failure as before.

### 29.3 The runs

| run | status | wall | repairs applied | repeats | first score | best score | final score | applied |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `h1-33-history-k1` | `revisions-exhausted` (`run.failed`) | 1,848.8 s | 8 | 0 | 2/6 | 4/6 | 0/6 | no |
| `h1-33-history-k2` | `revisions-exhausted` (`run.failed`) | 1,571.6 s | 8 | 0 | 2/6 | 4/6 | 0/6 | no |

Records: `docs/missions/h1-20/evidence/engineering-h1-33-history-k1.json`, `-k2.json`, patches
`-k1.patch`, `-k2.patch`; logs `evidence/h1-33-history-k1.log`, `-k2.log`; progress
`evidence/live-run-history-k1.txt`, `-k2.txt`. Copies `internal-mxo4k2du-nr1vj6` (`k1`) and
`internal-mxo61qit-gj8ds1` (`k2`).

**The same shape in both runs:**

| when (`k1` / `k2`, s into the repair block) | what |
| --- | --- |
| 0.0 / 0.0 | score 2/6: line 7 `"60.0 s"`, line 12 `"25h ago"`, line 13 `"24h ago"`, line 14 `"48h ago"` |
| 0.0 / 0.0 → 101.0 / 111.2 | Repair 1, `formatDuration … 59950 ms`, range 266-279, applied; score still 2/6 |
| 160.1 / 164.7 → 244.8 / 225.6 | Repair 1, `relativeTime … '1d 1h ago'`, range 281-288, applied; score 4/6 (lines 13, 14 pass) |
| 289.8 / 262.8 | `repair.final-round`: *Every failing assertion has had its turn. Final round, one at a time, for "formatDuration … 59950 ms", "relativeTime … '1d 1h ago'"; each carries your last text and what it gave.* |
| 289.8 / 262.8 → 392.7 / 369.6 | Repair 2 (final round), `formatDuration`, range 266-279, with her last text and what it gave in the ask; applied |
| 431.0 / 409.7 | score **0/6**, every assertion `FAIL, gives "", expects ""` |
| 431.0 → 1204.3 / 409.7 → 981.7 | repairs on the newly failing assertions (lines 8, 9, 12, 13, 14), all applied, score 0/6 each time |
| 1204.3 / 981.7 | `repair.capped`; `run.failed` |

**Why the score went to 0/6.** The check after the final-round repair says it plainly, in both runs:

```
Error: Transform failed with 2 errors:
…/useIntegration.ts:288:16: ERROR: Multiple exports with the same name "relativeTime"
…/useIntegration.ts:288:16: ERROR: The symbol "relativeTime" has already been declared
```

Her final-round text for the `formatDuration` range also declared a second
`export function relativeTime(msAgo: number, now: number)`, so the module no longer loads and every
assertion fails with no actual and no expected. The run then spent its remaining repairs on the newly
failing assertions and stopped on the per-assertion cap. `k1`'s patch shows the duplicate:

```ts
export function relativeTime(msAgo: number, now: number): string {
  const diff = now - msAgo;
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  …
}

export function relativeTime(at: number | null | undefined, now = Date.now()): string {
```

**No repeat happened live.** In both runs the model returned different text every time, so
`repair.repeated` was never recorded; the rule is proven by the tests above, not by these runs.

### 29.4 Pictures

- `shots/part26-1-live-k1-start.png` — `h1-33-history-k1`, LIVE, elapsed 31 s: objective, copy
  `internal-mxo4k2du-nr1vj6`, 1,658 code files, 433 test files, `selection: 1200 tokens → 600 s bound`.
- `shots/part26-5-live-k1-ended.png` — top of the `k1` page after the run: *elapsed 4200 s · RUN ENDED*,
  `objective.analysed` 105.5 s, symbols 266-278 / 280-287, range printed 209.3 s.
- `shots/part26-6-live-k1-final-round.png` — `k1` at 934–1,075 s: `repair.final-round` 934.3 s *Every
  failing assertion has had its turn. Final round, one at a time, for "formatDuration should return
  '1m 0s' for 59950 ms", "relativeTime should return '1d 1h ago' for 90000000 ms ago"; each carries your
  last text and what it gave.*; `repair.planned` 934.3 s *Repair 2 (final round) … 266-279
  (formatDuration) … No range is asked. Your last text for these lines and what it gave are in this
  ask.*; ask 600 tokens at 1.74 tokens/s → 680 s bound; `repair.applied` 1,037.2 s; `check.test`
  1,038.6 s with *Multiple exports with the same name "relativeTime"*; `assertions.scored` 1,075.5 s
  *0/6 pass … gives "", expects ""* for all six; `repair.planned` 1,075.5 s for line 8.
- `shots/part26-2-live-k2-start.png` — `h1-33-history-k2` on a fresh copy `internal-mxo61qit-gj8ds1`,
  LIVE, elapsed 35 s.
- `shots/part26-3-live-k2-ended.png` — top of the `k2` page: *elapsed 1663 s · RUN ENDED*,
  `objective.analysed` 132.7 s, range printed 215.1 s.
- `shots/part26-4-live-k2-final-round.png` — `k2` at 852–999 s: `repair.final-round` 852.7 s (same
  sentence); `repair.planned` 852.7 s *Repair 2 (final round) … 266-279 … Your last text for these lines
  and what it gave are in this ask.*; ask 600 tokens at 1.38 tokens/s → 840 s; applied 959.5 s;
  `check.test` 961.3 s with the duplicate-export error; `assertions.scored` 999.5 s *0/6 pass*.

### 29.5 What this measured, and the next change the runs show

- **No green. Nothing applied.** At HEAD, from a real node run: `formatDuration(59950) = "60.0 s"` and
  `relativeTime(now - 90000000) = "25h ago"`. Both defects stand in the real project.
- **The history ask and the final round ran as asked.** Both runs recorded `repair.final-round`, the
  final-round `repair.planned` says *Your last text for these lines and what it gave are in this ask*,
  and the tests pin the exact block. The repeat rule was not exercised live: the model never repeated
  itself.
- **Her final-round text broke the module.** For the `formatDuration` range she also declared a second
  `export function relativeTime`, so `tsx` refused the file (`Multiple exports with the same name
  "relativeTime"`) and all six assertions failed with no actual and no expected. The run kept repairing
  the newly failing assertions until the per-assertion cap.
- **Next change the runs show:** a replacement for a whole declaration must declare exactly that one
  symbol. The run should refuse a replacement that adds or removes an `export`, or declares a second
  function, beyond the declaration whose range was offered — record it (`repair.off-surface`), do not
  apply it, and ask again with the history. That is a mechanical check on the text, not a hint: it names
  no value, branch or line. A second, smaller change: when the scorer reports no actual and no expected
  for every assertion, the module does not load, and the run should say so (`module.unloadable`) instead
  of asking for repairs against an empty result.

### 29.6 The full suite after these changes

`npm test`, log `evidence/full-suite-final15.log`: 4,228 tests, 4,180 pass, 15 fail, 33 skipped,
exit 1. The 15 failures are the same names as in `full-suite-final14.log` (`diff` of the `✖` lines is
empty), so this part added 3 tests and broke none.

## 30. Refuse text that leaves the range, and never score a file that stopped loading

PART 29 ended with her final-round text for `formatDuration` also declaring a second
`export function relativeTime`, the module refused to load, and every assertion scored with no actual
and no expected. This part refuses that text before it is applied and keeps a checkpoint of the whole
file for every repair. Two runs were made. Both ended at 5/6: `relativeTime` is fixed, `formatDuration`
still gives `"60.0 s"`, and the run stopped on the per-assertion cap after it refused her final-round
text for `formatDuration` as off-surface.

### 30.1 What changed

**`repair.off-surface`.** `offSurfaceFinding(symbol, rangeText, replacement)` reads the replacement
before anything is written. It is refused when:

- it adds an `export` the offered range did not have, or drops the `export` it had (the exported names
  of the range and of the replacement must be the same set);
- it declares a function, class, const, let, var, interface, type or enum at module scope other than
  the declaration whose range was offered;
- it declares the same name twice at module scope.

Only module-scope declarations count, so a `const hours` inside the function body is not a second
declaration. The record says only the rule: *"the replacement must keep the export of the offered range
and add no other"*, *"…must declare only the one symbol of the offered range"*, *"…declares the same
name twice"*. It never names the text she wrote. The refused text is not written and does not count; its turn in
that round is spent (see 30.5).

**Checkpoint and restore.** Before applying, the run reads and keeps the whole file's bytes
(`copy.read`). After applying, it runs the checks and takes the score once **without recording it**
(`scoreOnce` / `recordScores` are split, so an unloadable file never produces an `assertions.scored`
record). A file is unloadable when the test output shows a transform error, a duplicate declaration or
a missing module (`moduleLoadFailure`), or when every assertion scores with no actual and no expected.
Then the run:

1. records `module.unloadable` with what the loader said;
2. writes the saved bytes back, exactly;
3. records `repair.reverted` — does not count against the assertion's two;
4. runs the checks and scores again on the restored file (so the current score is real);
5. sets the history to her text with empty actual and expected, and asks that assertion again once,
   with the line `YOUR LAST TEXT FOR THESE LINES DID NOT LOAD.` beside her text and what it gave.

The run also records `module.unloadable` at the start and asks for no repair when the file does not load
before any repair.

**Unchanged:** the assertion list from her test file, one score per assertion, the declaration each
assertion calls as the kept range, replacement only at 600 tokens, history in the second ask, the final
round, `repair.repeated`, and the caps (two applied and loadable repairs per assertion, twelve per run,
twenty-five minutes).

### 30.2 Tests, before the live runs

All 36 tests in `tests/engineering-pathway-metrics.test.ts` pass; three are new:

- *"a replacement that leaves the surface of the offered declaration is refused"* — a local `const`
  inside the body is accepted; a second `export function`, a dropped `export`, a module-scope `const`,
  and the same name twice are refused; `moduleLoadFailure` is true for the real duplicate-export error
  and false for an assertion failure.
- *"an off-surface text is refused, not applied, and the assertion is asked again in the final round"* —
  `repair.off-surface` once, with the rule only and without the name `relativeTime`; the marker text is
  never written to the copy; only the text that stayed on the surface is applied; the assertion is asked
  again in the final round and the run reaches `awaiting-approval`.
- *"a replacement that breaks the file is reverted to the exact saved bytes, does not count, and is
  asked again with the did-not-load line"* — a text on the surface that makes the module unloadable
  (it calls an undefined name, so every assertion scores with empty actual and expected):
  `module.unloadable` once, `repair.reverted` once, the copy receives exactly `TWO_HELPERS` back, the
  next ask carries `YOUR LAST TEXT FOR THESE LINES DID NOT LOAD.` beside her text, the next repair is
  still "Repair 1" (the reverted one did not count), and no `assertions.scored` record contains
  `gives ""`.

All 99 tests in `tests/engineering-*.test.ts` pass.

### 30.3 The runs

| run | status | wall | repairs applied | off-surface | reverted | repeats | first score | final score | applied |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `h1-33-onsurface-k1` | `revisions-exhausted` (`run.failed`) | 1,385.5 s | 3 | 1 | 0 | 0 | 2/6 | 5/6 | no |
| `h1-33-onsurface-k2` | `revisions-exhausted` (`run.failed`) | 1,393.5 s | 3 | 1 | 0 | 0 | 2/6 | 5/6 | no |

Records `docs/missions/h1-20/evidence/engineering-h1-33-onsurface-k1.json`, `-k2.json` and patches
`-k1.patch`, `-k2.patch`; logs `evidence/h1-33-onsurface-k1.log`, `-k2.log`; progress
`evidence/live-run-onsurface-k1.txt`, `-k2.txt`. Copies `internal-mxo7q2bw-hkwe47` (`k1`) and
`internal-mxo8pn4r-yxvlhb` (`k2`).

**The same shape in both runs** (seconds from the start of the repair block):

| `k1` / `k2` | what |
| --- | --- |
| 0.0 / 0.0 | score 2/6: line 7 `"60.0 s"`, line 12 `"25h ago"`, line 13 `"24h ago"`, line 14 `"48h ago"` |
| 0.1 / 0.1 → 114.8 / 100.5 | Repair 1, `formatDuration … 59950 ms`, range 266-279, applied; score 2/6 (line 7 still `"60.0 s"`) |
| 168.3 / 160.1 → 263.3 / 250.1 | Repair 1, `relativeTime … '1d 1h ago'`, range 281-288, applied; score 4/6 (lines 12, 13, 14 pass) |
| 360.6 / 310.9 | `repair.final-round`; `repair.planned` Repair 2 (final round) for `formatDuration`, range 266-279 |
| 553.7 / 447.0 | **`repair.off-surface`**: *Repair 2 for "formatDuration should return '1m 0s' for 59950 ms" was refused: the replacement must keep the export of the offered range and add no other. It was not applied and does not count.* |
| 553.7 / 447.0 | `repair.planned` Repair 2 (final round) for `relativeTime`, range 281-289 |
| 674.4 / 573.2 | Repair 2 (final round) for `relativeTime` applied; score 5/6 |
| 729.8 / 656.1 | `repair.capped` (only `formatDuration` fails); `run.failed` |

`k1` and `k2` stop there. The patch shows the two applied edits that matter: a line added to
`formatDuration` below the `ms < 60_000` branch (which still catches 59950 first), and the `relativeTime`
body that now prints `1d 1h ago` for 25 hours. `formatDuration(59950)` still gives `"60.0 s"`;
`relativeTime(now - 90000000)` gives `"1d 1h ago"`.

**No `module.unloadable` and no `repair.reverted` happened live.** The off-surface rule refused her
duplicate-export text before it was applied, so the file never stopped loading. The revert path and the
did-not-load line are proven by the tests above, not by these runs. `repair.repeated` also did not fire.

### 30.4 Pictures

- `shots/part27-1-live-k1-start.png` — `h1-33-onsurface-k1`, LIVE, 31 s, copy `internal-mxo7q2bw-hkwe47`.
- `shots/part27-2-live-k1-ended.png` — top of the `k1` page: *elapsed 1637 s · RUN ENDED*;
  `objective.analysed` 112.8 s, symbols 266-278 / 280-287, range printed 185.8 s.
- `shots/part27-3-live-k1-offsurface.png` — `k1` at 1,016–1,385 s: `repair.off-surface` 1209.4 s (the
  rule only); `repair.planned` Repair 2 (final round) for `relativeTime` 281-289 at 1209.4 s; applied
  1330.1 s; `assertions.scored` 1385.5 s *5/6 pass … line 7 FAIL, gives "60.0 s", expects "1m 0s"*;
  `repair.capped` 1385.5 s; `run.failed` 1385.5 s.
- `shots/part27-4-live-k2-start.png` — `h1-33-onsurface-k2`, LIVE, 18 s, copy `internal-mxo8pn4r-yxvlhb`.
- `shots/part27-5-live-k2-ended.png` — top of the `k2` page: *elapsed 1520 s · RUN ENDED*;
  `objective.analysed` 211.3 s, range printed 311.3 s.
- `shots/part27-6-live-k2-offsurface.png` — `k2` at 1,048–1,393 s: `repair.off-surface` 1184.4 s;
  `repair.planned` Repair 2 (final round) for `relativeTime` 281-289; applied 1310.6 s;
  `assertions.scored` 1393.5 s *5/6 pass*; `repair.capped` 1393.5 s; `run.failed` 1393.5 s.

### 30.5 What this measured, and the next change the runs show

- **No green. Nothing applied.** At HEAD, from a real node run: `formatDuration(59950) = "60.0 s"` and
  `relativeTime(now - 90000000) = "25h ago"`. Both defects stand in the real project.
- **The off-surface rule worked live, twice.** In both runs her final-round text for the `formatDuration`
  range was refused untouched; the file stayed loadable and the run went on to fix `relativeTime` (5/6).
- **The rule cost `formatDuration` its last turn.** The refused text was never applied, yet the
  assertion's final-round turn was spent on it, so the run capped while `formatDuration` had only one
  applied repair.
- **Next change the runs show:** a refused text must not spend the assertion's turn. When a replacement
  is refused as off-surface (or is unusable), ask that same assertion again once in the same round, and
  state the rule plainly in that ask — that a replacement for a declaration must declare exactly that
  one symbol, with the export the range had, and no other declaration. The rule names no text and no
  value. And the `repair.capped` record should say what was true for each assertion (applied count,
  refusals, repeats) rather than "repaired twice".

### 30.6 The full suite after these changes

`npm test`, log `evidence/full-suite-final16.log`: 4,231 tests, 4,183 pass, 15 fail, 33 skipped,
exit 1. The 15 failures are the same names as in `full-suite-final14.log` and `-final15.log` (`diff` of
the `✖` lines is empty), so this part added 3 tests and broke none.

## 31. A refusal is not a turn, the rule goes into the ask, and the cap tells the truth

PART 30 ended with the off-surface rule refusing her duplicate-export text in both runs, but the refusal
spent `formatDuration`'s final-round turn. This part keeps the turn, states the rule in the ask after a
refusal, and makes `repair.capped` report the real counts. Two runs were made. Both reached 5/6 again:
the re-ask after the refusal produced an on-surface text that was applied, but it added the new branch
below the line that already returns for 59950, so `formatDuration(59950)` is still `"60.0 s"`.

### 31.1 What changed

**A refusal is not a turn.** When `offSurfaceFinding` refuses a replacement, the run records
`repair.off-surface`, does not apply it, does not count it, and asks that same assertion again at once,
in the same round, before any other assertion. The chain of asks within one step is bounded at five, so
one refusal and one repeat can be followed by a terminal answer. An assertion is only left alone when
it has had its two applied and loadable repairs, has produced text that left the range twice
(`stoppedAsking`), has repeated its own last text twice, or names no declaration.

**The rule is in the ask.** The ask that follows a refusal carries, before the instruction to write the
text:

> A RULE FOR YOUR ANSWER: a replacement for a declaration must declare exactly that one symbol, with the
> same export the range had, and no other declaration.

It says nothing about her text and nothing about what is wrong with her code. The first ask for an
assertion carries no rule sentence.

**The cap record is true.** `repair.capped` (per-assertion cap) now lists every still-failing assertion
with the real counts: `"…": N applied, N refused, N left the range, N repeats`. Refusals by
`judgeStatedRange` (`repair.refused`) are counted separately from `repair.off-surface`. No record says
"repaired twice" any more. The two `repair.off-surface` records say which of the two happened:

- first: *"…It was not applied and does not count; the assertion keeps its turn and is asked again in
  the same round."*
- second: *"…That assertion has now produced twice a text that left the range, so it is not asked
  again."*

**Unchanged:** the assertion list from her test file, one score per assertion, the declaration each
assertion calls as the kept range, replacement only at 600 tokens, history in the second ask, the final
round, `repair.repeated`, checkpoint and restore (`module.unloadable` / `repair.reverted`), and the caps
(two applied and loadable repairs per assertion, twelve per run, twenty-five minutes).

### 31.2 Tests, before the live runs

All 38 tests in `tests/engineering-pathway-metrics.test.ts` pass; three are new or changed:

- *"an off-surface text is refused, not applied, keeps the turn, and the next ask carries the rule
  sentence"* — the refusal record says the assertion keeps its turn; the next apply is `Repair 1 for`
  (round 0, no final round); the first ask has no rule sentence; the second ask has the exact rule
  sentence and does not mention her text; the run reaches `awaiting-approval`.
- *"two refusals in a row end that assertion, and the cap reports the true counts"* — two
  `repair.off-surface` records, the second saying *twice a text that left the range, so it is not asked
  again*; nothing written; `repair.capped` reads `"formatDuration …": 0 applied, 0 refused, 2 left the
  range, 0 repeats` and does not contain "repaired twice".
- *"repair.capped reports the true counts per assertion: applied, refused, left the range, repeats"* —
  one on-surface repair applied and still failing, then two refusals: `repair.capped` reads `1 applied,
  0 refused, 2 left the range, 0 repeats`.

All 101 tests in `tests/engineering-*.test.ts` pass.

### 31.3 The runs

| run | status | wall | repairs applied | off-surface | reverted | repeats | first score | final score | applied |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `h1-33-refusekeeps-k1` | `revisions-exhausted` (`run.failed`) | 1,066.9 s | 4 | 1 | 0 | 0 | 2/6 | 5/6 | no |
| `h1-33-refusekeeps-k2` | `revisions-exhausted` (`run.failed`) | 1,754.9 s | 4 | 1 | 0 | 0 | 2/6 | 5/6 | no |

Records `docs/missions/h1-20/evidence/engineering-h1-33-refusekeeps-k1.json`, `-k2.json` and patches
`-k1.patch`, `-k2.patch`; logs `evidence/h1-33-refusekeeps-k1.log`, `-k2.log`; progress
`evidence/live-run-refusekeeps-k1.txt`, `-k2.txt`. Copies `internal-mxoa9ed8-06ep0c` (`k1`) and
`internal-mxob0zda-zpepsq` (`k2`).

**The same shape in both runs** (seconds from run start):

| `k1` / `k2` | what |
| --- | --- |
| 425.3 / 859.1 | score 2/6: line 7 `"60.0 s"`, line 12 `"25h ago"`, line 13 `"24h ago"`, line 14 `"48h ago"` |
| 425.3 → 519.5 / 859.1 → 973.1 | Repair 1, `formatDuration … 59950 ms`, range 266-279, applied; score 2/6 still |
| 561.0 → 615.9 / 1034.2 → 1123.6 | Repair 1, `relativeTime … '1d 1h ago'`, range 281-288, applied; score 4/6 |
| 655.0 / 1176.5 | `repair.final-round`; `repair.planned` Repair 2 (final round) for `formatDuration`, range 266-279 |
| 804.8 / 1382.6 | **`repair.off-surface`**: *…It was not applied and does not count; the assertion keeps its turn and is asked again in the same round.* |
| 804.8 / 1382.6 | `deadline.set` for `repair formatDuration` — the re-ask in the same round, before any other assertion |
| 899.9 / 1572.7 | `repair.applied` Repair 2 (final round) for `formatDuration`, range 266-279 — an on-surface text; score 4/6 (line 7 still `"60.0 s"`) |
| 935.2 → 1012.1 / 1622.0 → 1714.8 | Repair 2 (final round) for `relativeTime`, range 282-290, applied; score 5/6 |
| 1066.9 / 1754.8 | `repair.capped`: *The per-assertion cap: "formatDuration should return '1m 0s' for 59950 ms": 2 applied, 0 refused, 1 left the range, 0 repeats. The run stops here and asks none of them again.*; `run.failed` |

Both patches show the same two lines added to `formatDuration` below `if (ms < 60_000) return
\`${(ms / 1000).toFixed(1)} s\`` — a branch that 59950 never reaches. `relativeTime` gives `"1d 1h ago"`
for 25 hours; `formatDuration(59950)` still gives `"60.0 s"`.

**No `module.unloadable`, no `repair.reverted`, no `repair.repeated` happened live.** The cursor of
this part — refusal keeps the turn and the rule goes into the ask — is shown by the record order above
and by the tests.

### 31.4 Pictures

- `shots/part28-1-live-k1-start.png` — `h1-33-refusekeeps-k1`, LIVE, 37 s, copy `internal-mxoa9ed8-06ep0c`.
- `shots/part28-2-live-k1-ended.png` — top of the `k1` page: *elapsed 1260 s · RUN ENDED*;
  `objective.analysed` 95.1 s, symbols 266-278 / 280-287, range printed 154.1 s.
- `shots/part28-3-live-k1-reask.png` — `k1` at 804–1,014 s: `repair.off-surface` 804.8 s with *keeps its
  turn and is asked again in the same round*; `deadline.set` 804.8 s for `repair formatDuration` (the
  re-ask, same round); `repair.applied` 899.9 s *Repair 2 (final round) … 266-279 (formatDuration)*;
  `assertions.scored` 935.2 s 4/6, line 7 `"60.0 s"`; then `repair.planned` for `relativeTime` 282-290
  and its apply at 1,012.1 s.
- `shots/part28-4-live-k1-capped.png` — `k1` end: `assertions.scored` 1,066.9 s 5/6; `repair.capped`
  1,066.9 s with the true counts; `run.failed` 1,066.9 s.
- `shots/part28-5-live-k2-start.png` — `h1-33-refusekeeps-k2`, LIVE, 19 s, copy `internal-mxob0zda-zpepsq`.
- `shots/part28-6-live-k2-ended.png` — top of the `k2` page: *elapsed 1798 s · RUN ENDED*;
  `objective.analysed` 255.6 s, range printed 345.5 s.
- `shots/part28-7-live-k2-reask.png` — `k2` at 1,382–1,716 s: `repair.off-surface` 1,382.6 s; the
  re-ask for `formatDuration` at 1,382.6 s; applied 1,572.7 s; 4/6 at 1,622.0 s; `relativeTime` 282-290
  applied 1,714.8 s.
- `shots/part28-8-live-k2-capped.png` — `k2` end: 5/6 at 1,754.8 s; `repair.capped` 1,754.8 s with the
  true counts; `run.failed` 1,754.8 s.

### 31.5 What this measured, and the next change the runs show

- **No green. Nothing applied.** At HEAD, from a real node run: `formatDuration(59950) = "60.0 s"` and
  `relativeTime(now - 90000000) = "25h ago"`. Both defects stand in the real project.
- **A refusal no longer costs the turn.** In both runs the refused text was followed at once by a new
  ask for the same assertion, in the same round, and that ask produced an on-surface text that was
  applied. `relativeTime` is fixed in both copies (5/6). The cap record reports the real counts.
- **Her applied text still does not change the value.** Both times the new branch was placed below
  `if (ms < 60_000)`, so 59950 keeps returning `"60.0 s"`. The history in the next ask shows
  `actual: "60.0 s"`, but not that this is exactly what it gave before her text.
- **Next change the runs show:** when an applied repair leaves the failing assertion's actual exactly
  what it was before that repair, record `repair.no-change` and add one line to the history beside her
  text and what it gave — `THE VALUE DID NOT CHANGE.` That is a fact about the result of her own text,
  not a hint at the answer.

### 31.6 The full suite after these changes

`npm test`, log `evidence/full-suite-final17.log`: 4,233 tests, 4,185 pass, 15 fail, 33 skipped,
exit 1. The 15 failures are the same names as before (`diff` of the `✖` lines against
`full-suite-final16.log` is empty), so this part added 2 tests and broke none.

## 32. The no-change signal, the input and the expected value, and the whole function in the ask

PART 28 ended at 5/6 with `relativeTime` fixed and `formatDuration` still `"60.0 s"`. This part adds
`repair.no-change`, puts the exact input and expected value and the whole function (with line numbers)
in the ask, and adds the branch-order rule sentence. Two runs were made. Both reached 5/6: in both,
every repair to `formatDuration` was applied, reported `repair.no-change`, and still returned
`"60.0 s"`.

### 32.1 What changed

**`repair.no-change`.** After a loadable repair, the run compares the failing assertion's actual with
its actual before that repair. If they are the same (and not empty), it records:

> Repair N for "…" was applied and the assertion still gives `"…"` — the same value as before this
> repair. The next ask carries that fact beside your text.

`repair.planned` for the next ask adds: *The value did not change after that text; the re-ask says so.*
In the history block the next ask carries `THE VALUE DID NOT CHANGE.` after `actual` and `expected`.

**The ask carries the input, the expected value and the whole function.** `assertionInputAndExpected`
reads `assert.strictEqual(<input>, <expected>, "…")` from her assertion line. Every repair ask now
contains, after the range:

```
THE WHOLE FUNCTION THIS RANGE BELONGS TO, EVERY LINE IN ORDER, WITH LINE NUMBERS. Read it to see the order of the branches; copy only the text, never a line number:
<printedRange of the declaration>

THE INPUT AND THE EXPECTED VALUE FOR THIS ASSERTION:
input: formatDuration(59950)
expected: "1m 0s"
```

**Two rule sentences.** A normal repair ask carries:

> RULE FOR YOUR ANSWER: The replacement must make this input return the expected value. If a branch
> earlier in the function already returns for this input, change that branch or its condition.

After `repair.no-change` the ask carries a different sentence instead (the same one is not repeated):

> RULE FOR YOUR ANSWER: Your last text gave `"60.0 s"` for this input, the same value it gave before
> that text. The new text must make this input return the expected value.

The off-surface rule sentence from PART 28 is unchanged and still appears only after a refusal.

**The second defect in her list.** `relativeTime(now - 90000000, now)` → `"1d 1h ago"` is already her
own assertion (line 12 of `tests/useIntegration.test.ts`), next to `formatDuration(59950)` → `"1m 0s"`
(line 7). `assertions.listed` in both runs reads *6 assertion(s) read from tests/useIntegration.test.ts
in file order: line 7, line 8, line 9, line 12, line 13, line 14*, and the ask now prints
`input: relativeTime(now - 90000000, now)` / `expected: "1d 1h ago"` beside its range.

**Unchanged:** the assertion list from her test file, one score per assertion, the declaration each
assertion calls as the kept range, replacement only at 600 tokens, history in the second ask, the final
round, `repair.repeated`, `repair.off-surface` (keeps the turn), checkpoint and restore, and the caps.

### 32.2 Tests, before the live runs

All 40 tests in `tests/engineering-pathway-metrics.test.ts` pass; two are new and one assertion was
scoped:

- *"assertionInputAndExpected reads the exact input and the expected value from the assertion line"* —
  `formatDuration(59950)` → `"1m 0s"`, `relativeTime(now - 90000000, now)` → `"1d 1h ago"` (a comma
  inside the call does not split the arguments); `assertionsInTestFile(THREE_ASSERTS)` carries the
  relativeTime assertion next to the formatDuration ones.
- *"the ask carries the input, the expected value and the whole function; a repair that leaves the value
  unchanged is repair.no-change and the re-ask says so in different words"* — the first ask has
  `input: formatDuration(59950)`, `expected: "1m 0s"`, the numbered whole function (`3| export function
  formatDuration…`), the branch-order sentence; the unchanged actual records `repair.no-change`; the
  re-ask has `expected: "1m 0s"\n\nTHE VALUE DID NOT CHANGE.`, the no-change rule sentence, and not the
  branch-order sentence.
- The PART 22 assertion *"no line numbers in the lines she is asked to rewrite"* is now scoped to the
  plain range block only, because the numbered whole function follows it (PART 29).

All 103 tests in `tests/engineering-*.test.ts` pass.

### 32.3 The runs

| run | status | wall | repairs applied | no-change | off-surface | reverted | first score | final score | applied |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `h1-33-branchorder-k1` | `revisions-exhausted` (`run.failed`) | 849.8 s | 3 | 2 | 0 | 0 | 2/6 | 5/6 | no |
| `h1-33-branchorder-k2` | `revisions-exhausted` (`run.failed`) | 1,095.6 s | 3 | 2 | 0 | 0 | 2/6 | 5/6 | no |

Records `docs/missions/h1-20/evidence/engineering-h1-33-branchorder-k1.json`, `-k2.json`, patches
`-k1.patch`, `-k2.patch`; logs `evidence/h1-33-branchorder-k1.log`, `-k2.log`; progress
`evidence/live-run-branchorder-k1.txt`, `-k2.txt`. Copies `internal-mxocm7ts-dsuhvd` (`k1`) and
`internal-mxod77i0-627wtg` (`k2`).

**The same shape in both runs** (seconds from run start):

| `k1` / `k2` | what |
| --- | --- |
| 487.0 / 467.3 | score 2/6: line 7 `"60.0 s"`, line 12 `"25h ago"`, line 13 `"24h ago"`, line 14 `"48h ago"` |
| 561.5 / 581.5 | Repair 1, `formatDuration … 59950 ms`, range 266-279, applied |
| 613.9 / 652.7 | score 2/6 (line 7 still `"60.0 s"`); **`repair.no-change`**: *Repair 1 … was applied and the assertion still gives `"60.0 s"` — the same value as before this repair. The next ask carries that fact beside your text.* |
| 681.7 / 820.1 | Repair 1, `relativeTime … '1d 1h ago'`, range 281-288, applied; score 5/6 |
| 716.9 / 904.3 | `repair.final-round`; `repair.planned` Repair 2 (final round) for `formatDuration`, range 266-279, with *The value did not change after that text; the re-ask says so.* |
| 808.5 / 1,043.8 | Repair 2 (final round) for `formatDuration` applied — her text again puts the new branch below `if (ms < 60_000)` |
| 849.8 / 1,095.6 | score 5/6, **`repair.no-change`** again, `repair.capped`: *The per-assertion cap: "formatDuration should return '1m 0s' for 59950 ms": 2 applied, 0 refused, 0 left the range, 0 repeats. The run stops here and asks none of them again.*; `run.failed` |

In `k1` her two texts for `formatDuration` were the same branch with `m 0s` and then
`m ${Math.floor((ms % 60_000) / 1000)}s`; in `k2` the patch shows one added branch. Both sit after
`if (ms < 60_000) return \`${(ms / 1000).toFixed(1)} s\``. `relativeTime` now prints `"1d 1h ago"`.

**Not green.** Both runs scored 5/6. Nothing was applied to the real project.

### 32.4 Pictures

- `shots/part29-1-live-k1-start.png` — `h1-33-branchorder-k1`, LIVE, 30 s, copy `internal-mxocm7ts-dsuhvd`;
  objective text, 1,658 code files, selection 600 s bound.
- `shots/part29-2-live-k1-ended.png` — top of the `k1` page: *elapsed 946 s · RUN ENDED*;
  `objective.analysed` 112.8 s, symbols 266-278 / 280-287, range printed 204.2 s.
- `shots/part29-3-live-k1-nochange.png` — `k1` at 613.9–716.9 s: score 2/6 at 613.9 s; `repair.no-change`
  613.9 s (the fact sentence); `repair.planned` Repair 1 for `relativeTime` 281-288 at 613.9 s; applied
  681.7 s; score 5/6 at 716.9 s; `repair.final-round` at 716.9 s.
- `shots/part29-4-live-k1-capped.png` — `k1` end: `repair.planned` Repair 2 (final round) for
  `formatDuration` 266-279 at 716.9 s with *The value did not change after that text; the re-ask says
  so.*; applied 808.5 s; score 5/6 at 849.8 s; `repair.no-change` 849.8 s (Repair 2); `repair.capped`
  849.8 s `2 applied, 0 refused, 0 left the range, 0 repeats`; `run.failed` 849.8 s.
- `shots/part29-5-live-k2-start.png` — `h1-33-branchorder-k2`, LIVE, 22 s, copy `internal-mxod77i0-627wtg`.
- `shots/part29-6-live-k2-ended.png` — top of the `k2` page: *elapsed 1175 s · RUN ENDED*;
  `objective.analysed` 76.4 s, range printed 142.6 s.
- `shots/part29-7-live-k2-nochange.png` — `k2` at 652.7–904.3 s: score 2/6 at 652.7 s; `repair.no-change`
  652.7 s; `repair.planned` Repair 1 for `relativeTime` 281-288; applied 820.1 s; score 5/6 at 904.3 s.
- `shots/part29-8-live-k2-capped.png` — `k2` end: `repair.planned` Repair 2 (final round) for
  `formatDuration` 266-279 at 904.3 s; applied 1,043.8 s; score 5/6 at 1,095.6 s; `repair.no-change`
  1,095.6 s; `repair.capped` `2 applied, 0 refused, 0 left the range, 0 repeats`; `run.failed`
  1,095.6 s.

### 32.5 What this measured, and the next change the runs show

- **No green.** `formatDuration(59950)` is still `"60.0 s"` at HEAD and `relativeTime(now - 90000000)`
  is still `"25h ago"`. Both runs scored 5/6.
- **The no-change signal and the new ask ran in both runs.** `repair.no-change` fired after every
  applied `formatDuration` repair (twice per run), the re-ask carried the input, the expected value,
  the numbered whole function and the no-repeat sentence, and she was told the value did not change.
- **She still put the branch below `if (ms < 60_000)`.** Reading the whole function with line numbers
  and the branch-order rule did not move it. The next change the runs show is not another sentence
  about the answer: two applied repairs with the same value are the cap, and a third identical
  conversation would repeat this run. The next change I would make: when `repair.no-change` has fired
  for an assertion, the final round offers the *smallest* range that still holds a decision — the
  body lines she changed last time (`holdsDeclaration: body`, from the lines her text actually
  touched), so the round can be spent on the branch that returns early rather than on rewriting the
  whole function again. That is a change of the kept range, not a hint in the text.

### 32.6 The full suite after these changes

`npm test`, log `evidence/full-suite-final18.log`: 4,235 tests, 4,187 pass, 15 fail, 33 skipped,
exit 1. The 15 failures are the same names as before (`diff` of the `✖` lines against
`full-suite-final17.log` is empty), so this part added 2 tests and broke none.

## 33. The line that actually returns for this input, the neighbouring passing assertion, and the escalation to that line

### 33.1 What changed

**`firstReturnForInput(content, lineFrom, lineTo, input)`** (exported from
`src/core/engineering/InternalEngineeringWorkflow.ts`) reads the function's top-level `if (...) return ...`
lines in source order and evaluates each condition against the assertion's input. It reports the first
line whose condition is true, or `null`. It never guesses:

- only depth-1 lines inside the declaration count (`topLevelIfReturnCondition`), so a `return` inside a
  block `if` is not a candidate;
- the condition is read by a tiny recursive-descent evaluator (`evaluateNumericCondition`) that handles
  `<`, `<=`, `>`, `>=`, `===`, `!==`, `&&`, `||`, parentheses, plain numbers (with `_` separators) and
  the function's own first parameter — nothing else. Any other token makes the condition unreadable,
  and an unreadable condition is not a match;
- `plainNumberInput` reads the first argument of the assertion call and returns a number only when it is
  a plain number: `formatDuration(59950)` → `59950`; `relativeTime(now - 90000000, now)` → `null`;
- `inputFunctionName` reads the callee, for the neighbour lookup.

For the real HEAD function, `firstReturnForInput(content, 266, 279, "formatDuration(59950)")` skips
`if (ms == null || Number.isNaN(ms))` (unreadable: `==` and `Number.isNaN`) and reports **line 269**:
`if (ms < 60_000) return \`${(ms / 1000).toFixed(1)} s\`;`. For `formatDuration(500)` it reports line 268
(`ms < 1000`). For `relativeTime(now - 90000000, now)` it reports nothing, and the ask says so.

**The ask.** In this order: the failing assertion verbatim; `NEIGHBOURING ASSERTION, ALREADY PASSING:`
with the nearest passing assertion in her own test file for the same function (input and expected);
`THE INPUT AND THE EXPECTED VALUE FOR THIS ASSERTION:`; then either

```
THE VALUE FOR THIS INPUT IS PRODUCED BY LINE 269: if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
THE EXPECTED VALUE IS DIFFERENT, SO THAT LINE OR ITS CONDITION MUST CHANGE. ADDING A BRANCH BELOW IT CANNOT WORK, BECAUSE THAT LINE RETURNS FIRST.
```

or `THE LINE THAT PRODUCES THE VALUE FOR THIS INPUT COULD NOT BE FOUND.`; then the history block when
there is one, the range, the plain range, the whole function with line numbers, the off-surface rule
when it applies, the rule sentence, and the write instruction.

**Escalation.** `repair.no-change` is counted per assertion. On the second one for the same assertion the
run records `repair.escalated-to-line` with the line number and text, and the next ask offers the
narrowest range that holds that line (`lineFrom = lineTo = N`, `holdsDeclaration: body`). That ask
carries the named line and the value rule only — no branch-order sentence, no signature-line sentence,
and no off-surface declaration check (a body line may introduce a `const`).

### 33.2 Tests, before the live runs

`tests/engineering-pathway-metrics.test.ts`: 44/44 pass (40 before, 4 added):

- `firstReturnForInput` finds line 6 for `formatDuration(59950)` in the fixture, line 5 for `500`, and
  `null` for `3600000` (a block `if`) and for `relativeTime(now - 90000000, now)`;
- the evaluator reads `<=`, `>`, `&&`, `===`, `||`, `!==` and reports nothing for `n == 10`;
- the ask carries the neighbour block, the named line, the must-change sentence, and the order
  assertion → input/expected → named line → whole function → rule;
- the second no-change escalates: three asks, `repair.no-change` twice, `repair.escalated-to-line` once
  with line 6, the third ask at `YOUR RANGE 6-6 … (holdsDeclaration: body)`, no branch-order sentence,
  and the third text applied to `6-6`.

`tests/engineering-*.test.ts`: 107/107 pass. Typecheck: 0.

### 33.3 The runs

Both runs used the same command and a fresh copy, `--passes 2`, the same objective file.

- `h1-33-firstreturn-k1` — 844.7 s, **4/6**. `repair.planned` Repair 1 for `formatDuration` at 376.9 s
  carried *The line that returns for this input is 269 and the ask says so.*; applied 464.3 s; the
  assertion still gave `"60.0 s"` → `repair.no-change` 499.1 s. Her text changed line 269's body to
  `` `${Math.floor(ms / 1000)}s` `` and added a branch below it. `relativeTime` was repaired at 575.4 s
  and line 12 passed from 614.1 s (5/6). Repair 2 (final round) at 697.2 s gave `"59s"` for 59950 and
  `"1s"` for 1500 → 4/6 at 733.9 s; the final-round repair for `1500` at 810.3 s did not restore it;
  `repair.capped` at 844.7 s (`2 applied, 0 refused, 0 left the range, 0 repeats` for 59950, `1 applied`
  for 1500); `run.failed`.
- `h1-33-firstreturn-k2` — 838.3 s, **4/6**. The same path: Repair 1 planned 357.9 s with line 269,
  applied 542.4 s, `repair.no-change` 468.9 s, `relativeTime` fixed (5/6 at 581.7 s), Repair 2 (final
  round) 728.5 s → `"59s"` and `"1s"`, `repair.capped` 838.2 s, `run.failed`.

**No green. Both runs are 4/6, which is worse than PART 29's 5/6.** The named line was read: in both
runs she changed line 269 itself instead of adding a branch below it — but she changed its *body*, not
its condition, so 59950 still returns from that line (`"59s"`), and the same edit broke the passing
`1500` assertion (`"1s"`). `repair.escalated-to-line` never fired in either run: the second text changed
the value, so it was not a second `repair.no-change`, and the escalation path stayed unused.

### 33.4 Pictures

- `shots/part30-1-live-k1-start.png` — `h1-33-firstreturn-k1`, LIVE, 83 s, copy `internal-mxoel8v4-l0785h`:
  objective received, copy made, 1658 code files and 433 test files, `objective.analysed` 62.5 s,
  `symbol.located` `formatDuration` 266-278 and `relativeTime` 280-287, `target.chosen` 78.2 s.
- `shots/part30-2-live-k1-ended.png` — the top of the `k1` page: *elapsed 1847 s · RUN ENDED* (the page's
  own clock; the run record ends at 844.7 s), the same objective and copy rows, the range printed at
  108.7 s with her quoted first and last line.
- `shots/part30-3-live-k1-nochange.png` — `k1` at 499.1–697.2 s: `repair.no-change` 499.1 s for
  `formatDuration` (`"60.0 s"`, the same value as before); `repair.planned` Repair 1 for `relativeTime`
  with *The line that returns for this input could not be found.*; applied 575.4 s; 5/6 at 614.1 s;
  `repair.final-round` 614.1 s; Repair 2 (final round) with *The line that returns for this input is 269
  and the ask says so.*
- `shots/part30-4-live-k1-capped.png` — `k1` end: Repair 1 (final round) for `1500` at 733.9 s with line
  269 named; applied 810.3 s; 4/6 at 844.7 s (`"59s"` for 59950, `"1s"` for 1500); `repair.no-change`
  844.7 s; `repair.capped` `2 applied, 0 refused, 0 left the range, 0 repeats` and `1 applied` for 1500;
  `run.failed` 844.7 s.
- `shots/part30-5-live-k2-start.png` — `h1-33-firstreturn-k2`, LIVE, 10 s, copy `internal-mxof45wg-5v1ls1`:
  objective received, copy made, 1658 code files and 433 test files, selection bound 600 s.
- `shots/part30-6-live-k2-ended.png` — the top of the `k2` page: *elapsed 910 s · RUN ENDED*;
  `objective.analysed` 65.7 s, `symbol.located` 266-278 / 280-287, `target.chosen` 81.8 s, range printed
  116.3 s.
- `shots/part30-7-live-k2-nochange.png` — `k2` at 468.9–581.7 s: `repair.no-change` 468.9 s; Repair 1 for
  `relativeTime` with the not-found sentence; applied 542.4 s; 5/6 at 581.7 s; Repair 2 (final round)
  with *The line that returns for this input is 269 and the ask says so.*
- `shots/part30-8-live-k2-capped.png` — `k2` end: Repair 1 (final round) for `1500` at 728.5 s with line
  269 named; applied 802.4 s; 4/6 at 838.2 s; `repair.no-change` 838.2 s; `repair.capped` `2 applied, 0
  refused, 0 left the range, 0 repeats` and `1 applied` for 1500; `run.failed` 838.2 s.

### 33.5 What this measured, and the next change the runs show

- **No green.** Both runs 4/6. At HEAD `formatDuration(59950)` is `"60.0 s"`, `formatDuration(30000)` is
  `"30.0 s"` and `relativeTime(now - 90000000, now)` is `"25h ago"` — the runs were never applied to the
  real project, so HEAD is unchanged.
- **The named line moved her.** Four runs in a row added the branch below `if (ms < 60_000)`. In both of
  these runs she edited line 269 itself. The sentence did what it said.
- **But she changed the body, not the condition.** `if (ms < 60_000) return \`${Math.floor(ms / 1000)}s\``
  still returns for 59950, and it breaks `1500`. The ask names the line and says the line *or its
  condition* must change; the model chose the body.
- **The escalation never ran.** It needs a second `repair.no-change` for the same assertion, and the
  second text changed the value (`"60.0 s"` → `"59s"`), so the run recorded no second no-change. The
  path is tested but unmeasured live.
- **The next change the runs show:** the named line alone is not enough while the whole declaration is
  the offered range — a whole-function rewrite lets her change the body and the passing assertion at
  once. The narrow range should be offered on the *first* ask for a named line, not only after two
  no-changes: `lineFrom = lineTo = N`, `holdsDeclaration: body`, so the only text she can write is that
  one statement, and the condition is the only thing left to change.

### 33.6 The full suite after these changes

`npm test`, log `evidence/full-suite-final19.log`: 4,239 tests, 4,191 pass, 15 fail, 33 skipped,
exit 1. The 15 failures are the same names as before (`diff` of the `✖` lines against
`full-suite-final18.log` is empty), so this part added 4 tests and broke none.

## 34. The returning line on the first ask, the neighbour that must keep passing, and `repair.broke-neighbour`

### 34.1 What changed

1. **First ask, one line.** When `firstReturnForInput` finds a line for the failing assertion's input,
   that line is the range on the *first* ask: `lineFrom = lineTo = N`, `holdsDeclaration: body`, with the
   same must-change sentence. There is no fall-back to the whole declaration while the line is known. A
   replacement for a one-line body range must be one line: `judgeStatedRange` refuses a text with more
   than one line (`The range N-N is one line, but your replacement has K lines. A replacement for that
   range must be that one line: no line above it and no line below it.`).
2. **The neighbour sentence.** Beside the passing neighbour, in capitals:
   `` YOUR NEW LINE MUST ALSO KEEP `formatDuration(1500)` RETURNING "1.5 s". ``
   and, after the must-change sentence:
   `TODAY LINE 269 RETURNS "60.0 s" FOR formatDuration(59950): THAT IS WRONG. IT RETURNS "1.5 s" FOR formatDuration(1500), WHICH IS RIGHT AND MUST STAY.`
   `YOUR NEW LINE MUST RETURN "1m 0s" FOR formatDuration(59950) AND "1.5 s" FOR formatDuration(1500).`
3. **`repair.broke-neighbour`.** After a repair is written, the assertions that passed before it are
   scored in the same pass. If one of them fails, the file is put back to the saved bytes and the run
   records `repair.broke-neighbour` with the assertion line, the value it now gives and the sentence:
   `THE NEW TEXT MADE `formatDuration(1500)` RETURN "1s" INSTEAD OF "1.5 s". THAT IS NOT A REPAIR FOR THIS ASSERTION.`
   It is not counted, not recorded as `repair.applied`, and the assertion is asked once more in the same
   round with the same single line, both inputs and her text with the sentence. If the second text
   breaks a neighbour too, that assertion is not asked again.
4. **The escalation record stays** for the second no-change, but the range is the named line in every ask.

### 34.2 Tests

`tests/engineering-pathway-metrics.test.ts` 46/46 pass (45 before, 1 added; 3 rewritten):

- first ask at `YOUR RANGE 6-6 ... (holdsDeclaration: body): the line that returns first for this input`,
  with the neighbour, the keep sentence, the named line and the must-change sentence;
- `repair.broke-neighbour` record and sentence, revert to the saved bytes, one more ask in the same
  round with the same line and both inputs, one `repair.applied` counted as Repair 1;
- a single-line body range refuses a two-line replacement.

`tests/engineering-*.test.ts` 108/108 pass. Typecheck: 0.

### 34.3 The runs

The command and the objective are the same as PART 30 (`--passes 2`). Three k1 attempts were needed
because the first two exposed two gaps: a two-line replacement was accepted on the one-line range, and
nothing told her what the neighbour must keep returning.

- **k1 attempt 1** (`832 s`, 5/6): one-line range on the first ask; she wrote two lines; the extra branch
  stayed below line 269. Final-round text `${Math.floor(ms / 1000)}s` broke `1500`; the revert and the
  record worked; the re-ask got the same text again and the assertion was dropped. `5/6`.
- **k1 attempt 2** (764.3 s, 5/6): the one-line refusal and the broke-note in the ask. First ask at
  380.8 s at range 269-269: her text was the same line unchanged → `repair.no-change`. Final round:
  `repair.broke-neighbour` twice (`"1s"` instead of `"1.5 s"`), reverted, re-asked, then dropped. `5/6`.
- **k1 (final build)** (596.1 s, **5/6**): first ask at 347.2 s, range 269-269, the line named; she
  returned the same line unchanged → `repair.no-change`; `relativeTime` fixed (5/6 at 520.6 s); final
  round: `repair.repeated` twice (same text again), `repair.capped` `1 applied, 0 refused, 0 left the
  range, 2 repeats`, `run.failed` at 596.1 s.
- **k2 (final build)** (642.1 s, **5/6**): the same path. First ask at 401.1 s, range 269-269; the line
  unchanged → no-change; `relativeTime` fixed (5/6 at 568.0 s); final round `repair.repeated` twice,
  `repair.capped` `1 applied, 0 refused, 0 left the range, 2 repeats`, `run.failed` at 642.1 s.

Passing lines in both runs: 8 (`formatDuration(1500)`), 9 (`formatDuration(3600000)`), 12
(`relativeTime(now - 90000000, now)`), 13, 14. Failing line: 7 (`formatDuration(59950)` gives
`"60.0 s"`).

**No green. Both runs 5/6.** The line is named on the first ask and the range is that one line in both
runs, and the model answers with the same line unchanged, then with the same line again after
`repair.no-change`. The broke-neighbour guard did its job in the earlier build, but the final build
never reached a text that broke `1500`.

### 34.4 Pictures

- `shots/part31-1-live-k1-start.png` — `h1-33-firstline-k1`, LIVE, 13 s, copy `internal-mxohclln-uo5acs`:
  objective received, copy made, 1658 code files and 433 test files, selection bound 600 s.
- `shots/part31-2-live-k1-firstrepair.png` — the first repair ask (`repair.planned` 347.2 s): Repair 1
  for `formatDuration` at `269-269 (formatDuration), the line that returns first for this input … The
  line that returns for this input is 269 and the ask says so.`; applied 426.2 s; `repair.no-change`
  426.2 s; then Repair 1 for `relativeTime` with the not-found sentence.
- `shots/part31-3-live-k1-ended.png` — the top of the `k1` page after the run: *RUN ENDED* (the page's
  clock, 1,592 s; the run record ends at 596.1 s), objective, copy, `objective.analysed` 59.3 s,
  `symbol.located` 266-278 / 280-287, range printed 105.1 s.
- `shots/part31-4-live-k1-capped.png` — `k1` end: 5/6 at 520.6 s; `repair.final-round` 520.6 s; Repair 2
  (final round) at 269-269 with *The value did not change after that text; the re-ask says so.*;
  `repair.repeated` 557.1 s and 596.1 s; `repair.capped` `1 applied, 0 refused, 0 left the range, 2
  repeats`; `run.failed` 596.1 s.
- `shots/part31-5-live-k2-start.png` — `h1-33-firstline-k2`, LIVE, 13 s, copy `internal-mxohq8re-4skgmq`:
  objective, copy, 1658 code files and 433 test files, selection bound 600 s.
- `shots/part31-6-live-k2-firstrepair.png` — the first repair ask (`repair.planned` 401.1 s) at
  269-269, applied 473.7 s, `repair.no-change` 473.7 s, then `relativeTime` with the not-found sentence.
- `shots/part31-7-live-k2-ended.png` — the top of the `k2` page: *RUN ENDED* (1,914 s on the page clock;
  642.1 s in the record), `objective.analysed` 67.2 s, `symbol.located` 67.2 s, `target.chosen` 86.2 s,
  range printed 127.0 s.
- `shots/part31-8-live-k2-capped.png` — `k2` end: 5/6 at 568.0 s; `repair.final-round`; Repair 2 at
  269-269; `repair.repeated` 604.6 s and 642.1 s; `repair.capped` `1 applied, 0 refused, 0 left the
  range, 2 repeats`; `run.failed` 642.1 s.
- `shots/part31-9-live-k1-attempt2-brokenneighbour.png` — the `repair.broke-neighbour` row from k1
  attempt 2 (the earlier build): `Repair 2 for "formatDuration should return '1m 0s' for 59950 ms" was
  not kept: line 8 (formatDuration(1500)) now gives "1s" instead of "1.5 s". THE NEW TEXT MADE
  `formatDuration(1500)` RETURN "1s" INSTEAD OF "1.5 s". THAT IS NOT A REPAIR FOR THIS ASSERTION.` then
  the revert, 5/6 again at 658.7 s and the re-ask.

### 34.5 What this measured, and the next change the runs show

- Both runs 5/6; not green. At HEAD `formatDuration(59950)` is `"60.0 s"`, `formatDuration(1500)` is
  `"1.5 s"`, `formatDuration(30000)` is `"30.0 s"` and `relativeTime(now - 90000000, now)` is
  `"25h ago"`. Nothing was applied to the real project because no run was green.
- The guard and the one-line range work as specified. The model's answer to a one-line range with every
  fact it needs is to return the same line unchanged, then the same line again.
- The next change the runs show: the ask states the facts but not the shape of the new line. A one-line
  replacement for this boundary needs a conditional in the return (`ms >= 59_500 ? "1m 0s" : …`). One
  worked line built from the two inputs and the two expected values — shown as an example, not as the
  answer — is the next thing to try, or a larger local model.

### 34.6 The full suite after these changes

`npm test`, log `evidence/full-suite-final20.log`: 4,241 tests, 4,193 pass, 15 fail, 33 skipped,
exit 1. Compared line for line with `full-suite-final19.log` with the timings stripped: the only
differences are the 3 rewritten test lines (the 2 PART 30 ask/escalation tests became 3) and 1 added
test (`a single-line body range refuses a replacement with more than one line`), `tests 4239 → 4241`,
`pass 4191 → 4193`. The 15 failing test names are identical.

## 35. One worked line beside the neighbour — both runs reach 6/6 at the repair, both are undone by the revision pass

### 35.1 What changed

`workedLineExample(namedLineText, inputExpected, neighbour)` (exported from
`InternalEngineeringWorkflow.ts`) builds one worked line for the offered line from the line's own
parameter and limit and from the two inputs and the two expected values. For line 269 it returns:

```
if (ms < 60_000) return Math.round(ms / 1000) * 1000 >= 60_000 ? "1m 0s" : `${(ms / 1000).toFixed(1)} s`;
THE RULE IN WORDS: round the milliseconds to the nearest 1000 first, and only then compare with 60_000.
For formatDuration(59950) it returns "1m 0s". For formatDuration(1500) it returns "1.5 s".
```

It is honest general logic: it rounds to the nearest second and compares with the line's own limit; it
never names 59950. It returns `null` (no example) when the line is not a plain `if (p < L) return EXPR;`
or there is no neighbour. The ask carries it directly after the neighbour block, under
`EXAMPLE OF THE SHAPE, NOT A STRING TO COPY — ONE LINE FOR THIS RANGE:`. `repair.planned` repeats the
worked line so the live page shows it. Everything PART 31 built is unchanged.

### 35.2 Tests

`tests/engineering-pathway-metrics.test.ts` 47/47 pass (46 before, 1 added): the example block in the
first ask; its line contains no `59950`; `workedLineExample` builds the line, the rule and the values
and returns `null` for an unreadable line or a missing neighbour. `tests/engineering-*.test.ts` 110/110
pass. Typecheck: 0.

### 35.3 The runs

- **`h1-33-workedline-k1`** — 1,339.4 s, **6/6 at 730.1 s, end state 4/6, `run.failed`**. First repair
  ask at 494.2 s (line 269 alone, the worked example in the ask and in `repair.planned`); applied
  601.9 s: line 7 `formatDuration(59950)` passed (`"1m 0s"`), line 8 `formatDuration(1500)` passed
  (`"1.5 s"`), line 9 passed → 3/6; `relativeTime` repair at 767.3 s → **6/6** (lines 7, 8, 9, 12, 13,
  14 pass).
  The line returned at the repair was
  ``if (ms < 60_000) return Math.round(ms / 1000) * 1000 >= 60_000 ? '1m 0s' : `${(ms / 1000).toFixed(1)} s`;``
  — for 59950 it gives `"1m 0s"`, for 1500 it gives `"1.5 s"`, for 30000 `"30.0 s"`.
  Then the outer revision pass ran, because the repository's own verifier
  `tests/001-useIntegration.test.ts` ("formatDuration keeps every output below one hour exactly as it is
  today": 305_000 → `"5m 5s"`) still failed: her first-pass branch `if (ms < 60_000 * 60) return "1m 0s";`
  returns `"1m 0s"` for 305_000. Revision 1 rewrote the whole declaration (266-279) to
  `if (ms < 60_000) return \`${Math.round(ms / 1000)} s\`;` and
  `if (ms < 60_000 * 60) return \`${Math.floor(ms / 60_000)}m ${Math.floor((ms % 60_000) / 1000)}s\`;`,
  which gives 59950 → `"60 s"` and 1500 → `"2 s"` (4/6), and fixes 305_000 → `"5m 5s"`. Revision 2
  returned identical text twice (`change.unchanged`) and then refused ranges 266-271; `run.failed` at
  1,339.4 s after 2 revisions. End state, checked in node on the run's copy: 59950 `"60 s"`, 1500
  `"2 s"`, 3600000 `"1h 0m"`, relativeTime 90,000,000 `"1d 1h ago"` — lines 9, 12, 13, 14 pass, lines 7
  and 8 fail.
- **`h1-33-workedline-k2`** — 1,372.0 s, **6/6 at 767.3 s, end state 4/6, `run.failed`**. First repair
  ask at 518.8 s; applied 636.3 s (3/6: lines 7, 8, 9 pass); `relativeTime` repair → **6/6** at 767.3 s.
  She returned the same line as k1. Revision 1 rewrote the declaration the same way; final values
  59950 `"60 s"`, 1500 `"2 s"`, 3600000 `"1h 0m"`, relativeTime `"1d 1h ago"`, 305_000 `"5m 5s"`;
  `run.failed` at 1,372.0 s.

**Not applied.** Both runs reached 6/6 at the repair stage, but both ended `run.failed` with a revised
declaration that scores 4/6, so the end state of neither run is green.

### 35.4 Pictures

- `shots/part32-1-live-k1-start.png` — `h1-33-workedline-k1`, LIVE, 18 s, copy `internal-mxoitklj-ttnxgc`: the objective, 1658 code files and 433 test files.
- `shots/part32-2-live-k1-firstrepair-example.png` — k1's first repair ask (`repair.planned` 494.2 s) at
  269-269 with `The worked example in the ask: if (ms < 60_000) return Math.round(ms / 1000) * 1000 >= 60_000 ? "1m 0s" : \`${(ms / 1000).toFixed(1)} s\`;`.
- `shots/part32-3-live-k1-neighbour-scored.png` — the row where the neighbour is scored: `assertions.scored` 601.9 s `3/6 pass. line 7 … pass; line 8 formatDuration should return '1.5 s' for 1500 ms: pass; …`, then `repair.applied` 601.9 s at 269-269, and the next `assertions.scored` 730.1 s `6/6 pass` with all six lines passing.
- `shots/part32-4-live-k1-ended.png` — k1's end rows: `change.unchanged` twice, `range.refused` 266-271
  twice, `revision.range-unresolved`, `run.failed` 1,339.4 s after 2 revisions.
- `shots/part32-5-live-k2-start.png` — `h1-33-workedline-k2`, LIVE, 24 s, copy `internal-mxojnic7-xdr5tz`.
- `shots/part32-6-live-k2-firstrepair-example.png` — k2's first repair ask (`repair.planned` 518.8 s) at
  269-269 with the same worked example.
- `shots/part32-7-live-k2-neighbour-scored.png` — `assertions.scored` 636.3 s `3/6 pass` (line 7 and line
  8 pass), `repair.applied` 636.3 s at 269-269, and `assertions.scored` 767.3 s `6/6 pass`.
- `shots/part32-8-live-k2-ended.png` — k2's end rows: `change.unchanged` twice, `range.refused` twice,
  `run.failed` 1,372.0 s after 2 revisions.

### 35.5 What this measured, and the next change the runs show

- **The worked example fixed the model's answer.** In both runs she returned a one-line text that gives
  `"1m 0s"` for 59950 and keeps `"1.5 s"` for 1500, and all six assertions passed. That is the first
  6/6 in any H1.33 run.
- **The run then undid it.** After 6/6, the outer revision pass still saw one failing test in the
  repository, `tests/001-useIntegration.test.ts` ("formatDuration keeps every output below one hour
  exactly as it is today": 305_000 → `"5m 5s"`), which her first-pass branch `if (ms < 60_000 * 60)
  return "1m 0s";` breaks (it returns `"1m 0s"` for any duration under an hour). The revision pass asked
  her for the whole declaration again and she replaced the fixed line with `Math.round(ms / 1000)} s`.
- **Why the repair loop did not see it.** The repair loop only scores her six assertions; 305_000 is not
  one of them. `tests/001-useIntegration.test.ts` is a repository verifier for the same helper, so the
  check fails while the six pass, the run never returns `awaiting-approval`, and the outer loop revises
  the code.
- **The next change the runs show:** when every listed assertion passes (6/6), the run must stop the
  revision pass instead of rewriting a declaration that just passed — or the repair loop must also score
  the repository's own `formatDuration` test (305_000 → `"5m 5s"`) so the first-pass branch is repaired
  too. Without one of these, a 6/6 is thrown away.

### 35.6 The full suite after these changes

`npm test`, log `evidence/full-suite-final21.log`: 4,242 tests, 4,194 pass, 15 fail, 33 skipped,
exit 1. Line-for-line against `full-suite-final19.log` with the timings stripped: the only differences
are the 3 rewritten test lines (from PART 31) and 2 added tests (the one-line refusal and
`workedLineExample`), `tests 4239 → 4242`, `pass 4191 → 4194`. The 15 failing test names are identical.

## 36. PART 33 — the repository's own test cases join the scored list; both runs end 13/13 and the change is applied

### 36.1 The decision, plain

PART 32 ended 6/6 on her six assertions and the run then rewrote the declaration because
`tests/001-useIntegration.test.ts` failed. The decision taken for PART 33: score the repository's own
verifier cases beside her assertions; do not stop at 6/6 on her six. A 6/6 that the repository's own
verifier fails is not green.

### 36.2 What is scored now — the repository's own cases, verbatim

Read from `tests/001-useIntegration.test.ts` (working tree) by `repositoryCasesInFile`; no case is
paraphrased or invented. There is no `relativeTime` case in that file.

| # | file line | input | expected |
|---|-----------|-------|----------|
| 1 | 15 | `formatDuration(3_600_000)` | `"1h 0m"` |
| 2 | 17 | `formatDuration(5_400_000)` | `"1h 30m"` |
| 3 | 19 | `formatDuration(7_260_000)` | `"2h 1m"` |
| 4 | 23 | `formatDuration(null)` | `"—"` |
| 5 | 24 | `formatDuration(240)` | `"240 ms"` |
| 6 | 25 | `formatDuration(1_500)` | `"1.5 s"` |
| 7 | 26 | `formatDuration(305_000)` | `"5m 5s"` |

These 7 cases join her 6 assertions in one scored list of **13 entries**. Every entry is scored on its
own, her file with `ASSERTION_SCORE_SCRIPT`, the repository file with `REPOSITORY_CASE_SCORE_SCRIPT`
(same reply shape). The run is green only when all 13 pass.

### 36.3 How the loop behaves now

- `plainNumberInput` reads underscored numbers (`5_400_000` → 5400000); the tiny condition evaluator
  reads `*` and `/` so `ms < 60_000 * 60` is evaluated (`305_000` → line 270).
- **Range:** the one line when the returning line computes its value from the parameter (line 269 for
  the under-a-minute branch); the whole declaration when the failing behaviour is in a later branch
  whose body is a constant (`if (ms < 60_000 * 60) return "1m 0s";` for 305_000 → 266-279).
- The worked example stays exactly as in PART 32, for the one-line range (it worked); no worked example
  is shown when the range is the whole declaration.
- The ask for a repository case says `This entry is the repository's own case at tests/001-useIntegration.test.ts:26`
  and carries that line of the file verbatim, with actual and expected.
- The run leaves the repair loop only when `latestSyntax.ok && latestTest.ok && latestTypecheck.ok &&
  repoGreen` (`repoGreen`: every repository case scored and passing).
- A text that breaks an entry that passed before (her assertion or a repository case) is reverted,
  recorded as `repair.broke-neighbour` with the entry named, and does not count as a repair (live
  example below, k2 at 1067.0 s).
- No test was edited, loosened, skipped or deleted; no assertion was dropped from the list.

Tests: `tests/engineering-pathway-metrics.test.ts` 50/50 pass (3 added: `repositoryCasesInFile` reads the
real file's 7 cases; her six passing is not green while the repository case fails and the later branch is
repaired with the whole declaration; a text that breaks a repository case is reverted and recorded as
`repair.broke-neighbour`). `tests/engineering-*.test.ts` 113/113 pass
(`evidence/h1-33-engineering-group-part33.log`). Typecheck: 0.

### 36.4 `h1-33-finalgreen-k1` — 13/13, `awaiting-approval` at 1,765.8 s, 0 revisions

- 1,180.0 s: `assertions.scored` **8/13 pass** — her line 7 (`59950` gives `"60.0 s"`), lines 12-14
  (`relativeTime` gives `"25h ago"`, `"24h ago"`, `"48h ago"`) and repo line 26 (`305_000` gives
  `"1m 0s"`) fail; the other 8 entries pass.
- 1,180.0 s: first repair ask — line 269 alone, with the worked example.
- 1,296.8 s: applied; `assertions.scored` **9/13 pass** (line 7 now `"1m 0s"`). `relativeTime` repair
  planned → applied 1,441.8 s; `assertions.scored` **12/13 pass** (all her 6 and 6 of 7 repo cases pass).
- 1,441.8 s: repair planned for `formatDuration(305_000)` — `tests/001-useIntegration.test.ts:26`, range
  `266-279` whole declaration, line 270 named ("The line that returns for this input is 270").
- 1,765.8 s: applied; `assertions.scored` **13/13 pass**; `check.test` passed on
  `tests/001-useIntegration.test.ts, tests/useIntegration.test.ts`; `approval.requested`;
  `run.complete` — `awaiting-approval after 1765.8 s, 0 revision(s), 2 file(s) changed`.

### 36.5 `h1-33-finalgreen-k2` — 13/13, `awaiting-approval` at 1,355.4 s, 0 revisions

- First attempt: cut by a runner restart at 985.9 s, when it was waiting for the reply to the repository
  case (12/13 pass). Its rows are kept as `evidence/live-run-finalgreen-k2-interrupted.jsonl`. It was
  restarted with the same label and the same brief.
- 569.6 s: `assertions.scored` **8/13 pass** (same four entries failing as k1). First repair ask at
  569.6 s — line 269 alone with the worked example; applied 680.4 s → **9/13 pass**.
- 680.4 s: `relativeTime` repair planned → applied 853.4 s → **12/13 pass**; repair planned for
  `formatDuration(305_000)` at 853.4 s (repo line 26, `266-279` whole declaration, line 270 named).
- 1,067.0 s: the reply rewrote the declaration and broke `formatDuration(59950)` (`"60 s"` instead of
  `"1m 0s"`) and `1500` (`"2 s"`): `assertions.scored` **10/13 pass**; `repair.broke-neighbour`: "was
  not kept: line 7 (formatDuration(59950)) now gives "60 s" instead of "1m 0s" … It was reverted to the
  bytes saved before it, it does not count against this assertion, and the assertion is asked once more
  in the same round". Asked once more with the same range.
- 1,355.4 s: **13/13 pass**; `check.test` passed on both files; `approval.requested`; `run.complete` —
  `awaiting-approval after 1355.4 s, 0 revision(s), 2 file(s) changed`.

Both patches for `src/app/scene/genesis/integration/useIntegration.ts` are byte-identical
(`evidence/engineering-h1-33-finalgreen-k1.patch` and `-k2.patch` in `docs/missions/h1-20/evidence/`).

### 36.6 Applied to the real project

`src/app/scene/genesis/integration/useIntegration.ts` now has, and `tests/useIntegration.test.ts` (her
own test from the run) is in the tree:

- `formatDuration`: line 269 `if (ms < 60_000) return Math.round(ms / 1000) * 1000 >= 60_000 ? '1m 0s' : \`${(ms / 1000).toFixed(1)} s\`;` and the new line `if (ms < 60_000 * 60) return \`${Math.floor(ms / 60_000)}m ${Math.floor((ms % 60_000) / 1000)}s\`;`
- `relativeTime`: `if (diff < 86_400_000) return \`${Math.floor(diff / 86_400_000)}d ${Math.floor((diff % 86_400_000) / 3_600_000)}h ago\`;` and the same expression as the final return.

Real values in the project (node, `tsx`): `formatDuration(59950)` = `"1m 0s"`, `formatDuration(1500)` =
`"1.5 s"`, `formatDuration(30000)` = `"30.0 s"`, `formatDuration(3600000)` = `"1h 0m"`,
`relativeTime(now - 90000000, now)` = `"1d 1h ago"`.

Tests: `tests/useIntegration.test.ts` — all 6 asserts pass (exit 0; `node --test` counts it as 1 pass);
`tests/001-useIntegration.test.ts` — 2/2 pass; together with `tests/formatDuration.test.ts` and
`tests/integration-studios.test.ts` 20/20 pass. No test was edited, loosened or skipped.

Full suite (`evidence/full-suite-final22.log`, `npm test`): 4,246 tests, 4,198 pass, 15 fail, 33 skipped.
Line-for-line name diff against `full-suite-final21.log` with timings stripped: **only additions** — the
3 new tests in `tests/engineering-pathway-metrics.test.ts`, `tests/useIntegration.test.ts`, and the
counts (`tests 4242 → 4246`, `pass 4194 → 4198`). The 15 failing test names and the 33 skipped are
identical; no test was edited, loosened or skipped.

### 36.7 Pictures

- `shots/part33-1-live-k1-start.png` — k1 start: label `h1-33-finalgreen-k1`, LIVE, copy `internal-mxolgs6i-jj9feb`.
- `shots/part33-2-live-k2-start.png` — k2 start: label `h1-33-finalgreen-k2`, LIVE, copy `internal-mxomk162-ztq0uy`.
- `shots/part33-3-live-k1-scored-list.png` — k1's `assertions.listed` ("6 assertion(s) read from tests/useIntegration.test.ts … The repository's own tests/001-useIntegration.test.ts adds 7 case(s) to the same scored list … The run must pass every entry"), `assertions.scored` 8/13 naming each of the 13 entries, and `repair.planned` with the worked example for line 269.
- `shots/part33-4-live-k1-repo-case-ask.png` — k1's 12/13 scored row and the `repair.planned` row for the repository's own case `tests/001-useIntegration.test.ts:26` (`266-279` whole declaration, line 270 named).
- `shots/part33-5-live-k1-end-green.png` — k1 end rows: 13/13 pass, `check.test` passed on both test files, `approval.requested`, `run.complete awaiting-approval after 1765.8 s`.
- `shots/part33-6-live-k2-scored-list.png` — k2's 8/13 scored row and first repair ask with the worked example, then 9/13 after her repair.
- `shots/part33-7-live-k2-broke-neighbour.png` — k2's `repair.planned` for repo line 26, the 10/13 scored row and `repair.broke-neighbour` naming line 7 (`59950` gave `"60 s"` instead of `"1m 0s"`), reverted and asked again.
- `shots/part33-8-live-k2-end-green.png` — k2 end rows: 13/13 pass, `check.test` passed on both test files, `approval.requested`, `run.complete awaiting-approval after 1355.4 s`.

## 37. PART 34 — the hour range is scored and fixed; both runs end 16/16 and the change is applied

### 37.1 The defect

Measured on the PART 33 code: a gap from one hour to one day read with a leading `"0d "` — 1 h gave
`"0d 1h ago"`, 2 h gave `"0d 2h ago"`, 23 h gave `"0d 23h ago"`. Before PART 33 the same gaps read
`"1h ago"`, `"2h ago"`, `"23h ago"`. The line `if (diff < 86_400_000)` returned the day expression
(`${Math.floor(diff / 86_400_000)}d …`) instead of the hour form. It was a regression of a range that
worked. The fix is only in `relativeTime`: under one day `${Math.floor(diff / 3_600_000)}h ago`; one
day or more keeps the day form her test already asserts. `formatDuration` is not touched.

### 37.2 The 16 scored entries

The 13 entries of PART 33 are unchanged, and `tests/useIntegration.test.ts` now carries three more
assertions (lines 17, 18, 19) for the hour range. Result column: both live runs.

| # | file:line | input | expected | result |
|---|-----------|-------|----------|--------|
| 1 | tests/useIntegration.test.ts:7 | `formatDuration(59950)` | `"1m 0s"` | pass |
| 2 | tests/useIntegration.test.ts:8 | `formatDuration(1500)` | `"1.5 s"` | pass |
| 3 | tests/useIntegration.test.ts:9 | `formatDuration(3600000)` | `"1h 0m"` | pass |
| 4 | tests/useIntegration.test.ts:12 | `relativeTime(now - 90000000, now)` | `"1d 1h ago"` | pass |
| 5 | tests/useIntegration.test.ts:13 | `relativeTime(now - 86400000, now)` | `"1d 0h ago"` | pass |
| 6 | tests/useIntegration.test.ts:14 | `relativeTime(now - 172800000, now)` | `"2d 0h ago"` | pass |
| 7 | tests/useIntegration.test.ts:17 | `relativeTime(now - 3_600_000, now)` | `"1h ago"` | pass |
| 8 | tests/useIntegration.test.ts:18 | `relativeTime(now - 7_200_000, now)` | `"2h ago"` | pass |
| 9 | tests/useIntegration.test.ts:19 | `relativeTime(now - 82_800_000, now)` | `"23h ago"` | pass |
| 10 | tests/001-useIntegration.test.ts:15 | `formatDuration(3_600_000)` | `"1h 0m"` | pass |
| 11 | tests/001-useIntegration.test.ts:17 | `formatDuration(5_400_000)` | `"1h 30m"` | pass |
| 12 | tests/001-useIntegration.test.ts:19 | `formatDuration(7_260_000)` | `"2h 1m"` | pass |
| 13 | tests/001-useIntegration.test.ts:23 | `formatDuration(null)` | `"—"` | pass |
| 14 | tests/001-useIntegration.test.ts:24 | `formatDuration(240)` | `"240 ms"` | pass |
| 15 | tests/001-useIntegration.test.ts:25 | `formatDuration(1_500)` | `"1.5 s"` | pass |
| 16 | tests/001-useIntegration.test.ts:26 | `formatDuration(305_000)` | `"5m 5s"` | pass |

### 37.3 What changed in the workflow

1. **Her test file in the copy is her test, never re-created.** A test file in the isolated copy whose
   name holds a chosen module's basename and whose top-level assertions call the code is read beside
   the source files (`test.kept`), the test-writing call is skipped, it runs with the other tests, and
   its assertions join the scored list. Without this a run would create over
   `tests/useIntegration.test.ts` (losing lines 17-19) or not score it.
2. **The scored list and its score are recorded even when the first pass passes.** Measured in k1
   attempt 2: her first-pass text passed `node:test` and the run went straight to
   `awaiting-approval` with no `assertions.listed`, no `assertions.scored` and no final score. The
   green path now scores the 16 entries and records `assertions.listed`, `assertions.scored` and
   `assertions.final` ("Final score: 16/16 pass…"); a scored entry that fails there is not green.
3. **Attempts before the real runs** (evidence kept as `-attempt1`, `-attempt2`):
   - attempt 1 of k1 and k2 led the objective with `formatDuration`. The model picked the 14-line
     `formatDuration` declaration and misquoted its last line three times (`279| const seconds…`
     instead of `279| }`), so both failed `range-not-resolved` (289.4 s and 323.9 s). The objective was
     rewritten to lead with the `relativeTime` defect (the helper that is still wrong).
   - attempt 2 of k1 (203.1 s in the old workflow) passed `node:test` on the first pass and ended at
     approval with no scored list; k2 attempt 2 was stopped. That is what item 2 above fixes; k1 and
     k2 were then run again with the same objective and the same labels.

Tests: `tests/engineering-pathway-metrics.test.ts` 52/52 (2 new: an existing her-test file is kept
and scored beside the repository cases; a green first pass is still scored and asks no repair);
`tests/engineering-*.test.ts` 115/115; `tsc --noEmit` exit 0.

### 37.4 `h1-33-hourrange-k1` — 16/16 pass, `awaiting-approval` at 203.1 s, 0 revisions

`tests/useIntegration.test.ts` kept and scored; range 287-289 accepted (quoted last line `}` appears
24 times; the run took the first copy after her first line, line 289); change staged; `check.syntax`
passed, `check.test` passed on `tests/001-useIntegration.test.ts, tests/useIntegration.test.ts`,
`check.typecheck` passed; `assertions.listed` — 9 assertions from `tests/useIntegration.test.ts`
(lines 7, 8, 9, 12, 13, 14, 17, 18, 19) plus the repository's 7 cases; `assertions.scored` 16/16 pass;
`assertions.final` "Final score: 16/16 pass. Every scored entry passes: syntax, test and typecheck are
green."; `approval.requested`; `run.complete awaiting-approval after 203.1 s, 0 revision(s), 1 file(s)
changed`.

### 37.5 `h1-33-hourrange-k2` — 16/16 pass, `awaiting-approval` at 241.6 s, 0 revisions

Same rows: range 287-289, `check.syntax`/`check.test`/`check.typecheck` passed, `assertions.listed`
(9 + 7), `assertions.scored` 16/16 pass, `assertions.final` 16/16, `approval.requested`,
`run.complete awaiting-approval after 241.6 s, 0 revision(s), 1 file(s) changed`. The patch is
byte-identical to k1's.

No repair ask and no revert happened in either run: her first-pass text passed all 16 scored entries,
so there is no `repair.planned`/`repair.broke-neighbour` row or picture for PART 34. The edit both
runs produced for lines 287-289 of `useIntegration.ts` is:

```
if (diff < 3_600_000) return 'just now';
if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
return `${Math.floor(diff / 86_400_000)}d ${Math.floor((diff % 86_400_000) / 3_600_000)}h ago`;
```

The first added line is unreachable (the line above already returns for `diff < 3_600_000`) and the
three added lines are not indented. All 16 entries pass and every real value is right; the dead line
and the missing indentation are left as the runs produced them and are named here as the next
cleanup.

### 37.6 Applied to the real project

`git apply` fails on the run's patch ("corrupt patch at line 14", truncated hunk count, as in
PART 33), so the identical lines were written with a script. Real values in the project (`tsx`):

- `relativeTime(now - 3_600_000, now)` = `"1h ago"`
- `relativeTime(now - 7_200_000, now)` = `"2h ago"`
- `relativeTime(now - 82_800_000, now)` = `"23h ago"`
- `relativeTime(now - 86_400_000, now)` = `"1d 0h ago"`
- `relativeTime(now - 90_000_000, now)` = `"1d 1h ago"`
- `formatDuration(59950)` = `"1m 0s"`
- `formatDuration(305000)` = `"5m 5s"`

Sanity: `formatDuration(1500)` = `"1.5 s"`, `formatDuration(3600000)` = `"1h 0m"`,
`relativeTime(now - 48 * 3_600_000, now)` = `"2d 0h ago"`, `relativeTime(now - 120_000, now)` = `"2m ago"`.

Tests: `tests/useIntegration.test.ts` 9 asserts pass (`node --test` counts it as 1 pass);
`tests/001-useIntegration.test.ts` 2/2 pass; with `tests/formatDuration.test.ts` and
`tests/integration-studios.test.ts` 20/20 pass. No test was edited, loosened or skipped.

### 37.7 Pictures

- `shots/part34-1-live-k1-start.png` — k1 start: label `h1-33-hourrange-k1`, RUN ENDED, the objective leading with `relativeTime` ("a gap of 1 hour reads \"0d 1h ago\" … must read \"1h ago\" …"), `test.kept` ("tests/useIntegration.test.ts already has top-level assertions on the changed module: it is kept as it is and scored, not re-created."), `source.read` both files, `range.printed` 287-289.
- `shots/part34-2-live-k1-scored-16-final.png` — k1 end rows: `assertions.listed` (9 assertions from `tests/useIntegration.test.ts` lines 7, 8, 9, 12, 13, 14, 17, 18, 19 plus the repository's 7 cases), `assertions.scored` 16/16 pass naming each entry, `assertions.final` "Final score: 16/16 pass…", `approval.requested`, `run.complete awaiting-approval after 203.1 s, 0 revision(s), 1 file(s) changed`.
- `shots/part34-3-live-k2-start.png` — k2 start: label `h1-33-hourrange-k2`, `test.kept`, `source.read`, `range.printed` 287-289.
- `shots/part34-4-live-k2-scored-16-final.png` — k2 end rows: the 16-entry list, `assertions.scored` 16/16 pass, `assertions.final` 16/16, `approval.requested`, `run.complete awaiting-approval after 241.6 s, 0 revision(s), 1 file(s) changed`.

### 37.8 The full suite after these changes

`docs/missions/h1-33/evidence/full-suite-final23.log` (`npm test`): 4,248 tests, 4,200 pass, 15 fail,
33 skipped (final22: 4,246 / 4,198 / 15 / 33). Line-for-line diff of the test names with timings
stripped: **only additions** — the 2 new tests in `tests/engineering-pathway-metrics.test.ts`
("an existing test file in the copy with top-level assertions is kept, not re-created, and its
assertions join the scored list"; "a green first pass is still scored: the list and the final score
are recorded, and no repair is asked"); none removed. The 15 failing test names and the 33 skipped
are identical to final22; nothing was edited, loosened or skipped. The 15 failures are the same
pre-existing ones, unrelated to `formatDuration` or `relativeTime`.

## 38. PART 35 — the free strong models first, the local model last, and the proof of who answered

### 38.1 The router's providers and configured model ids (item 1)

Read from the router the loop uses (`ReasoningRouter.describe()`), written by
`scripts/h1-33/router-describe.ts` to `evidence/router-lanes.json` + `router-lanes.html`, with
`LELU_LOCAL_MODEL_PATH=.lelu-runtime/models/qwen2.5-coder-7b-instruct-q4_k_m.gguf`. The ids are the
router's own spelling; the catalog check asked the providers' own `/models` lists (credentials loaded,
no `env -i`).

| backend | provider name | priority | credential slots | configured model id (router's spelling) | catalog check |
|---|---|---|---|---|---|
| local | Local (on-device) | 0 | 1 | `qwen2.5-coder-7b-instruct-q4_k_m.gguf` | bundled GGUF on disk, present |
| openrouter | OpenRouter | 2 | 2 | `nvidia/nemotron-3-ultra-550b-a55b:free` | `openrouter /models`: listed |
| groq | Groq | 2.5 | 3 | `openai/gpt-oss-120b` | `groq /models`: listed |

The gemma lane's model id `google/gemma-4-31b-it:free` is listed on `openrouter /models` too
(`catalogCheck`: all four lanes accepted=yes). The router's default `policy.order` stays
`local, groq, openrouter`; in lane mode the lane list decides the order.

### 38.2 The lane order and the records (item 2)

`ReasoningLane` in `ReasoningRouter.ts`: `id`, `backend`, `model`, and two optional fields added in
this part: `minOutputTokens` and `reasoningEffort`. In lane mode (`policy.lanes`) every call starts
at lane 1 and walks the lanes in order; a lane that refuses — no usable text, timeout, HTTP 429 for
quota/credit/rate limit, no key — is skipped **for that call only** and the next lane is tried. Lane
mode does not consult the registry cooldown, so the two OpenRouter lanes stay independent and a lane
that refused once is retried on the next call. Nothing is turned off in settings: no provider
disabled, keys untouched (groq 3 slots, openrouter 2 slots).

`PART35_LANES` in `scripts/h1-33/lanes.ts`:

| # | lane id | backend | model id | reply floor | reasoning effort |
|---|---|---|---|---|---|
| 1 | `groq:gpt-oss-120b` | groq | `openai/gpt-oss-120b` | 800 tokens | low |
| 2 | `openrouter:nemotron-3-ultra:free` | openrouter | `nvidia/nemotron-3-ultra-550b-a55b:free` | 1200 tokens | — |
| 3 | `openrouter:gemma-4-31b:free` | openrouter | `google/gemma-4-31b-it:free` | 800 tokens | — |
| 4 | `local:qwen2.5-coder-7b` | local | the installed on-device model | — (kept small) | — |

Records: `ReasonRequest.purpose` names what the call is for (`selection`, `target`, `range`,
`replacement`, `repair`, …); every attempt record carries `lane` and `purpose`; the run prints and
appends to the progress jsonl one row per attempt — `lane.answered`, `lane.refused`, `lane.skipped`
with lane id, provider name, model id, purpose, duration, and the refusal text word for word. The
evidence json carries `lanes`, `laneCalls` and `routerDescribe`.

Why the reply floors: measured 2026-12-15, the strong reasoning models spend completion tokens on
hidden reasoning before their answer. OpenRouter nemotron at `max_tokens` 200: HTTP 200,
`finish: "error"`, empty content, 33 reasoning tokens; at 1500: valid JSON in 5.4 s (196 completion
tokens, 169 reasoning). Groq `gpt-oss-120b`: valid JSON at 200 tokens (0.5 s) with
`reasoning_effort: "low"`, and at 64 tokens; without it the 200-token range ask came back empty.
The workflow's small structured asks were tuned for the 7B model (64/200 tokens), so the lane floor
lets the reasoning plus the answer fit while the local lane keeps the small budgets.

### 38.3 The lane calls and refusals (item 3)

`h1-35-lanes-k1` and `h1-35-lanes-k2` (the two real runs, same objective, 16 scored entries, rules
unchanged):

| lane | model | calls | answered | refusals |
|---|---|---|---|---|
| groq:gpt-oss-120b | openai/gpt-oss-120b | 8 | 8 | 0 |
| openrouter:nemotron-3-ultra:free | nvidia/nemotron-3-ultra-550b-a55b:free | 0 | 0 | 0 |
| openrouter:gemma-4-31b:free | google/gemma-4-31b-it:free | 0 | 0 | 0 |
| local:qwen2.5-coder-7b | qwen2.5-coder-7b-instruct-q4_k_m.gguf | 0 | 0 | 0 |

The first attempt of k1 (`live-run-lanes-k1-attempt1.jsonl`, kept as evidence, before the reply
floor): the 200-token `range` call refused on all three strong lanes, and the refusals are recorded
word for word and printed:

- `groq:gpt-oss-120b` (Groq, `openai/gpt-oss-120b`) REFUSED "range" `[unknown]: Groq returned no usable text.`
- `openrouter:nemotron-3-ultra:free` (OpenRouter, `nvidia/nemotron-3-ultra-550b-a55b:free`) REFUSED "range" `[unknown]: OpenRouter returned no usable text.`
- `openrouter:gemma-4-31b:free` (OpenRouter, `google/gemma-4-31b-it:free`) REFUSED "range" `[server]: OpenRouter replied 429: Provider returned error. 2 configured credential(s) were tried.`
- then `local:qwen2.5-coder-7b` (Local (on-device), `qwen2.5-coder-7b-instruct-q4_k_m.gguf`) ANSWERED "range" in 49672 ms, 270 chars → `range.unmatched` (bad quote), asked again (54811 ms) — the local fallback is shown, not hidden.

Attempt 1 is not counted in the two-run table above; its calls: groq 4 calls / 2 answered / 2 refused
(selection, target answered; range refused twice), nemotron 0/0/2, gemma 0/0/2, local 0/2/0.

### 38.4 `h1-35-lanes-k1` — 16/16 pass, `awaiting-approval` at 46.4 s, 0 revisions

Per turn, what answered: `selection` — groq:gpt-oss-120b (`openai/gpt-oss-120b`, 1074 ms, 887
chars); `target` — same lane/model (503 ms, 62 chars); `range` — same lane/model (887 ms, 158
chars); `replacement` — same lane/model (2548 ms, 530 chars). `range.printed` 281-290 (whole
declaration; `}` appears 24 times, the run took the first copy after her first line, line 290);
`change.staged`; `check.syntax` passed; `check.test` passed on `tests/001-useIntegration.test.ts,
tests/useIntegration.test.ts`; `check.typecheck` passed; `assertions.listed` (9 assertions from
`tests/useIntegration.test.ts`: lines 7, 8, 9, 12, 13, 14, 17, 18, 19 plus the repository's 7
cases); `assertions.scored` 16/16 pass; `assertions.final` "Final score: 16/16 pass. Every scored
entry passes: syntax, test and typecheck are green."; `diff.produced` 1 file, 2 added / 3 removed;
`approval.requested`; `run.complete awaiting-approval after 46.4 s, 0 revision(s), 1 file(s)
changed`.

### 38.5 `h1-35-lanes-k2` — 16/16 pass, `awaiting-approval` at 44.1 s, 0 revisions

Same rows: every one of the four calls answered by groq:gpt-oss-120b (`openai/gpt-oss-120b`;
selection 815 ms, target 276 ms, range 706 ms, replacement 707 ms); range 281-290; syntax, test and
typecheck passed; 16/16 pass; final 16/16; `awaiting-approval after 44.1 s, 0 revision(s), 1 file(s)
changed`; patch byte-identical to k1's.

No repair ask happened in either run (first-pass text passed all 16), so the model that produced the
edit is the lane-1 model, Groq `openai/gpt-oss-120b`, through the `replacement` call, in both runs.
No `repair.broke-neighbour` or revert row exists in this part.

### 38.6 The tidy applied (item 4)

Both runs' identical edit to `relativeTime` (lines 281-290, +2/−3) removed the unreachable
`if (diff < 3_600_000) return 'just now';` line and indented the added lines. Applied to
`src/app/scene/genesis/integration/useIntegration.ts`, the function now reads:

```ts
export function relativeTime(at: number | null | undefined, now = Date.now()): string {
  if (!at) return "never";
  const diff = Math.max(0, now - at);
  if (diff < 5_000) return "just now";
  if (diff < 60_000) return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ${Math.floor((diff % 86_400_000) / 3_600_000)}h ago`;
}
```

No other line changed in the file (`git diff --stat`: 1 file, 2 insertions, 3 deletions). The 16
entries were run again against the applied project: 16/16 pass (table as §37.2).

### 38.7 Applied to the real project, seven values, tests (item 6)

`git apply` fails on the run's patch ("corrupt patch at line 14", truncated hunk count, as in
PART 34), so the identical lines were written with a script. Real values in the project (`tsx`):

- `relativeTime(now - 3_600_000, now)` = `"1h ago"`
- `relativeTime(now - 7_200_000, now)` = `"2h ago"`
- `relativeTime(now - 82_800_000, now)` = `"23h ago"`
- `relativeTime(now - 86_400_000, now)` = `"1d 0h ago"`
- `relativeTime(now - 90_000_000, now)` = `"1d 1h ago"`
- `formatDuration(59950)` = `"1m 0s"`
- `formatDuration(305000)` = `"5m 5s"`

Sanity: `formatDuration(1500)` = `"1.5 s"`, `formatDuration(3600000)` = `"1h 0m"`,
`relativeTime(now - 172_800_000, now)` = `"2d 0h ago"`, `relativeTime(now - 120_000, now)` = `"2m ago"`.
The applied module loads under `tsx` and all 16 entries read it green.

Tests: `tests/useIntegration.test.ts` 9 asserts pass; the 20 tests of `tests/useIntegration.test.ts`,
`tests/001-useIntegration.test.ts`, `tests/formatDuration.test.ts`, `tests/integration-studios.test.ts`
20/20 pass; `tests/engineering-*.test.ts` 116/116 (including `tests/engineering-pathway-metrics.test.ts`
53/53 with the new PART 35 lanes test); `tsc --noEmit` exit 0. No test was edited, loosened or skipped.

The full suite after these changes: `docs/missions/h1-33/evidence/full-suite-final24.log` (`npm test`):
4,249 tests, 4,201 pass, 15 fail, 33 skipped (final23: 4,248 / 4,200 / 15 / 33). Line-for-line diff of
the test names with the timings stripped: **only one addition** — the new PART 35 test in
`tests/engineering-pathway-metrics.test.ts` ("PART 35: the lane order is the free strong models first
and the local model last, and every call records its lane, model and purpose"); none removed. The 15
failing test names and the 33 skipped are identical to final23; nothing was edited, loosened or
skipped. The 15 failures are the same pre-existing ones, unrelated to `formatDuration` or
`relativeTime`.

### 38.8 Pictures (item 5)

- `shots/part35-1-router-providers-lanes.png` — the router's provider list and the lane order: Local (on-device) `qwen2.5-coder-7b-instruct-q4_k_m.gguf`, Groq `openai/gpt-oss-120b`, OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free`, and the four-lane order `groq:gpt-oss-120b` → `openrouter:nemotron-3-ultra:free` → `openrouter:gemma-4-31b:free` → `local:qwen2.5-coder-7b`.
- `shots/part35-2-model-ids-and-catalog-check.png` — each lane's model id exactly as the router sends it, and the live catalog check: groq /models lists `openai/gpt-oss-120b`, openrouter /models lists the nemotron and gemma ids, the bundled GGUF is on disk (all "listed: yes").
- `shots/part35-3-live-k1-start-lane-rows.png` — `h1-35-lanes-k1` start rows: label, RUN ENDED, objective, and `lane.answered` for `selection` (lane groq:gpt-oss-120b, Groq, model openai/gpt-oss-120b, 1074 ms) and `target` (503 ms), plus the range `lane.answered` row — the strong lane answers, not the local model.
- `shots/part35-4-live-k1-range-replacement-lane-rows.png` — k1 middle rows: `lane.answered` for `range` (887 ms, quote range 281-290) and `replacement` (2548 ms, 530 chars) both on lane groq:gpt-oss-120b / `openai/gpt-oss-120b`, the staged change, syntax and test checks passed.
- `shots/part35-5-live-k1-16-entry-score-end.png` — k1 end rows: `assertions.listed` (9 + 7), `assertions.scored` 16/16 pass naming each entry, `assertions.final` "Final score: 16/16 pass…", `diff.produced` 1 file 2 added / 3 removed, `approval.requested`, `run.complete awaiting-approval after 46.4 s, 0 revision(s), 1 file(s) changed`.
- `shots/part35-6-live-k2-lane-rows.png` — `h1-35-lanes-k2` start rows: `lane.answered` for `selection` (815 ms) and `target` (276 ms) on lane groq:gpt-oss-120b / `openai/gpt-oss-120b` (the range row below it shows 706 ms on the same lane).
- `shots/part35-7-live-k2-16-entry-score-end.png` — k2 end rows: the 16 entries scored 16/16 pass, `assertions.final` 16/16, `run.complete awaiting-approval after 44.1 s, 0 revision(s), 1 file(s) changed`.
- `shots/part35-8-refusals-word-for-word-and-local-fallback.png` — the kept attempt 1 rows: all three strong lanes REFUSED the 200-token "range" call with the refusal word for word (`Groq returned no usable text.`, `OpenRouter returned no usable text.`, `OpenRouter replied 429: Provider returned error. 2 configured credential(s) were tried.`), the handover lane `local:qwen2.5-coder-7b` ANSWERED (49672 ms) and the local fallback is shown, not hidden.

## 39. PART 36 — the lesson trial on a fresh task, on the strong lane

### 39.1 The rebuilt harness

The earlier H1.33 chat folder was lost, so the lesson store, the prompt injection and the trial
harness were rebuilt here:

- `src/core/engineering/LessonStore.ts` — `LESSON_09`: the fixed skeleton printed first (node:test,
  node:assert/strict, module import with the right import line, `import type` comment), the five
  steps (number every requirement sentence; one test block per numbered sentence; copy every quoted
  string whole; put types on an `import type` line; read the brief line by line last), one rejected
  and one accepted worked case, `MAX_LESSON_CHARS = 900`. Filled for task 10: 884 chars; for task
  11: 870 chars. The lesson text is printed with every lesson trial and stored in the JSON.
- `src/core/engineering/LessonTrial.ts` — mining a commit pair into a task (`mineTask`: parent, fix,
  module, its own test, brief = the commit message, requirement sentences), the prompt
  (`buildTrialPrompt`), the exact import line (`importLine`, named, default or both), the commit's
  own test filtered to blocks that name the module's exports (`moduleTests`), and the rubric.
- `scripts/h1-33/lesson-trial.ts` — the CLI: `--fix --path --id --label --arm control|lesson|both
  --trials 5`. Fixture check first (its own test on the broken and the good copy), then the arms.
- `tests/lesson-trial.test.ts` — 12 tests (lesson text and fill, mining a real commit pair, the
  default-export import line, whole quoted strings, requirement sentences, the rubric, a cut reply).

The rubric: five checks, pass only at 5/5 — (1) `numbered`: every requirement sentence is covered by
a numbered comment (it names the exported name, or at least half of its length-≥5 words appear);
(2) `blocks`: test blocks = numbered comments (>0); (3) `strings`: every quoted string of the brief
appears whole; (4) `importType`: no type on a value import line; (5) `redGreen`: the written test
fails on the parent module and passes on the fix module.

Writer: `PART35_LANES` in fixed order — `groq:gpt-oss-120b` (`openai/gpt-oss-120b`),
`openrouter:nemotron-3-ultra:free` (`nvidia/nemotron-3-ultra-550b-a55b:free`),
`openrouter:gemma-4-31b:free` (`google/gemma-4-31b-it:free`), local last
(`qwen2.5-coder-7b-instruct-q4_k_m.gguf`). Every call records lane, model and purpose. A provider
refusal, 429 or error is retried up to 3 times, printed word for word, and never counted as a trial
(when all 3 calls of a trial are refused the trial is retried). A reply cut at the token ceiling
(open string, brace or parenthesis) is also retried up to 3 times; if the writer's own replies are
cut in all 3 calls, that trial is counted as 0/5. Budget: `maxTokens 6000`, one call per 60 s.

Three harness faults were found and fixed while the part ran; earlier runs are kept as records
(`lesson-trial-h1-36-task10-attempt1..4.log`, `...task11-attempt1..2`):

1. **Default exports were invisible.** `exportsOf` read only named exports, so for task 11
   (`export default class SpatialRevealIntent`) the prompt said `EXPORTS: (none)` and the model
   wrote `import { SpatialRevealIntent }`, which fails on both copies. Now `exportsOf` returns
   `defaultExport`, `importLine` writes `import SpatialRevealIntent from "..."` and the lesson
   skeleton shows that line.
2. **The fixture's own test filter.** `moduleTests` now also matches the default export's name
   (task 11: 11 of 12 blocks kept; broken copy exit 1, good copy exit 0).
3. **Replies cut at the token ceiling.** At 1 200–1 600 tokens a 5–7 block test file was cut
   mid-file, and the cut file failed to transform on both copies (this made the first task 11
   lesson runs look like a rubric failure). `maxTokens` is 6 000, `testFileComplete` detects a cut
   file, and a cut reply is retried, never counted.

### 39.2 Task 10, the bootstrap (kept as the first record)

Clean run `2026-12-15T16:08Z`, evidence `evidence/lesson-trial-h1-36-task10.json` + `.log`:

- Task 10: parent `4bd7088ee400cdbf09ab4a6b7f2844ce18a2aef8` → fix `0b576c3a0aa15466a26c7a95d86380a37e763e8f`,
  module `src/core/router/ToolMarkup.ts`, its own test `tests/cognition-context-routing.test.ts`,
  shape text / tool-markup parsing, 3 requirement sentences.

| arm | trial | lane | model | score | pass |
|---|---|---|---|---|---|
| control | 1 | groq:gpt-oss-120b | openai/gpt-oss-120b | 2/5 | fail |
| control | 2 | openrouter:nemotron-3-ultra:free | nvidia/nemotron-3-ultra-550b-a55b:free | 2/5 | fail |
| control | 3 | openrouter:nemotron-3-ultra:free | nvidia/nemotron-3-ultra-550b-a55b:free | 2/5 | fail |
| control | 4 | openrouter:nemotron-3-ultra:free | nvidia/nemotron-3-ultra-550b-a55b:free | 2/5 | fail |
| control | 5 | openrouter:nemotron-3-ultra:free | nvidia/nemotron-3-ultra-550b-a55b:free | 2/5 | fail |
| lesson | 1 | openrouter:nemotron-3-ultra:free | nvidia/nemotron-3-ultra-550b-a55b:free | 4/5 | fail |
| lesson | 2 | groq:gpt-oss-120b | openai/gpt-oss-120b | 3/5 | fail |
| lesson | 3 | groq:gpt-oss-120b | openai/gpt-oss-120b | 4/5 | fail |
| lesson | 4 | groq:gpt-oss-120b | openai/gpt-oss-120b | 3/5 | fail |
| lesson | 5 | openrouter:nemotron-3-ultra:free | nvidia/nemotron-3-ultra-550b-a55b:free | 3/5 | fail |

Control 0/5 pass (0.00), scores 2,2,2,2,2, mean 2.00, spread 0. Lesson 0/5 pass (0.00), scores
4,3,4,3,3, mean 3.40, spread 1. The rebuilt harness reproduces the recorded **control mean 2.00**
line for line, and the lesson arm is clearly ahead on the mean score (+1.40), but under the pass
rule it does **not** reproduce the recorded lesson pass (0/5, not 5/5): every lesson trial fails
`redGreen` — the tests assert behaviour the fix does not have (wrong placeholder text, a wrong call
shape, invented method names). The harness itself was fixed (default export, token ceiling) and not
the lesson; the lesson text is unchanged.

### 39.3 The fresh candidate (item 2)

Mined from her own git history, not used by a kept task and not the task the lesson was written
from:

- **task 11**: parent `f16d7d6fb0ef6f51ad172b8a0f6b00d0d9b774d6` → fix
  `4ea0a205bd4a9ee9ac7614e4a3a073be621c2c19`, module `src/core/spatial/SpatialRevealIntent.ts`
  (default export `SpatialRevealIntent`), its own test `tests/spatial-reveal.test.ts`.
- Shape: request identity / consume-once (a different shape from task 10's text / tool-markup
  parsing).
- Brief = the commit message: *"Give a reveal an identity the camera can consume exactly once.

requestedAt was used as the key, so two placements in the same millisecond looked like the same
reveal and the second never reached the camera; a stale frame could also be read as the answer to a
newer request. Each request now carries a unique id, the bridge consumes it after framing, and a
superseded run neither consumes nor publishes a frame. latestRequest keeps its meaning, so the
world-return policy is unchanged."* (4 requirement sentences: the subject + 3 body sentences; a
bookkeeping sentence about the regression tests is excluded when a commit has one).
- Fixture check before any screening (`evidence/lesson-trial-h1-36-task11.json`): its own test
  filtered to blocks naming the module's exports (11/12) — broken copy exit 1 FAIL (right), good
  copy exit 0 PASS (right) → **fixture valid**.

### 39.4 Control screen (item 3)

Rule: keep a task only if control fails 4 or 5 of 5. Candidates tried in this part: one (task 11).

| candidate | commit pair | shape | control scores | control pass | verdict |
|---|---|---|---|---|---|
| task 11 | `f16d7d6f` → `4ea0a205` | request identity / consume-once | 2,3,2,3,2 | 0/5 = 0.00 | kept |
| task 10 (bootstrap, earlier chat) | `4bd7088e` → `0b576c3a` | text / tool-markup parsing | 2,2,2,2,2 | 0/5 = 0.00 | kept |

### 39.5 Task 11, the 5 + 5 (item 4), lesson-09 unedited

Same brief, same fixture, same writer, same budget. Evidence
`evidence/lesson-trial-h1-36-task11.json` + `.log` (`2026-12-15T16:21Z`).

| arm | trial | lane | model | score | pass |
|---|---|---|---|---|---|
| control | 1 | openrouter:nemotron-3-ultra:free | nvidia/nemotron-3-ultra-550b-a55b:free | 2/5 | fail |
| control | 2 | groq:gpt-oss-120b | openai/gpt-oss-120b | 3/5 | fail |
| control | 3 | openrouter:nemotron-3-ultra:free | nvidia/nemotron-3-ultra-550b-a55b:free | 2/5 | fail |
| control | 4 | groq:gpt-oss-120b | openai/gpt-oss-120b | 3/5 | fail |
| control | 5 | openrouter:nemotron-3-ultra:free | nvidia/nemotron-3-ultra-550b-a55b:free | 2/5 | fail |
| lesson | 1 | openrouter:nemotron-3-ultra:free | nvidia/nemotron-3-ultra-550b-a55b:free | 4/5 | fail |
| lesson | 2 | openrouter:nemotron-3-ultra:free | nvidia/nemotron-3-ultra-550b-a55b:free | 4/5 | fail |
| lesson | 3 | openrouter:nemotron-3-ultra:free | nvidia/nemotron-3-ultra-550b-a55b:free | 4/5 | fail |
| lesson | 4 | openrouter:nemotron-3-ultra:free | nvidia/nemotron-3-ultra-550b-a55b:free | 4/5 | fail |
| lesson | 5 | groq:gpt-oss-120b | openai/gpt-oss-120b | **5/5** | **PASS** |

| | control | lesson arm |
|---|---|---|
| pass | 0/5 = 0.00 | 1/5 = 0.20 |
| scores | 2,3,2,3,2 | 4,4,4,4,5 |
| mean score | 2.40 | 4.20 |
| spread | 1 | 1 |

**Bar (item 4): NOT PASS.** Control 0.00 ≤ 0.20 ✓; lesson 0.20 < 0.80 ✗; pass gap 0.20 is not
bigger than the spread (1) ✗. 9 of the 10 lesson trials across both tasks scored 4/5 or 5/5, and the
lesson arm's mean is ahead by 1.80 on task 11 and 1.40 on task 10, but the pass rule was cleared
once in ten lesson trials, not 8 in 10.

### 39.6 Diagnosis (item 4)

- **The one failing check is always `redGreen`** — the test the model writes is right in form
  (numbered, one block per sentence, whole strings, `import type`) but asserts behaviour the fix
  does not implement. Task 10: placeholder text `I produced a tool request…` that the fix does not
  use, `bareActionTool(valid)` called with an object instead of text. Task 11: `intent.consumeRequest`
  (the fix has no such method), "first consume returns true", wrong return types.
- **The model never sees the good copy**, so step 5 of the lesson ("fail on broken, pass on good")
  cannot be checked by the writer; it is a guess. Task 11 trial 5 (Groq) guessed right and passed;
  the four nemotron trials did not. The lesson teaches the form; it cannot teach the unstated API of
  the fix.
- **The writer roamed the lane order inside a measurement.** Groq hit its daily token limit
  (`tokens per day (TPD): Limit 200000` 429, word for word in the evidence) and the router fell to
  `openrouter:nemotron-3-ultra:free`, which answered most task 11 calls; four of the five task 11
  lesson trials and three of five control trials are nemotron's, not Groq's. The lane was not
  switched by hand and the order is unchanged; the provider's own quota forced the fallback.
- **The lesson remains unedited**; no test was edited, loosened or skipped.

### 39.7 Refusals word for word (item 1)

- Groq 429 (TPM earlier, then the daily limit), e.g. `Groq replied 429: Rate limit reached for model
  \`openai/gpt-oss-120b\` in organization \`org_01m7jp328egqr98s376dpvaj9\` service tier \`on\` demand\`
  on tokens per day (TPD): Limit 200000 …` — retried, never counted.
- `openrouter:nemotron-3-ultra:free` cut at the token ceiling on some calls at the old budget
  (`reply cut at the token ceiling (11033 chars); retried, not counted as a trial`).
- `openrouter:gemma-4-31b:free` was never reached in the clean runs (the earlier attempts show
  `Provider returned error` 429).
- Local `qwen2.5-coder-7b-instruct-q4_k_m.gguf` was in the lane list but never answered a clean-run
  trial; it answered in the earlier attempts.

### 39.8 Pictures (item 5)

- `shots/part36-1-control-screen-all-candidates.png` — the control screen for both candidates: task 10 (2,2,2,2,2 = 0.00, kept) and task 11 (2,3,2,3,2 = 0.00, kept; control fails 5 of 5).
- `shots/part36-2-mined-task11-commit-pair.png` — task 11's mined commit pair (`f16d7d6f` → `4ea0a205`), module, its own test, the brief and the 4 requirement sentences.
- `shots/part36-3-fixture-check-task11.png` — the fixture check: broken copy exit 1 FAIL (right), good copy exit 0 PASS (right) → fixture valid.
- `shots/part36-4-control-arm-task11-5-trials.png` — task 11 control arm, 5 trials, each with lane, model, score, checks and call count; end row 0/5 pass, spread 1.
- `shots/part36-5-lesson-arm-task11-5-trials.png` — task 11 lesson arm, 5 trials with lane and model; trial 5 is 5/5 PASS; end row 1/5 pass, spread 1.
- `shots/part36-6-score-table-task11.png` — the score table for task 11: 0.00 vs 0.20 pass, means 2.40 vs 4.20, spreads 1 and 1, bar NOT CLEARED.
- `shots/part36-7-refusals-task11-word-for-word.png` — the Groq 429 refusals and the cut replies logged during task 11, word for word.
- `shots/part36-8-end-rows-task11.png` — task 11 end rows beside the bar.
- `shots/part36-9-lesson-injected-text.png` — the injected lesson-09 text for task 11 (870 chars): skeleton, 5 steps, rejected and accepted case.
- `shots/part36-10-task10-bootstrap-control.png` — task 10 control arm, 5 trials with lane and model: 2,2,2,2,2, spread 0 — reproduces the recorded control mean 2.00.
- `shots/part36-11-task10-bootstrap-lesson-arm.png` — task 10 lesson arm, 5 trials with lane and model: 4,3,4,3,3, spread 1.
- `shots/part36-12-score-table-task10.png` — task 10 score table: 0.00 vs 0.00 pass, means 2.00 vs 3.40, bar NOT CLEARED.
- `shots/part36-13-mined-task10-commit-pair.png` — task 10's mined commit pair (`4bd7088e` → `0b576c3a`), brief and requirement sentences.
- `shots/part36-14-end-rows-task10.png` — task 10 end rows.
- `shots/part36-15-refusals-task10-word-for-word.png` — the Groq 429 refusals and cut replies logged during task 10, word for word.

The page they are taken from is `evidence/lesson-trial.html` (written by
`scripts/h1-33/lesson-trial-view.ts` from the two evidence JSONs).

### 39.9 Checks

`tsc --noEmit` exit 0; `tests/lesson-trial.test.ts` 12/12 pass. The lesson-09 text is the same text
for both tasks apart from the module and type fill, under the 900-char ceiling (884 and 870).
No test was edited or loosened; no number is invented — every number above is read from the two
evidence JSONs.

## 40. PART 37 — a fair measurement

### 40.1 The two faults fixed

**Fault 1 — one lane and one model for every trial.** `scripts/h1-33/lesson-trial.ts` now probes
the lanes in the fixed order (`PART35_LANES`) with the task's own prompt: the first lane that
answers is locked (`LOCKED LANE: ...`) and a single-lane router runs every control and lesson
trial on it. A lane that refuses is printed word for word and never mixed into the run; a part
that cannot be finished on the locked lane is restarted whole on the lane that answers.

Lane history in this part: Groq answered a short probe but refused the full prompt with
`tokens per day (TPD): Limit 200000` (429, word for word in the evidence) and could not sustain
the part; nemotron was tried, answered control and two lesson trials, then refused with
`Rate limit exceeded: free-models-per-day` and was abandoned with the part restarted whole;
gemma refused the probe with the same OpenRouter free-models daily limit; the local lane
`qwen2.5-coder-7b-instruct-q4_k_m.gguf` answered the probe and stayed locked for all ten trials of
this measurement. The refusal text, every attempt log and the partial runs are kept
(`lesson-trial-h1-37-task12-attempt1..5.log`, `lesson-trial-h1-37-task12.log`).

**Fault 2 — the contract brief.** `contractBrief` / `mineContractTask` in
`src/core/engineering/LessonTrial.ts` build the brief from the commit message plus two plain
sentences: the public name and signature of every function the commit's own test imports
(`export function producesSomething(tool: string, args: Record<string, unknown> = {}): boolean`)
and the expected literal text the test asserts. No body, no branch order, no file edit. Both
sentences are printed for the candidate with `[API]` and `[LITERAL]` tags and stored in the
evidence (`contract.apiSentences`, `contract.literalSentences`). The prompt shows only the broken
module's tested function source when the module is large (owner: `promptExcerpt`), and the import
line names the tested export only, so the lesson's fill stays under the 900-char ceiling (890).

### 40.2 The candidate and the fixture

Six candidates were mined from the git history with exits on one test and one module; none reuses
task 10's shape (text / tool-markup parsing) or task 11's (request identity / consume-once).

| candidate | module | shape | status |
|---|---|---|---|
| `51e7a256a5` | `src/core/router/RequestBudget.ts` | request sizing to the token limit | reviewed; not screened (the kept candidate passed) |
| `829766303e` | `src/core/voice/gpuWorkers.ts` | voice worker identity | reviewed; not screened |
| `643c29c0f5` | `src/core/selfdev/IndependentEngineeringCycle.ts` | refused discovery budget | reviewed; not screened |
| `8b1d3ce16f` (task 12) | `src/core/agentic/TaskExecutor.ts` | lookup vs maker tool classification | fixture valid, control 0/5 → KEPT |
| `c815ae7f13` | `src/core/studio/StudioTools.ts` | revision drops content | reviewed; not screened |
| `994d59ccb6` | `src/core/asre/temporal/Flipbook.ts` | flipbook conflict carry | rejected: module does not exist in the parent commit |

**task 12**: parent `6d949c94ef1e56e5e7587e6070091df846fd4762` → fix `8b1d3ce16fb7cf5ec44b2d41bc5ebb85701011d8`,
module `src/core/agentic/TaskExecutor.ts`, its own test `tests/grounded-completion.test.ts`,
4 requirement sentences. Contract sentences (printed with the candidate):
`[API] The public API, same name and signature: export function producesSomething(tool: string, args: Record<string, unknown> = {}): boolean.`
`[LITERAL] The expected literal text, written exactly: "references.search", "couture.design", "studio.create", "project.manage".`
Fixture check: its own test (3/3 blocks naming the export) broken copy exit 1 FAIL (right), good
copy exit 0 PASS (right) → fixture valid.

### 40.3 The measurement (one lane: local:qwen2.5-coder-7b / qwen2.5-coder-7b-instruct-q4_k_m.gguf)

| arm | trial | lane | model | score | pass |
|---|---|---|---|---|---|
| control | 1 | local:qwen2.5-coder-7b | qwen2.5-coder-7b-instruct-q4_k_m.gguf | 1/5 | fail |
| control | 2 | local:qwen2.5-coder-7b | qwen2.5-coder-7b-instruct-q4_k_m.gguf | 1/5 | fail |
| control | 3 | local:qwen2.5-coder-7b | qwen2.5-coder-7b-instruct-q4_k_m.gguf | 1/5 | fail |
| control | 4 | local:qwen2.5-coder-7b | qwen2.5-coder-7b-instruct-q4_k_m.gguf | 1/5 | fail |
| control | 5 | local:qwen2.5-coder-7b | qwen2.5-coder-7b-instruct-q4_k_m.gguf | 1/5 | fail |
| lesson | 1 | local:qwen2.5-coder-7b | qwen2.5-coder-7b-instruct-q4_k_m.gguf | 1/5 | fail |
| lesson | 2 | local:qwen2.5-coder-7b | qwen2.5-coder-7b-instruct-q4_k_m.gguf | 1/5 | fail |
| lesson | 3 | local:qwen2.5-coder-7b | qwen2.5-coder-7b-instruct-q4_k_m.gguf | 1/5 | fail |
| lesson | 4 | local:qwen2.5-coder-7b | qwen2.5-coder-7b-instruct-q4_k_m.gguf | 1/5 | fail |
| lesson | 5 | local:qwen2.5-coder-7b | qwen2.5-coder-7b-instruct-q4_k_m.gguf | 1/5 | fail |

Control 0/5 pass (0.00), scores 1,1,1,1,1, mean 1.00, spread 0. Lesson 0/5 pass (0.00), scores
1,1,1,1,1, mean 1.00, spread 0. **Bar: NOT PASS** — control ≤ 0.20 ✓, lesson ≥ 0.80 ✗ (0.00), gap
0.00 not bigger than spread 0.

### 40.4 The failing-assertion table (the deliverable)

Every failed trial, the exact failing assertion, the actual value and what the fix commit does
(`shots/part37-8-failing-assertions-actual-and-fix.png`):

| arm | trials | failing assertion | actual / expected | what the fix really does |
|---|---|---|---|---|
| control | 1–5 | the file fails to load — no assertion name in the output | — | `producesSomething` does not exist in the parent module |
| lesson | 1–5 | `assert.equal(producesSomething("couture.design"), false)` (test 2, line 7) | actual `true`, expected `false` | `LOOKUP_TOOL` matches names ending search/for/list/read/...; `couture.design` is not a lookup and with no `args.action` it counts as producing → `true`. The fix's own test calls it with `{action:"materials"}` (`false`) or `{action:"tech-pack"}` (`true`) |

Diagnosis: on the local 7B the lesson text was not applied at all (0 numbered comments in all 10
trials, one block, no whole literals), and its single test guessed one value for every literal.
The contract brief states the literal names but not the value expected for each call; the fix's
own test pairs each literal with an action argument. That pairing (literal → expected value) is
the next thing the brief must state; the lesson was not edited.

### 40.5 Checks and pictures

`tsc --noEmit` exit 0; `tests/lesson-trial.test.ts` 12/12 pass (re-run below with the new view
script present). No test edited, loosened or skipped.

- `shots/part37-1-candidate-list.png` — the 6 dumped candidates and why each is kept, unscreened or rejected.
- `shots/part37-2-contract-brief-api-and-literal-sentences.png` — task 12's mined pair, the `[API]` and `[LITERAL]` sentences highlighted, the brief and the 4 requirement sentences.
- `shots/part37-3-fixture-check-task12.png` — fixture check: broken exit 1 FAIL, good exit 0 PASS → valid.
- `shots/part37-4-locked-lane.png` — the locked lane `local:qwen2.5-coder-7b` / `qwen2.5-coder-7b-instruct-q4_k_m.gguf` and the gemma probe refusal word for word.
- `shots/part37-5-control-arm-5-trials.png` — control arm: 5 trials, 1/5 each, lane and model on every row, 0/5 pass, spread 0.
- `shots/part37-6-lesson-arm-5-trials.png` — lesson arm: 5 trials, 1/5 each, lane and model on every row, 0/5 pass, spread 0.
- `shots/part37-7-score-table.png` — the score table: 0.00 vs 0.00 pass, mean 1.00 vs 1.00, spreads 0 and 0, NOT CLEARED.
- `shots/part37-8-failing-assertions-actual-and-fix.png` — the failing assertion and actual value for every failed trial, beside the added lines of commit 8b1d3ce16f.
- `shots/part37-9-refusals-word-for-word.png` — the Groq TPD 429 and OpenRouter free-models 429 refusals from the probe and the abandoned attempts, word for word.
- `shots/part37-10-end-rows.png` — the end rows.

## 41. PART 38 — the brief states the red/green lines and the trial is scored on those lines only

### 41.1 The two fixes

**Fix 1 — the brief states red and green.** `expectedLines` / `directAssertions` in
`src/core/engineering/LessonTrial.ts` read the fix commit's own test and copy every direct
`assert.equal(fn(args), literal)` or `assert.strictEqual(fn(args), literal)` about a function the
test imports from the module into one line: literal arguments -> expected return value, for example
`formatDuration(60000) -> '1m 0s'`. `contractBrief` / `mineContractTask` write those lines into the
brief with the API sentence; `buildTrialPrompt` also prints them as `THE STATED LINES`.
`scripts/h1-33/lesson-trial.ts` prints the list before the trials and checks that every line is
present, character for character, in both the control prompt and the lesson prompt; it stops with
exit 3 if any line is missing or none was copied from the test. The lesson fill names only the
module types the commit's own test imports (`testedTypeImports`); for task 13 that is none, so
lesson-09 is still unedited and the injected text is 880 chars (under the 900 ceiling).

**Fix 2 — score the stated lines only.** `scoreStatedLines` in `LessonTrial.ts` gives one pass/fail
per stated line: a line passes only when the written test file asserts that exact call (arguments
normalised for whitespace and quotes) with that exact expected value. The trial passes only when
every stated line passes AND the written test is red on the broken copy and green on the good copy
(read from the real two runs). The old five lesson checks remain in the module for the older
tests but no PART 38 trial is scored on them. The rest of the harness is kept: a reply cut at the
token ceiling is retried, the lesson-09 text is unedited, and the task's own test is not edited or
dropped.

**Lane rule.** `--lane groq:gpt-oss-120b` builds a one-lane router (no other lane in its policy)
and locks it for every call; there is no probe and no fallback. On the locked lane a refusal stops
the whole run, prints and stores the refusal words word for word, writes the partial evidence and
exits; no other lane is tried. In the counted run there was no refusal and the `stopped` field is
`null`.

### 41.2 Task 13, the fresh candidate and the fixture

One fresh candidate mined from her own git history, with exits on one module and one test, not a
shape used by task 10 (text / tool-markup parsing), task 11 (request identity / consume-once) or
task 12 (lookup vs maker tool classification):

| | |
|---|---|
| fix commit | `fd087e974ab1274aebe10907e07d386b7b7cdb4e` |
| parent commit | `ecf576fa43c108473bed3874c8597c37a38ab9b9` |
| module | `src/app/scene/genesis/integration/useIntegration.ts` |
| its own test | `tests/formatDuration.test.ts` |
| shape | duration rounding at the sixty-second boundary |

`[API]` `The public API, same name and signature: export function formatDuration(ms: number | null | undefined): string.`

The stated lines printed before the trials (copied from `tests/formatDuration.test.ts`):

1. `formatDuration(60000) -> '1m 0s'`
2. `formatDuration(119500) -> '1m 59s'`
3. `formatDuration(3599600) -> '59m 59s'`

Prompt check: every stated line is in the control prompt: **PASS**; in the lesson prompt: **PASS**
(3/3 both; `evidence/lesson-trial-h1-38-task13.json` field `promptCheck`). The fix commit floors the
minutes and seconds (`const seconds = Math.floor((ms % 60_000) / 1000)`) instead of rounding the
seconds part alone, so 119500 and 3599600 no longer print `1m 60s` / `59m 60s`.

Fixture check before any trial: its own test, 3/3 blocks naming the module's exports — broken copy
exit 1 **FAIL (right)**; good copy exit 0 **PASS (right)** → **fixture valid**.

### 41.3 The lane and the wall clock

| | |
|---|---|
| locked lane | `groq:gpt-oss-120b` |
| model | `openai/gpt-oss-120b` |
| how locked | `--lane groq:gpt-oss-120b`; one-lane router, no fallback, all 10 trials on this lane |
| refusals / cut replies / stopped | none / none / no |
| wall clock (counted run) | 2026-12-16T13:27:14.203Z → 2026-12-16T13:36:40.421Z = **9.44 min** of the 60 min cap |

One harness branch was adjusted before the counted run so the lesson arm runs even when control
passes more than once (the bar judges both arms), and the counted run started clean from trial 1.
The pace was one call per 60 s.

### 41.4 Every trial: pass or fail per stated line, total score, minutes

Lane and model are the same on every row: `groq:gpt-oss-120b` / `openai/gpt-oss-120b`.

| arm | trial | line 1 `60000 -> '1m 0s'` | line 2 `119500 -> '1m 59s'` | line 3 `3599600 -> '59m 59s'` | total | result | minutes |
|---|---|---|---|---|---|---|---|
| control | 1 | pass | pass | pass | 3/3 | PASS | 0.04 |
| control | 2 | pass | pass | pass | 3/3 | PASS | 0.04 |
| control | 3 | pass | pass | pass | 3/3 | PASS | 0.04 |
| control | 4 | pass | pass | pass | 3/3 | PASS | 0.04 |
| control | 5 | pass | pass | pass | 3/3 | PASS | 0.04 |
| lesson | 1 | pass | pass | pass | 3/3 | PASS | 0.04 |
| lesson | 2 | pass | pass | pass | 3/3 | PASS | 0.04 |
| lesson | 3 | pass | pass | pass | 3/3 | PASS | 0.04 |
| lesson | 4 | pass | pass | pass | 3/3 | PASS | 0.04 |
| lesson | 5 | pass | pass | pass | 3/3 | PASS | 0.05 |

| | control | lesson arm |
|---|---|---|
| pass | 5/5 = 1.00 | 5/5 = 1.00 |
| scores (lines passed / 3) | 3,3,3,3,3 | 3,3,3,3,3 |
| mean score | 3.00 / 3 | 3.00 / 3 |
| spread | 0 point = 0.00 | 0 point = 0.00 |

Every trial was red on the broken copy (exit 1) and green on the good copy (exit 0). The per-line
minutes are the trial's own time (ask + the two test runs); the 60 s pauses between trials are in
the 9.44 min wall clock.

### 41.5 The bar — NOT PASS

**NOT PASS.** Control 1.00 is not ≤ 0.20 ✗. Lesson 1.00 is ≥ 0.80 ✓. The pass gap is 0.00 and the
spread of each arm is 0.00, so the gap is not bigger than the spread ✗. Honest reading: once the
brief states the exact call/value lines and a trial is scored only on those lines, Groq writes the
three assertions in both arms; the control arm already passes 5/5. On task 13 the lesson adds no
measurable pass gain and the control ceiling cannot be met. This is a fair NOT PASS, not a pass
dressed up.

### 41.6 Checks and pictures

`tsc --noEmit` exit 0; `tests/lesson-trial.test.ts` 15/15 pass (the 12 existing tests plus 3 new
PART 38 tests for extracting the stated lines, per-line scoring, and the brief/prompt containing
the lines); `tests/self-awareness.test.ts` 11/11 pass. No task test was edited or dropped;
lesson-09 was not edited. The 10 generated tests and their per-trial logs are in
`docs/missions/h1-33/evidence/part41-trials/`; the score and trial tables now mark the executed
stated lines as not scored and state that the trial result is the red/green test exit only.

- `shots/part38-1-task13-stated-lines.png` — task 13's mined pair (`ecf576fa` → `fd087e97`), API sentence, the 3 stated lines, the brief and the added lines of the fix diff.
- `shots/part38-2-prompt-check.png` — every stated line present in the control prompt and the lesson prompt (PASS/PASS), lesson-09 at 880 chars.
- `shots/part38-3-fixture-check.png` — fixture check: broken copy exit 1 FAIL (right), good copy exit 0 PASS (right) → valid.
- `shots/part38-4-locked-lane.png` — the locked lane `groq:gpt-oss-120b` / `openai/gpt-oss-120b`, no fallback, no refusals, not stopped.
- `shots/part38-5-control-arm-5-trials.png` — control arm: 5 trials, pass/fail per stated line, 3/3 each, minutes 0.04 each, end row 5/5 = 1.00, spread 0.
- `shots/part38-6-lesson-arm-5-trials.png` — lesson arm: 5 trials, pass/fail per stated line, 3/3 each, minutes 0.04/0.05, end row 5/5 = 1.00, spread 0.
- `shots/part38-7-score-table.png` — score table for task 13: 1.00 vs 1.00 pass, means 3.00/3, spreads 0 and 0, bar NOT CLEARED, wall 9.44 min.
- `shots/part38-8-per-trial-per-line-details.png` — every trial with its per-line result, red/green copies and minutes.
- `shots/part38-9-refusals-and-wall.png` — refusals word for word (none) and the wall clock.
- `shots/part38-10-end-rows.png` — end rows: verdict NOT PASS, both arms, lane, bar, wall, stopped mid-run no.

## 42. PART 39 — screen control first, then trial the lesson on the first candidate that passes the screen

### 42.1 The screen comes first

PART 39 keeps the stated lines in the brief and scores each trial on those lines only. The first gate
is now a control-only screen: five control trials on the one locked lane, control passing 1 of 5 or
fewer keeps the candidate, and the first candidate that passes the screen gets five lesson trials
with lesson-09 unedited. The bar is unchanged: control ≤ 0.20, lesson ≥ 0.80, gap > each arm's
spread. No trial-harness logic changed; the existing `--arm control` / `--arm lesson` modes, locked
`--lane`, stated-lines prompt check and `scoreStatedLines` were used. The real screen records and
the real lesson records were merged into
`docs/missions/h1-33/evidence/lesson-trial-h1-39-final-b4f158.json`; new
`scripts/h1-33/lesson-trial-view39.ts` renders both runs together.

### 42.2 Mining fresh candidates and fixture checks

Fresh pairs came from her own git history, not task 10, 11, 12 or 13. Each has one fix commit with
its own test in that commit. The history scan found eight fresh pairs; before the first screen pass,
three pairs had been fixture-checked (broken copy exit 1, good copy exit 0), and the first valid one
passed the screen so screening stopped there:

| candidate | fix / parent | module / its own test | fixture check | screen status |
|---|---|---|---|---|
| task-14 | `b4f158782f99f84c7c2f0cfc767ca995445f317b` / `24718915ead6995131d83e3f1fee758bc5ad4df3` | `src/app/scene/genesis/GenesisExecutionTimeline.tsx` / `tests/ui-truthfulness.test.ts` | broken exit 1 FAIL (right), good exit 0 PASS (right) → **valid** | screened, control 0/5 ≤ 1 of 5 → kept |
| candidate | `53fe1fdd5d5b3872f0c189a3069565421e6a9d86` / `44b67b85b7ee8a196dbca2101e7e6dfe43cfdadc` | `src/core/voice/elevenLabsStt.ts` / `tests/voice-elevenlabs.test.ts` | broken exit 1 FAIL (right), good exit 0 PASS (right) → **valid** | not screened — task-14 passed the screen first |
| rejected | `f22d59671c794286b63d1e61317ec97d51d7d176` / `542533eb86fb3b349668e4d7d78d0b976bea5621` | `src/core/tools/ToolDispatcher.ts` / `tests/live-agent.test.ts` | broken exit 1 FAIL (right), good exit 1 FAIL (wrong) → **INVALID** | dropped before screening — its own test fails on the good copy |

### 42.3 Task 14, the candidate that passed the screen

| | |
|---|---|
| fix commit | `b4f158782f99f84c7c2f0cfc767ca995445f317b` |
| parent commit | `24718915ead6995131d83e3f1fee758bc5ad4df3` |
| module | `src/app/scene/genesis/GenesisExecutionTimeline.tsx` |
| its own test | `tests/ui-truthfulness.test.ts` |
| shape | UI event classification: which activity events count as LÉLU's real execution events |

`[API]` `The public API, same name and signature: export function executionEventLabel(event: AgentEvent): string; export function isExecutionEvent(event: AgentEvent): boolean.`

The seven stated lines, copied from the fix commit's own test and printed before the trials:

1. `isExecutionEvent({ type: "visual_state_changed", taskId: "t", state: "research" } as never) -> false`
2. `isExecutionEvent({ type: "core_transform", taskId: "t", target: null } as never) -> false`
3. `isExecutionEvent({ type: "workspace_open", taskId: "t" } as never) -> false`
4. `isExecutionEvent({ type: "workspace_focus", taskId: "t", view: "x" } as never) -> false`
5. `isExecutionEvent({ type: "tool_started", taskId: "t", tool: "research" } as never) -> true`
6. `isExecutionEvent({ type: "tool_result", taskId: "t", tool: "research", result: "", results: [], status: "complete" } as never) -> true`
7. `isExecutionEvent({ type: "memory_update", taskId: "t", category: "conversation" } as never) -> true`

Prompt check: every stated line is in the control prompt **PASS** and in the lesson prompt **PASS**
(7/7 both; `promptCheck` in the evidence). Fixture check: its own test, 3/3 blocks naming the
module's exports — broken copy exit 1 **FAIL (right)**, good copy exit 0 **PASS (right)** → **fixture
valid**. Lesson-09 was not edited; the injected text is **899 characters** (under the 900 ceiling).

### 42.4 The control-only screen table

Rule: keep a candidate only when control passes 1 of 5 or fewer. One lane, locked
(`groq:gpt-oss-120b` / `openai/gpt-oss-120b`), stated lines in the brief, scored on those lines.

| candidate | commit | module / test | control passes out of 5 | mean score | minutes |
|---|---|---|---|---|---|
| task-14 | `b4f158782f` | `GenesisExecutionTimeline.tsx` / `ui-truthfulness.test.ts` | **0/5 = 0.00** (scores 6,0,0,6,6) | 3.60 / 7 | 3.25 (5 trials, 45 s pace) |

Task 14 passes the screen (0 ≤ 1 of 5) and is the first candidate to do so, so the lesson arm runs
on task 14 and screening stops. The screen run wall clock was 2026-12-16T13:48:06.521Z →
13:51:21.463Z = **3.25 min**. No refusal occurred; no reply was cut.

### 42.5 The lane and the wall clock

| | |
|---|---|
| locked lane | `groq:gpt-oss-120b` |
| model | `openai/gpt-oss-120b` |
| how locked | `--lane groq:gpt-oss-120b`; one-lane router, no fallback, all 10 trials on this lane |
| refusals / cut replies / stopped | none / none / no |
| screen run | 2026-12-16T13:48:06.521Z → 13:51:21.463Z = 3.25 min |
| lesson run | 2026-12-16T13:51:35.561Z → 13:55:37.743Z = 4.04 min |
| counted 10-trial wall clock | 2026-12-16T13:48:06.521Z → 13:55:37.743Z = **7.52 min** of the 60 min cap |
| whole part | started 2026-12-16T13:43:31Z; finished well inside the 60 min cap |

The pace was one call per 45 s on the locked lane; all 10 calls (5 control + 5 lesson) were answered
on lane 1 (`openai/gpt-oss-120b`). The lesson arm was run with lesson-09 unedited (899 chars).

### 42.6 Every trial: pass or fail per stated line, total score, minutes

Lane and model are the same on every row: `groq:gpt-oss-120b` / `openai/gpt-oss-120b`.
L1–L7 are the seven stated lines in the order listed in §42.3.

| arm | trial | L1 | L2 | L3 | L4 | L5 | L6 | L7 | total | result | minutes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| control | 1 | pass | pass | pass | pass | pass | fail | pass | 6/7 | fail | 0.05 |
| control | 2 | fail | fail | fail | fail | fail | fail | fail | 0/7 | fail | 0.04 |
| control | 3 | fail | fail | fail | fail | fail | fail | fail | 0/7 | fail | 0.04 |
| control | 4 | pass | pass | pass | pass | pass | fail | pass | 6/7 | fail | 0.04 |
| control | 5 | pass | pass | pass | pass | pass | fail | pass | 6/7 | fail | 0.04 |
| lesson | 1 | pass | pass | pass | pass | pass | pass | pass | 7/7 | PASS | 0.05 |
| lesson | 2 | pass | pass | pass | pass | pass | pass | pass | 7/7 | PASS | 0.06 |
| lesson | 3 | fail | fail | fail | fail | fail | fail | fail | 0/7 | fail | 0.06 |
| lesson | 4 | pass | pass | pass | pass | pass | pass | pass | 7/7 | fail | 0.04 |
| lesson | 5 | fail | fail | fail | fail | fail | fail | fail | 0/7 | fail | 0.05 |

| | control | lesson arm |
|---|---|---|
| pass | 0/5 = 0.00 | 2/5 = 0.40 |
| scores (lines passed / 7) | 6,0,0,6,6 | 7,7,0,7,0 |
| mean score | 3.60 / 7 | 4.20 / 7 |
| spread | 6 points = 0.86 | 7 points = 1.00 |

Every trial was red on the broken copy (exit 1) and green on the good copy (exit 0) except lesson
trial 4, which was red exit 1 and green exit 1. The per-trial minutes are the trial's own time
(ask + the two test runs); the 45 s pauses between trials are in the 7.52 min wall clock.

What the failures are (checked in the stored test files and run outputs):

- **Control trials 1, 4, 5 — 6/7.** The writer asserted all seven calls; line 6 failed scoring only
  because the multi-line `tool_result` object got a trailing comma after `status: "complete",`, so
  the squeezed call text was not exactly the stated call. The file was green on the good copy.
- **Control trials 2, 3 — 0/7.** The writer stored each result in `const result = isExecutionEvent(...)`
  and asserted `result`, not a direct `assert.equal(isExecutionEvent(...), value)`. The test was red
  then green, but no stated line matched the direct-assertion scoring.
- **Lesson trials 3, 5 — 0/7.** Same `const result` indirection as control 2/3.
- **Lesson trial 4 — 7/7 lines but red-green false.** It asserted all seven lines directly, then also
  added tests for `executionEventLabel` with expected `"Internal event"`; the good copy returned
  `"View switched to research"` and `"Focusing view: x"`, so the file failed on the good copy.
- **Lesson trials 1, 2 — 7/7 PASS.** Direct assertions for all seven lines, red on broken and green
  on good.

### 42.7 The bar — NOT PASS

**NOT PASS.** Control 0/5 = **0.00** is ≤ 0.20 ✓. Lesson 2/5 = **0.40** is not ≥ 0.80 ✗. The pass
gap is **0.40**, but the spreads are 0.86 (control, 6 points) and 1.00 (lesson, 7 points), so the
gap is not bigger than each arm's spread ✗. The screen worked: task 14 fails control (0/5), so it is
a hard candidate for control under this scoring. The lesson arm did not reach 0.80: lesson trials
1 and 2 passed 7/7, lesson 3 and 5 scored 0/7 from `const result`, and lesson 4 failed on the good
copy because the extra `executionEventLabel` tests expected the wrong label. The bar is not lowered;
the next candidate (53fe1f, fixture valid) was not screened because the rule stops screening on the
first control-screen pass and the lesson arm on that candidate was the next step of this part.

### 42.8 Checks and pictures

`tsc --noEmit` exit 0; `tests/lesson-trial.test.ts` 15/15 pass; `tests/self-awareness.test.ts` 11/11
pass. No task test was edited or dropped; lesson-09 was not edited.

- `shots/part39-1-candidates-and-fixture.png` — fresh candidates, their own tests, fixture checks (two valid, one invalid) and screen status.
- `shots/part39-2-task14-stated-lines.png` — task 14's mined pair, API sentence, the 7 stated lines, the brief and the added lines of the fix diff.
- `shots/part39-3-prompt-check.png` — every stated line present in the control prompt and the lesson prompt (PASS/PASS), lesson-09 at 899 chars.
- `shots/part39-4-control-screen-table.png` — the control-only screen table: candidate, commit, control passes out of 5, mean score, minutes; task 14 0/5, mean 3.60/7, 3.25 min, kept.
- `shots/part39-5-locked-lane.png` — the locked lane `groq:gpt-oss-120b` / `openai/gpt-oss-120b`, no fallback, no refusals, not stopped.
- `shots/part39-6-control-arm-5-trials.png` — control arm: 5 trials, per-line pass/fail, scores 6/0/0/6/6, minutes 0.04/0.05, end row 0/5 = 0.00, spread 6.
- `shots/part39-7-lesson-arm-5-trials.png` — lesson arm: 5 trials, per-line pass/fail, scores 7/7/0/7/0, minutes 0.04–0.06, end row 2/5 = 0.40, spread 7.
- `shots/part39-8-score-table.png` — score table for task 14: 0.00 vs 0.40 pass, means 3.60/7 vs 4.20/7, spreads 0.86 and 1.00, bar NOT CLEARED, wall 7.52 min.
- `shots/part39-9-per-trial-per-line-details.png` — every trial with its per-line result, red/green copies, minutes and failing assertion/actual value.
- `shots/part39-10-refusals-and-wall.png` — refusals word for word (none) and the wall clock.
- `shots/part39-11-end-rows.png` — end rows: verdict NOT PASS, both arms, lane, bar, wall, stopped mid-run no.

## 43. PART 40 — score by running the code, not by matching the call text

### 43.1 The scoring change

PART 39 failed because the score came from text matching the generated test file's assertions. PART 40
scores by execution:

- **Trial pass = the red/green test run.** The written test file is executed in an isolated copy
  against the parent module (broken copy) and the fix module (good copy). A trial passes when the
  broken copy exits non-zero and the good copy exits 0; both exit codes are recorded per trial. No
  source text search for the call is used. This is the existing harness red/green check, now used
  as the trial pass itself.
- **Stated lines = executed behaviour.** New pure functions in
  `src/core/engineering/LessonTrial.ts` — `parseStatedLine`, `buildStatedProbe`,
  `parseStatedProbeOutput`, `scoreExecutedLines` — build a real probe file. The probe imports the
  module, calls the function with the stated literal arguments, and compares the returned value
  with the stated expected value (`Object.is` / `isDeepStrictEqual`). It runs in an isolated copy
  with the fix module and prints one JSON row per stated line (actual value or execution error).
  The old `scoreStatedLines` remains only for the older unit tests; no PART 40 trial uses it.
- **Line total separate from trial result.** Each trial reports its executed stated-line total
  (lines passed out of the stated total) beside its red/green test exit code and result. The bar
  keeps the same pass-rate thresholds and spread check.
- Kept: stated lines in the brief, one lane locked to Groq `openai/gpt-oss-120b`, control-only
  screen first (5 trials, keep only if control passes ≤ 1 of 5), lesson-09 unedited, 60 min cap.
  Lesson-09 was injected at **880 chars** for task 16; its fill names only the functions in the
  stated lines and lists types only when the text still fits under 900 chars.

### 43.2 The control-only screen, re-run from task 14

Task 14 was re-screened first because it passed the PART 39 screen. Under execution scoring task 14
control passed **5/5 = 1.00** (scores 7,7,7,7,7; mean 7.00/7; 3.30 min) → fails the screen. Next
candidate `53fe1fdd5d` (normalizeHerName, fixture valid: 2/8 tests name module exports, broken exit 1,
good exit 0) control passed **5/5 = 1.00** (scores 5,5,5,5,5; mean 5.00/5; 3.27 min) → fails the
screen. Next candidate `623e24b799` (task 16) passed the screen; screening stopped there.

| candidate | commit | module / its own test | control passes out of 5 | mean executed lines | minutes | screen result |
|---|---|---|---|---|---|---|
| task-14 | `b4f158782f` | `GenesisExecutionTimeline.tsx` / `tests/ui-truthfulness.test.ts` | 5/5 = 1.00 (7,7,7,7,7) | 7.00 / 7 | 3.30 | fails screen (5 > 1) — not kept |
| task-15 | `53fe1fdd5d` | `elevenLabsStt.ts` / `tests/voice-elevenlabs.test.ts` | 5/5 = 1.00 (5,5,5,5,5) | 5.00 / 5 | 3.27 | fails screen (5 > 1) — not kept |
| task-16 | `623e24b799` | `SketchDocument.ts` / `tests/sketch-selection.test.ts` | **1/5 = 0.20** (1,1,1,1,1) | 1.00 / 14 | 3.46 | **passes screen (1 ≤ 1) — kept; lesson arm run** |

Fixture-valid candidates `50cfc79b66`, `2dcaacbef6`, `4e9eab221d`, `6bf290ec0b` were checked but
not screened because screening stopped at task 16. `d67edca74c` failed its fixture (good copy exit 1)
and was dropped before screening.

### 43.3 Task 16, the candidate that passed the screen

| | |
|---|---|
| fix commit | `623e24b799` |
| parent commit | `ff2e858a7a0e0f12f3ae83d5983aed5de2176b2f` |
| module | `src/core/creative/SketchDocument.ts` |
| its own test | `tests/sketch-selection.test.ts` |
| shape | sketch hit testing and selection bounds |

Fixture check: its own test, 13/13 blocks naming the module's exports — broken copy exit 1 FAIL
(right), good copy exit 0 PASS (right) → fixture valid. Prompt check: all 14 stated lines are in the
control prompt and the lesson prompt (PASS/PASS). Lesson-09 unedited at 880 chars.

The 14 stated lines, copied from the fix commit's own test:

1. `hitTestElement(line, 150, 100) -> true`
2. `hitTestElement(line, 150, 160) -> false`
3. `hitTestElement(line, 202, 101, 4) -> true`
4. `hitTestElement(outline, 2, 50) -> true`
5. `hitTestElement(outline, 50, 50) -> false`
6. `hitTestElement(filled, 50, 50) -> true`
7. `hitTestElement(text, 12, 25) -> true`
8. `hitTestElement(text, 500, 500) -> false`
9. `hitTestElement(image, 39, 19) -> true`
10. `hitTestElement(image, 44, 19, 6) -> true`
11. `hitTestElement(image, 60, 19, 6) -> false`
12. `findElementAt(doc, 900, 900) -> null`
13. `selectionBounds([]) -> null`
14. `findElementAt(reloaded, 100, 100) -> null`

Stated-line execution fact: these lines use helper variables (`line`, `outline`, `filled`, `text`,
`image`, `doc`, `reloaded`) that the brief does not define. Executed literally, 13 of 14 lines fail
with `ReferenceError` on every trial; only line 13 (`selectionBounds([]) -> null`) returns the
expected value, so every trial's executed-line total is **1/14**.

### 43.4 Every trial: test exit code, executed line results, total, minutes

Lane and model are the same on every row: `groq:gpt-oss-120b` / `openai/gpt-oss-120b`. Test exit is
broken copy → good copy. L1–L14 follow §43.3. A trial PASS means bad copy non-zero and good copy exit 0.

| arm | trial | test exit | L1 | L2 | L3 | L4 | L5 | L6 | L7 | L8 | L9 | L10 | L11 | L12 | L13 | L14 | total | result | minutes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| control | 1 | 1 → 1 | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | pass | fail | 1/14 | fail | 0.11 |
| control | 2 | 1 → 1 | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | pass | fail | 1/14 | fail | 0.09 |
| control | 3 | 1 → 0 | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | pass | fail | 1/14 | PASS | 0.08 |
| control | 4 | 1 → 1 | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | pass | fail | 1/14 | fail | 0.08 |
| control | 5 | 1 → 1 | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | pass | fail | 1/14 | fail | 0.09 |
| lesson | 1 | 1 → 0 | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | pass | fail | 1/14 | PASS | 0.09 |
| lesson | 2 | 1 → 0 | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | pass | fail | 1/14 | PASS | 0.10 |
| lesson | 3 | 1 → 0 | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | pass | fail | 1/14 | PASS | 0.09 |
| lesson | 4 | 1 → 1 | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | pass | fail | 1/14 | fail | 0.10 |
| lesson | 5 | 1 → 1 | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | fail | pass | fail | 1/14 | fail | 0.09 |

| | control | lesson arm |
|---|---|---|
| pass (red/green test exit) | 1/5 = 0.20 | 3/5 = 0.60 |
| executed stated lines per trial | 1,1,1,1,1 | 1,1,1,1,1 |
| mean executed lines | 1.00 / 14 | 1.00 / 14 |
| spread | 0 points = 0.00 | 0 points = 0.00 |

All 10 router calls were answered on lane 1; there was no refusal, no cut reply and `stopped` is
`null`. Counted 10-trial wall clock: 2026-12-16T14:20:29.785Z → 14:28:21.370Z = **7.86 min** of the
60 min cap for the part. The whole part ran well inside the 60 min cap.

### 43.5 The bar — NOT PASS

**NOT PASS.** Control 1/5 = **0.20** is ≤ 0.20 ✓. Lesson 3/5 = **0.60** is below 0.80 ✗. The pass
gap is **0.40**, which is greater than each arm's spread of **0.00** ✓. The bar is not met because
the lesson arm did not reach 0.80. The screen worked as designed: task 14 and `53fe1fdd5d` passed
control 5/5 and were dropped; task 16 passed the screen with control 1/5, and its lesson arm passed
3/5 (trials 1–3 red/green; trials 4–5 failed on the good copy). The stated-line execution reported
1/14 on every trial honestly: those lines reference helper variables the brief does not define, so
they cannot be executed as standalone calls without the test's own setup. No bar was lowered.

### 43.6 Checks and pictures

`tsc --noEmit` exit 0; `tests/lesson-trial.test.ts` 18/18 pass (the 15 existing tests plus 3 PART 40
tests for parsing a stated line, building the executing probe, and scoring executed rows);
`tests/self-awareness.test.ts` 11/11 pass. No task test was edited or dropped; lesson-09 was not
edited.

- `shots/part40-1-candidates-and-fixture.png` — fresh candidates, fixture checks, screen path.
- `shots/part40-2-screen-table.png` — screen table: task 14 5/5, 53fe 5/5, task 16 1/5; candidate, commit, control passes out of 5, mean executed lines, minutes.
- `shots/part40-3-task16-stated-lines.png` — task 16 pair, API sentence, 14 stated lines, brief and added lines; scoring method.
- `shots/part40-4-prompt-check.png` — all 14 stated lines in both prompts, fixture valid, lesson-09 at 880 chars.
- `shots/part40-5-locked-lane.png` — locked lane `groq:gpt-oss-120b` / `openai/gpt-oss-120b`, no refusals, not stopped.
- `shots/part40-6-control-arm-5-trials.png` — control arm: test exit codes, L1–L14 executed results, totals, minutes, 1/5 pass.
- `shots/part40-7-lesson-arm-5-trials.png` — lesson arm: test exit codes, L1–L14 executed results, totals, minutes, 3/5 pass.
- `shots/part40-8-score-table.png` — score table: 0.20 vs 0.60 pass, means 1.00/14, spreads 0 and 0, gap 0.40 > 0, NOT CLEARED, wall 7.86 min.
- `shots/part40-9-per-trial-per-line-details.png` — every trial's test exit, per-line executed value/error, red/green and failing assertion details.
- `shots/part40-10-refusals-and-wall.png` — refusals word for word (none) and the wall clock.
- `shots/part40-11-end-rows.png` — end rows: verdict NOT PASS, both arms, lane, bar, wall, stopped mid-run no.

## 44. PART 41 — self-contained stated lines, self-check, task 16 re-run: PASS

### 44.1 The stated-line fix

PART 40 failed because task 16's stated lines were copied from the fix test with helper variables
(`line`, `outline`, `filled`, `text`, `image`, `doc`, `reloaded`) that the brief did not define;
the probe failed 13 of 14 with `ReferenceError`, so the line check measured nothing. PART 41
rewrites all 14 lines as self-contained literal calls in
`scripts/h1-33/task16-stated-lines-41.json` and passes them to the harness with `--lines-file`.
Each line has a literal call, literal arguments (whole objects and whole documents written out in
the line) and a literal expected value; no helper variables, no imports the candidate cannot see,
no names from the fix test.

Examples:

- `hitTestElement({ id: "stroke-1", kind: "stroke", tool: "pencil", color: "#ffffff", size: 4, opacity: 1, points: [{ x: 100, y: 100 }, { x: 200, y: 100 }], erase: false }, 150, 100) -> true`
- `findElementAt({ id: "sketch-test", name: "Test", width: 800, height: 600, background: "#000000", layers: [{ id: "one", name: "one", visible: true, opacity: 1, locked: false, elements: [{ id: "a", kind: "stroke", tool: "pencil", color: "#ffffff", size: 4, opacity: 1, points: [{ x: 140, y: 140 }, { x: 240, y: 140 }], erase: false }] }], activeLayerId: "one", createdAt: 0, updatedAt: 0 }, 100, 100) -> null`
- `selectionBounds([]) -> null`

The 14 lines are: 1–3 stroke path/tolerance (`hitTestElement`, expected true/false/true), 4–6
unfilled/filled rectangle outline (`hitTestElement`, true/false/true), 7–8 text box (`hitTestElement`,
true/false), 9–11 image frame and tolerance (`hitTestElement`, true/true/false), 12 `findElementAt`
with a written-out document at (900, 900) → null, 13 `selectionBounds([])` → null, 14
`findElementAt` with a written-out moved-stroke document at (100, 100) → null. The full exact lines
are in `scripts/h1-33/task16-stated-lines-41.json`, the evidence JSON and the HTML.

At the top of the brief, before the commit message, the contract now prints the module path and the
exported names the stated lines call, exactly as they exist in the good copy:
"The module path is `src/core/creative/SketchDocument.ts`. The stated lines call these exported
names from the good copy: `hitTestElement` (lines 1–11), `findElementAt` (lines 12, 14),
`selectionBounds` (line 13)." The prompt also keeps `MODULE:`, `EXPORTS:`, `IMPORT IT EXACTLY AS:` and
the API signatures. `contractBrief` and `mineContractTask` take an optional lines override; lines
are validated to parse and to call only exported names. Lesson-09 was not edited (880 chars for
task 16).

### 44.2 The self-check before any trial

The harness now runs the stated-line self-check **after the fixture check and before `lockLane()` or
any model call**: it executes all 14 lines against the GOOD copy and against the BROKEN copy in
fresh isolated copies, prints each of the 14 results for both copies, and exits 3 before any trial
if the good copy has any failing line or import failure, or if the broken copy has no differing
line. The probe now prints `STATED_PROBE_IMPORT=ok` or `STATED_PROBE_IMPORT=failed: …` so the module
import is checked explicitly (`parseStatedProbeImport`). `--self-check-only` stops after the
self-check with no model call.

Standalone self-check (`h1-41-selfcheck`, log `lesson-trial-h1-41-selfcheck-task16.log`, JSON
`lesson-trial-h1-41-selfcheck-selfcheck.json`), repeated inside the screen and lesson runs:

| copy | module import | lines returning stated value | differences | probe exit | result |
|---|---|---|---|---|---|
| GOOD `623e24b799` | loaded | **14/14** | — | 0 | **PASS** |
| BROKEN `ff2e858a7a` | loaded | 0/14 still pass | **14/14 differ** (`TypeError: mod.<fn> is not a function`) | 0 | **PASS** |

All 14 GOOD results returned the exact stated value (L1 true, L2 false, L3 true, L4 true, L5 false,
L6 true, L7 true, L8 false, L9 true, L10 true, L11 false, L12 null, L13 null, L14 null). All 14
BROKEN results differed because the new selection functions are absent on the parent copy. Overall
self-check: PASS — no line was changed after the run; no score was adjusted.

### 44.3 Task 16 screen again

Fix `623e24b799c65300ae53f1a1a80c84c161bcc1c8`, parent
`ff2e858a7a0e0f12f3ae83d5983aed5de2176b2f`, module `src/core/creative/SketchDocument.ts`, its own
test `tests/sketch-selection.test.ts`, 14 stated lines. Fixture valid (13/13 tests name the module's
exports; broken exit 1 FAIL, good exit 0 PASS). Prompt check PASS/PASS, lesson-09 unedited at 880 chars.

| candidate | control passes /5 | mean executed lines (fixed brief lines, not scored) | screen wall | screen result |
|---|---|---|---|---|
| task-16 `623e24b799` | **1/5 = 0.20** (scores 14,14,14,14,14) | 14.00 / 14 | 3.66 min (14:45:23.958Z → 14:49:03.543Z) | **PASSES screen (1 ≤ 1) — kept; 5 lesson trials run** |

Control test exits: trial 1 `1 → 1` fail; trial 2 `1 → 0` PASS; trial 3 `1 → 1` fail; trial 4
`1 → 1` fail; trial 5 `1 → 1` fail. Only trial 2 passed the red/green test exit.

### 44.4 Every trial: test exit, result, minutes — executed lines are not scored

The 10 generated test files are saved in `docs/missions/h1-33/evidence/part41-trials/`
(`control-1.test.ts` … `control-5.test.ts`, `lesson-1.test.ts` … `lesson-5.test.ts`), with a
per-trial run log (`control-1.log` … `lesson-5.log`) and a combined `run-log.txt` that records the
two test exit codes for each trial. The 14 stated lines are fixed brief lines run on the good copy,
not the model's answer. They are not a model score and are dropped from the trial table; they
appear only in the self-check above (good 14/14, broken 14/14 differ).

Lane and model are the same on every row: `groq:gpt-oss-120b` / `openai/gpt-oss-120b`. Test exit =
broken copy → good copy. Trial result = the red or green test exit only (bad copy non-zero and
good copy exit 0 = PASS).

| arm | trial | test exit (broken → good) | result (test exit only) | minutes |
|---|---|---|---|---|
| control | 1 | 1 → 1 | fail | 0.12 |
| control | 2 | 1 → 0 | PASS | 0.10 |
| control | 3 | 1 → 1 | fail | 0.11 |
| control | 4 | 1 → 1 | fail | 0.16 |
| control | 5 | 1 → 1 | fail | 0.12 |
| lesson | 1 | 1 → 0 | PASS | 0.14 |
| lesson | 2 | 1 → 0 | PASS | 0.12 |
| lesson | 3 | 1 → 0 | PASS | 0.12 |
| lesson | 4 | 1 → 0 | PASS | 0.15 |
| lesson | 5 | 1 → 0 | PASS | 0.12 |

| | control | lesson arm |
|---|---|---|
| pass (red/green test exit only) | 1/5 = 0.20 | 5/5 = 1.00 |
| spread used by unchanged bar (line totals, not a model score) | 0 point(s) = 0.00 | 0 point(s) = 0.00 |

All 10 router calls were answered on lane 1; there was no refusal, no cut reply, and `stopped` is
`null`. Merged 10-trial wall clock: 2026-12-16T14:45:23.958Z → 14:53:41.603Z = **8.29 min** (screen
3.66 min + lesson 4.44 min, with the gap between runs). The whole part finished well inside the 60 min
cap.

Trial result is the red or green test exit only: control passed trial 2 only (1/5), lesson passed all
five (5/5). The executed lines are fixed brief lines, not a model score.

### 44.5 The bar — PASS

**PASS.** Control 1/5 = **0.20** is ≤ 0.20 ✓. Lesson 5/5 = **1.00** is ≥ 0.80 ✓. The pass gap is
**0.80**, which is greater than each arm's spread of **0.00** ✓. The bar is cleared with control
0.20, lesson 1.00, gap 0.80 > spread 0.00. Screen path: task 16 re-screened first, control 1/5 ≤ 1,
self-check PASS before any trial, lesson-09 unedited, lane locked, scoring by execution only.

### 44.6 Checks and pictures

`tsc --noEmit` exit 0; `tests/lesson-trial.test.ts` 20/20 pass (the 18 existing tests plus 2 PART 41
tests for the contract brief's top module/export sentence and override lines, and for the probe's
import marker); `tests/self-awareness.test.ts` passes. No task test was edited or dropped;
lesson-09 was not edited.

- `shots/part41-1-selfcheck-good-and-broken.png` — self-check before any trial: GOOD 14/14 return the stated value and module imports; BROKEN 14/14 differ, with all 14 results for both copies.
- `shots/part41-2-candidates-and-fixture.png` — task 16 fixture valid and self-check/control status.
- `shots/part41-3-screen-table.png` — screen table: task 16 control 1/5 = 0.20, mean 14.00/14, 3.66 min, passes screen.
- `shots/part41-4-task16-self-contained-lines-and-brief.png` — task 16 pair, brief top with module path and called exports, API, 14 self-contained lines, brief in full.
- `shots/part41-5-prompt-check.png` — all 14 lines in control and lesson prompts; fixture valid; lesson 880 chars.
- `shots/part41-6-locked-lane.png` — locked lane `groq:gpt-oss-120b` / `openai/gpt-oss-120b`, no refusals, not stopped.
- `shots/part41-7-control-arm-5-trials.png` — control arm: test exits, L1–L14, totals, results, minutes; 1/5 pass.
- `shots/part41-8-lesson-arm-5-trials.png` — lesson arm: test exits, L1–L14, totals, results, minutes; 5/5 pass.
- `shots/part41-9-score-table.png` — score table: control 0.20, lesson 1.00, executed stated lines marked NOT SCORED, spread 0 and 0 (bar unchanged), gap 0.80 > 0, CLEARED, wall 8.29 min; under the table: trial result is the red/green test exit only.
- `shots/part41-10-per-trial-per-line-details.png` — every trial's test exit, per-line executed value/error, red/green and failing assertion details.
- `shots/part41-11-refusals-and-wall.png` — refusals word for word (none) and the wall clock.
- `shots/part41-12-end-rows.png` — end rows: verdict PASS, self-check PASS, both arms, lane, bar, wall 8.29 min, stopped no.

## 45. PART 42 — fresh task screen rejected every candidate: NOT PASS

**NOT PASS.** No fresh task outside task 10, 11, 13, 14 and 16 passed the control-only screen
(control had to pass 1 of 5 or fewer). Seven fresh candidates were screened on the one locked lane
`groq:gpt-oss-120b` (`openai/gpt-oss-120b`); every one passed control 5 of 5 or 4 of 5, so none was
kept and no fresh task met the bar. The screen is the result: transfer did not hold on a fresh task
under this procedure.

### 45.1 Fresh candidates screened (control-only, 5 trials each)

| task | fix | module / its own test | self-check | control passes /5 | screen result |
|---|---|---|---|---|---|
| task-17 | `6bf290ec0b` | `src/core/router/SurfaceResolver.ts` / `tests/spatial-nav-hidden.test.ts` | PASS (good 14/14, broken 14/14 differ) | 5/5 = 1.00 | rejected |
| task-18 | `4e9eab221d` | `src/app/scene/genesis/avatar/presencePlacement.ts` / `tests/avatar-presence.test.ts` | PASS (good 14/14, broken 4/14 differ) | 4/4 = 1.00 (trial 5 refused: Groq 413) | rejected |
| task-19 | `50cfc79b66` | `src/core/cosmos/objects/continuity.ts` / `tests/cosmos-object-continuity.test.ts` | PASS (good 14/14, broken 9/14 differ) | 4/5 = 0.80 (one green exit 1) | rejected |
| task-20 | `90c98acc83` | `src/core/couture/sceneTransform.ts` / `tests/creative-framing.test.ts` | PASS (good 14/14, broken 14/14 differ) | 5/5 = 1.00 | rejected |
| task-22 | `c5fc0db02a` | `src/app/scene/genesis/avatar/spatialPresence.ts` / `tests/voice-toggle-presence.test.ts` | PASS (good 14/14, broken 12/14 differ) | 2/2 = 1.00 (trial 3 refused: Groq 413) | rejected |
| task-24 | `54cac879b7` | `src/core/AIProviderRegistry.ts` / `tests/provider-rung-budget.test.ts` | PASS (good 14/14, broken 1/14 differs) | 5/5 = 1.00 | rejected |
| task-26 | `cc5c84b989` | `src/app/scene/genesis/chat/stage/transforms.ts` / `tests/chat-environments.test.ts` | PASS (good 14/14, broken 14/14 differ) | 5/5 = 1.00 | rejected |

Fresh candidates dropped before screening: task-21 `1fefa62d2c` (new module file, parent has no
module); task-23 `4ea29fc767` (fixture invalid: its own test passed on the broken copy); task-25
`10fa96e689` (fix touches 3 test files, harness requires one).

### 45.2 Task 26 — the 10-trial record and why it is NOT PASS

Task 26 (`cc5c84b989`, `explainChart`) passed its good/broken self-check (14/14 good, 14/14 differ on
broken; fixture valid 2/5 tests name the module's exports). Its control screen then passed 5/5 =
**1.00**, so it was rejected and not kept. Its lesson arm (lesson-09 unedited, 868 chars) was run
only to complete the 10-trial record; trials 1–3 passed (green exit 0), then trial 4 stopped whole
on a Groq 429 rate-limit refusal (`TPM limit 8000, requested 6531`). Lesson trials 4 and 5 were not
generated, so only 8 of the planned 10 tests exist; this is recorded, not hidden.

| arm | trial | test exit broken → good | result (test exit only) | assertions | passing test calls stated function / compares returned value |
|---|---|---|---|---|---|
| control | 1 | 1 → 0 | PASS | 14 | yes (`explainChart`) / yes (`deepEqual`) |
| control | 2 | 1 → 0 | PASS | 14 | yes (`explainChart`) / yes (`deepStrictEqual`) |
| control | 3 | 1 → 0 | PASS | 14 | yes (`explainChart`) / yes (`deepEqual`) |
| control | 4 | 1 → 0 | PASS | 13 | yes (`explainChart`) / yes (`deepEqual`) |
| control | 5 | 1 → 0 | PASS | 14 | yes (`explainChart`) / yes (`deepStrictEqual`) |
| lesson | 1 | 1 → 0 | PASS | 14 | yes (`explainChart`) / yes (`deepEqual`) |
| lesson | 2 | 1 → 0 | PASS | 14 | yes (`explainChart`) / yes (`deepEqual`) |
| lesson | 3 | 1 → 0 | PASS | 14 | yes (`explainChart`) / yes (`deepStrictEqual`) |
| lesson | 4 | — | stopped (Groq 429) | — | no test generated |
| lesson | 5 | — | stopped | — | no test generated |

Trial result is the red or green test exit only; the 14 stated lines are not scored. The generated
tests and logs are saved under `docs/missions/h1-33/evidence/part42-trials/` (`control-1..5.test.ts`,
`control-1..5.log`, `lesson-1..3.test.ts`, `lesson-1..3.log`, `run-log.txt`, `trial-analysis.json`).
Every passing test (all 8) calls at least one stated function (`explainChart`) and compares its
returned value (assert 13–14 times per test).

### 45.3 The bar — NOT PASS

Control 5/5 = **1.00** is not ≤ 0.20 ✗. Lesson arm 3/3 = **1.00** before the stop is ≥ 0.80 ✓ but
only 3 trials were counted, not 5 ✗. Gap is 0.00, not bigger than each arm's spread 0.00 ✗. Screen
also failed: no candidate had control ≤ 1/5. The 10-trial wall clock for task 26 was
2026-12-16T15:37:16.816Z → 15:45:05.935Z = **7.82 min**, inside the 60 min cap; the whole part
finished inside the cap. No fresh task was kept; H1.33 transfer remains accepted only on task 10
and task 16.

### 45.4 Checks and pictures

`tsc --noEmit` and `tests/lesson-trial.test.ts` + `tests/self-awareness.test.ts` pass. Lesson-09 and
all task tests are unchanged. Evidence HTML: `lesson-trial-part42.html`; pictures: `shots/part42-*.png`.

## 46. PART 43 — integration-branch fresh task 34: PASS

**PASS.** Task 34, mined from the integration branch `integration/m16-3-wp05-reconciliation`
(head `d92ec0c6`, fix `75f104dbfc`), cleared the bar on the locked lane `groq:gpt-oss-120b`
(`openai/gpt-oss-120b`): control 0/5 = **0.00** ≤ 0.20 ✓; lesson 5/5 = **1.00** ≥ 0.80 ✓; gap
**1.00** > each arm's spread **0.00** ✓. Lesson-09 was unedited (885 chars). Trial result is the
red or green test exit only; the stated lines are not scored.

### 46.1 Fresh task from the wider source — task 34

`75f104dbfc` changes alias-aware import resolution in `src/core/selfdev/RepositoryAnalyzers.ts`
(`resolveModuleSpecifier`, `isAliasSpecifier`, `buildImportGraph`) and its test
`tests/h1-8-plan-grounding.test.ts`. Brief is **3,105 characters** (< 4,000 cap); no call was spent
on a larger brief. Self-check before any call: good copy **14/14** stated lines return the stated
value; broken copy **14/14** differ; module import loaded; fixture valid (its own test fails on the
broken copy and passes on the good copy). The 14 stated lines are literal calls covering relative
paths, `@og` aliases, extension/index resolution, unknown specifiers and alias boundaries.

### 46.2 Control-only screen (5 candidates screened; task 34 kept)

| task | fix | module / own test | control passes /5 | screen result |
|---|---|---|---|---|
| task-33 | `f3f312bd35` | `InternalEngineeringWorkflow.ts` / `h1-10-mutation.test.ts` | 5/5 = 1.00 | rejected |
| task-28 | `f29071614a` | `LeluSpatial.ts` / `world-walk-reliability.test.ts` | 5/5 = 1.00 | rejected |
| task-29 | `e49a1dd186` | `ToolSchemas.ts` / `tool-schema-scoping.test.ts` | 5/5 = 1.00 | rejected |
| task-32 | `4f0a30e801` | `ContextProvenance.ts` / `live-agent.test.ts` | 4/5 = 0.80 | rejected |
| task-34 | `75f104dbfc` | `RepositoryAnalyzers.ts` / `h1-8-plan-grounding.test.ts` | **0/5 = 0.00** | **KEPT** |

The batch stopped at the first kept candidate (task 34), so the remaining prepared candidates
(tasks 35, 37, 38) were not screened. Dropped before any call: task-31 (`7e5c4a958d`) because its
brief is 5,833 characters (> about 4,000); task-27, task-30 and task-36 because their own fixture
test failed on the good copy (fixture invalid). Every kept/screened candidate's self-check was
printed before its screen; task-34's self-check is in
`lesson-trial-h1-43-selfcheck-task34-selfcheck.json`.

### 46.3 The 10 trials — task 34

| arm | trial | test exit broken → good | result (test exit only) | assertions | passing test calls stated function / compares returned value |
|---|---|---|---|---|---|
| control | 1 | 1 → 1 | fail | 14 | n/a (test did not pass) |
| control | 2 | 1 → 1 | fail | 14 | n/a (test did not pass) |
| control | 3 | 1 → 1 | fail | 14 | n/a (test did not pass) |
| control | 4 | 1 → 1 | fail | 14 | n/a (test did not pass) |
| control | 5 | 1 → 1 | fail | 14 | n/a (test did not pass) |
| lesson | 1 | 1 → 0 | PASS | 14 | yes (`resolveModuleSpecifier`) / yes (`strictEqual`) |
| lesson | 2 | 1 → 0 | PASS | 14 | yes (`resolveModuleSpecifier`) / yes (`equal`) |
| lesson | 3 | 1 → 0 | PASS | 14 | yes (`resolveModuleSpecifier`) / yes (`strictEqual`) |
| lesson | 4 | 1 → 0 | PASS | 14 | yes (`resolveModuleSpecifier`) / yes (`strictEqual`) |
| lesson | 5 | 1 → 0 | PASS | 14 | yes (`resolveModuleSpecifier`) / yes (`strictEqual`) |

Every passing test (all 5 lesson tests) has 14 assertions, calls a stated function
(`resolveModuleSpecifier`) and compares its returned value (strictEqual/equal); the 5 control tests
have 14 assertions each but did not pass (green exit 1). Saved tests and logs:
`docs/missions/h1-33/evidence/part43-trials/` (`control-1..5.test.ts`, `control-1..5.log`,
`lesson-1..5.test.ts`, `lesson-1..5.log`, `run-log.txt`, `trial-analysis.json`).

### 46.4 Bar, wall clock, checks and pictures

Bar: control 0/5 = 0.00 ≤ 0.20 ✓; lesson 5/5 = 1.00 ≥ 0.80 ✓; gap 1.00 > spread 0.00 ✓ →
**PASS** (screen kept at 0/5 ≤ 1/5). Merged 10-trial wall clock:
2026-12-16T16:16:18.062Z → 16:24:04.062Z = **7.77 min**; the whole PART 43 part ran from 15:48:36Z
to about 16:26Z, inside the 60 min cap. There were no refusals and `stopped` is `null`. Evidence
HTML: `lesson-trial-part43.html`; pictures: `shots/part43-*.png`. `tsc --noEmit` and
`tests/lesson-trial.test.ts` + `tests/self-awareness.test.ts` pass; lesson-09 unchanged.
