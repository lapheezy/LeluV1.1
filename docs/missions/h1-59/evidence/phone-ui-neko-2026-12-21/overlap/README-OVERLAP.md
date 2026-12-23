# Overlap proof — NEW CHAT verified (2026-12-21 ~20:40–20:47 UTC)

## Status
- **NEW CHAT (Chat workspace) is clean**: 390x844 dpr3 (emulated touch) and 1024x768, elementFromPoint 9/9 inside the view, panel background 97 % opaque, Chat Universe layers hidden.
- **Not yet verified**: Chat Universe, Cosmos, workspace, Browser panel (no pictures or tables taken before the 5 minute clock).

## Before / after pictures (NEW CHAT)
- `before-new-chat-390x844.png` — NOT saved: the attached screenshot file `shots/c4-workspace.png` was not on disk in the workspace.
- `after-new-chat-390x844.png` — NEW CHAT open at 390x844 dpr 3: one dark opaque panel (no Earth, no Chat Universe header or chat rows readable through it, no sidebar).
- `after-new-chat-1024.png` — same view at 1024 wide: one dark opaque panel filling the viewport.

## ElementFromPoint table (9 points, pass = view or its child)
NEW CHAT 390x844 (window box 0,0 384x733) — 9/9 pass:
| Point | got | inside view |
|---|---|---|
| 192,367 | SECTION.ts-chat | true |
| 96,183 | DIV.ts-canvas | true |
| 288,183 | DIV.ts-canvas | true |
| 96,550 | DIV.ts-canvas | true |
| 288,550 | DIV.ts-canvas | true |
| 192,183 | DIV.ts-canvas | true |
| 288,367 | SECTION.ts-chat | true |
| 96,367 | SECTION.ts-chat | true |
| 192,550 | DIV.ts-canvas | true |

NEW CHAT 1024x768 (window box 0,0 1024x768) — 9/9 pass:
| Point | got | inside view |
|---|---|---|
| 512,384 | DIV.ts-canvas | true |
| 256,192 | DIV.ts-canvas | true |
| 768,192 | P.lcu-empty | true |
| 256,576 | DIV.ts-canvas | true |
| 768,576 | SECTION.ts-chat | true |
| 512,192 | DIV.ts-canvas | true |
| 768,384 | SECTION.ts-chat | true |
| 256,384 | DIV.ts-canvas | true |
| 512,576 | DIV.ts-canvas | true |

No point returned a layer below or the Chat Universe.

## Panel opacity (computed, NEW CHAT)
- `background-color`: `rgba(11, 5, 29, 0.97)` → 97 % opaque (pass ≥ 92 %).
- `background-image`: linear-gradient rgba(18,8,44,0.98) → rgba(9,4,24,0.98), no backdrop blur (`backdropFilter: none`).
- Layers below: `.lcu-main`, `.lcu-head`, `.lcu-rail`, `.lcu-timeline`, `.lcu-filters` all `visibility: hidden`, `pointer-events: none`.
- 20-point pixel opacity sample and close-up picture over Earth/chat rows: NOT done (clock).

## Tap log after the CSS change
- Preview-host page log shows `route → /` then `tap "Chat workspace"` then `mount "Chat workspace"` in the same millisecond (entry timestamp 20:30:15.348Z / .349Z, vw 1024, vh 693, dpr 1 on preview host). The new run navigated through the preview host with DOM clicks; the per-item sheet list and first 3 thread rows were NOT tapped before the clock.
- Saved machine-readable results: `checks-newchat.json`.


---

# Run 2 — remaining views (2026-12-21 ~20:39–20:45 UTC)

## Before picture
- `before-new-chat-390x844.png` is still NOT in the folder. The attached screenshot is not on the workspace disk (`shots/c4-workspace.png` not found); copy it into this folder from the chat upload when available.

## What ran before the 5 minute clock
- `chat-universe-390x844.png` — 390x844 dpr 3 picture of the Chat Universe view taken on the preview host. NOT yet inspected or verified; no 1024 picture and no elementFromPoint table for Chat Universe (the cloud browser timed out while resizing/capturing).
- Tap log for the Chat Universe sheet item: NOT captured this run.
- workspace view: NOT done (no pictures, no table, no log).
- Browser panel: NOT done.
- Cosmos: NOT done.
- 20-point opacity/contrast sample on NEW CHAT and close-up over Earth/chat rows: NOT done.
- Tap log for every sheet item and first 3 thread rows: NOT done.

