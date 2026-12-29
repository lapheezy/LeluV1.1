# H1-27 — Local Autonomy Recovery & Chat Reliability

**Verdict: FAIL on the autonomy criteria.** The chat regression is repaired and verified in the
running app. Five local-pathway defects are repaired with tests, and the request path is traced
to its exact exclusion. LÉLU's independent discovery was refused twice on the local model for
the same provenance failure, so no independent plan or implementation exists to count.

| | |
|---|---|
| Branch | `mission/h1-20-operational-autonomy` |
| HEAD at start (full) | `7491a4b2d1290ada3d4f7a8d548eeb0859011090` |
| Worktree at start | clean (`git status --porcelain` empty) |
| Code commit (this mission) | `c1f5e6dd850be6e9de767b7e39adb32860802f07` — chat repair, five pathway repairs, seven tests |
| Remote | `origin/mission/h1-20-operational-autonomy` = `378830a143551d085e8df34943f4600c8677587a` (unchanged; nothing pushed) |
| H1.23 examined | tip `131d52aa148e96c612fcda7c440185890c4bea85`, merge-base `95a5f4a76d4c2969ec50ecc68d252fea230f25d6` |
| H1.23 divergence | 637 files, +29,236 / −104,737 — **not merged**; only the one-line repair and its test were taken |
| Model | `qwen2.5-coder:3b` Q4_K_M (1.93 GB, CPU), server context 8192 |
| Local runs | `H1_21_PROVIDER=local`, `allowCloud=false` — no cloud rung in her cycle |
| Node / npm | v24.22.1 / 11.19.1; `node_modules` present (691 entries), no reinstall needed |
| Disk / RAM at start | 87 GB of 99 GB used (89%), 12 GB free; 15 GB RAM, 13 GB available |

## 1. Environment established before any change

* Branch, full HEAD, clean worktree and remote state verified (table above); no reset, merge,
  cherry-pick, push or deploy was performed.
* `origin` was queried directly: it is 13+ commits behind local HEAD, as H1.26 recorded.
* Ollama was already serving (`ollama serve`, pid 24909) and `/api/tags` returned
  `qwen2.5-coder:3b`. Vite was already serving on `0.0.0.0:3010` (pid 25110).
* The app was opened at the existing preview origin and returned the previous H1.26
  conversation, so persistence is real, not assumed.

## 2. Genesis chat reliability — repaired and verified

### 2.1 The defect, as H1.26 measured it

`expand()` in `src/app/scene/genesis/GenesisCore.tsx` restored `activePanel:"chat"`. At desktop
width nothing renders that panel: `CoreChat` and `CosmosHome` mount only while
`activePanel === "none"`. Expanding therefore unmounted the conversation and left the
CLOUD IDENTITY (sign-in) surface where the chat had been.

### 2.2 The smallest safe recovery

H1.23 commit `131d52aa` contains the fix as **one line** plus a 20-line regression test. This
mission took exactly those and nothing else:

* `src/app/scene/genesis/GenesisCore.tsx:2340` — `activePanel:"chat"` → `activePanel:"none"`.
* `tests/chat-surface.test.ts` — the regression test that fails on the old value.

The other 637 files of that branch were left untouched. `minimize()` already wrote `"none"`, so
the two now agree; neither method writes `activeConversationId`, `conversations` or `messages`,
which is why the conversation itself was never destroyed.

### 2.3 Observed in the running app (1024×768)

| Step | DOM / behaviour |
|---|---|
| Launch | previous conversation text present; `[data-core-chat]` = 1; textarea = 1; panel `none`; sign-in card overlaid and dismissible |
| Minimize Genesis | control becomes **Expand Genesis**; chat unmounts from view |
| Expand Genesis | control becomes **Minimize Genesis**; `[data-core-chat]` = 1; textarea = 1 (`Talk to LÉLU…`); `[data-panel]` = `["none"]`; `CLOUD IDENTITY` = **false**; the earlier conversation text is still present |
| Exchange 1 | sent through the restored composer; answered ("Gave the top window the whole workspace… 0 model calls" — an on-device workspace action) |
| Exchange 2 | `Hello LÉLU — reply with one short sentence.` → `Hello.` (model-backed) |
| Composer state | textarea emptied after send, still present and focusable |

Screenshots (genuine page captures, inline in the final reply):

* `artifacts/ui/h1-27/01-launch.png` — launch, prior conversation restored
* `artifacts/ui/h1-27/03-expanded-restored.png` — after Expand: conversation + composer, no CLOUD IDENTITY
* `artifacts/ui/h1-27/04-exchange1-sent.png` — message delivered
* `artifacts/ui/h1-27/05-exchange1-answer.png` — answer rendered
* `artifacts/ui/h1-27/06-exchange2-answer.png` — second exchange answered

