# MISSION H1.21F — AUTONOMOUS CONVERSATIONAL CONTINUITY AND ADAPTIVE INTERFACE INTELLIGENCE

**Branch:** `freebuff/2d4eb23678b614abecb0a95e`
**Starting HEAD:** `735946675a2b19eed122cefa096ee845ebba4bd9`
**Recorded H1.21F baseline** (as written in the mission): `8e8e8230…` — an ancestor, 2 commits before the
starting HEAD. The recorded verified ancestor `3493b3644cfa4ba14cccfbcd7549082c9e9dc5d1` is also an
ancestor. Both checks are in section 2.
**Worktree at start:** 4 modified files and the untracked H1.21F modules from the interrupted first pass.
They were kept; nothing was reset, overwritten or discarded. H1.21E is intact.
**Ending work SHA:** `ad563cba10c72bb3272fe3e33a4c3a030d395739` (25 files, 11,717 insertions, 49 deletions). The commit after it records this SHA in the report and the journal; run `git rev-parse HEAD` for the exact branch head at hand-off.
**Date:** 2026-12-10

**Result: PARTIAL.** The model-written opening, permission-based restore, genuine model continuation,
collision-free placement at 390, 375 and 1024 px, and the "No" path are measured. Experiments B, C
and D (initiation) were not run as live scenarios, and the 1440 px browser measurement was not
obtained. Those gaps are listed in section 11; nothing in this report treats them as passed.

---

## 1. Objective

LÉLU should open an existing conversation herself, say the first line with her own model, ask
permission before restoring, genuinely continue after permission, and move her avatar and floating
interface out of the way of whatever is on screen. She leads; Freebuff advises and verifies.

## 2. Starting state, verified

```
git rev-parse --abbrev-ref HEAD   freebuff/2d4eb23678b614abecb0a95e
git rev-parse HEAD                735946675a2b19eed122cefa096ee845ebba4bd9
git merge-base --is-ancestor 8e8e8230 HEAD      true
git merge-base --is-ancestor 3493b364 HEAD      true
```

Preserved at start (not discarded): `M src/core/AIService.ts`,
`M src/app/scene/genesis/LeluSignInGate.tsx`, `M src/app/scene/genesis/PreviousWorkRestore.tsx`,
`M src/app/scene/genesis/avatar/presencePlacement.ts`, and the untracked
`OpeningComposer.ts`, `ContinuationRuntime.ts`, `interfacePlacement.ts`, the two H1.21F test files,
the proposal script and the H1.21F evidence already in `docs/missions/evidence/`.

## 3. LÉLU's own investigation

`scripts/h121f-proposal.ts` gave her the real module surface (17 modules, 9,026 characters of
digest). Her answer is stored verbatim at `docs/missions/evidence/h1.21f-lelu-proposal.json`:
provider `groq`, model `qwen/qwen3.8-27b`, 5,688 ms, 3,998 prompt / 2,282 completion tokens,
finish reason `stop`, 4,331 characters.

She named two root causes correctly:

1. **Restore after "Yes" is not a designed step.** `PREVIOUS_WORK_RESTORED` switches the active
   conversation; nothing re-briefs the next turn, so "where we were" is left to chance.
2. **The presence planner measures once.** `presencePlacement` places her from a frozen layout; a
   notification that renders later is invisible to that decision, so she can sit on it.

Freebuff's review added three that her inspection could not see from the module text alone:

3. The offer was `bottom: 150px; right: 12px` — a constant that cannot know what is on screen.
4. The offer's own box was content-box: `width: 340px` plus 26 px of padding and border meant a
   370 px rect. At 1024 px it was placed at `left: 676`, right edge **1046** — 22 px outside the
   viewport, with "Yes, Restore" clipped. Measured in the live app before the fix.
5. The landing composer (`form.ccx-bar`) was not marked `[data-lelu-composer]`, and
   `AVOID_REGIONS` avoided only a module window's header, not its body. A window's transcript could
   be covered.

## 4. What was built