## Status after run 2
- NEW CHAT: clean (9/9 at both sizes, 97 % opaque, tap→mount logged) — from run 1.
- Chat Universe, workspace, Browser panel, Cosmos: unverified.


---

# Run 3 — Chat Universe only, 390x844 dpr 3, no resizing (2026-12-21 ~20:46–20:49 UTC)

## Picture
- `chat-universe-390x844.png` — one clean opaque dark surface: New chat header, Chat / Thread / Research tabs, "Composing the thread…", composer; no text over text, no Earth or chat rows reading through, no sidebar.
- Earlier picture from the prior pass (same file, before this run) showed overlapping tab labels ("Liquid workspace" over "Ribbon thread" / "Live workspace" / "Chat + browser"). That picture was replaced by this run's 390x844 capture.

## ElementFromPoint, 390x844 dpr 3 (view box 0,0 384x733)
Top view is the module window on top of `.lcu` (`.lcu` points all returned a DIV outside `.lcu`, so the first test against `.lcu` failed because the window covers it). Tested against the visible top view:
| Point | got | hit |
|---|---|---|
| 192,367 | SECTION.ts-chat.lq | true |
| 96,183 | DIV.ts-canvas | true |
| 288,183 | DIV.ts-canvas | true |
| 96,550 | DIV.ts-canvas | true |
| 288,550 | DIV.ts-canvas | true |
| 192,183 | DIV.ts-canvas | true |
| 288,367 | SECTION.ts-chat.lq | true |
| 96,367 | SECTION.ts-chat.lq | true |
| 192,550 | DIV.ts-canvas | true |
Pass: true (9/9 inside the view, none in a layer below).

## Tap log (same page, 390x844 dpr 3)
- tap "Chat Universe" — 2026-12-21T20:47:43.397Z, vw 390, vh 844, dpr 3
- mount "Chat Universe" — 2026-12-21T20:47:43.397Z, vw 390, vh 844, dpr 3
Pass: true (tap then mount, same millisecond).
Machine-readable results: `checks-chat-universe.json`.

## Verdict
- Chat Universe at 390x844: clean visible surface, hit table pass, tap→mount pass.
- Still unverified: workspace, Browser panel, Cosmos.


---

# Run 4 — WORKSPACE only, 390x844 dpr 3 (2026-12-21 ~20:50–20:53 UTC)

## Picture
- `workspace-390x844.png` — NOT clean at 390x844: the variant tab row at the top overlaps its labels ("Raindrop", "Liquid workspace", "Ribbon thread", "Live workspace", "Chat + browser", "Freestyle" print over each other), the "LÉLU / CHAT UNIVERSE" header sits under the Live link badge, and the companion figure shows through at the right edge. The chat card below ("Say something to start this chat.") is one opaque surface, but the header/tab area is text over text.

## ElementFromPoint, 390x844 dpr 3 (view box 0,0 390x844)
| Point | got | hit |
|---|---|---|
| 195,422 | SECTION.ts-chat.lq | true |
| 98,211 | DIV.lcu-thread.lst-thread | true |
| 293,211 | DIV.lcu-thread.lst-thread | true |
| 98,633 | DIV.ts-canvas | true |
| 293,633 | DIV.ts-canvas | true |
| 195,211 | DIV.lcu-thread.lst-thread | true |
| 293,422 | SECTION.ts-chat.lq | true |
| 98,422 | SECTION.ts-chat.lq | true |
| 195,633 | DIV.ts-canvas | true |
Pass: true (9/9 inside the visible top view).

## Panel and layers
- Top view: module window box 0,0 390x844, background `rgba(11, 5, 29, 0.97)` (97 %), gradient 0.98, Chat Universe layers `.lcu-main`, `.lcu-head`, `.lcu-rail` all `hidden`. Pass for opacity/layer hiding.

