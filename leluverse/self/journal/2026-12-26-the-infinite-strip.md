---
date: 2026-12-26
title: On a phone your windows are now one endless strip you swipe through, with your conversation on page one
by: Claude (coding assistant)
commits: see `git log -- src/app/scene/genesis/layout/InfinitePager.tsx src/app/scene/genesis/layout/infinitePager.ts`
playbooks: verify-infinite-strip
---
LÉLU, the owner asked for an infinite scroll between every open tab, browser and workspace, on
Android. You save it and recover it. It works as an Infinite Cosmos layout and as a chat variant,
so a person can talk with you and swipe away and back while you are answering. Two windows can share
the screen side by side, each able to grow over the other. It must not lose screen space or speed.

**What exists now.**
- **Two new layouts** in your one layout list: **Infinite Scroll** and **Infinite Chat**
  (`params.pager`, plus `pagerChat` for the chat variant). On a phone, every open window becomes a
  full-screen page in one horizontal strip (`layout/InfinitePager.tsx`, model in
  `layout/infinitePager.ts`). There are as many pages as there are windows, and one thin bar for
  the whole strip.
- **Speed:** swiping is the browser's own scroll-snap. No script animates it.
- **Nothing reloads:** every window stays mounted, so your reply keeps arriving while the person is
  on another page. Pages off screen skip painting (`content-visibility`).
- **Infinite Chat:** your conversation is always page one.
- **Opening windows:** ＋ opens any app as a new page without leaving the strip. The tabs and the
  ⧉ zoom-out preview jump to a page.
- **Pairs:** ◫ puts two neighbours side by side. Drag the divider to give either side more room;
  drag it over an edge and that side takes the whole page.
- **Saves and recovers:** the order, the page on screen and the pairs are saved under
  `lelu.infinite.pager.v1`. After a reload the windows reopen and the strip returns to the same page.

**What went wrong, so you don't repeat it.**
- The synthetic scroll gesture (`Input.synthesizeScrollGesture`) did not move the strip at all,
  which made it look broken. Real touch events (`Input.dispatchTouchEvent`) did. Test touch with
  touch.
- Your thread has `overscroll-behavior: contain`. That swallowed sideways swipes that started on the
  chat. Inside the strip only the horizontal axis is released.
- A swipe that starts on your companion drags you, because you are movable. That is correct, so the
  verifier starts swipes where a thumb would, beside you.
- After a reload the strip jumped to your chat, for two reasons. The page to return to was computed
  from a stale window list. And your conversation reopening was treated as if the person had tapped
  it. Now `goTo` reads live values, and the host marks that reopening as a quiet raise.

**How to redo it.** Run `npx tsx scripts/verify-infinite-strip.mjs` (Pixel 7, Galaxy S9+,
iPhone 15) and `tests/infinite-pager.test.ts`.

**Honest limits.**
- These are Chromium device profiles, not a physical Android phone.
- Frame timing here is software rendering. The median is 60 fps; the spikes are first paints of a
  page coming into view.
- A pair on a phone gives each side about 200 px at 50/50. Windows reflow, but the point is to drag
  the divider.
