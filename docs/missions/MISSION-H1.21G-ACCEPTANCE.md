# MISSION H1.21G — Conversational Continuity and Autonomous Initiation Acceptance

**Date:** 2026-12-11
**Branch:** `freebuff/2d4eb23678b614abecb0a95e`
**Starting HEAD:** `0598e087b6ef7c2db8d43adca3b0f71a269d96b9` (verified before any work)
**Mode:** READ-ONLY acceptance. No existing file was edited, renamed or deleted. All new material is under `docs/missions/h1.21g/`.
**Roles:** LÉLU is the subject of the acceptance. Freebuff operated the tests and wrote this report as independent verifier. No fix was implemented.

**Overall result: PARTIAL. H1.21F is not ready for acceptance.**
Two findings block it:

1. **A second restore appends a second continuation.** The idempotence claim in H1.21F is false. Proven live (section WP02).
2. **WP03 (1440×900) is BLOCKED.** The cloud browser harness failed; no 1440×900 evidence exists. This was also never measured in H1.21F.

Everything else asked for was tested live, except where noted.

---

# REPAIR ADDENDUM — 2026-12-11 (supersedes the READ-ONLY mode above)

The owner changed the sequence after the acceptance run: Freebuff must repair the defects first,
show before-and-after evidence, and then hand the repair to LÉLU. This section records that work.
The acceptance body below is kept as the record of what was measured before the repair.

## R1 — Duplicate continuation — FIXED and verified

**Cause.** `continueAfterRestore` derived the continuation id from the last message. Its own write
became the last message, so a repeat computed a new id and appended again.

**Change.** `src/app/scene/genesis/conversation/ContinuationRuntime.ts`: the id is anchored to the
last **real** turn (the newest message whose id does not start with `h121f-cont-`). A second guard
recognises a stored continuation written after that anchor, including the nested ids produced by the
old code. Neither guard calls the provider.

**Before.** Experiment C: 3 messages → 5; ids
`h121f-cont-<conv>-a-…` then `h121f-cont-<conv>-h121f-cont-<conv>-a-…`.

**After, live provider** (`repair/live-repeat-restore.json`): counts 1 → 2 → 2; one continuation id;
the second call returned `alreadyPresent: true` with the same id.

**After, browser at 1440×900** (`repair/wp03-1440x900.json`): counts 1 → 2 → 2; one continuation id.

**Regression test.** `tests/continuation-idempotence-h1-21g.test.ts`, 2 tests. Run against the old
file (`0598e087`), the first test fails (`actual: false, expected: true`); against the repair, both
pass. Typecheck `tsc -b --force` exit 0; the H1.21F suites still pass (36/36 with the new file).

**Remaining gap, handed to LÉLU.** Two simultaneous calls still both pass the check before either
appends: 2 provider calls, 1 stored message, the second result says `alreadyPresent: false`
(`repair/repro-concurrent.ts`).

## R2 — 1440×900 visual blocker — RESOLVED

The blocker was the harness, not the layout. The VM had no Chromium system libraries and no fonts.
Both were supplied outside the project (extracted Debian packages in `/tmp`, a local fontconfig).
A real Chromium page then held `innerWidth 1440`, `innerHeight 900`.

Measured with the real restore panel on screen (`repair/wp03-1440x900.json`):

| Item | Value |
|---|---|
| Viewport | 1440×900, dpr 1 |
| Panel | 340×196 at (1092, 696); right 1432, bottom 892 — inside |
| Buttons | Try again 89×40, No 110×40, Yes 110×40; none clipped |
| Horizontal overflow | 0 |
| Repeat restore | 1 → 2 → 2 messages, one continuation |

Screenshots: `repair/wp03-00-baseline-1440x900.png`, `wp03-01-panel-1440x900.png`,
`wp03-02-after-first-restore-1440x900.png`, `wp03-03-after-repeat-1440x900.png`,
`wp03-04-panel-closeup.png`. The first attempts were blank because the container had no fonts; text
boxes had zero height. That is recorded, not hidden.

**Not proven at the time:** the browser profile was signed out, so the click's own continuation was
not captured. That was fixed on 2026-12-12: `repair/wp05-signed-click.mjs` presses "Yes, Restore"
with a real mouse, and the click's continuation is in the store and in the screenshot (R3, second
round). The profile is STILL signed out — no Supabase account exists here — and the exact block is
recorded in `repair/wp05-SIGNIN-BLOCK.md`. The provider may answer from a fallback rung.

