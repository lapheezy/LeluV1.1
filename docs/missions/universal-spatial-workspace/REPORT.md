# Mission 2 — Universal Spatial Workspace (LÉLU)

Status: **in progress — close-out evidence being added.** Pictures come from committed production builds with a
clean stamp (no `+dirty`): the first ten from `2b2278d7` (`LÉLU 2b2278d · … · built 2026-12-30 20:17Z`), and
the three marked `47d5400` from the layout fix below (`LÉLU 47d5400 · … · built 2026-12-30 20:48Z`).

- Branch: `mission/universal-spatial-workspace`
- Base commit: `3971842b16e78b55c3b9cc52fbcc62e965ff1a46` (main at mission start)
- Code commits: `edd81360`, `6daa7d44`, `342474a6`, `2b2278d7`, `47d54000`, plus the commits that add this report,
  the pictures and the recording.

## What changed

1. **One window system (`edd81360`, `6daa7d44`, `2b2278d7`)**
   - Every window has a form: floating, docked (left/right/top/bottom), split (left/right half), tabbed,
     expanded, focused, compact or full screen, plus a surface look (solid, glass, clear, ink) and pin.
   - Form, edge, share, look, group, pin, geometry and minimized state live in the one
     `ModuleLayoutStore` (`lelu.lelu.layout.v2`), with a separate arrangement for phone and desktop.
   - `transformWindow` in `src/app/scene/genesis/layout/stewardActions.ts` is the only way a window changes.
     The desktop window menu, the phone menu sheet, drag/snap gestures and LÉLU's `workspace.window` tool all
     call it. Rules with no screen code are in `src/core/interface/WindowForms.ts`.
   - `GenesisModuleHost.tsx` now draws each window as one element for its whole life, so changing form,
     minimizing or restoring never restarts the content (chat, browser, or any app).
   - Desktop: drag with snapping and tab-on-drop, resize edges, live dividers, window menu with all shapes,
     and an overview of all windows.
   - Phone: pull the bar down for half the screen, swipe to the next window, drag the line between halves,
     carry a card or live miniature, open something in the free half. While typing, the keyboard's window
     gets the room that is left.
   - The Browser is an ordinary window in the same system (`src/app/scene/genesis/browser/browser.css`).

2. **Chat Cosmos and Infinite Chat (`342474a6`, `2b2278d7`)**
   - Conversation rebuilt as a document: question plates, replies as text, one slim activity row, copy /
     ask again / edit controls, a single views menu (`StageSwitcher.tsx`), long threads that load earlier
     messages, reading back never pulled to the end. Typography and spacing in `conversation.css`.
   - Unread and processing marks on windows and tabs; a reply that ends while its window is put away leaves
     an unread mark (`MultiChatStore.markUnread`). Conversations can be opened by name from the palette.
   - Fixes found on the way: code lost `#` and `*` in saved replies (`ReplyChecks.ts`), a photo attached in
     a chat window reached LÉLU as a file name only, the dial covered Send with two phone chats open, an
     app opened from the palette stayed behind the chat on a phone.

3. **Layout collisions fixed with measurements (`2b2278d7`)**
   - Tested at 1440×900, 390×844 and 844×390; each overlap was fixed at its cause (dial on Send in
     landscape, build stamp on the lower composer, Thread view wider than the phone, home chat box over
     open windows, infinite strip keeping the dial).

4. **Shell after the first recording (`47d54000`)**
   - At 1280×800, after a chat was snapped to the left half, opening the Browser squeezed the other chat to
     205 px and the Browser to 387 px. `capacity()` had counted the two as one column (a vertical stack),
     but the `split` branch still laid them side by side by ratio. `planWorkspace` in
     `src/core/interface/WorkspaceSteward.ts` now gives each a full-width row whenever the readable widths do
     not fit in one line. Measured in the same state: `chat:voyage` 36,64,614×594; `chat:orbit` 660,64,604×291;
     `browser` 660,367,604×291. New test in `tests/window-forms.test.ts`. Focused tests 87/87 pass, `tsc -b --force` exits 0.

## Files changed (code, by area)