Capture note: `Page.captureScreenshot` timed out twice while the WebGL scene was animating
(recorded, retried, then succeeded). `02-minimized.png` could not be captured before Expand; the
minimized state is evidenced by the control label (`Expand Genesis`) and the unmounted chat.

## 3. Local autonomous engineering — five repairs, each with a test

`src/core/selfdev/IndependentEngineeringCycle.ts` and
`src/core/engineering/InternalEngineeringWorkflow.ts` changed; the diff is
**+446 / −18 across 8 files** (including tests, journal and report).

1. **Evidence provenance is now an id, not a copied command line.**
   The discovery prompt prints `E1| <line>`, `E2| …`; a citation resolves from the id to the
   real line before it is stored. A journal lesson id is refused **by name**, e.g.
   `candidate "…" cites the journal lesson id "5222e720-…" where an evidence id (E1, E2, …) or
   a verbatim evidence line is required`. This is the exact H1.26 failure, now actionable.
2. **Discovery must name 1–3 real investigation targets.** Zero, or a list of invented paths,
   is refused with the paths quoted back. (H1.26 accepted zero targets, then planned from a
   prompt with no source.)
3. **Plans must be distinct and anchored.** A step repeating an earlier objective is dropped
   with a refusal; a step whose objective does not contain its own target path is refused.
4. **Recovery spends its budget.** `diagnose()` previously returned on the first unusable
   reply, so one unparseable local answer ended the recovery arm. It now retries with the
   refusal and a minimal valid JSON shape, and a diagnosis's `evidence` must be quoted from the
   failure output, check results or her own refused reply.
5. **The applier refuses the two edits H1.26 actually produced.** A `return` inserted at module
   scope and a name used above the line that declares it (`investigationTargets` before its
   declaration at line 450) are now refused with the declaration's line number, before a check
   cycle is spent on them.

Checked: `tests/h1-21-independent-cycle.test.ts`, `tests/chat-surface.test.ts`,
`tests/engineering-workflow-recovery.test.ts` → **57/57 pass**; `npm run typecheck` (`tsc -b
--force`) → **exit 0**.

## 4. Local inference request path — traced, with the precise blocker

* **Browser chat cannot reach the local model today, by design.**
  `src/core/Endpoints.ts:460-469` excludes `localInference` from `BROKERED_IN_BROWSER` with the
  comment that there is no server-side broker for it; `:488-505` rewrites only brokered
  providers to `/api/model/<id>/<path>`.
  `plugins/modelApi.ts:77-129` forwards only the `BROKERED` record, answers `404 No brokered
  provider …` for anything else (`:813-825`) and `403` for cross-origin requests (`:829-833`).
  `src/core/runtime/local/LocalLLMAdapter.ts:53,93-95,152-158` fetches `localhost:11434` and
  only probes localhost when the page itself is served from localhost.
  `src/core/model/ModelRouter.ts:175` registers local so routing never selects it to generate.
* **Engineering execution does use the local model, and it is traced.**
  `scripts/h1-21/cycle.ts:141-145` builds the router with `order:[H1_21_PROVIDER]` and
  `allowCloud: H1_21_PROVIDER !== "local"`, so a local run has no cloud rung. `ReasoningRouter`
  calls `endpoint("localInference")` (`:398`), i.e. `http://127.0.0.1:11434/v1`
  (`Endpoints.ts:169-170`), and every attempt is written to the router ledger.
  The h27a ledger below contains **only** `backend:"local"` records.
* **Blocker, stated precisely.** Routing browser chat to Ollama requires a new broker entry with
  no credential, adding it to `BROKERED_IN_BROWSER`, and an authorization gate because
  `/api/model/*` is otherwise reachable by any same-origin page and would spend the server's CPU
  against the local model. That is a new routing surface, not a repair of an existing one, so it
  was **not** implemented. The safe design, if the owner authorises it, is a server-only
  `/api/model/localInference` handler bound to loopback upstream, gated by the existing
  local-development identity in `plugins/accessGate.ts` (which already singles out agent routes,
  `:266`), with no key material. No silent fallback occurred: our runs pinned `local` and
  disabled cloud.

## 5. LÉLU's own run — discovery refused twice, same provenance failure

`discover --label h27a`, evidence bundle built from the current tree
(56 signals, 2,018 real paths, `head 7491a4b2`; typecheck and test batch **run**, not cached):

| Call | Duration | Chars | Finish | Outcome |
|---|---|---|---|---|
| 1 | **568.343 s** | 1,804 | stop | refused: both candidates cite lesson id `5222e720-…` |
| 2 (repair) | **57.688 s** | 1,610 | stop | refused identically |

