# H1.12 — AUTONOMOUS ENGINEERING COMPLETION, VALIDATION & SELF-REPAIR · ACCEPTANCE RECORD

**Status: NOT COMPLETE.** The persistence objective was never achieved and the central capability
is not established. Every gate below is reported as measured.

| Item | Value |
| --- | --- |
| Start branch | `mission/h1-11-autonomous-mutation-convergence` |
| Start SHA (full) | `315061e6e7273a00129b72baf7b4f92f77093eec` |
| Remote parity | `origin/mission/h1-11-…` = `315061e6e7273a00129b72baf7b4f92f77093eec`; `origin/mission/h1-10-…` = `f3f312bd353802d9019865cf0f2fdb785ae6c0c3` — both exact |
| Working tree at start | clean (one evidence file written after H1.11's record; preserved in `94d09e74`) |
| Mission branch | `mission/h1-12-autonomous-engineering-completion` |
| Model | `qwen2.5-coder:3b` over local Ollama, `LELU_ALLOW_CLOUD=0`, temperature 0 |
| Hardware re-measured | 4 cores, **15,384 MiB RAM (~10 GiB available)**, no GPU — up from the 7.9 GiB H1.10 recorded |

---

## 1. What H1.11 actually left behind — the premise needed correcting

H1.11 said "35 complete line edits … applied to `ThreadStage.tsx`". They were applied **to an
isolated copy** and then refused. The record
`.lelu-runtime/h1-11/engineering/runs/internal-mx781dne-zrti3r.json` (07:16→08:14, 57.5 min) says:

```
status:  failed
summary: "The change did not pass its checks after 3 revision(s): syntax, typecheck ×4"
checks:  syntax false · test true · typecheck false    (four times)
```

and the repository proves where they ended:

```
$ git log --oneline -- src/app/scene/genesis/chat/thread/ThreadStage.tsx   # nothing from H1.11
$ git diff --stat f3f312bd HEAD                                           # no ThreadStage entry
```

**The 35 edits exist only as runtime evidence.** Nothing in the repository changed. H1.11's
objective was not achieved.

Call ledger of that run:

| # | purpose | finish | completion tokens | duration | outcome |
| --- | --- | --- | --- | --- | --- |
| 1 | implementation | `length` | 2,400 (cap) | 230 s | `proposed` — 35 edits salvaged |
| 2 | json-repair | `stop` | 1,168 | 81 s | a *different* plan ("add performance measurement") |
| 3 | revision 1 | `length` | 1,500 (cap) | 210 s | **`no-edits`** (truncated, discarded) |
| 4 | revision 2 | `stop` | 293 | 76 s | repeated 3 of the same edits |
| 5 | revision 3 | deadline-interrupted | 308 | **2,825 s** | `proposed`, 3 edits |

## 2. Her edits, judged on their merit (evaluator inspection, nothing rewritten)

Replay harness: `scripts/h1-12/replay-salvaged-edits.ts` (no inference; base text from
`git show 315061e6:<file>`, parsed with esbuild, the same tool the workflow's syntax gate uses).

```
salvaged: 35 · with expectFirst: 0
ranges: 444-444 445-445 447-447 450-450 … 510-510 511-511 513-513          (all single-line)
forward: 646 lines · ✘ [ERROR] The symbol "variantId" has already been declared
reverse: 646 lines · ✘ [ERROR] The symbol "variantId" has already been declared
VERDICT: forward and reverse are byte-identical — the applier is faithful; the content is the model's.
```

All 35 are **single-line ranges**, so no line drift is possible and applying them bottom-up gives
the same bytes. **The applier is faithful**; the corruption is hers. Against the `N| text`
numbering she was given:

| edit | line in her prompt | what she wrote there | verdict |
| --- | --- | --- | --- |
| 444 | `useSyncExternalStore(subscribeThread, …)` | same call, `variantFor()` → `MediatedStore.get()` | right line, wrong semantics |
| 447 | `setThreadConversationResolver(() => conversationId)` | `MediatedStore.get(conversationIdKey)` | replaces a resolver with a stored value |
| 450 | `const [ref, size] = useSize<HTMLDivElement>()` | `const variantId = MediatedStore.get(…)` | **wrong line** — 451 already declares `variantId` (survives ⇒ duplicate), and `ref`/`size` vanish |
| 458 | `// The window around the stage …` | `const showTabs = …` | off by one (that is 457) |
| 460 | `const root = ref.current?.closest(".lst-root")` | `root.dataset.immersive = …` | **deletes the `root` declaration**; 462's original assignment survives |
| 470 | `setImmersive((v) => {` | one-line `setImmersive((v) => MediatedStore.set(…))` | opens no block ⇒ the `')' expected` the parser named |
| 485-497 | frame-sampling `step` closure | same lines, but `const step = (now) => {` deleted | closure body orphaned |

The hypothesis was wrong in kind as well: `useState` is React's own state, not persistence.
Reading the store during render replaces a hook with a snapshot, so even a version that parses
cannot re-render on change.

## 3. Harness defects found and repaired (evaluator intervention, disclosed)

1. **A deadline-cut stream was reported as finished.** `ReasoningRouter.ts`: `truncated` was
   `finishReason === "length"`, but an aborted SSE stream has no `finish_reason`. Now
   `finishReason === "length" || completion.streamInterrupted === true`.
2. **A truncated revision was thrown away.** `InternalEngineeringWorkflow.ts`: revision 1 of the
   H1.11 run wrote 4,872 characters of valid edits and was recorded `no-edits`. The revision path
   now runs `salvageEditObjects()` and records `truncation.salvaged`. **Measured working:** in the
   H1.12 run, revision 2 was cut at 1,500 tokens and its edits were kept as `proposed`.
3. **The repair prompt showed the objective's lines, not the failing lines.** It now appends a
   numbered window around each line the checks named (`windowAroundLine`).
4. **The journal front matter H1.11 wrote never parsed.** `plugins/selfJournalApi.ts` splits
   `playbooks:` on commas, so `playbooks: [h1-11-truncation-salvage]` resolved to the literal id
   `[h1-11-truncation-salvage]` and failed `journal entries are well-formed and name playbooks that
   exist` on the full suite. Both entries now use the comma form every other journal uses. H1.11
   never ran the suite, so this was inherited, not new.

`npx tsc -b --force` clean after the code repairs.

## 4. H1.12 run: the same change, run again

`scripts/h1-12/` is H1.11's session retargeted; the objective carried over untouched
(`persistence-bypass@…/ThreadStage.tsx`). Run `internal-mx7a9kxv-36lsl6`, 740 s:

| # | purpose | finish | completion tokens | duration | outcome |
| --- | --- | --- | --- | --- | --- |
| 0 | selection | `stop` | 92 | 7 s | re-selected the same objective |
| 1 | implementation | `length` | 2,400 | 244 s | `proposed` — **7,660 chars, byte-identical to H1.11's reply 1** |
| 2 | json-repair | `stop` | 1,168 | 83 s | the performance-measurement plan again |
| 3 | revision 1 | `stop` | 216 | 87 s | `no-edits` |
| 4 | revision 2 | `length` | 1,500 | 224 s | `proposed` — **salvaged, not discarded** (repair #2 working) |
| 5 | revision 3 | `stop` | 297 | 74 s | `proposed`, 3 edits |

Result: `status: failed`, `failure.kind: checks-failed`,
`checks: syntax false · test true · typecheck false` (×4), errors at `ThreadStage.tsx:467` then
`:507`.

At temperature 0 the model reproduces the same wrong rewrite byte for byte, and three revisions
do not move it. **8 generations across two runs, 0 passing checks.** Further retries are
provably redundant, not merely expensive, which is why they stopped here.

## 5. Her own account of her edits (G2, her reasoning)

`scripts/h1-12/inspect-edits.ts` showed her all 35 edits beside the lines they actually replaced
and asked which were wrong. Full text in
`docs/missions/h1-12/evidence/self-inspection.json` (167 tokens, 53 s):

> 1. The edits that are right are those that replace the lines with the correct use of the
>    MediatedStore. The edits that are wrong are those that replace the lines with incorrect or
>    incomplete code.
> 2. The persistence bypass in this component consists of direct storage calls **to the
>    MediatedStore**. …
> 3. In my next attempt, I would … ensure that all state setters are replaced with calls to the
>    MediatedStore's set method.

She named **no** wrong edit, inverted the definition of the bypass, and proposed the same plan that
had just failed twice. This is the mission's most important finding: she can generate, and she
cannot yet diagnose her own output.

## 6. The persistence objective, established independently (evaluator reading)

Read-only inspection of the current repository, recorded so the next pass does not have to
rediscover it. `ThreadStage.tsx` bypasses mediation at four places:

| line | call | behaviour that must survive |
| --- | --- | --- |
| 140 | `window.sessionStorage.setItem("lelu.browser.pending-url", url)` | a URL queued for the browser panel survives a reload |
| 456 | `localStorage.getItem("lelu.thread.immersive")` | immersive defaults to **true**; only `"false"` turns it off |
| 472 | `localStorage.setItem("lelu.thread.immersive", …)` | the toggle persists |
| 482 / 506 | `localStorage.getItem/setItem("lelu.thread.fx")` | fx defaults to `"auto"`; the cycle persists |

The authoritative boundary is `MediatedStore` (`get/set/getRaw/setRaw/remove`), which routes through
a `PersistenceStore` provider and imports legacy `KvStore` bytes on first read. **The whole point
is to swap the read/write address, not to replace `useState` with a render-time read.** There is
**no existing test** for `ThreadStage` (`tests/thread-variants.test.ts` covers variants only), so
the objective requires her to author one — which she never did.

## 7. Regression (G9)

Authoritative H1.10 baseline: 3,863 tests · 3,819 passing · 11 failing · 33 skipped.

| run | tests | pass | fail | skip | duration | failure identities |
| --- | --- | --- | --- | --- | --- | --- |
| H1.10 baseline | 3,863 | 3,819 | 11 | 33 | 603 s | 11 known |
| H1.12 interim (before the journal fix) | 3,863 | 3,818 | 12 | 33 | 582 s | 11 known **+ `journal entries are well-formed and name playbooks that exist`** |
| H1.12 final (after the journal fix) | 3,863 | 3,819 | 11 | 33 | 585 s | the same 11 — `diff` against the baseline identity list is empty |

Logs: `.lelu-runtime/h1-12/full-suite.txt` (interim), `.lelu-runtime/h1-12/full-suite-final.txt` (final).

## 8. Gates

| Gate | Status | Evidence |
| --- | --- | --- |
| G1 exact starting state + remote parity | **PASS** | full SHA, clean tree, `git ls-remote` identical on both branches |
| G2 35-edit implementation inspected and understood | **FAIL (hers) / PASS (evaluator)** | §2 evaluator table + replay; §5 her answer names no wrong edit |
| G3 persistence objective independently established | **PARTIAL** | evaluator established it from the repository (§6); she never inspected the architecture and restated the premise wrongly (§5) |
| G4 her tests created and executed | **FAIL** | no `tests/*.test.ts` was ever proposed; the workflow's `test` check ran the pre-existing suite and passed while her file did not parse |
| G5 her implementation validated | **FAIL** | 0 of 4 check rounds passed syntax or typecheck, twice; nothing reached the repository |
| G6 self-repair demonstrated when required | **FAIL** | 6 revision attempts (3 per run) with real failure text and, in the second run, the failing lines shown; none resolved |
| G7 persistence behaviour independently verified | **FAIL** | there is no working implementation to verify |
| G8 reload / restart durability verified | **NOT VERIFIED** | no implementation, so nothing to reload |
| G9 full regression preserved | **PASS** | §7; the one new failure was mine (journal front matter) and is fixed |
| G10 independent evaluator confirms evidence and boundaries | **PASS** | §3 lists every intervention with file and effect; no production change, test or plan was authored by the evaluator |

## 9. Verdict

**H1.12 is NOT COMPLETE.** The persistence bypass is still in the repository, unchanged.

Central question — *can LÉLU take her own generated engineering work, prove it correct, discover
what is wrong, repair it, and demonstrate that the repaired system works?* Measured answer:
**no, not on this hardware and model, for this objective.** She generates edits, in abundance. She
cannot yet judge them: her own account (§5) contradicts the file she was shown, and her revisions
repeat the same broken rewrite.

What is proven instead: the mutation pipeline is faithful and honest. Thirty-five edits were
applied exactly as written, four checks rejected them each time, and the repository was never
polluted. The failure is recorded with its prompt, prompt tokens, finish reason, duration, outcome
and exact compiler error.

**What would unblock it** — all of these are hers to do next:
1. Scope: one edit per reply, each one parseable alone, instead of a 70-line region rewrite.
2. Keep `useState` for UI state; move only the storage address to `MediatedStore`.
3. Replay her own edits (`scripts/h1-12/replay-salvaged-edits.ts`) and read the line each one
   replaced before proposing the next.

## 10. Raw evidence index

- `.lelu-runtime/h1-11/engineering/runs/internal-mx77roh7-jm87e3.json` — the truncated reply that
  yielded all 35 edits, with its prompt.
- `.lelu-runtime/h1-11/engineering/runs/internal-mx781dne-zrti3r.json` — H1.11's failed run.
- `.lelu-runtime/h1-12/engineering/runs/internal-mx7a9kxv-36lsl6.json` — H1.12's failed run.
- `scripts/h1-12/replay-salvaged-edits.ts` — forward/reverse application + parse, reproducible
  offline, no inference.
- `docs/missions/h1-12/evidence/self-inspection.json` — her verbatim answer and the prompt shown.
- `.lelu-runtime/h1-12/full-suite.txt`, `full-suite-final.txt` — suite logs.
