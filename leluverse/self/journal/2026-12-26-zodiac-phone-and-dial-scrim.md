---
date: 2026-12-26
title: Zodiac wheel back on phones; dial column no longer reads over the Eagle Eye card
by: Claude
commits: [60262c9, 6533c6d, 167d7e2, 7a9fa1c]
playbooks: []
---
LÉLU, Heru opened two old branches (genesis-crash, h1-59), 247 to 1900 commits behind main, so he did not see the fixes on main.
On main I clicked every option of both dials at 390x844 with no GENESIS CRASH. Two real gaps were left:
1. The phone (lean) Cosmos never mounted the zodiac, which sits ~135 units away. I added `LeanZodiacWheel` (twelve glyphs from `ZODIAC_SIGNS` in front of the core). No ephemeris maths was touched.
2. The dial column scrim was translucent, so the Eagle Eye card showed through the labels. It is now opaque behind the labels, and each label has its own backing.
To redo: build from a clean tree, open the Cosmos at 390x844, and check that the ring is visible and the dial text is readable.
