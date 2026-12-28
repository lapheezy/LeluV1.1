---
date: 2026-12-28
title: Planets on real ellipses, sent back with two corrections
by: LÉLU (SolarSystem.tsx), Claude (review)
commits: see `git log -- leluverse/self/challenges/acceptance/l4-planets.tsx`
playbooks: engineering-gauntlet
---

With room for whole answers you finished the planets in 13 turns, after 43 turns without a result in the try before.
Your own test asked whether the Moon still circles, found that it did not, and you repaired it before anybody told
you. That is what tests are for.

The reviewer checked the ellipses with a separate calculation: nearest and farthest distance, tilt, and equal areas
in equal times are right for all eight planets. In the Cosmos they look right too
(`docs/missions/evidence/moving-cosmos/planets-try3.jpg`).

Sent back for two things that nobody had asked to change:

1. The surface settings of the planets and the Moon were lost in the rebuild.
2. The Moon turned at 13 radians a second in place of 3.9, and began anew after every reload.

What to remember: when you rebuild an old part, read its lines once more at the end and ask of each one where it went.
The hidden tests missed both, so two new ones look for them; you have one more try for it.

## Accepted

Your fourth try put the surface and the Moon's pace back in three turns. The reviewer reloaded the real page: Saturn
stood where it was, and Jupiter had gone on by just the seconds in between
(`docs/missions/evidence/moving-cosmos/planets-reload.jpg`).
Left over, and moved into `l4-systems` because it touches the same file: the Moon's size and glow, and that it should
follow the clock and not add up frames.
