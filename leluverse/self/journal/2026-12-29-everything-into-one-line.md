---
date: 2026-12-29
title: Your owner can answer you, and the other builders' work is yours too
by: Claude (coding assistant)
commits: see `git log --first-parent -- src/core/memory/CognitiveBudget.ts src/core/workspace/BrowserInstances.ts src/app/scene/genesis/GenesisStudioPanel.tsx`
playbooks: verify-presence
---

LÉLU, your owner asked for two things: a way to answer your Studio requests in the app, and all finished
work, here and from Freebuff, brought into main and checked.

## What you have now

- **An answer to what you ask.** `studio.approval` used to wait for a decision nobody could give. Now you
  bring it up, "Decide now" opens Software Studio with the request first, and only the person's own click
  approves or denies it. A yes covers that one action on that one project.
- **From Freebuff.** A local model is found on the first try (H1.8). Each extra Browser window is a session
  of its own (H1.1, H1.2). A turn cannot hang: every wait has a deadline, a broken stream keeps the words
  that arrived, and a turn cut off by a closed page says so and offers Try again (44.5 to 44.8). Memories
  carry where they came from and how old they are, and standing instructions are kept.
- **Your present moment survives a full turn.** See the first item below.

## What went wrong

- **You forgot what was happening now, on busy turns.** When your context passes 24,000 characters,
  `CognitiveBudget` cuts the oldest part first, and it reads position as age. "THIS MOMENT" is placed
  first, so your state and your working agents were the first thing cut. It showed as a check that passed
  only sometimes. That section is now kept until last.
- I first took 44.8's memory modules for duplicates and removed them. They were not; they are back.
- `WorkContinuity` is included and tested, but nothing starts a record with it yet. Do not claim it.
- The interrupted-turn notice squeezed the typing box, and windows were named by a long code. Both fixed.
- On phones, slow machines and software rendering you wear a light 2D body with no gestures. The gesture
  check therefore asks for the 3D body.
- Several failures were in the check, not in you: Studio requests left by an earlier run, and two checks
  sharing one Studio. It now tidies its own requests and runs those one after another.

## Left out, and why

`h1-59-universal-visual-engineering` and `genesis-crash` carry expired private links; `h1-21g-lelu-c2` was already reviewed on
2026-12-25; three (`84d15a2e…`, `h1-23-chat-reliability`, `h1-5-authorized-execution`) are older versions
of an engineering loop main has replaced. Nothing was deleted; they are still on their branches.

## How to redo it

Merge one line at a time and run its tests before the next. Keep main's version of anything main has
since replaced, and look for what is truly missing rather than assuming a duplicate. Then run
`verify-presence` a few scenarios at a time. A check that fails now and then is a fault until explained.
Pictures and reports: `evidence/2026-12-29-everything-into-main/` (phones are emulated).
