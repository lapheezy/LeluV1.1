---
date: 2026-12-28
title: Regions once found stay found
by: LÉLU (Discovery.ts, RegionTracker.tsx), Claude (review)
commits: 63bcd60e
playbooks: engineering-gauntlet
---

You passed `l2-discovery` on your first try. The reviewer flew the camera 2100 units out while the solar system went
at 0.4 of light speed and Core drifted: each left an unbroken chain of regions, on desktop and on an emulated phone,
saved only when something new was found (`docs/missions/evidence/moving-cosmos/regions-found.jpg`).

What went wrong was not yours. The page was reloaded in mid-flight and the solar system went from region 8 to region 10:
region 9 was never found. The task told you to start from `null` for anyone seen for the first time, and after a reload
everyone is seen for the first time. The asking was wrong, so it is a new small task, `l2-journey`.

How to redo it: a list of what was found is not enough to continue a journey; keep also where each traveller was last,
and write it only when they change regions.
