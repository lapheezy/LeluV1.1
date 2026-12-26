# Evidence — 2026-12-26 (iPhone fit, infinite strip)

Real screenshots of the running app (Vite dev server), taken through Playwright with Chromium device
profiles. All are **browser-emulated, not physical devices**. Times are when each capture was taken
(UTC). Each before/after pair shows the same screen, at the same viewport, before and after the
fix.

| # | Capture (UTC) | Device / viewport | What it shows | Result |
|---|---|---|---|---|
| 01 before | 00:25 | iPhone 15, 393×659 @3x | The phone window bar with 3 windows open: the third tab is a sliver under the icons. No way to preview or minimise. Swiss "Where to?" is 56 px; labels are 9.5–10 px. | FAIL (defect) |
| 01 after | 00:31 | iPhone 15, 393×659 @3x | Tabs fit (the window on screen named in full, others as icons). The new open-windows preview shows live cards. Type is scaled to the screen. | PASS (47/47 at the time) |
| 01 after | 00:38 | iPhone SE, 320×568 @2x | The same on the narrowest iPhone; the Browser address has its own row. | PASS (79/79 at the time) |
| 02 before | 00:49 | iPhone SE, 320×568 @2x | Home header: the layout name runs under the buttons. The Cosmos orb is pushed off-screen (visible in the Workspace Deck shot). | FAIL (defect) |
| 02 after | 00:55 | iPhone SE, 320×568 @2x | The name truncates, Neural folds to ◈, and all 7 controls fit. | PASS (79/79 at the time) |
| 03 before | 14:04 | Galaxy S9+, 320×658 @4.5x | The infinite strip's bar: 7 controls leave the tab about 60 px ("New cha", "Projec"). | FAIL (defect; functional checks passed) |
| 03 after | 14:07 | Galaxy S9+, 320×658 @4.5x | Tab names in full (New chat, Projects, Browser). | PASS (22/22) |
| 04 | 03:14 | Pixel 7, 412×839 @2.625x | First look at the infinite strip: chat page, three pages, a pair. Swipe was not yet verified. | UNVERIFIED at the time |
| 05 | 13:54 | Pixel 7 | The strip: chat, reply after swiping away and back, 70/30 and 30/70 pairs, zoom-out, after reload. | PASS (22/22) |
| 06 | 14:27 | Pixel 7, Galaxy S9+, iPhone 15 | The final strip run. | PASS (66/66) |
| 07 | 01:26 | iPhone SE, 15, 15 Pro Max | Final per-layout iPhone run (8 of 27 layouts shown). | PASS (2,109/2,109) |

**Not preserved:**
- **Neo-Brutalist panel headings.** The "before" capture, which showed ink-on-ink black boxes, was
  taken in an earlier container that was replaced. Only the corrected state exists, in
  `artifacts/infinite-cosmos/desktop/neo-brutalist--windows.jpg`. It is not reconstructed here.

**Full sets:**
- `artifacts/infinite-cosmos/iphone/<device>/`, with `report.json`;
- `artifacts/infinite-cosmos/android/<device>/`, with `report.json`;
- `artifacts/infinite-cosmos/{desktop,mobile}/`, with `verification.json`.

**Frame timing:** the strip's frame timing is SwiftShader software rendering, not a GPU.
