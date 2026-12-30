# Mission 45 — Operational UX reconstruction

Checkpoint: `main` at `d313db455b9ce9cb0026040d39b4cfa09399994b`. Not merged, not deployed, no pull request.
Evidence: `evidence/2026-12-30-mission-45/` (`before/`, `after/`, `browser-checks.json`).

**What was and was not tested.** Everything here ran in Chromium with emulated devices, against a local server.
UNVERIFIED: a physical iPhone, Safari/WebKit, a real network, and production (unreachable from where this was built).

## 1. What was wrong, and why

| Defect | Root cause | Now |
|---|---|---|
| The zodiac card could not be closed | Its visibility was a camera distance OR a flag; nothing recorded that a person had closed it | One state (`SurfaceState`): open, folded to a line, closed. Being near offers only the line, and a closed one stays closed |
| Two offers of old work on top of each other, the lower one untappable | Two systems each offered it: a popup (`PreviousWorkRestore`) and her own voice in the chat | The popup is gone. She may mention one thing, once. Everything else waits in "Your work" |
| Old work kept coming back | A dismissal was per item, and the popup returned after 12 hours | One dismissal quiets every old conversation for 24 hours, and the same one is never raised twice |
| The popup showed raw provider errors | It asked a model to word itself at every start and printed what came back (21 attempts per start with no provider answering) | No model call |
| About ten controls around the Core on a phone | Each system put its own readout on the scene | One status button; the rest is in the Core sheet (section 2) |
| On its side, a phone's message box covered the dial | One set of positions for every height | The box sits at the bottom, the dial in the corner |
| The Cosmos chat could not be lowered | It had no such state | A handle or a swipe lowers it to a one-line strip of her replies above the message box; a tap raises it; it is remembered |
| The same notification stacked up | `notify` always appended | One that is still on screen is renewed |

## 2. What was on the Core

| Element | Owner | Answers | Decision (phone) |
|---|---|---|---|
| Eagle Eye readout | EagleEyeOverlay | What is lit now | Core sheet, "Eagle Eye" |
| Filter | EagleEyeOverlay | Which kinds to show | Core sheet, beside it |
| Minimize, Command palette, Full screen | GenesisInterface | Controls | Core sheet, "View"; still in the corner on a desktop |
| Build stamp | BuildStamp | Which build | Core sheet, "Health" |
| Spatial edge tab | SpatialNavigator | Opens the navigator | Hidden in the Cosmos: the dial opens the same places |
| Previous work popup | PreviousWorkRestore | Old work | Removed; "Your work" |
| Zodiac card | ZodiacTransitDock | The sky | Its own sheet, or one line |
| Her presence | PresenceCore | What she is doing | The status button; opens the Core sheet |
| Dial, message box | SpatialNav, CoreChat | Navigation, conversation | Kept |

The Core sheet has a section each for who she is now, what she is doing, Eagle Eye, what runs on its own, health, and controls.
"Your work" has five separate lists: going on now, unfinished tasks, pick up again, in the background, earlier conversations.
Set aside moves a conversation to the last list; Bring back returns it.

`SurfaceState` holds only which panel is showing. Presence is still `PresenceCore`; `presence/recovery.ts` sorts what it already knows.

## 3. Start time

Emulated iPhone 390×844, processor slowed 4×, cold cache. "Usable" means the message box takes a letter.

| | Before | After | Runs (after) |
|---|---|---|---|
| LTE, usable (median) | 14.7 s | **3.1 s** | 3.0, 3.5, 3.1 |
| Slow 4G, usable | 49.6 s | **7.9 s** | 7.9, 7.6 |
| LTE, before the message box | 860 requests, 8.1 MB | 58 requests, 1.8 MB | |
| Longest block of the main thread (LTE) | 440 ms | 231 ms | |

Causes: the message box needed 334 small files, several levels deep, and competed for six connections with the 3D world and
the model layer. Safari has no `requestIdleCallback`, so "when idle" meant "at once". The Bun server sent JavaScript uncompressed.

Changes: the app starts in three stages (conversation, brain, world; `perf/startupStages.ts`), each one file
(`plugins/startupStageChunks.ts`). A stage has a time limit, so a stuck one cannot hold back the next. Secondary panels load
when opened. `server.ts` sends compressed text, and the service worker keeps hashed files and leaves `/api/` alone.
With every backend service accepting requests and never answering, the message box works and a sent message appears.

The two minutes reported on a real iPhone were not reproduced; these numbers show the direction, not that phone's time.
If Caddy already compresses in production, the gain there is smaller on size and the same on requests.

## 4. Checks

| Check | Result |
|---|---|
| Browser walk, scenarios A to M and O | 312 of 312: iPhone 390×844, Android 360×640 and 412×915, landscape 844×390, desktop 1440×900, and a start with every service hanging |
| Full test suite | 5,071 tests, 5,037 pass, 4 fail, 30 skipped |
| The same suite at the checkpoint | 5,057 tests, 5,021 pass, 6 fail, 30 skipped |
| Type check, lint, build, no tests in the bundle | Pass |

The 4 failures also fail at the checkpoint: "capability: no key means the procedural lane", "HTTP: the POST answers before
the work is done", and the vest and pendant 11-stage workflows. Two sandbox tests that failed at the checkpoint passed here;
nothing in this change touches them. 
One existing test (`chat-surface`) matched a line of code word for word and was updated to the new line; what it protects is unchanged.
Scenario N, repeated cold starts, is section 3.

