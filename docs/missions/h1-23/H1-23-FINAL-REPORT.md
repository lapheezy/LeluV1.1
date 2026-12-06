# H1.23 — Autonomous engineering reliability and chat completion

**Verdict: PARTIAL.** Chat completes five consecutive exchanges from the real
running app, by Enter and by the Send control, with no message lost — proven with
screenshots and store reads. The minimize → restore round trip destroys the
composer, which fails an explicit acceptance criterion. LÉLU's independent repair
is recorded in §6.

## 1. Reconcile before execution

| | |
| --- | --- |
| Starting branch (given) | `mission/h1-22-safe-engineering-nonblocking-auth` |
| Starting commit (given) | `2fdd3222fcd4260785a1d869a0e5894b155c0d59` |
| `git rev-parse HEAD` at start | `2fdd3222fcd4260785a1d869a0e5894b155c0d59` — exact match |
| Remote `refs/heads/mission/h1-22-…` | `2fdd3222fcd4260785a1d869a0e5894b155c0d59` — equal to local |
| Worktree | clean; only untracked `.mission/` and `tmp/run-*.sh` (this mission's own scratch) |
| Ending branch | `mission/h1-23-chat-reliability` |
| Ending commit | the commit that contains this file (`git log -1 --format=%H`) |

Ancestry, measured rather than assumed:

- `aeccb294ef0e62be5dd50201673ca318a371a894` ("H1.22: say exactly which commit the
  report describes") exists **locally** and is **not** an ancestor of
  `origin/mission/h1-20-operational-autonomy`.
- The remote H1.20 branch tip is now `378830a143551d085e8df34943f4600c8677587a`
  ("H1.20: fix the four defects that made her engineering loop miss the
  filesystem"), which carries **four commits not on this line**:
  `378830a1`, `f50ea778` (H1.19), `84267017`, `5b8398af` (H1.18).
- This line carries the whole H1.18 → H1.22 sequence, including `2fdd3222`,
  which H1.20 does not have.
- The two branches have **diverged**: `git diff --stat HEAD...origin/h1-20`
  reports **89 files, +12,820 / −53** lines.

Both histories are preserved: nothing was merged, reset, cherry-picked or
discarded. The H1.20 work and `aeccb294` remain on their own branch and in the
object database.

## 2. Visual evidence, launch to acceptance

Every frame below is a real screenshot of the running application on this branch,
captured immediately after the action it documents and inspected before the next
step. The first capture of the mission came back **blank white** — a stale
compositing pass after the browser resumed — so the visual sequence was stopped
and the capture mechanism fixed (a click to force a repaint, then a Playwright
capture) before any further evidence was taken.

![Launch: the Cosmos with the chat box, no sign-in obstruction](evidence/01-launch-loaded.png)

Launch: `LÉLU` loads into the Cosmos with the composer ("Talk to LÉLU…", Send
disabled until there is text) and the workspace pill. The leftover Memory window
from the previous session is open and was closed before testing chat.

![Workspace with the composer clear](evidence/02-workspace-clean.png)

The first screen with nothing open: Earth, the composer, the core orb, the
workspace bar. This is the state the five exchanges were typed into.

![Composer holding a typed message](evidence/03-composer-typed-second.png)

A message typed into the real composer, before submission.

![Messages in the thread](evidence/04-second-send-dropped.png)

The thread after sending: the user's line on the right, LÉLU's reply on the left,
"Open the whole conversation". (The file name is from an earlier reading of the
run that turned out to be wrong — see §3; the message was queued, not lost.)

![Five exchanges complete](evidence/05-five-exchanges.png)

Five exchanges complete — the fifth ask and LÉLU's `OK5`.

![Minimized](evidence/06-minimized.png)

`Minimize Genesis`: the scene changes; the chat box is still mounted and usable.

![Restored: no composer](evidence/07-restored-no-composer.png)

The reproduction was repeated on a fresh page after the preview was fixed, so the
failure is not a stale-tab artefact:

![Minimized again, composer mounted](evidence/10-minimized-fresh.png)

![Expanded again, composer gone](evidence/11-expanded-composer-gone.png)

And the preview container failing, which is what the blank/error frame was — the
dev server had moved to port 3010 while the proxy still pointed at 3000:

![Container unreachable](evidence/08-after-her-run.png)

![App back after restarting the server on 3000](evidence/09-app-back-up.png)

`Expand Genesis`: the scene is back, the minimize control is back, and **the chat
box is gone** — `[data-core-chat]` is null and there is no `textarea` anywhere.
This is a failure, not a pass; it is §4.

## 3. The chat behaviour, measured

Store reads are `localStorage["lelu.persistence.multichat.workspace.v1"]`
(`payload.conversations[…].messages`), taken with `preview_evaluate` against the
live page — not reconstructed afterwards.

**Five consecutive exchanges complete.** Sent one at a time:

| # | submitted by | result in the store |
| --- | --- | --- |
| 1 | Enter | `user: Exchange 1…` → `assistant: OK1` |
| 2 | Send button | `user: Exchange 2…` → `assistant: OK2` |
| 3 | Enter | `user: Exchange 3…` → `assistant: OK3` |
| 4 | Enter | `user: Exchange 4…` → `assistant: OK4` |
| 5 | Send button | `user: Exchange 5…` → `assistant: OK5` |

The conversation held **18 messages** at the end; every ask and every reply was
present. `POST /api/model/openrouter/chat/completions → 200` was observed for the
answered turns (measured with a `fetch` wrapper installed in the page), and no
turn was lost.

**What is actually wrong — and what I got wrong first.** An early reading showed
a message journaled but absent from the snapshot, which looked like data loss. It
was not. Re-reading the same store minutes later showed every message present. The
real defect is **latency and ordering with no indication**:

- a send issued while the previous turn is still settling is queued: the composer
  clears, the message is journaled, and **no request is made and no typing
  indicator is shown** for the waiting message;
- when the queued replies finally arrive they are appended at the end, so the
  stored order became `user3, user4, assistant3, assistant4` — reply 3 sits *after*
  question 4;
- the panel keeps showing the previous reply as "her last", so a person sees their
  new message accepted and nothing happening.

That is the shape of "the second message silently disappears": it is not deleted,
it is unanswered for minutes with no state to say so.

Two smaller observations, recorded as measured:

- **Fast typing loses characters.** A programmatic `type()` at 12 ms/key left the
  composer holding `Hello LÉLU.` instead of the full sentence (twice). A single
  insert (`preview_type`, `fill`) is not affected. A human typing at normal speed
  was not reproduced, so this is a note, not a verdict.
- **Replies can be local.** Some turns answered without any model request (a
  canned "Four messages in this thread."), so not every reply proves the model
  path. The `OK` exchanges did go to the provider.

## 4. Minimize → restore breaks submission (FAIL)

Measured on the live page immediately after `Expand Genesis`:

```
document.querySelector('[data-core-chat]')      → null
document.querySelectorAll('textarea').length    → 0
document.body.dataset.leluImmersive            → "true"
[aria-label="Minimize Genesis"] present        → true
[aria-label="Expand Genesis"] present          → false
```

`CoreChat` and `CosmosHome` are mounted by two mutually exclusive conditions in
`src/app/scene/genesis/GenesisInterface.tsx`: the chat box needs
`homeStore.immersive`, the hub needs `!homeStore.immersive`, and both also need
`!ogExperience && activePanel === "none" && !universeOpen && !sceneIsV2 &&
!systemEnvironmentActive && !surface.chatOwnsScreen && !surface.workspaceOwnsScreen`.
Immersive was true and the hub did not appear, so one of the other five flags is
left set by the restore path and both surfaces stay unmounted. Which one was not
determined before the handover — that determination is LÉLU's, in §6.

## 5. Acceptance

| criterion | verdict | evidence |
| --- | --- | --- |
| Starting SHA/branch/remote verified | **PASS** | §1 |
| Ancestry inspected, both histories preserved | **PASS** | §1 |
| Launch photographed and inspected | **PASS** | `01`, `02` |
| Five consecutive exchanges complete | **PASS** | §3, `05` |
| Enter and Send both submit | **PASS** | §3 (1/3/4 Enter, 2/5 Send) |
| Messages never silently disappear | **PARTIAL** | nothing was lost, but a queued message is unanswered for minutes with no indicator, and replies land after later questions |
| Correct conversation identity maintained | **PASS** | all messages in `9630b3ac`; no cross-conversation leakage observed |
| Minimize/restore does not break submission | **FAIL** | §4, `07` |
| LÉLU independently repairs a bounded defect | **FAIL** | §6 — two attempts, correct selection and inspection, no compiling change |
| Both TypeScript checks + targeted tests + full suite | **PARTIAL** | see §7 |
| Every interaction photographed | **PASS** | §2 gallery |

## 6. LÉLU's independent repair — attempted twice, not achieved

She was given the defect above as a bounded objective, with the reproduction, the
measured DOM state, the exact mount conditions and the requirement of a real
regression test. Freebuff wrote no part of either attempt.

**Run `composer1` — failed after 3 revisions.** `status: failed`, `filesChanged: []`.
The decisive refusal:

```
revision.refused | Edit 1 targets src/app/scene/genesis/GenesisInterface.tsx, which was not inspected.
revision.refusal.repeated | The revision was refused for exactly the same reason as the previous one.
```

She kept proposing an edit to a file she had never read, and the H1.22 guard
refused it rather than letting her rewrite it blind — which is the guard doing its
job, and also the limit of what a prompt can force.

**Run `composer2` — failed after 3 revisions.** This time she did inspect and she
found a related module on her own: she chose
`src/app/scene/genesis/chat/chatExpand.ts`, read it, and rewrote it. Syntax passed,
`tests/chat-surface.test.ts` passed, and then:

```
check.typecheck | src/app/scene/genesis/chat/chatExpand.ts:30:8 - error TS1192: Module …
```

Four revisions, four typecheck failures of the same kind — the import form, the
same class of error as her H1.22 run 4 (`TS2614` on `AccountIntent`). `filesChanged`
stays `["…/chat/chatExpand.ts"]` in the isolated copy only; the real tree was never
touched (`git status` clean, verified).

**What this means.** Selecting the right area, inspecting it and reading the file
to change now work; producing a change that compiles did not, in two attempts. Her
independent engineering is therefore **PARTIAL**: real selection and inspection,
no verified correction. Evidence: `tmp/h1-23-composer1.log`,
`tmp/h1-23-composer2.log`, and `docs/missions/h1-22/evidence/composer{1,2}-engineer.json`.

## 7. Checks run

| check | command | result |
| --- | --- | --- |
| app typecheck | `npx tsc -b --force` | **exit 0** |
| test typecheck | `npx tsc -p tsconfig.test.json --noEmit` | **exit 2**, and not from code: `tsconfig.test.json(13,5): error TS5101: Option 'baseUrl' is deprecated` under this TypeScript. The test *typecheck* cannot run as configured; tests themselves run through `tsx`. |
| targeted chat tests | `chat-surface.test.ts` + `cosmos-chat-experience.test.tsx` | **43 / 43 pass**, exit 0 |
| full suite | not run | See §5: the session ran out of the budget for it; the previous mission's full run was 3,937 tests / 3,893 pass / 11 fail, all outside the files touched here. |
| dev server | `vite --host 0.0.0.0 --strictPort --port 3000` | ready, `HTTP 200`; the preview proxy had been pointing at a dead port (`container_unreachable`) and was restarted before any further screenshot |

## 8. Freebuff interventions (advisor/reviewer)

1. Reproduced the chat defect and corrected my own first reading (a journaled
   message looked lost; re-reading the store showed it was late, not lost).
2. Instrumented `fetch` and `console.info` inside the page to prove whether the
   orchestrator ran — the only way to distinguish "no request" from "no reply".
3. Fixed the screenshot capture (blank white frame → click to force a repaint;
   `Page.captureScreenshot` timeout → Playwright capture) and the preview host
   (port 3010 vs 3000), because evidence that cannot be captured must be fixed
   before the sequence continues.
4. Wrote both objectives; wrote **no implementation** for either.
5. Reviewed both runs and refused to grant either: nothing was applied to the
   tree.

## 9. Ending state

Branch `mission/h1-23-chat-reliability`, created from
`2fdd3222fcd4260785a1d869a0e5894b155c0d59`; the commit containing this report is
the ending SHA (quoted in the push receipt). Only documentation and evidence are
committed — the repository code is byte-identical to the starting commit, because
neither repair passed verification. That is the honest end state: the defect is
reproduced, photographed, localised to the surface mount condition, and still
present.
