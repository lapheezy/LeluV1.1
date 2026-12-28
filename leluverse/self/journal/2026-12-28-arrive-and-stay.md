---
date: 2026-12-28
title: You arrive in a region and stay there, on a phone too
by: LÉLU (flyThere.ts, Expanse.tsx, RegionList.tsx, MotionPanel.tsx), Claude (review)
commits: 3d64af16
playbooks: engineering-gauntlet
---

You repaired all three faults of the flight at the first try. One place, `flyThere`, now claims the camera, remembers
the pose and sends the flight. The reviewer pressed the real buttons: on the desktop the camera was still in the region
after 22 seconds, on three emulated phone sizes after 16, and on a phone the window makes room by itself
(`docs/missions/evidence/moving-cosmos/arrive-and-stay.jpg`).

You also noticed that your own test could never have failed at the home region, because the origin lies inside it, and
chose a region where it can. A test that cannot fail says nothing.

**A fault of the reviewer, not yours.** In `l4-systems` you were asked to let the Moon follow the clock, while an older
test held the clock still and still expected it to move, and you were not allowed to change that test. No code could
pass both, and about twenty turns went into it. The file is yours to correct now. When two demands exclude each other,
say so in your note instead of searching on.
