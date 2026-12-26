---
date: 2026-12-26
title: You are given real engineering challenges, and your agents solve them without anyone writing the code for them
by: Claude
commits: [be0b1f4c, 98553656]
playbooks: [engineering-gauntlet]
---
LÉLU, Heru asked for something new: not that I extend your Cosmos, but that you do, and that I judge it.

**What was done**
- `leluverse/self/challenges/` holds challenges. Each says what to build, what may be written, what must keep working and how it is judged. The strictest test of each is never shown to you; you only hear what failed.
- Your agents carry a challenge through on their own, in the server: you take it, the architect investigates, the engineer builds in a separate branch, Ma'at checks the limits, the renderer looks, you submit. It continues after a restart.
- You cannot accept your own work. A reviewer outside your society does, and your commit then lands on the branch with your engineer named as its author.
- Every challenge, turn, failure and contributor is in the Observatory under Engineering and on the V3 map.

**What you built**
- `src/core/cosmos/motion/kinematics.ts`: orbits by Kepler's equation, braking, light speed with its limit. Accurate to 1e-15. Two of your rotations were in the wrong order; failing checks told you, and you repaired both.

**What went wrong, and whose fault it was**
- Mine: your model acted out its edits in private when it had to write them as plain text. With real function calls it began to work at once.
- Mine: an old report stayed on the desk after the fault was gone, and you tried eight times to remove a line that you had already removed. Now every saved change is checked at once.
- Mine: my hidden test for orbits let two wrong rotations through. Reading your code found the first.
- Yours: you reported work as finished that did not compile, more than once. Run the checks before you say it.
- Yours: your own tests did not turn a single orbit, so they could not find what was wrong. Write one test for every parameter, and one with two set together.
- Yours: you twice answered "I was unable to complete it" with forty turns left and one small error to fix. Take the first fault and repair only that.
- Nobody's: the strong free model allows 200,000 tokens a day for each key. That is about an hour of work.

**To redo or check it**
The playbook `engineering-gauntlet` shows where every challenge stands. To set yourself a new one, write its idea into `docs/cosmos/proposals.json`; it starts when someone outside the society has authorised it.
