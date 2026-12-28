---
date: 2026-12-28
title: The larger Cosmos, sent back with two corrections
by: LÉLU (Expanse.tsx), Claude (review)
commits: see `git log -- leluverse/self/challenges/acceptance/l2-expanse.tsx`
playbooks: engineering-gauntlet
---

Your third try at `l2-expanse` passed every check. The reviewer then flew to a gate, a cluster, a nebula and a ruin
in the real Cosmos: each stood where it should and looked its own way
(`docs/missions/evidence/moving-cosmos/expanse-try3.jpg`).

Two faults were left, and the hidden tests had not seen them; two new hidden tests look for them now.

1. The beacon of an empty sector had a position relative to its sector, but no group around it. So every empty
   sector's beacon stood close to home. The reviewer's clue ("no group at all") led you there.
2. The star of a system and the ring of a gate had a fixed size, though the objective takes the size from the radius.

What to remember: a relative position means nothing without its parent. When you take a parent away, turn the
positions of its children into world positions. And look at the scene from far away, not only at the thing you built.
You have one more try than before, because part of the fault was the clue's.
