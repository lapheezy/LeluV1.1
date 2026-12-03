# H1.11 — AUTONOMOUS MUTATION CONVERGENCE · ACCEPTANCE RECORD

**Status: the zero-revision failure is explained by captured evidence and its tooling cause is repaired. Completion of the whole cycle is not claimed.**

| Item | Value |
| --- | --- |
| Start | `mission/h1-10-autonomous-engineering-execution` @ `f3f312bd353802d9019865cf0f2fdb785ae6c0c3` (tree clean, remote parity exact) |
| Branch | `mission/h1-11-autonomous-mutation-convergence` |
| Model | `qwen2.5-coder:3b` @ local Ollama, `allowCloud=0` |
| Hardware | 4 cores, 7,936 MB, CPU-only |

## 1. Root cause of "no files (0 revisions)"

The H1.10 run record survives at `.lelu-runtime/h1-10/engineering/runs/internal-mx6s2z54-055up6.json`.
Its implementation reply is `ok=false`, `text=""`, `len=0` with

```
every reasoning rung failed — Local (on-device) timeout: This operation was aborted
| Groq skipped=policy allowCloud=false | OpenRouter skipped=policy allowCloud=false
```

So H1.10 did **not** return an empty edit set. The implementation call was **aborted by the
180 s local deadline** while generating up to 4,096 tokens on four CPU cores. The workflow then
took the generic `!implementation.ok` branch, and the session summarised it as "no files
(0 revisions)". Category: **G (tool execution/transport failed) presenting as A (no content)** —
indistinguishable, because neither the prompt nor the classified outcome was recorded.

## 2. What was repaired (tooling, evidenced)

1. **Both sides of every call are kept.** `ModelReplyRecord` now carries `system`, `prompt`,
   `maxTokens` and a classified `outcome` (`no-content`, `reasoning-only`, `malformed`,
   `no-edits`, `rejected`, `proposed`). Every call goes through one `ask()` helper, so no exchange
   can be issued unrecorded. A valid reply that proposes nothing is now `failure.kind="no-edits"`,
   distinct from a timeout.
2. **The session no longer hides the reason**: its summary appends `run.error` / `failure.kind`.
3. **Budgets sized for the hardware, not for a cloud model**: implementation `maxTokens 2,400`
   with a 600 s deadline (was 4,096 with 180 s), revisions 1,500/600 s, repair 1,200/600 s.
4. **Truncation is no longer a dead end.** A reply cut off at the token limit still contains every
   edit it finished; `salvageEditObjects()` recovers those complete objects and keeps them.

## 3. Measured evidence that (4) works

Replayed against her own recorded truncated reply (`internal-mx77roh7-jm87e3.json`,
`finishReason: length`, `completionTokens: 2400`):

```
salvaged edits: 35 (line ranges 444, 445, 447 … 513)
applied: true   changed: true   lines: 646 (unchanged count)
```

All 35 of her edits apply to `ThreadStage.tsx` through the existing line-addressed applier, with
no hand-written content. Before this repair the same reply produced zero revisions.

## 4. Still open (not claimed)

- The fresh run with all four repairs (`internal-…`, started after the changes) had not finished
  when this record was written; its own record carries the prompts, outcomes and checks.
- Whether the 35 edits **typecheck and pass tests** is a separate question from whether they apply;
  her `MediatedStore.getInstance().set<string>(…)` substitutions are plausible but unverified.
- Test generation, coordinated multi-subsystem completion, apply/read-back parity and full
  regression remain to be demonstrated end to end in a following pass.

## 5. Regression

Baseline was not re-run inside this mission yet; the diff touches
`InternalEngineeringWorkflow.ts` (workflow only) and `scripts/h1-11/`. `npx tsc -b --force` is
clean after every edit. The H1.10 baseline stands at 3,863 / 3,819 / 11 / 33.