- Window host and layout: `src/app/scene/genesis/GenesisModuleHost.tsx`, `GenesisInterface.tsx`,
  `GenesisCore.tsx`, `layout/ModuleLayoutStore.ts`, `layout/moduleLayout.ts`, `layout/windowGestures.ts`,
  `layout/windowKit.tsx`, `layout/WindowMenu.tsx`, `layout/windowMenuStore.ts`, `layout/windowOverview.ts`,
  `layout/WorkspaceBar.tsx`, `layout/workspaceBarVisibility.ts`, `layout/VacantHalf.tsx`,
  `layout/stewardActions.ts`, `layout/stewardHooks.ts`, `layout/spatial.css`, `layout/workspaceBar.css`,
  `layout/infinitePager.css`, `layout/InfinitePager.tsx`, `presence/windowMotion.ts`,
  `interface/InterfaceRuntime.tsx`.
- Window rules and LÉLU's tool: `src/core/interface/WindowForms.ts`, `InterfaceTools.ts`,
  `WorkspaceSteward.ts`, `UIActionBus.ts`, `src/core/router/DirectResolver.ts`,
  `src/core/tools/CapabilityFamilies.ts`.
- Chat Cosmos: `chat/universe/UniverseChatWindow.tsx`, `chat/universe/conversation.css`,
  `chat/universe/chatUniverse.css`, `chat/universe/universeEvents.ts`, `chat/stage/StageSwitcher.tsx`,
  `chat/stage/stage.css`, `chat/thread/thread.css`, `chat/ChatActivity.tsx`, `chat/ChatMarkdown.tsx`,
  `GenesisChat.tsx`, `GenesisCommandPalette.tsx`, `cosmosLanguage/LanguageWindowChrome.tsx`,
  `home/SpatialNav.tsx`, `home/spatialNav.css`, `browser/browser.css`,
  `src/core/multichat/MultiChatStore.ts`, `src/core/identity/voice/ReplyChecks.ts`, `src/index.css`,
  `scripts/evolution/capture-final.mjs`, `capture-stages.mjs`, `smoke-envs.mjs`.
- Tests added (no existing test was edited to pass): `tests/window-forms.test.ts` (new),
  `tests/chat-reply-code.test.ts` (+18 lines), `tests/chat-unread.test.ts` (+16 lines).
- Journal: `leluverse/self/journal/2026-12-30-universal-spatial-workspace.md`.

## Tests

- Full suite on this branch: **5080 tests, 5043 pass, 4 fail, 33 skipped.**
- The 4 failures, all outside this mission's files:
  - `tests/p7-product-workflow.test.ts` — "one vest workflow runs all 11 stages…"
  - `tests/p8-second-product.test.ts` — "pendant runs all 11 stages…"
  - `tests/product-pipeline.test.ts` — "capability: no key means the procedural lane…"
  - `tests/product-pipeline.test.ts` — "HTTP: the POST answers before the work is done…"
- The same tests fail on the untouched starting commit `3971842b` (compared file by file). They were left
  alone. No test was edited to make a failure pass.
- New tests from this mission pass: `tests/window-forms.test.ts`, `tests/chat-reply-code.test.ts`,
  `tests/chat-unread.test.ts`.
- Build: production build (`vite build`) of `2b2278d7` succeeded; that build is what the pictures show.

## Pictures

All pictures are JPEG, about 60–190 KB each, from the build stamped `2b2278d · built 2026-12-30 20:17Z`.

Phone viewport 390×844 (iPhone size, DPR 2):

- `evidence/phone/01-home.jpg` — home: Cosmos scene, chat box, next-step card, build stamp.
- `evidence/phone/02-chat-cosmos.jpg` — one conversation as a document: question plate, activity row, reply, composer, view menu in the bar.
- `evidence/phone/03-views-menu.jpg` — the single views menu (Chat, Thread, Voice, Research, Board, Document, Code, 3D, Film, Gallery, Present, Cinematic).
- `evidence/phone/04-window-menu.jpg` — window menu sheet for "Bergen in March": Full, Top half, Bottom half, Card, Miniature; Solid/Glass/Clear/Ink; tab, all windows, keep in place, minimize, close.
- `evidence/phone/05-split.jpg` — two conversations sharing the phone in halves with the divider between them.
- `evidence/phone/06-overview.jpg` — phone window overview: two live miniatures with close buttons and labels.

From build `47d54000` (`LÉLU 47d5400 · … · built 2026-12-30 20:48Z`):

