# Mission 2 — Universal Spatial Workspace (LÉLU)

Status: **in progress — close-out evidence being added.** All pictures below come from the committed build
`2b2278d7` served as a production build, with the clean stamp
`LÉLU 2b2278d · mission/universal-spatial-workspace · production · built 2026-12-30 20:17Z` (no `+dirty`).

- Branch: `mission/universal-spatial-workspace`
- Base commit: `3971842b16e78b55c3b9cc52fbcc62e965ff1a46` (main at mission start)
- Code commits: `edd81360`, `6daa7d44`, `342474a6`, `2b2278d7`, plus the commit that adds this report and the pictures.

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

Desktop viewport 1440×900:

- `evidence/desktop/01-two-chats.jpg` — two chat windows side by side, workspace bar at the bottom.
- `evidence/desktop/02-window-menu.jpg` — window menu for a chat: 12 shapes (arranged, floating, left/right half, dock left/right/top/bottom, expanded, focused, compact, full screen), looks, tab with, all windows, keep in place, minimize, close.
- `evidence/desktop/03-browser-split.jpg` — Browser window in the same system, reshaped to the right half; both chats made room beside it.
- `evidence/desktop/04-overview.jpg` — desktop overview of three windows (two chats and the Browser).

## Performance on a phone-size viewport

To be measured and filled in during close-out (real numbers, 390×844 emulation, production build).

## Open items

- Desktop screen recording: to be recorded (short, small).
- Reload restore: with a 5 s wait, two chats and the Browser all come back at the same rectangles
  (`chat:orbit 36,64,336,694`, `chat:voyage 384,64,336,694`, `browser 730,64,694,694`); at 5 s the window
  bodies still showed the loading skeleton, so content restore after reload is slow and needs a look.
- Proof pictures use a stand-in model reply, so they show the interface, not LÉLU's own words.
- Look and touch feel must be judged by Heru on his own iPhone.
