# Mission 47.2: widgets

Everything LÉLU runs that is not the interface itself can now be shown as a live widget. Heru and LÉLU can both change every widget. The existing interface is kept; the board opens over it from the **Widgets** button and closes again.

Branch: `mission/47.2-widget-system`, built on main `ce96ba8b`. Not merged.

## What changed

- **Subsystems as widgets.** 27 kinds plus a note card, each with an id, a title, a body and live data read from the real subsystem: news, browser, notifications, calendar, system, memory, brain, agents, tasks, missions, Eagle Eye, Cosmos, briefings, usage, voice and the rest. Press **+ Add** for the list.
- **Changing them.** Add, remove, move, resize, edit the title, source, look and refresh time, reorder, tidy, show one large. Works with a mouse and by touch. The arrangement is kept.
- **LÉLU does the same** through her existing tools (`widgets.*`). Sentences that say "widget" are carried out without a model. She can also make a kind of widget that did not exist, with no code change; it is saved and appears in the Add list.
- **Old information is minimized.** When LÉLU presents widgets, the older ones fold to their title bar below the new ones, still marked live, one tap from open. Heru can minimize or open any card, and so can LÉLU ("minimize the usage widget", "restore all widgets"). A folded page does not use Neko's screen until it is opened.
- **Live.** Each card refreshes on its own timer and when its subsystem reports a change. No page reload.
- **Phone board, made for the iPhone 16e.** Each card is a miniature: whole name, whole lines, and how many lines are left. The browser shows its whole page small, beside five other widgets on one screen. One tap shows a card large; one tap on the bright button brings the board back as it was. When more cards exist than fit, the board turns whole pages (`1/2 ▾`), so no card rests half out of view.
- **The page, large.** The live page is on top; its own paragraphs stand below it in a size that can be read on a phone.
- **LÉLU scrolls by herself.** The chat stays at her newest words, and the reading view and her reply box move down at a reading pace. She stops when Heru touches the screen, types or speaks, and carries on about two seconds after he is done. "Stop scrolling" turns it off and "scroll again" turns it on. One place decides whether he is busy: `src/core/interface/SmartScroll.ts`.
- **One workspace manager.** Where a card stands is saved by the existing `ModuleLayoutStore`, beside the windows. The widgets had begun to keep a second copy of their places; that is removed.
- **Clear scroll signs.** On a desktop card, text that goes on below the edge ends at a whole line and the card says **Scroll for more ▾**.
- **Browser windows.** Each browser widget holds its own tabs, history and back button, and can switch between Neko, a reader view and a direct frame, or pop a tab out into its own widget. Each tab is a real tab in the existing Neko browser. Neko keeps 12 open; older ones close and reopen when wanted.
- **News.** Headlines come from the existing news feed and from the page itself, next to that page open in Neko.

## Faults found by using the built app, and fixed

| Fault | Cause |
|---|---|
| One chat request made two widgets | Her reply-style check asked the router for a second reply, which ran the command again. This affected every direct command that did not read like her voice, not only widgets |
| The address bar showed the previous page, and BBC showed no headlines | The service worker replayed the last stored answer for every `/api` address |
| "Show me the briefings, usage and voice widgets" opened Eagle Eye and took the chat bar away | The sentence was also read as a place on Earth |
| Dragging or scrolling cards on the phone opened the workspace on top of them | The home screen's swipe-up gesture did not know about the board |
| Cards below the fold could not be made taller | The limit was measured from the top of the screen |
| The Widgets button covered the Command Palette | Moved beside the compass; under the filter on the phone |
| Phone cards overlapped and sat half hidden, and their titles read "Mor...", "Calendar & ..." | Two 183 px columns on a 390 px screen. Phone cards and folded bars are now full width, one per row, and a small card keeps only its name and the button that opens it, so every title fits |
| Text at the bottom of desktop cards was cut mid-line with no sign the card scrolls | The card body scrolled silently. It now ends at a whole line and shows **Scroll for more ▾** |
| Only two widgets fitted on the phone at once | Every card carried every control. Small cards now carry only their content |
| On the phone, Close ran off the right edge when the page button showed | The bar was too full. Refresh is now an arrow |
| The sign under a page said "End of the page" at its top | She waits a moment before she scrolls, and that moment had no sign of its own |
| The small desktop news card showed no headline | The live page took the room |
| Save and Cancel were cut in half when a small desktop card was edited | The form shared its room with the card's content |
| Safari logged an error for a model list on port 8080 | Her search for local models asked her own Neko browser on the port where llama.cpp usually listens. She read Neko's address only from build time, and the server publishes it at runtime. She now reads the runtime address first, leaves Neko alone, and nothing in the phone proof is filtered |
| One tap to small sometimes took over half a second | The full-screen decorative scene layers stayed painted behind the opaque phone sheet, so every board repaint blended them in software (300–500 ms frames). They are now hidden while the sheet is open on a phone, where they cannot be seen |

## Proof

All proof is on the built app, build `72a2159`, no `+dirty`. The phone is the iPhone 16e profile (390x844, touch) in WebKit, the engine of Safari.

| Run | Result |
|---|---|
| iPhone 16e, the board Heru sees (`scripts/prove-phone-board.mjs`, `iphone16e.json`) | **22 of 22** |
| iPhone 16e, everything else by touch (`scripts/prove-widgets.mjs phone`, `phone.json`) | **39 of 39** |
| Desktop, second (`scripts/prove-widgets.mjs desktop`, `desktop.json`) | **39 of 39** |

| Measured on the iPhone 16e profile | Result | Limit |
|---|---|---|
| Opening LÉLU until the board can be used | 2,187 ms | 4,000 ms |
| A direct instruction until her answer | 357 ms | 4,000 ms |
| One tap to large | 126 ms | 300 ms |
| One tap to small | 68 ms | 300 ms |