## 5. Security

1. **`contabo-provider-env.yml`.** Two steps received the whole secrets context as JSON, the SSH private key included,
   though neither needed it. In that form the key is escaped, so the log mask does not match it. Nothing in the file prints it,
   and no committed key was found in the current tree. The write token was also left in the checkout.
   Now each provider key is named, one step reads the SSH key, a step removes it, and only the evidence step gets the write token.
   A test keeps the whole context out of every workflow. The workflow was not run.
   The same fix is on `integration/lelu-four-workforce-consolidation`, whose copy the push trigger uses (`d94cb21d`).
   The run of 2026-12-30 there failed before connecting: its record says no SSH key and no provider key is stored for it.
   The November run's log could not be read from here.
   Actions are still pinned by tag (`checkout@v4`), not by commit.
2. **Public build.** No value of the 29 secrets in this environment, and no key-shaped string, is in `dist`. The server's key bridge
   publishes model names, service addresses and the Supabase publishable key; no provider key.
3. **Personal data, removed at the owner's request.** The zodiac shipped a real person's name, birth date, time and place as its
   default chart. It now ships none: a chart exists only on the device where it is entered, with an "Add birth chart" button.
   The pictures, number files and text that showed that data are removed from this branch too.
   **Still public:** `main`, other branches, the Git history, and any deployed build made before this change.
4. Provider policies are unchanged; Anthropic stays off.

## 6. Limits

- `scripts/astro/capture-*.mjs` were written for the old zodiac card and were not run again.
- `scripts/h121f-ui-verify.ts` checks the removed popup and is kept as a record.
- The first baseline captures ran with real provider keys, so a few Groq and Cerebras calls were made. Later servers had none.

## 7. Files

- changed: `.github/workflows/contabo-provider-env.yml`
- new: `docs/missions/mission-45/REPORT.md`
- new: `leluverse/self/journal/2026-12-30-one-thing-at-a-time.md`
- new: `leluverse/self/playbooks/operational-ux.json`
- changed: `plugins/compressedAsset.ts`
- new: `plugins/startupStageChunks.ts`
- changed: `public/sw.js`
- changed: `scripts/h121f-ui-verify.ts`
- new: `scripts/measure-cold-start.mjs`
- new: `scripts/verify-operational-ux.mjs`
- changed: `server.ts`
- changed: `src/app/BuildStamp.tsx`
- changed: `src/app/scene/genesis/GenesisChat.tsx`
- changed: `src/app/scene/genesis/GenesisCommandPalette.tsx`
- changed: `src/app/scene/genesis/GenesisCore.tsx`
- changed: `src/app/scene/genesis/GenesisInterface.tsx`
- changed: `src/app/scene/genesis/GenesisScene.tsx`
- changed: `src/app/scene/genesis/GenesisVisualStudio.tsx`
- removed: `src/app/scene/genesis/PreviousWorkRestore.tsx`
- changed: `src/app/scene/genesis/chat/Model3DView.tsx`
- changed: `src/app/scene/genesis/chat/brainLoader.ts`
- new: `src/app/scene/genesis/chat/modelFormat.ts`
- changed: `src/app/scene/genesis/cosmos/ZodiacTransitDock.tsx`
- changed: `src/app/scene/genesis/eagleEye/EagleEyeOverlay.tsx`
- changed: `src/app/scene/genesis/home/CoreChat.tsx`
- new: `src/app/scene/genesis/home/ReplyTicker.tsx`
- changed: `src/app/scene/genesis/home/coreChat.css`
- changed: `src/app/scene/genesis/studio/useStudio.ts`
- new: `src/app/scene/genesis/studioMode.ts`
- new: `src/app/scene/genesis/surfaces/CoreSheet.tsx`
- new: `src/app/scene/genesis/surfaces/CoreStatus.tsx`
- new: `src/app/scene/genesis/surfaces/RecoverySheet.tsx`
- new: `src/app/scene/genesis/surfaces/SurfaceSheet.tsx`
- new: `src/app/scene/genesis/surfaces/eagleSlot.ts`
- new: `src/app/scene/genesis/surfaces/surfaceSheet.css`
- new: `src/app/scene/genesis/surfaces/useRecovery.ts`
- new: `src/app/scene/genesis/surfaces/useSurfaceMode.ts`
- changed: `src/app/scene/genesis/worldLabelGuard.tsx`
- changed: `src/app/scene/spatial/SpatialNavigator.tsx`
- changed: `src/core/atelier/AtelierTools.ts`
- changed: `src/core/conversation/ContinuityLedger.ts`
- new: `src/core/interface/SurfaceState.ts`
- changed: `src/core/notifications/NotificationRouting.ts`
- new: `src/core/perf/startupStages.ts`
- changed: `src/core/presence/InteractionContext.ts`
- changed: `src/core/presence/PresenceCore.ts`
- new: `src/core/presence/recovery.ts`
- changed: `src/core/runtime/useLeluRuntime.ts`
- changed: `src/core/studio/StudioTools.ts`
- new: `src/core/studio/studioEvents.ts`
- changed: `src/index.css`
- changed: `tests/chat-surface.test.ts`
- changed: `tests/compressed-asset.test.ts`
- new: `tests/operational-ux.test.ts`
- changed: `tests/presence-core.test.ts`
- changed: `vite.config.ts`
- new: `evidence/2026-12-30-mission-45/`
