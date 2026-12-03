# H1.10 — AUTONOMOUS ENGINEERING EXECUTION · ACCEPTANCE RECORD

**Verdict: NOT COMPLETE — she selects, plans and authorizes a real cross-subsystem change, and she can now express edits that apply, but her implementation step still produces no applicable edit. Measured, not assumed.**

| Item | Value |
| --- | --- |
| Start state | `mission/h1-9-provider-independent-reasoning` @ `ff41d92c9caef6355b97838292a25764d8dd0952`, tree clean, remote parity exact |
| Working branch | `mission/h1-10-autonomous-engineering-execution` |
| Evaluator | Freebuff (evaluation only; objective never chosen by it) |
| Local model | `qwen2.5-coder:3b` @ `127.0.0.1:11434`, `OLLAMA_ALLOW_CLOUD=0`, throttle 0 |
| Machine | 4 cores, 7,936 MB RAM, CPU-only inference; `/tmp` 9.8 GB (87% full at start) |

## 1. Authoritative clean baseline

Run with **no concurrent workload** (the whole point: H1.9's numbers were taken with other
things running).

| Run | Tests | Pass | Fail | Skip | Duration |
| --- | --- | --- | --- | --- | --- |
| H1.9 recorded | 3,853 | 3,807 | 12 | 33 | ∞ (contended) |
| **H1.10 clean baseline** | **3,853** | **3,809** | **11** | **33** | **603 s** |
| **H1.10 final** (alone) | **3,863** | **3,819** | **11** | **33** | **667 s** |

The only delta is **+10 tests / +10 passing**, all of them this mission's own
`tests/h1-10-mutation.test.ts`. Failure identities are byte-identical
(`diff` of the sorted `✖` lines is empty).

The difference is exactly the suspected one: H1.9's 12th failure (`tests/asre-temporal-creation.test.ts`,
file-level timeout) vanishes when run alone; it passes 2/2 standalone, and the clean full run
confirms it. **No new failure appeared and no existing one disappeared.** The 11 identities are
pinned in `evidence/baseline-failures.txt`.

## 2. The measured barrier (WP03)

H1.9's engineering attempt died on one mechanical fact: five consecutive `search` anchors matched
zero times. I reproduced that fact on a real file with a real objective, on two instruction-following
models, on both edit forms:

| Model | exact-anchor (H1.9 form) | line-range (H1.10 form) |
| --- | --- | --- |
| `qwen2.5-coder:3b` | JSON valid, **0 matches** (12 s) | **applied, parses, changed** (9.6 s) |
| `llama3.2:3b` | JSON valid, **0 matches** (41 s) | malformed JSON (233 s) |
| `qwen2.5:3b` | JSON valid, **no edits** (108 s) | malformed JSON (189 s) |

Evidence: `evidence/mutation-bench.json`. Conclusion: the barrier is the *edit form*, not model
size — the same 3B model that cannot reproduce a long line can name lines and change them. But that
is only true for a **single, narrow** file; see §4.

## 3. Tooling change (WP01, WP02)

`src/core/engineering/InternalEngineeringWorkflow.ts` gained line-addressed edits
(`lineFrom`/`lineTo`/`replaceLines`/optional `expectFirst`) beside the strict `search`/`replace`
fallback, and both prompts now present every file as one contiguous **numbered window** of its real
1-based lines. Refusals are bounded and honest: outside the file (with the real numbered lines),
more than 60 lines, stale `expectFirst` (with the current line), and a replacement that re-imports an
already-imported module. `search`/`replace` keeps every H1.8/H1.9 check.

Evaluator tooling tests: `tests/h1-10-mutation.test.ts` — **10/10 pass** (line edits apply exactly;
deletion; outside-file refusal quoting real numbers; stale refusal; duplicate import; oversized range;
zero-match anchor still refused with nearest real lines; ambiguous anchor; numbered window centring).

## 4. Full cycle and the actual limit

`discover` → 57 findings, 14 ranked · `select` → `persistence-bypass` in
`src/app/scene/genesis/chat/thread/ThreadStage.tsx` **across two subsystems** (`src/app/scene` +
`Voice`) · `plan` → 2 files, 3 additions, 0 unresolved · `authorize` → project-write, preflight
ready · `implement` → **`run internal-mx6s2z54-055up6 failed: no files (0 revisions)`**.

So: the objective was selected by her, aimed at two subsystems, planned, authorized, and the run
produced zero applicable edits. The mutation benchmark explains why this is not the whole story — a
single-file line range *does* apply — but the implementation step is a multi-file, multi-part task,
and on that the model still produces nothing usable. No recovery was attempted by me, because any
retry would have been me repairing her change.

## 5. Verification actually run

- `npx tsc -b --force` — clean (exit 0).
- Final full suite, alone: 3,863 / 3,819 / 11 / 33 in 667 s, exit 1 — the same 11 baseline
  failures, no new ones (`evidence/final-suite.txt`).
- One intermediate final run showed a 12th failure, caused by my own new playbook failing the
  repo's runnable-playbook schema. It was fixed in the playbook (not in the test), re-verified
  6/6 in `tests/self-change-awareness.test.ts`, and the whole suite was then re-run to the numbers
  above.
- Browser (WP07) — **not performed**: no change landed, so there is nothing to verify in the app.
- Interruption (WP06) — **not performed at implement**: the run produced no work to interrupt.
  H1.9's interruption evidence stands and is referenced, not re-run.

## 6. Provider routing and resources

Unchanged from H1.9: local → Groq → OpenRouter, registry-driven, cloud never used
(`allowCloud=0` produces `Groq skipped=policy`). The 7B model is not usable on this machine
(`llama-server … signal: killed`); it was removed to make room for the compared 3B models.

## 7. Interventions (all documented, none are her engineering)

| # | Intervention | Why |
| --- | --- | --- |
| 1 | Re-ran the baseline after `/usr/bin/time` was missing (exit 127) | A broken timer is not a baseline |
| 2 | Re-ran the final suite after the runner restarted mid-cycle | Authoritative numbers need a clean end |
| 3 | Removed `qwen2.5-coder:7b` from the model store | 7.9 GiB RAM OOM-kills it; re-pullable |
| 4 | Pulled `llama3.2:3b`, `qwen2.5:3b` for the comparison matrix | Choosing a tool the model doesn't have is not her failure |

## 8. What this mission actually established

One validated engineering improvement (the edit form works where the old one cannot, measured), one
measured remaining barrier (multi-file implementation still yields nothing), an authoritative
baseline, and a reproducible evaluation harness. It did **not** complete the H1.10 objective.