- `evidence/phone/00-home-47d5400.jpg` — phone home at 390×844 after the fix: Cosmos scene, unread-reply offer above the chat box, composer, dial, clean build stamp at the bottom.
- `evidence/desktop/05-three-windows-1280.jpg` — 1280×800: "Bergen in March" split on the left half; the other chat (top) and the Browser (bottom) share the right strip as two full-width rows instead of 205 px and 387 px columns.
- `evidence/recordings/desktop-workspace-1280x800.mp4` — desktop clip from build `47d54000` (22.4 s, 1280×800, 12 fps, H.264, 1.2 MB). Shows: two chats, dragging "Bergen in March" to the left edge (snap hint "Left half"), opening the Browser from the palette (right strip stacks in two rows), Browser window menu → Focused, overview of 3 windows → Done. The 3D scene is turned off in the clip for a smooth frame rate; the UI and window system are the production build.

Desktop viewport 1440×900 (build `2b2278d7`):

- `evidence/desktop/01-two-chats.jpg` — two chat windows side by side, workspace bar at the bottom.
- `evidence/desktop/02-window-menu.jpg` — window menu for a chat: 12 shapes (arranged, floating, left/right half, dock left/right/top/bottom, expanded, focused, compact, full screen), looks, tab with, all windows, keep in place, minimize, close.
- `evidence/desktop/03-browser-split.jpg` — Browser window in the same system, reshaped to the right half; both chats made room beside it.
- `evidence/desktop/04-overview.jpg` — desktop overview of three windows (two chats and the Browser).

## Performance on a phone-size viewport

Measured in the cloud browser at 390×844, DPR 2, mobile touch emulation, production build `47d54000`
(stamp `47d5400 · built 2026-12-30 20:48Z`), each run on a fresh origin so nothing is cached. All requests
go through the test harness's Node proxy (the browser cannot reach the VM's local server directly), and the
3D scene is drawn in software. These are not iPhone Safari numbers.

| Metric (390×844, production build) | Base `3971842b` | This branch `47d5400` |
|---|---|---|
| First contentful paint | not measured | 0.3–1.0 s |
| DOMContentLoaded / load | not measured | 0.9–1.1 s |
| Build stamp drawn | not measured | 0.9–1.0 s |
| Resources fetched before the first textarea | 250 / ~4.0 MB | 250 / ~4.4 MB |
| Home chat box (first textarea) visible | 3.4 s | 5.3 s |
| JS heap at home | not measured | ~275 MB (3D scene off) / ~270–315 MB (3D scene on) |

With the 3D scene off (`NOGL`) so only the UI is measured:

- First conversation opened from the palette (cold, includes loading the chat chunk): 2.3 s; second: 1.8 s;
  Browser: 1.4 s.
- Reload with two chats and the Browser open (3 windows): first window visible at 5.8 s, first chat text at
  6.1 s, Browser content at 6.2 s. The bar showed 3 tabs (Workspace that moves with me, Bergen in March,
  Browser) and the Browser in front at 0,0,390×844.
- With the 3D scene on (software): first window content at 6.1 s — the same, so the wait is not the scene.

Desktop 1280×800, 3D scene off, chat + Browser + Memory open, then reload:

- All three came back with identical rectangles: `chat:orbit 36,64,766,594`, `browser 814,64,450,291`,
  `memory 814,367,450,291`. Browser and Memory content at 7.1 s, chat text at 7.4 s.
- So Browser and Memory windows do reopen after reload. The earlier sighting of a missing Browser came from a
  screenshot taken 2.6 s after reload, before restore finished.

What this shows: first paint is fast (0.3–1.1 s), but the interface is not usable until 250 JS chunks
(~4.4 MB) have loaded through the harness proxy; on this branch that takes about 1.9 s longer than on the base
commit. The chunk count is the same as base (250), the transferred size is ~4 MB larger; the brain chunks
(CuriosityEngine, DailyReflection, StudyConclusion, …) are among those fetched before the home chat box works.
This needs a profile on a real phone and a direct (un-proxied) server before judging real speed.

## Open items

- Startup and reload restore take about 5–7 s before windows and their content are usable in the test harness,
  because 250 JS chunks (~4.4 MB) load first; this branch transfers ~0.4 MB more and shows the home chat box
  ~1.9 s later than the base commit in the same harness. Not profiled on a real iPhone or an un-proxied server yet.
- A phone only shows one full-screen window at a time; the other open windows are tabs in the bar (count "3"
  with two chats and the Browser). That is the existing phone model, not split panes.
- Proof pictures and the recording use a stand-in model reply, so they show the interface, not LÉLU's own words.
- The desktop recording was made with the 3D scene off for frame rate.
- Look and touch feel must be judged by Heru on his own iPhone.