**What the tap was waiting for.** Traced on the phone profile, the card code finished 9 to 30 ms after the tap; the rest was the next picture. The board was repainting 300 to 500 ms frames because two full-screen decorative layers of the scene (the visual interface and the DOM sky) stayed painted behind the opaque phone sheet, and every board change blended them in software. Hidden while the sheet is open on a phone, the same frames fell to under 100 ms; five cycles of taps after the change took 12 to 200 ms to large and 12 to 208 ms to small. Also changed on the way: a Neko picture is only swapped when its frame time changed, the cards under a large card stay mounted, the scene stops once on the phone board, and the reading view leaves a slow renderer idle between its moves.

The limit was not loosened, no test or report check was edited, and the last run is the one published.

| Picture | Shows |
|---|---|
| `iphone16e-01` | The browser and five others, all whole, on one screen |
| `iphone16e-02`, `-03` | The same with Safari's bars showing: the browser and three others, the other two on the next page |
| `iphone16e-04`, `-07` | One tap large, one tap small again |
| `iphone16e-05`, `-06` | The page scrolls by itself, then stands still under a finger |
| `iphone16e-08`, `-09` | Her answer above the chat box with six widgets still whole; the chat at her newest words |

The other pictures exist for the phone (`phone-*`) and the desktop (`desktop-*`):

| Picture | Shows |
|---|---|
| `*-01` | Six widgets live at once |
| `*-02`, `*-03` | One edited, then moved and resized |
| `*-04`, `*-05` | One removed, then added back |
| `*-06` | Current headlines beside the real page open in Neko |
| `*-07`, `*-08`, `*-09` | One widget: first tab, a new tab, then back and in the reader |
| `*-10` | LÉLU makes a new kind of widget from a chat sentence |
| `*-11` | LÉLU switches the News widget to BBC |
| `*-12` | LÉLU presents three more widgets at once; the older ones are minimized |
| `*-13` | LÉLU minimized one widget, and a tap opened an older one |
| `*-14` | Tidy: a clean grid, no card on another |
| `*-15` | The folded bars whole, with whole titles |

![iPhone 16e](iphone16e-01-browser-with-five-others.jpg)
![Opened large](iphone16e-05-reading-view-scrolls-by-itself.jpg)

## Tests

- **Type check:** `npx tsc -b` is clean.
- **Full suite on `7b0eeb3`: 5,127 tests, 5,093 pass, 1 fail, 33 skipped.** The tests in `tests/`, in three parallel parts, without `autonomy-end-to-end`, which has its own line below.
- **On `72a2159`:** `npx tsc -b` is clean; the widget, smart-scroll, phone-board, Neko adapter and self-awareness tests were run again: **78 tests, 78 pass, 0 fail**.
- **One assertion was replaced, not kept.** `tests/widget-system.test.ts` demanded that six cards overflow the phone screen ("only the phone stack scrolls"). That is the opposite of Heru's order, so it now demands that all six fit above the chat box.
- New: `tests/phone-board.test.ts` (7), `tests/smart-scroll.test.ts` (6).
- **The one failure is on main too.** `p7-product-workflow` ("one vest workflow runs all 11 stages") reads `docs/missions/h1-59/evidence/step8d58/vest-body-d58.stl`, which main's latest commit `ce96ba8b` deleted. The test was not edited.
- The product tests need the Python engineering kit. It was installed here in the git-ignored folder the code expects; without it, three more of them fail.
- `autonomy-end-to-end` (`npm run test:live`, not part of `npm test`) is meant for a real model. None was reachable here, and it fails with "the genuinely failing tool was not recorded as failing". It fails with the same message on main `ce96ba8b`.

## Main files

- `src/core/widgets/`: kinds, data sources, board rules, store, LÉLU's actions, sentences
- `src/app/scene/genesis/widgets/`: the board and cards
- `plugins/nekoTabs.ts`, `plugins/nekoApi.ts`, `plugins/pageHeadings.ts`, `plugins/rssApi.ts`: Neko tabs and headlines
- `src/core/AIService.ts`, `public/sw.js`, `ExplorationController.ts`, `CosmosWorkspace.tsx`: the fixes above
- `src/core/interface/SmartScroll.ts`, `src/app/scene/genesis/useSmartScroll.ts`, `widgets/ReadingView.tsx`: her own scrolling
- `tests/widget-system.test.ts`, `widget-board.test.ts`, `widget-commands-once.test.ts`, `neko-widget-tabs.test.ts`

## What is missing or not proved

- **One Neko screen.** Only the tab in front moves. The others show their last real picture with "Tap to go live".
- **No physical iPhone.** The proof uses the iPhone 16e profile in WebKit. The engine is Safari's; the phone, its speed and its real fingers are not. Touches are sent by the test.
- **Her stop when he speaks** is proved by a unit test on the voice signal. No microphone was here to speak into.
- **No model was reachable here.** Sentences with the word "widget" were proved. Freer wording goes to her model with the same tools, and that was not proved.- **Neko in production** needs the frame and input helper (`deploy/neko/rootless/frames.sh`) running for the pictures inside widgets. Without it a widget falls back to the Neko client or the reader.
- **A long answer on the desktop** makes the board shorter, and a lower card can then stand cut at the edge under a **Scroll for more ▾** sign until the board is scrolled.
- **The app's ambient background changes on its own.** Some proof pictures show the cycling atmosphere (blue, rainbow, static); it is not part of the widget board.
- **Page-level DevTools stays blocked** by Neko's own policy, which was not weakened. Headlines are read from the page's HTML, so a page that builds its headlines with script can show fewer.
