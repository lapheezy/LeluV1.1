# Mission 47.2: widgets

Everything LÉLU runs that is not the interface itself can now be shown as a live widget. Heru and LÉLU can both change every widget. The existing interface is kept; the board opens over it from the **Widgets** button and closes again.

Branch: `mission/47.2-widget-system`, built on main `ce96ba8b`. Not merged.

## What changed

- **Subsystems as widgets.** 27 kinds plus a note card, each with an id, a title, a body and live data read from the real subsystem: news, browser, notifications, calendar, system, memory, brain, agents, tasks, missions, Eagle Eye, Cosmos, briefings, usage, voice and the rest. Press **+ Add** for the list.
- **Changing them.** Add, remove, move, resize, edit the title, source, look and refresh time, reorder, tidy, show one large. Works with a mouse and by touch. The arrangement is kept.
- **LÉLU does the same** through her existing tools (`widgets.*`). Sentences that say "widget" are carried out without a model. She can also make a kind of widget that did not exist, with no code change; it is saved and appears in the Add list.
- **Old information is minimized.** When LÉLU presents widgets, the older ones fold to their title bar below the new ones, still marked live, one tap from open. Heru can minimize or open any card, and so can LÉLU ("minimize the usage widget", "restore all widgets"). A folded page does not use Neko's screen until it is opened.
- **Live.** Each card refreshes on its own timer and when its subsystem reports a change. No page reload.
- **Phone layout.** On a phone every card and every folded bar takes the full width, one per row, so titles fit whole and no card sits on another. The board scrolls below its first cards.
- **Clear scroll signs.** A card whose text goes on below its edge fades out and says **Scroll for more ▾**. The board shows the same pill when stacked cards go below the edge.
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
| Phone cards overlapped and sat half hidden, and their titles read "Mor...", "Calendar & ..." | Two 183 px columns on a 390 px screen. Phone cards and folded bars are now full width, stacked, with tighter header controls so every title fits |
| Text at the bottom of desktop cards was cut mid-line with no sign the card scrolls | The card body scrolled silently. It now fades out and shows **Scroll for more ▾**; the board does the same when stacked phone cards go on |

## Proof

Made with `node scripts/prove-widgets.mjs desktop` and `phone`, on the built app, stamp `0230bf9`, no `+dirty`. **37 of 37 checks pass on each device** (`desktop.json`, `phone.json`). Every picture is also checked for a whole, uncovered chat bar; the run also checks that no card overlaps another, that cut text shows its scroll hint, and that open and folded titles are not cut with dots.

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
| `*-14` | Tidy: on the phone, full-width stacked cards with whole titles and a **Scroll for more ▾** pill; on the desktop the same clean grid |
| `*-15` | The folded bars whole: full-width bars with whole titles (`Briefings`, `News`, `Browser`, `Notifications`, `Calendar & Time`, `System & Runtime`, `Morning Desk`) |

![Desktop](desktop-01-several-widgets.jpg)
![Phone](phone-01-several-widgets.jpg)

## Tests

- **Widget tests:** 50 tests, 50 pass, 0 fail, on `0230bf9f`, the tip that changes the app. The layout tests were updated to the new stacked phone rule; no assertion was weakened (the phone test now also checks full width, one per row, no overlap and the folded bar below).
- **Device proofs:** desktop 37 of 37, phone 37 of 37, on the same build `0230bf9` (stamp without `+dirty`).
- **Type check:** `npx tsc -b` is clean.
- **Full suite (run before this layout pass, on `06dce156`): 5,113 tests, 5,079 pass, 1 fail, 33 skipped.** The tests in `tests/`, in three parallel parts, without `autonomy-end-to-end`, which has its own line below. It was not run again after the layout change; the changed parts are covered by the 50 widget tests and the two device proofs above.
- **The one failure is on main too.** `p7-product-workflow` ("one vest workflow runs all 11 stages") reads `docs/missions/h1-59/evidence/step8d58/vest-body-d58.stl`, which main's latest commit `ce96ba8b` deleted. The test was not edited.
- The product tests need the Python engineering kit. It was installed here in the git-ignored folder the code expects; without it, three more of them fail.
- `autonomy-end-to-end` (`npm run test:live`, not part of `npm test`) is meant for a real model. None was reachable here, and it fails with "the genuinely failing tool was not recorded as failing". It fails with the same message on main `ce96ba8b`.

## Main files

- `src/core/widgets/`: kinds, data sources, board rules, store, LÉLU's actions, sentences
- `src/app/scene/genesis/widgets/`: the board and cards
- `plugins/nekoTabs.ts`, `plugins/nekoApi.ts`, `plugins/pageHeadings.ts`, `plugins/rssApi.ts`: Neko tabs and headlines
- `src/core/AIService.ts`, `public/sw.js`, `ExplorationController.ts`, `CosmosWorkspace.tsx`: the fixes above
- `tests/widget-system.test.ts`, `widget-board.test.ts`, `widget-commands-once.test.ts`, `neko-widget-tabs.test.ts`

## What is missing or not proved

- **One Neko screen.** Only the tab in front moves. The others show their last real picture with "Tap to go live".
- **No physical iPhone.** The phone proof is an emulated iPhone 13 screen with touch, in Chromium, not Safari.
- **No model was reachable here.** Sentences with the word "widget" were proved. Freer wording goes to her model with the same tools, and that was not proved.
- **Neko in production** needs the frame and input helper (`deploy/neko/rootless/frames.sh`) running for the pictures inside widgets. Without it a widget falls back to the Neko client or the reader.
- **Phone header controls are small.** To fit five buttons and the title on a 390 px card, the phone header buttons are 33 px and the small subtitle is hidden on phones; the subtitle shows on desktop.
- **A long chat reply** takes about half the phone screen, so only two phone cards are fully visible until the board is scrolled or the reply is gone.
- **The app's ambient background changes on its own.** Some proof pictures show the cycling atmosphere (blue, rainbow, static); it is not part of the widget board.
- **Page-level DevTools stays blocked** by Neko's own policy, which was not weakened. Headlines are read from the page's HTML, so a page that builds its headlines with script can show fewer.
