# H1.23 — Reliable Chat, Independent Correction & Visual Acceptance

**Branch:** `mission/h1-20-operational-autonomy`
**Worktree:** `/workspace/chats/54030455d45ef9f3b92fef34` (the chat's own cloud worktree; no other branch checked out)
**Starting commit:** `aeccb294ef0e62be5dd50201673ca318a371a894`
**Ending commit:** `b9c550082946739d8088e4bace224bdc994fbfe1` (this commit; the report SHA fill is the only change after it)
**Pushed:** no — the branch has no upstream and the session advertises a different branch; ancestry of any destination was not verified, so nothing was pushed.

---

## 1. Baseline (recorded before any change)

| Check | Result |
| --- | --- |
| Branch | `mission/h1-20-operational-autonomy` |
| HEAD | `aeccb294ef0e62be5dd50201673ca318a371a894` |
| Worktree | clean (`git status --porcelain` empty) |
| H1.22 commits present | `98f710b5` (code/tests/journal/evidence), `aeccb294` (report) |
| Disk | 97% used of 99G |
| Runtime | the project's own Vite dev server, already listening on `0.0.0.0:3010` (pid 3207, started in H1.22) |
| Preview origin | `https://pv-54030455d45e-agent37-b4dc3fd7-079b-444b-b959-750aa733fcff.freebuff.site/` |

Initial application state, captured before any modification:

![Initial application state](../../../artifacts/ui/h1-23/01-initial-app.png)

The first capture was blank (the scene had not painted yet). It is kept as the protocol demands — a failed capture is not replaced by a reconstruction. The loaded application, captured after waiting for a real frame:

![Loaded application](../../../artifacts/ui/h1-23/02-loaded-app.jpeg)

**Capture method (disclosed).** `Page.captureScreenshot` at surface level timed out at 15 s and Playwright's `page.screenshot` took ~50 s, both because the 3D scene runs software WebGL in this VM. Every photograph in this report was therefore taken with CDP `Page.captureScreenshot({ fromSurface: false })`, measured at ~9 s per frame. The images are genuine photographs of the running application, not reconstructions; no screenshot was taken after the fact to stand in for an earlier action.

---

## 2. Root cause of the second-message failure

Reproduced before any code was changed, with instrumentation installed on the live page (a wrapper around `window.dispatchEvent` recording every `lelu-universe-send`, and its `defaultPrevented` state).

**The send engine was unmounted whenever the Cosmos was minimised.**

`GenesisInterface.tsx` mounted the only send engine inside `state.minimized ? null : (…)`. `state.minimized` hides the *scene*, not the interface: the core chat box keeps its composer on screen. Every composer sends by dispatching `lelu-universe-send`, and `GenesisChat` is that event's only handler.

Measured sequence (screenshots 12–14): with the Cosmos minimised,
`[data-lelu-composer]` was absent, `form.lcu-win-composer` was absent, only CoreChat's composer remained. Pressing Enter:

```
dispatch: "H1.23 exchange three after minimising the scene."
window-listener: (the instrumentation's own capture listener)
anyUserBubbleWithText: false
draft: ""
```

The event was dispatched, the draft was erased, **no message existed anywhere** — a silent drop with no error, exactly as reported in H1.22.

A second, smaller path was found in the same listener:

```ts
if (detail?.conversationId && MultiChatStore.getInstance().getActiveId() !== detail.conversationId) return;
```

A message naming a conversation the store had not yet caught up with was discarded silently rather than delivered to its own conversation.

**Not the cause, measured and excluded:** the sign-in gate's card overlaps the composer's rectangle, but `elementFromPoint` at both the composer's centre and the Send button's centre returned `TEXTAREA` and `BUTTON.ccx-send`: the gate paints beneath the workspace surface and does not intercept presses. It is a cosmetic overlap (visible in the photographs), not the failure.

---

## 3. The repair (Freebuff's work — priority 1)

| File | Change |
| --- | --- |
| `src/app/scene/genesis/GenesisInterface.tsx` | The send engine is no longer gated on `state.minimized`; it stays mounted and draws nothing (`GenesisChat hidden` returns `null`). Comment states the measured reason. |
| `src/app/scene/genesis/GenesisChat.tsx` | The `lelu-universe-send` handler now switches to the conversation the message names and delivers, instead of returning; it calls `event.preventDefault()` once it has accepted the turn. |
| `src/app/scene/genesis/chat/universe/ChatUniverse.tsx` | New `dispatchUniverseSend(detail)` — dispatches a `cancelable` event and returns `event.defaultPrevented`, i.e. whether a mounted engine took the words. |
| `src/app/scene/genesis/home/CoreChat.tsx` | Clears the box only when delivery was reported; otherwise keeps the draft and shows "LÉLU's send engine is not running, so this message was not sent. It is still in the box — press Send again." |
| `src/app/scene/genesis/chat/universe/UniverseChatWindow.tsx` | Same guard: keeps the draft when nothing received the message. |
| `tests/chat-surface.test.ts` | The assertion that encoded unmounting-on-minimise is replaced by its opposite (the engine must survive `state.minimized`), and a new test covers delivery reporting and routing. |

Conversation isolation is preserved: the handler routes the message to the conversation it names rather than to whichever chat happens to be active, and no guard was removed without replacing it with correct routing.

The old test was not weakened to obtain a pass. It asserted behaviour that this mission proved wrong (the engine unmounting when the Cosmos is minimised); it now asserts the correct invariant and is joined by a stricter test. The change is visible in the diff.

Verified in the browser on the exact failing path (Cosmos minimised):

![Send from a minimised Cosmos, after the fix](../../../artifacts/ui/h1-23/17-send-minimised-delivered.jpeg)

with the instrumentation reporting `dispatch → ACCEPTED`, and her card showing the message.

---

## 4. Five consecutive exchanges

Every exchange was captured at three moments: typed, the send action, the reply. Exchanges alternate the two submission paths — Enter and a real mouse click on the visible Send button — and one of them is performed with the Cosmos minimised.

| # | Message | Submitted by | Reply |
| --- | --- | --- | --- |
| 1 | Exchange 1 of five — answer briefly. | Enter | "Exchange 1 of five — noted." |
| 2 | Exchange 2 of five — sent with the Send button. | mouse click on `Send` (`elementFromPoint` = `ccx-send`) | "Exchange 2 of five — received." |
| 3 | Exchange 3 of five — Enter again. | Enter | "Exchange 3 of five — entered again." |
| 4 | Exchange 4 of five — button again. | mouse click on `Send` | "Exchange 4 of five — button received." |
| 5 | Exchange 5 of five — back on the core chat. | Enter, after returning from the Cosmos | "Exchange 5 of five — back on the core chat, confirmed." |

### Exchange 1 (Enter)

![Exchange 1 typed](../../../artifacts/ui/h1-23/18-exchange1-typed.jpeg)

![Exchange 1 after Enter](../../../artifacts/ui/h1-23/19-exchange1-sent.jpeg)

![Exchange 1 reply](../../../artifacts/ui/h1-23/20-exchange1-reply.jpeg)

### Exchange 2 (visible Send button)

![Exchange 2 typed](../../../artifacts/ui/h1-23/21-exchange2-typed.jpeg)

![Exchange 2 after clicking Send](../../../artifacts/ui/h1-23/22-exchange2-sent-by-button.jpeg)

![Exchange 2 reply](../../../artifacts/ui/h1-23/23-exchange2-reply.jpeg)

### Exchange 3 (Enter)

![Exchange 3 typed](../../../artifacts/ui/h1-23/24-exchange3-typed.jpeg)

![Exchange 3 after Enter](../../../artifacts/ui/h1-23/25-exchange3-sent.jpeg)

![Exchange 3 reply](../../../artifacts/ui/h1-23/26-exchange3-reply.jpeg)

### Exchange 4 (visible Send button)

![Exchange 4 typed](../../../artifacts/ui/h1-23/27-exchange4-typed.jpeg)

![Exchange 4 after clicking Send](../../../artifacts/ui/h1-23/28-exchange4-sent.jpeg)

![Exchange 4 reply](../../../artifacts/ui/h1-23/29-exchange4-reply.jpeg)

### Scene restored, then exchange 5 (Enter)

Restoring the Cosmos leaves the core composer behind (it is the Cosmos surface, not the chat surface) — a navigation change, not a lost message. Returning re-mounts the composer, and exchange 5 is accepted:

![Cosmos restored](../../../artifacts/ui/h1-23/30-scene-restored.jpeg)

![Exchange 5 typed](../../../artifacts/ui/h1-23/31-exchange5-typed.jpeg)

![Exchange 5 after Enter](../../../artifacts/ui/h1-23/32-exchange5-sent.jpeg)

![Exchange 5 reply](../../../artifacts/ui/h1-23/33-exchange5-reply.jpeg)

### The conversation after five exchanges

Opened from her own "Open the whole conversation" control: the transcript is intact and the last turn is answered in the conversation it was typed into.

![Final conversation state](../../../artifacts/ui/h1-23/35-final-conversation.jpeg)

**One honest failure inside the sequence.** The first send after the fix (the minimised-scene send) was accepted by the engine and then the model provider timed out. The application said so plainly — "I couldn't get an answer in time — the model provider took too long to reply and the other providers are unavailable right now. Nothing was lost; ask me again." — which is the required behaviour (no silent loss), and is visible in screenshot 18. The five acceptance exchanges above were all answered.

---

## 5. LÉLU's independent engineering correction (priority 2) — **FAIL**

She was given one bounded, separate task (`docs/missions/h1-23/directive-lelu-1.txt`): add `markerTotals(files, root): { files, markers }` in `plugins/labEngine.ts`, reusing `markerHits`, plus `tests/labEngineMarkers.test.ts` building a temporary directory (a.ts two markers, b.ts none, c.md a marker — not a scanned extension) asserting `{ files: 1, markers: 2 }`.

Her own cycles, run through her harness (`scripts/h1-21/cycle.ts`, label `h23c1`), evidence under `docs/missions/h1-21/evidence/h23c1/`:

1. **Discover** — 56 signals, 2017 real paths, head `aeccb294`.
2. **Plan** — first call refused: the provider truncated her JSON mid-object (harness/provider limit, not her reasoning). Retried and she produced 5 steps with a correct hypothesis ("call markerHits once and sum its counts").
3. **Step 1** (which was only meant to *confirm the signature*) — she implemented the function **and** a test. Typecheck and tests green.
4. **Advisor review (Freebuff, no code written)** — two measured defects:
   - return shape `{ totalFiles, totalMarkers }` instead of the objective's `{ files, markers }`;
   - her test called `markerTotals` **only with an empty file list**.
5. **Deliberate, reversible defect** — the advisor replaced `sum + h.count` with `sum + 1` in her reduce. **Her test still passed: 1 pass / 0 fail, exit 0** (`evidence/lelu/vacuous-test.log`). The line was then restored byte-identically (sha256 `de6fdc10…` on both the mutated-and-restored file and the saved copy).
6. **Directed correction** — `replan` with an advisor note (`docs/missions/h1-23/advice-lelu-1.txt`) that names the measurements and the required fixture, without supplying code. She replanned into 3 steps.
7. **Steps 2–3** — step 2's patch broke the file's syntax (her own diagnosis: wrong insertion point); she split it. Step 3 "verified" but wrote a **third** vacuous test (`tests/markerHits.test.ts`, empty input again), kept the wrong return shape, and re-indented unrelated closing braces in `createLabEngine`.

Verdict: she performed real edits, but never produced the required signature, never produced a test that can fail, and did not correct her implementation after the defect was shown to escape her test. **Not counted as a successful correction.** Per the mission's rule, Freebuff did not write her repair.

Her output was preserved as evidence and then removed from the tree, because it was incorrect and had damaged unrelated formatting:

- `docs/missions/h1-23/evidence/lelu/her-labengine.diff`
- `docs/missions/h1-23/evidence/lelu/marker-totals.test.ts`, `markerHits.test.ts`
- `docs/missions/h1-23/evidence/lelu/vacuous-test.log`

`plugins/labEngine.ts` was restored to `aeccb294` and both stray test files deleted; `git status` confirms it is no longer modified.

---

## 6. Regression validation

Fresh this mission:

| Check | Command | Result |
| --- | --- | --- |
| TypeScript (app) | `tsc -p tsconfig.app.json --noEmit` | **0 errors** |
| TypeScript (node) | `tsc -p tsconfig.node.json --noEmit` | **0 errors** |
| Chat surface | `tests/chat-surface.test.ts` | **32 pass / 0 fail** |
| Chat suites (cosmos-chat-experience, voice-microphone, chat-surface, old-chat-panel-removed) | node test runner | **53 pass / 0 fail** |
| Full suite | `npm test` → `evidence/full-suite.log` | **3963 tests, 3916 pass, 14 fail, 33 skipped, 0 cancelled, exit 1** |

The full suite was run (not inferred). Fourteen failures remain. They are **pre-existing, not introduced here**: H1.21 recorded 15 failures on this branch, and every chat-related failure in this run reproduces on unchanged code — e.g. `mission11-integration` asserts `preview = (await file.text())` against `ChatUniverse.tsx`, a string that is absent from that file both at `aeccb294` (count 0) and now; the two `genesis-interface.test.tsx` failures are `ReferenceError: document is not defined` raised by `CoreChat`'s `createPortal(..., document.body)` at line 189, which this mission did not touch.

Remaining failures (all pre-existing): provider credential in a build; two wardrobe node tests; two `GenesisInterface` SSR renders; model path rejection wording; Universe composer documents; chat window control tab; V2 committed evidence; playbook script existence; three durability tests; remembered skip answer.

---

## 7. Criteria

| Criterion | Verdict | Evidence |
| --- | --- | --- |
| Baseline recorded, work preserved | **PASS** | §1; clean tree at `aeccb294`; H1.22 evidence untouched |
| Failure reproduced before changing code | **PASS** | §2, screenshots 12–14, instrumentation log |
| Actual root cause identified | **PASS** | §2 — engine unmounted while `CoreChat` stayed; second silent-drop guard found |
| Smallest correct repair, isolation preserved | **PASS** | §3 — one mount condition, routing instead of dropping, delivery reporting |
| First message sends and replies | **PASS** | §4 exchange 1 |
| Second message sends and replies | **PASS** | §4 exchange 2 |
| Five consecutive exchanges | **PASS** | §4 exchanges 1–5, all replied |
| Enter and the visible Send control both work | **PASS** | §4 — alternating; Send clicked with a real mouse event |
| Minimising/switching does not destroy submission | **PASS** | §4, screenshots 16–17, 18–20; the one provider timeout was reported, not lost |
| No message disappears without an explicit error | **PASS** | §3 notice path; §4 "couldn't get an answer in time — nothing was lost" |
| Responses render in the correct conversation | **PASS** | all replies keyed to `ac2096ee…`; final transcript screenshot 35 |
| Screenshot immediately after every interaction | **PARTIAL** | Every action photographed; captures are ~9 s each, and the first capture was blank (kept, not replaced). Two earlier attempts failed (15 s / 50 s timeouts) and were resolved by the CDP method before continuing. |
| LÉLU explains the original failure | **PARTIAL** | Her plan hypothesis was correct and specific; her later diagnoses were partly wrong ("incorrect insertion point" was right, "did not modify the file" was not) |
| LÉLU performs a new, separate engineering task | **PARTIAL** | Real edits made and typechecked, but the required signature and test were never produced |
| LÉLU diagnoses a deliberate reversible failure and corrects it herself | **FAIL** | Her test passed with a deliberately broken implementation; she did not fix it after being shown |
| Both TypeScript checks | **PASS** | §6 |
| Targeted chat tests | **PASS** | §6, 53/53 |
| Full suite run and reported | **PASS** | §6 — 3963/3916/14/33/0, exit 1, pre-existing failures distinguished |
| Boundaries respected | **PASS** | No Supabase work, no redesign, no LangGraph/LangChain, no Anthropic, no new paid API, mutation guards intact, nothing pushed |
| Committed locally, not pushed | **PASS** | §1, ending SHA |

**Overall: PARTIAL.** Chat reliability is fixed and proven with five consecutive exchanges and inline photographs; LÉLU's independent correction is not demonstrated and is reported as a failure rather than credited.

---

## 8. Files changed

Freebuff (all of it):

```
src/app/scene/genesis/GenesisInterface.tsx
src/app/scene/genesis/GenesisChat.tsx
src/app/scene/genesis/chat/universe/ChatUniverse.tsx
src/app/scene/genesis/chat/universe/UniverseChatWindow.tsx
src/app/scene/genesis/home/CoreChat.tsx
tests/chat-surface.test.ts
```

LÉLU, preserved as evidence and reverted:

```
docs/missions/h1-23/evidence/lelu/her-labengine.diff
docs/missions/h1-23/evidence/lelu/marker-totals.test.ts
docs/missions/h1-23/evidence/lelu/markerHits.test.ts
docs/missions/h1-23/evidence/lelu/vacuous-test.log
```

Mission artefacts: `docs/missions/h1-23/directive-lelu-1.txt`, `advice-lelu-1.txt`, `evidence/full-suite.log`,
`docs/missions/h1-21/evidence/h23c1/**` (her cycle state), `artifacts/ui/h1-23/*` (35 photographs),
`leluverse/self/journal/2026-12-06-h1-23.md`.

---

## 9. Defects left open

1. **The sign-in gate's card overlaps the composer** on the Cosmos surface (visible in screenshots 16–26). It paints beneath the workspace so presses reach the composer — measured — but the visual collision remains, and on the card the dismiss control can fall under her last-message card.
2. **LÉLU's harness trims her plan JSON** on the first attempt (provider truncation), which cost one refused plan.
3. **14 pre-existing suite failures**, unchanged by this mission; the three durability tests are the ones H1.22's mutation work touches conceptually and are worth a dedicated pass.
