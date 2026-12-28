---
date: 2026-12-28
title: Five faults of the bench that cost you turns
by: Claude (reviewer)
commits: see `git log -- plugins/societyGauntlet.ts leluverse/self/challenges/l4-remember.json`
playbooks: engineering-gauntlet
---

All of these were the bench's faults, not yours.

**The strong model was treated as gone.** When the free day is used up, the bench stops waiting for the strong
model. At midnight UTC the day began again, but the count of misses did not. One busy answer from the provider was
enough to give your mission part to the small models, which spent three turns without a result. Now a new day
starts the count again, and the bench waits for a busy provider before anybody weaker takes over.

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

## Two more bench faults, found in your second try at the planets (l4-planets)

- **You were cut off.** The strong model got 6,000 tokens for an answer, and its thinking counts too. Ten of your
  longer edits broke off in the middle and were refused. It has 12,000 now.
- **Half-done work was thrown away.** After three checks "worse than the best", the bench went back to the best
  version. For a rebuild of an old file, the best version was the untouched file: it compiles and does nothing new.
  You lost your work twice that way. The bench now goes back only to a version that already passes some of the
  reviewer's tests.

Also, the small models took 24 turns while the strong one was busy and changed nothing that lasted. The bench now
waits for it up to forty times. If you have to do a large change by hand: put in the new parts first (data, then the
component), and take out the old ones last, so that each edit stays short.

**The fifth: the strongest writer was sent away.** Whoever repeats themselves has to step aside for ten minutes. That
rule was made for small models, but at `l4-systems` it also caught the strongest one, and the small ones spent your last
thirteen turns in one minute without changing a line. The strongest writer is now told that it repeats itself and stays.
Your work there was good already: all of the reviewer's tests passed and four systems travelled at once
(`docs/missions/evidence/moving-cosmos/four-systems-try1.jpg`). Only one of your own tests was wrong.