Her reply is kept verbatim in `docs/missions/h1-21/evidence/h27a/discovery.json`. Both candidates
are the same two from H1.26:

* "Fix incorrect durability flag logic" — already guarded at
  `src/core/selfdev/DevelopmentJournal.ts:231`; not a present defect.
* "Refactor TODO/FIXME detection logic" — `scripts/h1-21/evidence.ts:282` uses one
  `git grep -E` per marker; no defect is present there either.

No plan and no implementation exist for h27a because discovery was refused. I did **not**
substitute a directed objective and present it as her discovery; H1.26's directed attempt
remains the prior record and is not counted here.

## 6. Verification and baseline comparison

* Focused suites: **57/57 pass** (`h1-21-independent-cycle`, `chat-surface`,
  `engineering-workflow-recovery`).
* `npm run typecheck`: **exit 0**.
* Journal validity is covered by `tests/self-awareness.test.ts` in the full suite.
* Full suite (all `tests/*.test.ts(x)` except `autonomy-end-to-end`):

* Full suite (`npm test`, 2026-12-08): **3,973 tests / 3,925 pass / 15 fail / 33 skipped**
  in 737 s. Log: `docs/missions/h1-27/evidence/full-suite.log`.
* **Compared by test identity**, not by count: `comm` between the failing names here and in
  `docs/missions/h1-24/evidence/full-suite.log` (3,963 / 3,916 / 14 failures) is **empty**
  once one environmental failure is excluded. That failure was
  `she changes on her own by occasion, and keeps a look a person chose` in
  `tests/outfit-switching.test.ts`: the running app had written
  `leluverse/assets/characters/lelu_character/manifests/character.json` and
  `.../generation_logs/events.ndjson` during the UI session. Those generated files were
  restored to HEAD and the suite then passed **3/3** — so no change in this mission caused it.
* No new failure remains. The 14 baseline failures are unchanged by identity (the Genesis
  interface placeholders, V2 evidence hashes, one credential-scan test, one chat-window tab
  test, one playbook-script test and the character/space suites).

Baseline for identity comparison: `docs/missions/h1-24/evidence/full-suite.log`
(3,963 tests / 3,916 pass / 14 fail). Failures are compared **by test identity**, not by count.

## 7. Resources and whether the environment survived

* One local call took **568 s** because another chat's local cycle was using the same Ollama
  instance (7–8 tok/s, single model loaded); the retry took 57.7 s once the slot freed.
* Disk went from 12 GB to 11 GB free (90%); no workspace cleanup was needed beyond existing
  runtimes. RAM stayed comfortable (13 GB available).
* Dependencies survived the mission (no reinstall); Ollama and Vite were still running at the
  end, and every screenshot was captured from the live app. No 24/7 claim is made: processes do
  not survive host archiving.

## 8. Remaining blockers and next mission

1. **Provenance on a 3B model.** Even with three-character evidence ids, `qwen2.5-coder:3b`
   reports a lesson id as a measurement, twice, with the refusal in front of it. The next
   experiment is a stronger local model (7B+ with the same contract) or an edit contract in
   which the harness supplies the measured anchor and the model supplies only replacement text.
2. **Browser chat to local inference.** Intentional exclusion; needs a new, authorised,
   authenticated server route (design in §4), not a repair.
3. **H1.23 integration.** Do not merge the branch. If its wider chat work is wanted later, cut
   from this commit and cherry-pick only `131d52aa`, then re-run Minimize → Expand → send plus
   the two `GenesisInterface` suites.

## 9. Verdict against the stated criteria

| Criterion | Result |
|---|---|
| Genesis chat survives minimize and expand | **PASS** — observed, DOM + screenshots |
| Conversation history and composer remain functional | **PASS** — two exchanges after Expand |
| Local inference requests explicitly traced and verified | **PASS** — router ledger, local-only, no cloud rung |
| Discovery uses valid evidence references | **FAIL** — refused twice for lesson-id citations |
| Plans contain actionable, non-duplicated steps | **Not reached** (no accepted discovery); validator now enforces it |
| Implementation correctly anchored | **Not reached**; applier now refuses the measured bad anchors |
| Failure recovery works | **PASS as a pathway** (retry loop + grounding, tested); **no local recovery output** to show |
| At least one genuine bounded implementation via local inference passes verification | **FAIL** |
| Existing failures compared by identity | **PASS** — `comm` empty against the H1.24 baseline (§6) |
| No new unexplained regressions | **PASS** — one environmental failure explained, restored and re-verified (§6) |
| Screenshots after meaningful UI actions | **PASS** (one capture failure recorded and retried) |
| Resource usage and environment survival recorded | **PASS** (§7) |

**Final verdict: FAIL.** Chat reliability and the local pathway improved measurably; autonomy
did not. Nothing partial is presented as autonomy success.