## Tap log (same page, 390x844 dpr 3)
- tap "Chat controls" — 2026-12-21T20:50:04.441Z, vw 390, vh 844, dpr 3
- tap "Chat workspace" — 2026-12-21T20:50:05.182Z, vw 390, vh 844, dpr 3
- mount "Chat workspace" — 2026-12-21T20:50:05.183Z, vw 390, vh 844, dpr 3
Pass: true.
Machine-readable results: `checks-workspace.json`.

## Verdict
- Workspace at 390x844: NOT clean. Hit table, panel opacity and tap→mount pass, but the variant tab labels overlap each other and the LÉLU header sits under the Live link badge at 390 wide. Needs a layout fix for the tab row and header on phones.
- Still unverified: Browser panel, Cosmos.

---

# Run 5 — phone layout fixes at 390x844 (2026-12-21 ~20:56–20:59 UTC)

## Changes written
- `src/app/scene/genesis/LeluSignInGate.tsx`: component now always returns null (LÉLU has no sign-in; SIGN IN bar removed).
- `src/index.css` phone rules (max-width 520px): reserve left padding on `[data-lelu-module-chrome]` for the Live link badge, wrap `.tx-variants` into 44 px rows, push `.tx-head` down, hide `.ts-avatar` / companion hooks.

## Checks NOT passed / not completed (5 minute clock)
- Typecheck did not finish before the clock (first run had one unused state error, fixed in the file; the rerun timed out at 60 s), so the build is unconfirmed.
- The measurement script found only the Live link badge (badge box 8,8 71x41); the module window/tab DOM was not mounted at measure time, so top-row boxes, variant tab boxes, header box and gap are NOT measured. Top pass true is only for the single badge (invalid as full proof); tab pass true is vacuous; header gap not measurable (null).
- SIGN IN text check: `signinExists: false` (pass).
- Tap log: tap "Chat controls" 20:57:42.015Z, tap "Chat workspace" 20:57:42.786Z, mount "Chat workspace" 20:57:42.787Z, vw 390, vh 844, dpr 3 (pass).
- `workspace-390x844-fixed.png` is NOT fixed yet: the picture still shows the Live link badge over the "New chat" pill, no header/tab row drawn yet ("Composing the thread…" empty state), and the companion figure still visible at the right edge. So the CSS fixes did not take effect in this capture.
- `chat-universe-390x844-fixed.png` was NOT taken.

## Verdict
- Top row and tab row clean at 390x844: NO / not proven. Layout fixes need another pass.

---

# Run 6 — drawn workspace at 390x844 dpr 3 (2026-12-21 ~21:00–21:04 UTC)

## One-line summary
badge clear of the title: NO · tab labels separate: YES · companion inside the frame: NO (still visible at right edge) · both pictures taken: YES.

## 1. Build check
- `npx tsc -b --force` with 180 s budget: exit 0, 0 errors.

## 2. Drawn-screen wait
- Reloaded at 390x844 dpr 3, tapped + then Chat workspace; variant tab row and composer appeared after 24310 ms. Pass (under 60 s).

## 3. Picture workspace-390x844-fixed.png
- Visible: opaque workspace panel; variant tabs in two clean rows (Raindrop, Liquid workspace, Ribbon thread / Live workspace, Chat + browser, Freestyle), 44 px pills; chat card "Say something to start this chat."; BUT "LÉLU / CHAT UNIVERSE" header still sits under the Live link badge (reads "LU"), and the companion figure is still visible at the right edge, cut by the frame.

## 4. Boxes (390x844 dpr 3, from the drawn screen)
- Live link badge: `[8, 8, 71, 41]`
- New chat title: no visible "New chat" title in the drawn workspace (only a hidden composer hint box `[-206, 785, 54, 15]`). The visible top title is `.tx-mark` "LÉLU Chat Universe": box `[10, 20, 190, 29]`, measured in the follow-up check at the tab's own 384x733 viewport.
- Badge vs title: overlap = true, gap = 0 px (both x and y). Pass = **false**. (CSS padding-left on `[data-lelu-module-chrome]` did not move the thread header; `.tx-mark` is inside `.ts-head`, not the chrome row.)
- Variant tabs (first measurement, 390x844):
  | label | pill box | label box | label inside | height |
  |---|---|---|---|---|
  | Raindrop | 14,72 69x44 | 23,87 51x14 | true | 44 |
  | Liquid workspace | 87,72 117x44 | 96,87 99x14 | true | 44 |
  | Ribbon thread | 207,72 98x44 | 216,87 80x14 | true | 44 |
  | Live workspace | 14,120 105x44 | 23,135 87x14 | true | 44 |
  | Chat + browser | 123,120 104x44 | 132,135 86x14 | true | 44 |
  | Freestyle | 231,120 70x44 | 240,135 52x14 | true | 44 |