## R3 — Concurrent restores — FIXED by Freebuff, LÉLU's improvement NOT demonstrated

**The gap.** Two simultaneous calls both passed the check before either appended: 2 provider calls,
1 stored message, the second result said `alreadyPresent: false` (`repair/repro-concurrent.ts`).

**Freebuff's fix.** `ContinuationRuntime` now keeps `private readonly continuing = new
Map<string, Promise<ContinuationResult>>()`. The public `continueAfterRestore` returns the running
promise with `alreadyPresent: true` to a second caller; otherwise it stores the work and deletes it
in `finally`. The original body is unchanged as `continueAfterRestoreOnce`.

**After** (`repair/repro-concurrent.ts`): 1 provider call, 2 messages, 1 continuation, second result
`alreadyPresent: true`. Typecheck exit 0; the idempotence tests still pass.

**LÉLU's part.** `docs/missions/MISSION-H1.21G-REPAIR-HANDOFF.md` gives her the diff, the evidence
and the bounded improvement. Her pathway (`scripts/h1-20/engineering.ts`, the production isolated
copy and router) did this:

| Attempt | What she produced | Outcome |
|---|---|---|
| `lelu/engineering-h1-21g-lelu.json` | selected the correct file; correct issue and plan | implementation reply empty (Groq) |
| `lelu/engineering-h1-21g-lelu-2.json` | — | selection reply empty (Groq) |
| `lelu/engineering-h1-21g-lelu-or.json` | correct selection and plan | implementation reply empty (OpenRouter, 44.5 s) |
| `lelu/engineering-h1-21g-lelu-4.json` | a structured edit set | edit refused: 61 lines > 60; revisions used mid-line search text; she invented `this.performContinuation()` |
| `lelu/engineering-h1-21g-lelu-6.json` | the three-edit decomposition | first edit rejected; revision inserted a duplicate method (syntax error) |
| `lelu/engineering-h1-21g-lelu-test.json` | a test file | invented `node-localstorage` and `../src/MultiChatStore`, duplicated the stub block, syntax errors |
| `lelu/engineering-h1-21g-lelu-test-2.json` | — | Groq 413 (8,181 input tokens > 7,000 ITPM) |

Her **inspection and plan are correct** and are quoted verbatim in `repair/lelu/LELU-INSPECTION.md`.
Her **edits and test are not valid**, so no change of hers was applied. That is a measured capability
boundary of the model on this task, not a provider failure and not a pass.

**Pathway change, disclosed.** Three empty implementation replies and one selection reply cut at 127
characters showed the model spending its whole budget on hidden reasoning. `InternalEngineeringWorkflow`
now sends `reasoningEffort: "low"` for selection, implementation and revision. That let her produce
edits at all; it did not make them correct. Typecheck after this change: exit 0.

### R3, second round — 2026-12-12

**The repair is committed.** Branch `freebuff/2d4eb23678b614abecb0a95e`, HEAD
`8682c05d0ab2699477d6f60e594a223f76c615a1` on top of the expected start commit
`0598e087b6ef7c2db8d43adca3b0f71a269d96b9`. Not pushed. The proof was re-run before the commit and
saved in `repair/PROOF.md`: the new test fails 3/3 on the old file and passes 3/3 on the repair,
concurrency is 1 provider call and 1 stored message, 5 focused tests pass, `tsc -b --force` exits 0.

**The live click is captured** (`repair/wp05-1440x900.json`, images `repair/wp05-0*.png`):

| Step | Store | Panel / event |
|---|---|---|
| before the click | 1 user message | panel 340×196 at (1092,696), `fits: true`; the press centre resolves to the button |
| after a real mouse click | 2 messages | event `ok: true`, `alreadyPresent: false`, id `…-u-1797104426493` |
| after a page reload | 2 messages; snapshot and live store agree | the continuation survived, once |
| second offer, second real click | 2 messages | event `ok: true`, `alreadyPresent: true`, same id |

The session was NOT signed in. `session.supabaseTokenKeys` is empty and the sign-in card is in every
frame. That item is blocked on a credential only the owner can give (`repair/wp05-SIGNIN-BLOCK.md`).

**Her engineering, this round.** Two tasks of the same shape. Status is per attempt; only
**independent** counts as capability. `repair/lelu/ATTEMPTS.md` holds the detail.

| Task | Attempt | Result |
|---|---|---|
| A — fix the failed shared call's `alreadyPresent` and test it | `h1-21g-lelu-a1` | **invalid**: the test file was replaced (+32/−149), invented `AIService` path, named import of a default export, `../../` paths |
| A, retry with guidance | `h1-21g-lelu-a2` | **invalid**: the source edit landed on the wrong block and broke the file (`TS1472`), a return was duplicated, wrong stub shape |
| B — test that a new user turn gets a new continuation id | `h1-21g-lelu-b1` | **independent**: her own test, the file's own helpers, checks syntax/test/typecheck true, applied through `scripts/h1-20/apply.ts`, then 4/4 tests and `tsc` exit 0 in the real tree |
| A, third and fourth attempts | `h1-21g-lelu-a3`, `-a4` | **invalid**: a3 made no change (reversed line range); a4 got the one-line fix right in substance but wrote three new test files instead of appending one test |

She found the defect and the place in every attempt, in her own words; a3 and a4 stated the exact
one-line fix. What she could not do reliably is produce a bounded edit that applies and a test that
runs: 4 attempts, 4 invalid deliverables. Task B is her first independently valid change.

**Verdict.** The original defect and the 1440×900 blocker are repaired, committed and verified. LÉLU's
further improvement is **DEMONSTRATED ON ONE TASK (B), NOT DEMONSTRATED ON THE CODE-CHANGE TASK (A)**.
The signed-in variant of the live click remains blocked on an account credential.

### R3, third round — task C — 2026-12-12

A smaller code task than A: the file, line 320 quoted exactly, the exact
replacement, one existing test file, no new files, and the exact assertion
`assert.equal(second.alreadyPresent, false);`. Two attempts were allowed.

| Attempt | Source | Test | Verdict |
|---|---|---|---|
| `h1-21g-lelu-c1` | correct one-line change | replaced line 187 and nested the test inside the previous one; it ran as a subtest and passed | **invalid** |
| `h1-21g-lelu-c2` (append range tightened only) | correct one-line change | same nesting, same replaced line | **invalid** |

Checks in both runs: syntax true, test true, typecheck true, 0 revisions. C1
was applied for measurement (apply scope: the two paths, so a created file is
refused): 5 tests, 5 pass, her subtest listed. It was reverted because the
deliverable is not a top-level test and altered a line it was told to keep.

Her assertion is real: placed at the top level on the UNFIXED source it fails
(`actual: true, expected: false`); with her one-line change it passes. Only the
placement is wrong.

**Task C is not solved.** Two attempts, both invalid on placement, with the
anchor spelled out in full. The task text is fixed for the next round:
`repair/lelu/TASK-TEMPLATE.md` makes every anchor a numbered replacement and
removes the words "after" and "append". The diagnosis, with a2 and a3 compared
to the file, is in `repair/lelu/ATTEMPTS.md`.

The new defect her work found is still in the tree: a waiter on a FAILED shared
restore is told `alreadyPresent: true` at
`src/app/scene/genesis/conversation/ContinuationRuntime.ts:320`. It is recorded
here as open, not fixed.

---

## WP00 — Baseline

| Item | Value |
|---|---|
| Branch | `freebuff/2d4eb23678b614abecb0a95e` |
| Full HEAD | `0598e087b6ef7c2db8d43adca3b0f71a269d96b9` |
| Required start | `0598e087b6ef7c2db8d43adca3b0f71a269d96b9` — matches |
| Worktree at start | clean (`git status --porcelain` empty) |
| H1.21F ancestor | yes |
| H1.21E ancestor | yes |

Provider configuration (names only, no values): Groq has three key slots (`GROQ_API_KEY_1..3`); OpenRouter has three (`OPENROUTER_API_KEY`, `_2`, `_7`). Cerebras, Mistral, Fireworks, Anthropic and Gemini have no key and report themselves unconfigured. Provider identity actually used in this run: **Groq / `openai/gpt-oss-120b`** and **OpenRouter / `nvidia/nemotron-3-ultra-550b-a55b:free`**.

Test infrastructure: `node:test` through `tsx` (`npm test`, 4,061 tests, serial). A local Playwright is not usable in this VM (Chromium system libraries are missing and there is no root). Browser evidence can only come from the Cloud Browser.

Existing H1.21F evidence is preserved unchanged in `docs/missions/evidence/` (11 files). Nothing was overwritten.

Evidence: `evidence/wp00-baseline.json`.

---

## WP01 — The three missing live experiments

All three ran through the real H1.21F path in Node: `MultiChatStore` → `ContinuityLedger` → `ContinuationRuntime` → `AIService.speakInConversation` → provider. Two headless shims were needed and are stated in the harness header: an in-memory `localStorage` (the browser has one) and `fake-indexeddb`, installed **outside** the project in `/tmp` (no dependency was added). `.env.local` was read into `process.env` because `tsx` does not load it.

Model lines were quoted from the provider response. Provider, model and latency are recorded next to every line.

### Experiment B — unanswered question — PASS

Conversation `69f95fab-94ba-456d-b269-485ad7d196e6` ("Rooftop garden irrigation").

Her turn, written by the provider (Groq, `openai/gpt-oss-120b`):

> Right — so I can map out a drip system once I know the exact size of each raised bed and where the water line will enter the roof. What are the length, width, and height of each bed, and where will the water source be located?

No user turn followed. Classification: `awaiting-answer`, `offerable: true`, with the question quoted from the record.

Her opening (Groq, 701 ms, 1 attempt):

> To design the drip layout I need each bed’s length, width, height, and the roof water entry point—could you provide those details?

| Check | Result |
|---|---|
| Recognises her own unanswered question | PASS |
| The question itself is model-written, not a template | PASS (Groq / `openai/gpt-oss-120b`) |
| Opening names the unresolved work | PASS |
| Does not answer her own question with an invented fact | PASS (no "I have measured/checked/already…") |
| Passes the H1.21F line validator | PASS (no problems) |
| No invented device, permission, network or hardware failure | PASS |
| **False positive:** question is answered, so nothing is open | PASS — reclassified `completed`, not offered |
| **Duplicate offers:** two concurrent `prepare()` calls | PASS — one line, one successful provider call |

The only behaviour worth noting: the opening re-asks the same facts in different words rather than acknowledging that the question was already put. It is grounded and not invented, but it is not a new move in the conversation.

### Experiment C — ongoing project — PASS (with one provider-blocked first attempt)

Conversation `a1b68ab3-230a-453d-b177-b06ac8a97c55` ("Kitchen move — inventory work").

The ledger recorded three real objectives from one user turn: "the kitchen inventory", "the recipe index", "the shopping list". State: `unfinished`, `offerable: true`.

The first opening attempt was empty: four tries were refused by provider limits (Groq daily tokens, then the 12 s OpenRouter budget). The retry on the restored record succeeded (Groq, 712 ms):

> Shall we begin cataloguing pantry staples for the kitchen inventory, then move on to the fridge items?

The continuation (Groq), appended once:

> Resuming from asking if you have an existing list. I recommend we jot down every item you see in the kitchen, then group them by category. The trade‑off is speed versus detail—a quick list gets us moving, a thorough one takes longer. I’m assuming you have at least a rough sense of what’s there. Do you want to start with a simple list now?

This is accurate: her previous turn really did ask "Do you already have a list of items to build on?".

| Check | Result |
|---|---|
| Recognises the unfinished project from the real ledger | PASS (3 open objectives) |
| Opening resumes the actual project | PASS (after retry) |
| Opening is not the ledger's hardcoded template | PASS |
| Continuation is a real provider line | PASS (Groq) |
| Continuation resumes the project's own context | PASS — names the kitchen work and her own earlier question |
| Does not invent project progress | PASS — no "I have counted/catalogued/finished" |
| Continuation appended as a durable assistant message | PASS (id `h121f-cont-…`, provider recorded) |
| **Duplicate restore appends nothing** | **FAIL** — see WP02 |

An assumption is present ("I'm assuming you have at least a rough sense of what's there"). It is labelled as an assumption in the sentence, so it is not a claimed fact. It is still a gap in grounding quality.

### Experiment D — autonomous initiation — PASS on the tested conditions, with a scope limit

Conditions under which she may initiate, as implemented and observed:

1. another conversation is the active one;
2. the candidate has at least one open ledger item, or her last turn ends with a question;
3. the candidate was not dismissed in the last 12 hours and nothing newer was recorded since the dismissal;
4. the candidate is not archived and holds at least one message.

| Check | Result |
|---|---|
| Offers a real open conversation while another is active | PASS (candidate `ba4504c7-…`, 1 open item) |
| Never offers the conversation already open | PASS |
| A dismissed conversation stays closed and gets no line | PASS — `do-not-reopen`, no text |
| A completed conversation is never offered and gets no line | PASS — `completed`, no text |
| Her line is the provider's, not the ledger template | PASS |

Her line (Groq):

> I can start reconciling the autumn budget sheet with the October receipts—shall we begin?

The stored template it replaced was:

> Welcome back. We were working on “Autumn budget review”. I still owe you this: reconcile the autumn budget sheet with the October receipts.

The line differs from the template, and the text in the evidence record matches the line exactly, with provider `Groq`. It is not an automatic string.

**Scope limit:** the initiation is triggered by the restore-offer machinery (session start and store changes) when the four conditions hold. LÉLU does not decide for herself *when* to speak, and no clock or internal motive initiates a turn. "Autonomous initiation" here means "she opens with her own generated line when the conditions allow it". That is less than a self-chosen initiation.

---

## WP02 — Two-conversation A/B isolation — PASS, except repeat restore

Two independent conversations, each with one open objective:

- **Greenhouse** `be515d86-d51d-4282-a91b-ce153340b76c`: "We still need to recalibrate the greenhouse humidity sensor; it reads twelve percent too high."
- **Bakery** `c50d61b5-9f3a-4f4d-af94-4011e53c1d3e`: "We still need to send the bakery logo proof to the printer, in the new serif typeface."

Alternated: open A → open B → continue A → continue B → reload → continue A again.

| Check | Result |
|---|---|
| Open work stays with the conversation that recorded it | PASS |
| No message, question or project detail crosses | PASS (0 crossings both ways) |
| Each opening names only its own work | PASS |
| Each continuation uses only its own facts | PASS |
| Every provider call is tagged with its own conversation | PASS |
| Each conversation has its own message ids | PASS |
| After reload: exact same message ids, in order | PASS |
| After reload: exact same text, still separate | PASS |
| After reload: each conversation owns only its own open work | PASS |
| After reload: the active conversation is unchanged | PASS |
| **A second restore appends nothing** | **FAIL** |

Her lines, kept apart:

- Greenhouse opening: "Shall we start adjusting the humidity sensor calibration now, or do you want to review the current offset first?"
- Greenhouse continuation: "Resuming from the sensor recalibration objective. What model is the humidity sensor, and do you have a trusted reference hygrometer to compare against?"
- Bakery opening: "Shall I send the bakery logo proof to the printer using the new serif typeface now?"
- Bakery continuation: "Resuming from the open objective: I still need the final logo file in the new serif typeface and the printer's spec sheet (color profile, bleed, file format) to send the proof. Do you have both ready, or should I chase one down first?"

Message ids (greenhouse): `u-mxjgg5ck-1`, `h121f-cont-be515d86-…-u-mxjgg5ck-1`.
Message ids (bakery): `u-mxjgg5cm-2`, `h121f-cont-c50d61b5-…-u-mxjgg5cm-2`.

### The defect: repeat restore duplicates her line

`ContinuationRuntime.continueAfterRestore` builds its message id from the **last message's id**:

```
h121f-cont-<conversationId>-<lastMessageId>
```

After a successful continuation, the last message **is the continuation**, so the same call again computes a different id and appends again.

Observed twice, with the provider answering:

- Experiment C: message count 3 → 5 after two calls. First id `h121f-cont-a1b68ab3-…-a-mxjfxvrb-6`; second id `h121f-cont-a1b68ab3-…-h121f-cont-a1b68ab3-…-a-mxjfxvrb-6`.
- Isolation run 1: greenhouse ended with three messages; the third id nests the second.

In the clean WP02 run the second call happened to be refused by the provider, so it appended nothing and returned `alreadyPresent: false`, `messageId: null`. That is not idempotence: it tried to write again, and would have written if the provider had answered.

Consequence: a repeated restore (a re-mounted panel, a retry, or a second "Yes, Restore") can put a second reply in her mouth. H1.21F's claim "appended once with a stable id" is not true.

Evidence: `evidence/live-experiments.json` (C, isolation run 1), `evidence/isolation-ab.json` (clean run), `evidence/isolation-attempt-1.json`.

---

## WP03 — 1440×900 viewport acceptance — **BLOCKED**

Not accepted. No 1440×900 measurement or screenshot exists.

What was attempted and observed:

1. The app was served on port 3000 and loaded in the Cloud Browser. A screenshot at the tab's real viewport is **1024×768**, not 1440×900: `evidence/wp03-01-real-viewport-1024x768.png`.
2. `preview_playwright` set the page to `1440×900` (`innerWidth` 1440, `innerHeight` 900, title `LÉLU`), but the CDP tab stayed at 1024×768. The two tools do not share a viewport, so a screenshot from one does not show the other's layout.
3. After a single keyboard interaction the page's main thread blocked. `preview_playwright` then stopped after 60 s and 90 s with no output; `preview_debug evaluate` timed out at 10 s even on `innerWidth + 'x' + innerHeight`.
4. A fresh tab was opened and the app was driven through its own dev modules; the dynamic import never resolved (polled `window.__wp03` stayed `"start"`). No offer could be produced for measurement.
5. On the older host (`9eam4av0z3-3000.agent37.app`) the app answers "Sign-in required"; on the new host the fresh profile is signed out and has no persisted conversation. The H1.21F measured offer existed only in an earlier signed-in browser profile, which is gone.

No offer, avatar, composer or window was measured at 1440×900. The 1024/390/375 values in `docs/missions/evidence/h1.21f-placement-measurements.json` are from H1.21F and were not re-verified in this mission.

**Therefore:** buttons, clipping, overflow and avatar movement at 1440×900 are **NOT TESTED**, and WP03 is **BLOCKED**, not passed.

---

## WP04 — Test-suite failure attribution

Command (identical in both trees):

```
npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs \
  --test --test-concurrency=1 $(ls tests/*.test.ts tests/*.test.tsx | grep -v autonomy-end-to-end)
```

**Current HEAD `0598e087`:** 4,061 tests, 4,013 pass, **15 fail**, 33 skipped, 737,924 ms.
Log: `evidence/full-suite-current.txt`; summary: `evidence/full-suite-current-summary.txt`.

**Untouched baseline `73594667` (the commit before H1.21F):** a full-checkout git worktree, same `node_modules`, same command.
Log: `evidence/full-suite-baseline.txt`; summary: `evidence/full-suite-baseline-summary.txt`.

**Baseline:** 4,027 tests, 3,978 pass, **16 fail**, 33 skipped, 693,308 ms.

The 34-test difference is H1.21F's own focused suite. All 34 pass; none of the failures is in them.

| # | Test file | Failing test | Current | Baseline | Attribution |
|---|---|---|---|---|---|
| 1 | `credential-exposure.test.ts` | no workflow hands a provider credential to a build | FAIL | FAIL | baseline |
| 2 | `foundry-m25c.test.ts` | the coat and catsuit handbags are their own nodes | FAIL | FAIL | baseline |
| 3 | `genesis-interface.test.tsx` | does not render the placeholder overlay UI | FAIL | FAIL | baseline |
| 4 | `genesis-interface.test.tsx` | renders interactive controls for the living scene | FAIL | FAIL | baseline |
| 5 | `h1-4-internal-engineering.test.ts` | a model that chooses a path outside src/ or tests/ fails without writing anything | FAIL | FAIL | baseline |
| 6 | `mission11-integration.test.ts` | the Universe composer passes documents to GenesisChat's real send path | FAIL | FAIL | baseline |
| 7 | `mission11-integration.test.ts` | each chat window owns one expandable control tab | FAIL | FAIL | baseline |
| 8 | `neural-multiverse.test.ts` | V2's committed evidence matches the source as it is now | FAIL | FAIL | baseline |
| 9 | `self-change-awareness.test.ts` | journal entries are well-formed and name playbooks that exist | FAIL | FAIL | baseline |
| 10 | `self-change-awareness.test.ts` | every playbook step is runnable or an explicit instruction, and its script exists | FAIL | FAIL | baseline |
| 11 | `streaming-persistence.test.ts` | the deltas do land, on their own, without anyone flushing | FAIL | FAIL | baseline |
| 12 | `streaming-persistence.test.ts` | a finished turn is durable immediately, not in 250 ms | FAIL | FAIL | baseline |
| 13 | `streaming-persistence.test.ts` | streaming writes are coalesced, and a finished turn is durable | FAIL | FAIL | baseline |
| 14 | `supabase-config.test.ts` | skipping is a remembered, first-class answer | FAIL | FAIL | baseline |
| 15 | `foundry.test.ts` | the three sources are ordered per component, not per source | FAIL | pass | **environment** |
| — | `resource-sandbox.test.ts` | sandbox: an installed module is reused, not reinstalled | pass | FAIL | baseline-only (environment) |
| — | `resource-sandbox.test.ts` | curated proofs for reusable installed modules pass in the sandbox | pass | FAIL | baseline-only (environment) |

Attribution: **14 pre-existing; 1 environment; 0 caused by H1.21F.**

Reasons for the two non-baseline rows:

- **#15** calls `locateSources({ root, workspace: path.resolve(root, "..") })` and looks for `leluverse/assets/…/lelu.glb` under the *parent* of the repository. In this VM the repository **is** the workspace root, so the parent has no such file. In the baseline worktree the parent happened to be the repository, so the path existed. The GLB is present in this checkout (49,511,140 bytes). Not caused by H1.21F.
- **resource-sandbox** fails only in the temporary worktree with `Error: Access to this API has been restricted. Use --allow-fs-read to manage permissions` — a Node file-permission difference of that copy, not a current failure.

A failure is called **pre-existing** only when the same test also fails at `73594667` under the same command. File inspection alone is not used as evidence.

The test suite did not modify any tracked file (worktree clean apart from the new H1.21G folder and the temporary baseline worktree, both removed afterwards).

---

## WP05 — Acceptance answers

### 1. Experiments B, C and D

- **B — PASS.** She recognised her own unanswered question, opened with a grounded line, did not invent an answer, did not duplicate the offer, and did not treat an answered question as open.
- **C — PASS.** She recognised the real open project, opened on the kitchen inventory, and continued from her own earlier question without inventing progress. One opening needed a retry after provider refusals.
- **D — PASS on the tested conditions, with a scope limit.** Her line was genuinely generated, different from the stored template, and recorded with its provider. She did not initiate when the classifier said closed (dismissed, completed, or already active). She does not choose when to initiate; the offer conditions do.

### 2. Two-conversation A/B isolation

**PASS** for state, messages, ledger, openings, continuations, provider tagging and reload. **FAIL** for repeat restore, which appends a second continuation (proven).

### 3. 1440×900 screenshots and measurements

**BLOCKED.** No 1440×900 screenshot or measurement exists. One screenshot at the tab's actual 1024×768 is preserved: `evidence/wp03-01-real-viewport-1024x768.png`.

### 4. Full-suite failure attribution

See WP04. 15 failures at current HEAD; 14 of them fail identically at `73594667`. The fifteenth is caused by this checkout's directory layout (the repository is the workspace root), not by H1.21F. No current failure is attributable to the mission's changes.

### 5. Provider availability and offline behaviour

Provider availability was the dominant environmental factor:

- **Groq** answered most calls in 700–1,200 ms, then refused with `429` on **tokens per minute** (limit 8,000) and later on **tokens per day** (limit 200,000, "try again in 10m44s"). Different key slots belong to different organisations; more than one was exhausted.
- **OpenRouter** was tried on fallback and repeatedly exceeded the resolver's fixed **12 s per-provider budget** (`ProviderResolver.PROVIDER_RUNG_BUDGET_MS = 12_000`). One free-model attempt did not finish in time.
- No call was counted as an opening when the provider failed. The runtime retried a bounded number of times; every attempt is in the evidence.

**Offline behaviour — PASS.** With every chat provider disabled, `prepare()` returned:

```
text: null, provider: "offline", model: "offline", latencyMs: 8,
problems: ["the provider chain did not answer"]
```

No template, no partial sentence, no message written. The panel's own text then says her model did not compose an opening.

### 6. Hallucinated device, permission, network or hardware failures

**None observed in this run.** No accepted line claimed a camera, microphone, screenshot, upload, permission, device, network or battery failure. The H1.21F camera-fabrication case is preserved in `docs/missions/evidence/h1.21f-ui-10-fabricated-continuation-before-guard.png`; the guard that rejects it was not re-triggered live here.

One weaker issue is present: C's continuation contains a labelled assumption ("I'm assuming you have at least a rough sense of what's there"). It is not a claimed failure or a claimed action, but it is not grounded either.

### 7. Remaining autonomy and continuity gaps

1. **Repeat restore duplicates her reply.** The message id is derived from the last message, which its own write changes. This is the blocking correctness gap.
2. **Initiation is not self-chosen.** She speaks when the offer conditions hold at session start or on a store change. She does not decide *when* to initiate, and nothing in her own cognition starts the turn.
3. **Classification is rule-based.** The five states come from ledger patterns and a trailing question mark. A question phrased without "?" or an obligation that is finished in words the ledger does not recognise will be misclassified. Only the cases listed above were tested.
4. **Her opening can restate instead of advance.** B's opening re-asked facts she had already asked for, in different words.
5. **Provider dependence.** An opening only exists when a provider answers within its budget. In this environment C's opening needed a retry after four refusals, and WP02's first clean run lost both continuations to provider limits.

### 8. Is H1.21F ready for acceptance?

**No. H1.21F remains PARTIAL.** Its conversational opening and its isolation are real and demonstrated. Its continuation is not idempotent, and its 1440×900 placement claim is still unproven. H1.21G cannot accept it.

---

## Requirement results

| Requirement | Result |
|---|---|
| Verify branch and full HEAD before beginning | PASS |
| READ-ONLY: no existing file changed | PASS (worktree clean apart from new H1.21G material) |
| No fix implemented | PASS |
| No push, no branch change | PASS |
| No LangGraph / LangChain / Anthropic / paid dependency | PASS |
| WP00 baseline recorded and preserved | PASS |
| Experiment B: unanswered question | PASS |
| Experiment B: false positives, duplicates, invented answer | PASS |
| Experiment C: ongoing project, context, no invented progress | PASS |
| Experiment D: initiation conditions and genuine line | PASS (condition-driven, not self-chosen) |
| Experiment D: no initiation when closed | PASS |
| WP02: two conversations, alternating, no crossing | PASS |
| WP02: survives reload | PASS |
| WP02: repeated interaction / repeat restore | **FAIL** |
| WP03: 1440×900 placement and collision acceptance | **BLOCKED** |
| WP04: full suite re-run and attribution | PASS (see table) |
| WP05: report with PASS/FAIL/BLOCKED/NOT TESTED | PASS |

---

## Evidence index (`docs/missions/h1.21g/evidence/`)

| File | What it holds |
|---|---|
| `wp00-baseline.json` | branch, HEAD, status, providers, test infrastructure, H1.21F evidence list |
| `live-experiments.json` | B, C, D, isolation run 1 and offline; every provider call with facts, ids, latency |
| `isolation-ab.json` | clean WP02 run: openings, continuations, ids, reload, repeat restore |
| `isolation-attempt-1.json` | first WP02 run (kept; two harness faults are described below) |
| `attempt-1-no-indexeddb.json` | first harness attempt, failed before any model call (`indexedDB is not defined`) |
| `full-suite-current.txt` | complete current suite log |
| `full-suite-current-summary.txt` | current counts |
| `full-suite-baseline.txt` | complete untouched-baseline suite log (`73594667`) |
| `full-suite-baseline-summary.txt` | baseline counts |
| `wp03-01-real-viewport-1024x768.png` | the app at the tab's real viewport, 1024×768 |
| `event-log.md` | the commands and failures in order |

## Harness corrections (stated, not hidden)

The first isolation run (`isolation-attempt-1.json`) contains two faults of the **harness**, not the app:

1. The two token sets were named backwards, so `iso-openings-separate` read a clean result as a failure.
2. The post-reload ids were captured after an extra restore call, so `iso-survives-reload` compared against a write made by that call.

Both were fixed in `harness/run-isolation.ts`, and `isolation-ab.json` is the corrected run. The repeat-restore failure is real and is reproduced in both runs.
