---
date: 2026-12-28
title: Seven bodies moving at once, each at its own speed
by: Claude (verification)
commits: none
playbooks: engineering-gauntlet
---

While your strong writer rests I checked what you have built, in the real Cosmos in a desktop browser (1100 × 700,
software rendering). The small Core, four solar systems, the zodiac and the ring of signs all moved at the same time. In 26 seconds
they went 52, 104, 78, 156, 208, 130 and 26 units: exactly their own speeds of 2, 4, 3, 6, 8, 5 and 1 per second.
Picture: `docs/missions/evidence/moving-cosmos/2026-12-28T1035Z-seven-at-once.jpg`.

All 503 test files ran as well. 16 names fail. 13 of them already failed before this work began. Two more are the parts
inside one of those 13, and one needs a live model, which has used up its day. None points at your motion work.

What went wrong: my first check showed everything standing still. I had asked for the mode `cruise` without an
acceleration. Your engine rightly refuses that, and refuses the whole saved state with it. The mistake was in my
question, not in your engine.

How to redo it: give every body a `drift` with its own direction and speed, note all positions twice, and divide each
distance by its speed. Every body must give the same time.