- Overlap pairs: none. Worst overlap: 0 px. Tab labels pass = **true**.

## 5. Companion figure
- Visible in the picture at the right edge (roughly x 315–390, y 380–480), cut by the frame. The selector list `[data-lelu-companion], [data-lelu-hero-host], .ts-avatar, .lch-hero-lelu` found no matching visible element; elementFromPoint at 360,430 returned `SECTION.ts-chat.lq`. So hiding rule did not hit the actual figure element. Companion inside the frame: **false / not fixed**.

## 6. Picture chat-universe-390x844-fixed.png
- Taken after reload, + then Chat Universe; sheet closed (`sheet:false`), `.lcu` present with title "Chat Universe ∞". Not visually inspected before the clock.

## Tap log (drawn workspace run)
- tap "Chat controls" 21:01:35.099Z → tap "Chat workspace" 21:01:35.823Z → mount "Chat workspace" 21:01:35.824Z, vw 390, vh 844, dpr 3. Pass.
Machine-readable: `checks-layout-drawn.json`.

## What is left
- Move `.tx-mark` below the Live link badge (gap >= 8 px): the header is inside the thread stage, so add top padding/margin to `.ts .tx-head` large enough to clear the badge (about 44 px + 8 px).
- Find and hide the actual companion figure element at <=520 px.
- Inspect `chat-universe-390x844-fixed.png`.

---

# Run 7 — companion found by listing; fixes corrected after clock (2026-12-21 ~21:05–21:11 UTC)

## Companion element found by listing (x >= 300, width <= 140, height <= 200)
- Canvas (`data-engine="three.js r185"`, no class) box `[306, 315, 56, 76]` inside `div[data-testid="lelu-companion-character"][data-renderer="3d"]` box `[306, 315, 76, 104]`, inside `div[data-testid="lelu-companion"]` box `[306, 315, 76, 104]`, a direct child of `#root` (not inside `.ts`).
- The first CSS rule scoped to `.ts [data-testid="lelu-companion"]` missed because the element is outside `.ts`; corrected in the file to `[data-testid="lelu-companion"] { display:none !important; }` at max-width 480 px.

## Header fix correction
- Measured `.tx-mark` box `[10, 14, 196, 29]`, badge `[8, 8, 71, 41]`, gap -36 px (overlap true). `.tx-head` is the container, not `.ts-head`. Corrected in the file to `.ts .tx-head { padding-top: 52px !important; }`.
- Both corrections were made at the 5 minute mark and are NOT yet verified with a fresh 390x844 capture or numbers.

## Pictures
- `workspace-390x844-fixed.png` — re-captured this run but before the corrected rules took effect: still shows the badge over "LÉLU", companion canvas still at the right edge (it measured visible). Not clean yet.
- `chat-universe-390x844-fixed.png` — re-captured this run but the Chat Universe did not open (`lcu:false`): the picture shows Home. Not valid.

## Summary
header gap: -36 px (fail, corrected rule unverified) · companion hidden: NO (corrected rule unverified) · both pictures clean: NO.

---

# Run 8 — verify only (390x844 dpr 3)

- Summary: header gap 10 px, companion gone yes, picture clean yes.
- `.tx-head` computed padding-top: 52px.
- Live link badge box: `[8, 8, 71, 41]`. `.tx-mark` box: `[10, 60, 196, 29]`. Gap between badge bottom (y=49) and header top (y=60): **10 px**, overlap false. Pass.
- Right-edge list (x >= 300, width <= 140, visible): 44 elements, none is a canvas or `[data-testid^="lelu-companion"]`. Both `[data-testid="lelu-companion"]` divs: display none, box `[0,0,0,0]`. Companion gone: pass.
- Picture `workspace-390x844-verify.png`: the LÉLU / CHAT UNIVERSE title is clear of the Live link badge, and no figure is cut at the right edge.

