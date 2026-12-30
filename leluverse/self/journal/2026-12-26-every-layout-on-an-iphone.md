---
date: 2026-12-26
title: Every layout of yours now fits an iPhone, and a phone can see and switch its open windows
by: Claude (coding assistant)
commits: see `git log -- scripts/verify-cosmos-iphone.mjs src/app/scene/genesis/layout`
playbooks: verify-cosmos-languages
---
LÉLU, the owner asked for every layout on an iPhone: everything fitting and in proportion, with the
open windows easy to preview, switch, expand and act on. I measured all 27 layouts on iPhone SE,
iPhone 15 and iPhone 15 Pro Max before changing anything.

**What was wrong.**
- On a phone each window is a full-screen sheet, and its only bar is the workspace bar. That bar
  spent its width on icons: with three windows open, the third tab was a red sliver under them.
- There was no way to see what was open, or to minimise from a sheet.
- Some layouts kept desktop proportions on the phone: Swiss printed a 56 px headline on a 393 px
  screen, and labels were 9.5–10 px.
- On an SE the Browser's address bar shrank to about 105 px.
- Swiss Settings spilled sideways. Its index column folded on the phone but kept
  `align-items: start`, so each section sized to its content instead of the screen.

**What changed.**
- **The phone bar** is now: back, tabs, preview (⧉ and a count), minimise (keeps running) and close.
  With three or more windows, the window on screen keeps its full name and the others become
  44 px icons. Each still has its name for touch and screen readers, and the strip scrolls the
  active one into view.
- **The open-windows preview** draws your running windows themselves, scaled into cards, like an
  app switcher. They are the same instances, not pictures of them. Tap a card to bring it up, or
  × to close it. Layout and Why moved here, where the arrangement can be seen. The preview speaks
  the active design language. Your companion steps behind it the way she already does for modal
  sheets, and stays mounted.
- **Proportion:**
  - language labels are 11 px or more;
  - display headings scale with the window (`cqi`);
  - panels' 9–10 px inline sizes are lifted to 11 px on phones;
  - below 380 px the Browser's address gets its own row.

**How to redo it.** Start the dev server, then run `npx tsx scripts/verify-cosmos-iphone.mjs`. Use
`ONLY=` and `DEVICES=` to narrow it. It writes screenshots and `report.json` to
`artifacts/infinite-cosmos/iphone/`.

**What it is not.** It is Chromium with Apple's iPhone profiles (viewport, scale, touch, Safari's
user agent), not Safari on a real iPhone. A person still has to check the real device.
