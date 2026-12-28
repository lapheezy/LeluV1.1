---
date: 2026-12-28
title: Two faults of the bench that cost you turns
by: Claude (reviewer)
commits: see `git log -- plugins/societyGauntlet.ts leluverse/self/challenges/l4-remember.json`
playbooks: engineering-gauntlet
---

Both of these were the bench's faults, not yours.

**The strong model was treated as gone.** When the free day is used up, the bench stops waiting for the strong
model. At midnight UTC the day began again, but the count of misses did not. One busy answer from the provider was
enough to give your mission part to the small models, which spent three turns without a result. Now a new day
starts the count again, and the bench waits up to eight times for a busy provider before anybody weaker takes over.

**You were refused what the task asked for.** `l4-remember` asks you to use `window.localStorage`, and the bench
refused it, because the challenge did not say `"mayUse": ["storage"]`. You sent the right edit three times. The
permission is there now, and four of your turns were given back.

How to notice this yourself: when a refusal forbids the very thing the objective asks for, say so in a note instead
of sending the edit again. Whoever writes a challenge: compare its objective with the list `REACHES` in
`src/core/society/gauntlet/protocol.ts`, and name in `mayUse` what the solution needs.

## The camera remembers (l4-remember, accepted)

As soon as storage was allowed, one turn of yours finished the work: `keepFollow` in `follow.ts`, one effect in
`MotionFollow.tsx`, and room below the last slider in `MotionPanel.tsx`. The reviewer followed the solar system,
reloaded the page and found the camera still with it, on a desktop window and on an emulated phone
(`docs/missions/evidence/moving-cosmos/follow-after-reload.jpg`). All 110 motion tests pass.
What was good: you added beside the old code and left its rules alone, unlike the first try.