| File | Role |
|---|---|
| `src/core/conversation/OpeningComposer.ts` | Five-state classification (`unfinished`, `active-project`, `completed`, `awaiting-answer`, `do-not-reopen`), quoted grounding, opening/continuation instructions, validation, one retry, and the **fabricated-failure guard**. |
| `src/core/AIService.ts` | `speakInConversation()` — composes her voice, calls the real `AIRuntime.process`, returns `failed` instead of a sentence when the chain does not answer. |
| `src/app/scene/genesis/conversation/ContinuationRuntime.ts` | Opening cache keyed by record fingerprint, idempotent continuation (`h121f-cont-<conv>-<lastId>`), durable evidence in `h1.21f.evidence.v1`. |
| `src/app/scene/genesis/interfacePlacement.ts` | `placeFloating`, `measureAvoidRegions`, `AVOID_REGIONS`, `overlapArea`, `outOfViewport`. One geometry for floating elements. |
| `src/app/scene/genesis/PreviousWorkRestore.tsx` | The corner offer: measured position, model line, provenance, Try again, Yes → switch + continuation, No → dismissal only. `box-sizing: border-box`. |
| `src/app/scene/genesis/avatar/presencePlacement.ts` | `[data-h121f-offer]`, `[data-lelu-floating]`, `[data-spatial-control]`, `[data-lelu-signin]` are occupied regions. |
| `src/app/scene/genesis/home/CoreChat.tsx` | The landing composer now publishes `[data-lelu-composer]`. |
| `tests/conversational-opening-h1-21f.test.ts` | 22 tests: classification, grounding, validation, retry, fabrication guard. |
| `tests/interface-placement-h1-21f.test.ts` | 12 tests: placement geometry, no overflow, collisions, avoid regions. |

No LangGraph, LangChain or Anthropic was added. The provider chain is the existing one.

### The fabrication guard, and why it exists

The first live continuation (15,740 ms, OpenRouter) opened with:

> "The camera capture failed — no device found. How do you want to proceed with the phone layout
> check? Screenshot upload, screen share, or something else?"

No camera existed in that thread. A convincing sentence about an invented failure is worse than no
sentence. `ungroundedFailure()` now rejects any failure claim about a camera, microphone, screenshot,
upload, device, permission, network or battery when the quoted record never mentions that noun. The
model gets one retry; if it does it again there is no line. Unit tests cover both the rejection and a
claim the record does support.

## 5. Live model evidence (real provider, real pipeline)