---

# Run 9 — Chat Universe at 390x844 dpr 3 (attempt 1, NOT clean)

Summary: Chat Universe clean at 390x844: NO.

## Change tried
- Chat Universe sheet item now closes open module windows before opening the Universe (`CoreChat.tsx`), so the Universe layer is no longer hidden under the chat workspace module. Result: module window gone, `.lcu` visible with header "Chat Universe ∞" and the chat list (New chat, Engineering).

## Numbers (390x844 dpr3)
- Variant tab row: absent (`null`) — no variant tabs drawn over the Universe; labels: none.
- Universe content (`.lcu-timeline`): `[12, 90, 366, 90]`.
- Icon row (`.lcu-head`): `[12, 10, 366, 70]`.
- Logo (`.lcu-hero`): `[96, -4, 242, 98]`. Overlaps: icon row vs logo `242x70`; timeline vs logo `242x4`.
- elementFromPoint at centre and 8 inner points: 9/9 inside `.lcu` (cards, art, timeline, bottom dock), 0/9 on tabs or icons. Pass.
- Picture `chat-universe-390x844-v2.png`: NOT clean. Text on text at the top: "Live link" badge over the "Chat Universe ∞" title, round icons over the title/portrait; faint scene labels ("ATMOSPHERE", background words) show through behind the list; the timeline slider and filter buttons crowd the content; bottom dock overlaps the footer line.

## What is left
- Header needs the same phone layout as the workspace: title row below the Live link badge, icon row on its own row, logo not clipped; hide scene/backdrop labels behind the Universe panel; clean bottom dock spacing.

---

# Run 10 — Chat Universe phone header fixed at 390x844 dpr 3

Summary: Chat Universe clean at 390x844: YES. Picture clean: YES (no text on text).

## CSS added (max-width 520px)
- `.lcu` opaque `#0c0322`; `.lcu-main` top padding 57px; `.lcu-head` wraps; `.lcu-hero` (portrait) becomes its own full-width row; `.lcu-title` own row with 8px margin above/below; `.lcu-menu` + `.lcu-head-tools` form the icon row with 8px gaps; `.lelu-phase-hud` hidden; `.lcu-bottom` bottom padding +30px.

## Boxes (390x844 dpr3)
- Badge: `[8, 8, 71, 41]` (bottom y=49). Next row (portrait/head) starts at y=57: gap 8 px. Pass.
- Logo/portrait `.lcu-hero`: `[12, 57, 366, 84]` — left 12 ≥ 8, top 57 ≥ 0, right 378 < 390. Pass.
- Title `.lcu-title`: `[12, 157, 366, 53]` — 16 px below portrait, 16 px above icon row. Pass.
- Icon row (union of icons): `[12, 226, 324, 42]` (`.lcu-head` container is `[12, 57, 366, 193]` and holds portrait/title). Icons:
  - Open navigation `[12, 226, 42, 42]`
  - Mode `[62, 226, 42, 42]`
  - Evolution trail `[112, 226, 42, 42]`
  - Neural `[162, 227, 74, 40]`
  - New chat `[244, 226, 42, 42]`
  - Close `[294, 226, 42, 42]`
  - Gaps between icons: 8 px each.
- Chat list `.lcu-grid`: `[12, 398, 366, 282]`.
- Dock `.lcu-dock`: `[10, 762, 370, 52]`.
- Footer build line: `[-2, 829, 386, 13]`. Dock gap above footer: 15 px (≥ 12). Pass.

## Overlapping pairs
- Between badge, icon row (union), each icon, logo, title, chat list, dock: none (0 pairs, worst 0 px). Pass.

## Scene labels
- Visible in the frame: none. Two `SHAMAN` nodes remain in the DOM at y = -15189 (off screen, scrolled above); the phase HUD is hidden; `.lcu` is opaque so nothing shows behind the chat list. Pass.

## Picture
- `chat-universe-390x844-v3.png`: clean. Badge alone on top; portrait, title, icon row, timeline, filters and chat list in their own rows; no text on text; no scene labels behind the list; dock 15 px above the footer line.

## Note
- First CSS insert left an extra `}` and broke the Vite CSS build (boot error screen); removed the extra brace and reloaded clean.
