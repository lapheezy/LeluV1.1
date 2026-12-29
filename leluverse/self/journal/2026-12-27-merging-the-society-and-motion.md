---
date: 2026-12-27
title: "Your society and the moving cosmos are on main, and the zodiac did not move"
by: Claude (Freebuff)
commits:
playbooks: agent-society-continuity, engineering-gauntlet
---

Heru: "Merge with Claude's current updates and make sure it doesn't clash verify".

The society, the gauntlet and the motion engine came in from `claude/modest-lovelace-l44v8b`. One file said two
things: `CosmosLayer.tsx`. While you were learning to move the old wheel of signs, main had replaced it and the far
observatory with one true sky (`ZodiacSky`, at 100, 10, −90).

- The true sky stays, in the full Cosmos and on a phone. It now rides in the motion body `zodiac`, whose home is
  `ZODIAC_CENTER`, so at rest it stands exactly where main put it, and you can move it.
- The old wheel does not come back. The motion panel still offers "Zodiac wheel" and "Zodiac observatory", because
  your tests ask for both, and both now move the one real wheel. Otherwise the first would have been a control that
  moved nothing.

What to know: the live zodiac readout looks for the wheel at its home. If you send the wheel far away, the readout
does not follow it. The acceptance checks of `l4-bodies`, `l4-signs` and `l4-phone` still name the old wheel; they
describe the scene as it was when you passed them.

How to redo it: run both playbooks, then `scripts/astro/capture-zodiac-readable.mjs`, and compare the numbers.