| Purpose | Provider / model | Latency | Tokens / usage | Result |
|---|---|---|---|---|
| Opening (first pass, preserved) | OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free` | 7,121 ms | 2,911 total, cost 0 | "Right — where do you want to pick up the phone layout check?" |
| Opening after restart | OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free` | — (cached record) | — | "Still on the phone layout check — want to start with the 2253px container overflow, or tackle the zero-height containers first?" |
| Opening, second conversation | OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free` | — | — | "the div overflow and zero-height containers are the blockers — want to tackle the 2253px stretch first or the collapsed flex containers?" |
| Continuation, before the guard | OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free` | 15,740 ms | — | **Rejected**: invented camera failure. Recorded, not shown as a success. |
| Continuation, after the guard | OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free` | 15,787 ms | attempts 1 | "Resuming the phone layout check — the main issues are the 2253px container overflow, zero-height containers, sub-9px text on 23 elements, and overlapping divs. Which fix should I tackle first: …" |
| Ordinary turn reply | Groq | — | — | "right — so the layout check shows a few clear problems: …" |
| Offline run | `offline` | 55 ms | — | `ok:false`, `problems:["the provider chain did not answer"]`; the offer said "Her model did not compose an opening. The work is still open." No template was shown. |

The continuation is stored as `h121f-cont-b5464ec5-9f21-45c4-be39-49c30c7da2b8-14b64e12-…` and the
conversation holds exactly three messages afterwards: the user's, her reply, the continuation. The
idempotency key is derived from the last message, so a second press cannot post it twice.

Provider availability was the main external constraint: OpenRouter's free daily quota answered 429
for part of the run and the chain briefly went `offline` (55 ms, no attempt). That is recorded in the
evidence as a failure, not hidden.

## 6. Interface measurements (live browser, canvas present)

All numbers are `getBoundingClientRect()` from the running app. The offer is 340 px wide after the
border-box fix. Interactive controls were required to be at least 40 px tall.

| Viewport | Offer rect (l, t, w, h) | Right edge | Overflow | `fits` / anchor | Collisions with composer / sign-in / avatar | Buttons |
|---|---|---|---|---|---|---|
| 1024 × 768 | 676, 192, 340, 195 | 1016 | 0 | true / right-upper | 0 / 0 / 0 | 99×40, 101×40, visible |
| 390 × 844 | 42, 324, 340, 195 | 382 | 0 | true / right-middle | 0 / 0 / 0 | 99×40, 101×40, visible |
| 375 × 812 | 27, 308, 340, 195 | 367 | 0 | true / right-middle | 0 / 0 / 0 | 99×40, 101×40, visible |
| 1440 × 900 | **not measured** | — | — | — | — | — |

- No horizontal scroll at 1024, 390 or 375 (`scrollWidth === innerWidth`).
- The phone captures are the real app inside a browser iframe whose inner viewport is exactly
  390×844 / 375×812 (the harness is `public/h121f-device-harness.html`, temporary). `100vw`,
  `position:fixed` and the placement maths resolve to that size.
- The 1440 measurement was attempted the same way and the browser process stopped responding
  (screenshot and expression both timed out). It is **not** claimed as verified.

### Adaptive movement, measured in one session at one viewport

| State | Avatar rect (l, t, w, h) | `data-placement` |
|---|---|---|
| Offer visible (1024×768) | 910, 530, 104, 142 | resting against the screen edge |
| Offer gone after "Yes" | 2, 299, 120, 170 | edge |

She moved 908 px to the other side and grew from 104×142 to 120×170 when the notification left,
without a reload and without a viewport change. Screenshots:
`h1.21f-ui-11-desktop-offer-model-line.png` (offer on the right, avatar right) and
`h1.21f-ui-07-after-yes-continuation.png` (offer gone, avatar left, continuation in the thread).

## 7. Restoration: Yes and No

**Yes.** Active conversation became the offered one; her opening remained available as the reason;
a real model continuation was appended once; the offer did not return in that session. The snapshot
after a `pagehide` flush contains all three messages and the full continuation id.

**No.** The offer disappeared; the conversation kept all three messages; the open item stayed
`open`; `dismissed["b5464ec5-…"] = 1796936235757` was written. After a full page reload the offer did
not return and the messages were still three. Nothing was deleted.

## 8. What the six experiments actually produced

| Experiment | Status | Evidence |
|---|---|---|
| A — interrupted conversation | **PASS** | Real sentence → open item → new chat → offer with a model line → Yes → model continuation. Sections 5 and 7. |
| B — unanswered question | **NOT RUN** | No live conversation was left with her question unanswered. The classifier and its test cover the state; the browser scenario was not exercised. |
| C — ongoing project | **NOT RUN** | No project-linked conversation was created in the browser. |
| D — new conversation | **PARTIAL** | Three new chats were created through the real UI. The offer never named the active new chat, and no unrelated work was restored into it. She did not speak first in the new chat, so "initiates naturally" is not demonstrated. |
| E — declined restoration | **PASS** | Section 7; survives reload. |
| F — multiple conversations | **PARTIAL** | Two unfinished conversations and one stale ledger item existed at once. The offer named only the active candidate's work; no transcript or objective was merged. A clean two-conversation A/B isolation run was not performed. |

## 9. Failure handling observed

| Failure | What happened |
|---|---|
| Provider chain offline | `ok:false`, 55 ms, offer showed "Her model did not compose an opening", Try again present. No opening was fabricated. |
| Provider 429 (OpenRouter free quota) | Chain rotated and later answered; the failed attempt is in `h1.21f.evidence.v1`. |
| Fabricated device failure in a continuation | Rejected by `ungroundedFailure`, one retry, no message appended from the rejected line. |
| Duplicate restoration press | The continuation id is derived from the last message; `addMessage` is idempotent; only one continuation exists. |
| Missing conversation | `continueAfterRestore` returns `problems:["conversation not found"]` and appends nothing. |
| Corrupted continuity record | `ContinuityLedger` filters invalid items on load and keeps the rest; `continuation` returns "could not be classified" rather than guessing. (Unit-level; not corrupted live.) |

## 10. Checks run

- `npx tsc -b --force` → exit 0 (run three times during the work).
- `tests/conversational-opening-h1-21f.test.ts` + `tests/interface-placement-h1-21f.test.ts` →
  34 pass, 0 fail.
- Full suite (`npm test`, 2026-12-10): **4,061 tests, 4,013 pass, 15 fail**, 33 skipped/cancelled/todo. The run is stored verbatim at `docs/missions/evidence/h1.21f-full-suite.txt`. Failure accounting is below.
- No acceptance test was weakened or skipped to make this pass. No test file outside the two
  H1.21F files was changed.

### Full-suite failure accounting

| Failing test | File | Attribution |
|---|---|---|
| GenesisInterface does not render the placeholder overlay UI | `tests/genesis-interface.test.tsx` | **Reproduced on the untouched baseline** (`git worktree` at HEAD): `document is not defined` in `CoreChat`'s portal during an SSR render. Pre-existing. |
| GenesisInterface renders interactive controls for the living scene | `tests/genesis-interface.test.tsx` | Same, reproduced on baseline. Pre-existing. |
| journal entries are well-formed and name playbooks that exist | `tests/self-change-awareness.test.ts` | **Reproduced on baseline** (4 pass, 2 fail). Pre-existing playbook/journal damage. My new entry briefly appeared in this error; it no longer does. |
| every playbook step is runnable or an explicit instruction, and its script exists | `tests/self-change-awareness.test.ts` | Same baseline run. Pre-existing. |
| streaming writes are coalesced… / the deltas do land… / a finished turn is durable immediately | `tests/streaming-persistence.test.ts` | `MultiChatStore` writer timing; that file was not changed in this mission. Not reproduced on baseline, so **not attributed with certainty**. |
| skipping is a remembered, first-class answer | `tests/supabase-config.test.ts` | Looks for `lelu.auth.skipped`; the string is absent from the baseline `LeluSignInGate.tsx` too (`git show HEAD:… | grep` → 0). Feature drift before this mission. |
| no workflow hands a provider credential to a build | `tests/…` | Workflow files; untouched here. |
| the coat and catsuit handbags are their own nodes | `tests/…` | Couture geometry; untouched here. |
| the three sources are ordered per component, not per source | `tests/…` | Source ordering; untouched here. |
| a model that chooses a path outside src/ or tests/ fails without writing anything | `tests/h1-4-internal-engineering.test.ts` | Error-message wording drift in the engineering workflow; untouched here. |
| the Universe composer passes documents to GenesisChat's real send path | `tests/mission11-integration.test.ts` | Regex expects `preview = (await file.text())`; source differs. Untouched here. |
| each chat window owns one expandable control tab | `tests/…` | Chat window UI; untouched here. |
| V2's committed evidence matches the source as it is now | `tests/…` | Committed evidence is stale relative to source changed before this mission. |

No failure is in a file this mission edited except the two GenesisInterface tests, and those fail identically
on the baseline. I did not run the whole suite a second time on the baseline, so the 11 rows marked
"untouched here" are reasoned from the files they test, not proven by a baseline run.

## 11. Gaps and failures, stated plainly

1. **Experiments B, C and D-initiation were not run** in the browser.
2. **1440×900 is unmeasured**; the browser stopped responding in the iframe harness.
3. **A module window can still be partly covered by the offer when no slot is free.** After the
   measurement, `AVOID_REGIONS` was changed to avoid the whole `[data-lelu-module-window]` instead
   of only its header. The 1024/390/375 numbers above predate that change; the window-open case was
   not re-measured in the time available.
4. **15 full-suite failures remain.** Three tests were reproduced on an untouched baseline; the rest
   are in files this mission did not edit. The accounting is in section 10. None is hidden.
5. The temporary harness `public/h121f-device-harness.html` and
   `scripts/h121f-ui-verify.ts` (written but not runnable in this VM: the shipped Chromium lacks
   system libraries) are verification aids. The harness is removed before the commit.
6. The earlier first-pass continuation proves the pipeline but is **not** counted as a successful
   continuation: it was fabricated and the guard now rejects it.

## 12. Final mission principle, judged

She *did* remember unfinished work, write her own opening, ask permission, and continue in her own
voice through the real provider. Her interface *did* move her out of the way and keep the offer
inside 390, 375 and 1024 px with no collision. She does **not** yet initiate in a brand-new
conversation, and the project and unanswered-question openings are designed and unit-tested but not
proven live. That is why the result is PARTIAL.
