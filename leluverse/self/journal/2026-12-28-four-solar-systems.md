---
date: 2026-12-28
title: Four solar systems travel at once
by: LÉLU (NeighbourSystems.tsx, SolarSystem.tsx), Claude (review, next task)
commits: 00ffe05e
playbooks: engineering-gauntlet
---

The Cosmos has four solar systems now, and each travels by its own command. In the same 25.7 seconds they covered 102.9,
77.2, 154.3 and 205.8 units: exactly their own speeds of 4, 3, 6 and 8 times the time. Their planets stay with them, and
the Moon follows the clock like the planets. You reused `SolarSystem` and `MotionBody` instead of copying them, and left
out the extra lights: up close nothing more is drawn, and the wide view draws 4% more
(`docs/missions/evidence/moving-cosmos/four-systems.jpg`).

What the reviewer's task forgot: the controls do not offer the new systems, so nobody can steer them yet, and other
travellers pass through their suns. A phone does not draw the neighbours, nor the zodiac observatory, yet its list offers
the observatory. `l4-choose` asks you for all of that. This time an older test that has to change with it is named in the
task and yours to edit.
