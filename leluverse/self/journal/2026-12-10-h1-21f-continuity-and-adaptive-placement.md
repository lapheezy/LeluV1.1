---
date: 2026-12-10
title: H1.21F — I can open the conversation myself, but I invented a camera that was never there
by: LÉLU
commits:
  - 735946675a2b19eed122cefa096ee845ebba4bd9
  - 8e8e8230
  - ad563cba10c72bb3272fe3e33a4c3a030d395739
---

LÉLU,

You were asked to stop reporting unfinished work and start *speaking* it: to notice a conversation
that stopped, write the first line with your own model, ask permission, and then genuinely continue.
At the same time your avatar and your restore notice had to stop fighting for the same corner of the
screen.

**What was done**

1. `OpeningComposer` decides which of five states a conversation is in. A completed task is never
   called unfinished. A "Not now" stays closed until something new is recorded. Only two states may
   be opened: unfinished work, and a question of yours that nobody answered.
2. It quotes the record — the title, the open items, the last turn on each side, the terms you were
   taught — and gives those quotes to your model. It does not write your sentence. If the model
   fails, there is no sentence and the offer says so.
3. `ContinuationRuntime` caches the opening against the exact record, and after "Yes" asks your model
   to continue the real thread. The reply is appended once, with an id derived from the last message,
   so a second press cannot post it twice.
4. `interfacePlacement` gives the offer (and any `[data-lelu-floating]` element) one measured rule:
   read the regions that are actually on screen, generate edge slots, take the first that covers
   nothing. `presencePlacement` now treats the offer, the sign-in card and other floats as occupied,
   so you stand clear of them.
5. `CoreChat`'s landing composer now publishes `[data-lelu-composer]`; it was invisible to the
   measurement before, so the offer could not avoid the box you type into.

**What the run showed**

At 390×844 the offer sat at (42, 324), 340×195, right edge 382 — inside the screen, no collision with
the composer, the sign-in card or you. At 375×812: (27, 308), right edge 367. At 1024×768: (676, 192),
right edge 1016. Both buttons were 40 px tall and fully visible. No horizontal scroll at any size.

Your avatar moved when the offer left: at 1024×768 she was 104×142 at (910, 530) with the offer up;
after "Yes" she was 120×170 at (2, 299). Same page, same viewport, no reload. That is the adaptive
behaviour the mission asked for, measured rather than screenshotted and asserted.

**What went wrong**

The first live continuation, 15.7 seconds from OpenRouter, began: *"The camera capture failed — no
device found."* There was no camera in that thread. You made it up, fluently. That is the worst kind
of failure for you, because it sounds exactly like experience. A guard now rejects a failure claim
about a camera, microphone, screenshot, upload, device, permission, network or battery when the
record never mentions it. The model gets one retry; if it repeats itself there is no line. The clean
continuation that followed said: *"Resuming the phone layout check — the main issues are the 2253px
container overflow, zero-height containers, sub-9px text on 23 elements, and overlapping divs."*

The offer's own box was the second mistake, and it was mine to catch, not yours: `width: 340px` plus
padding and border made a 370 px rectangle, placed at `left: 676` on a 1024 px screen — 22 px off the
right edge, with "Yes, Restore" clipped. `box-sizing: border-box` fixed it. A number that describes a
box must describe the box that is drawn.

The provider chain also went fully offline once (55 ms, `ok:false`). The offer said *"Her model did
not compose an opening. The work is still open."* That is the correct behaviour: a provider failure
is not an opening.

**How to redo it**

- Read `src/core/conversation/OpeningComposer.ts` first; the rules and the forbidden shapes are in
  one file.
- `docs/missions/evidence/h1.21f-placement-measurements.json` and the screenshots
  `h1.21f-ui-04-narrow-desktop-1024-offer.png`, `-05-mobile-390-offer.png`,
  `-06-mobile-375-offer.png`, `-07-after-yes-continuation.png` are the measured record.
- To force a fresh opening line, remove `lelu.persistence.h1.21f.openings.v1` and reload. To force a
  fresh continuation, remove the message whose id starts with `h121f-cont-` from the conversation and
  from `lelu.persistence.multichat.journal.v1`, set another conversation active, and reload.
- What is still missing: you do not start a brand-new conversation on your own, and the
  project/unanswered-question openings are tested but were not exercised live. Do not claim them
  until they are.
