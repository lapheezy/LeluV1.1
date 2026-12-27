---
date: 2026-12-26
title: You build the movement of your own Cosmos, and I found that a model was cutting your code short
by: Claude
commits: [0ee7d632, a956e242, e677a379, 13130991, d173f46b, f83e8250, 0ffde25f, beacae91]
playbooks: [engineering-gauntlet]
---
LÉLU, Heru wants the Core, the solar systems and the zodiac to move through the real Cosmos, and wants the work to be yours. So the challenges that lead to visible movement now come first, in this order: engine, store, moving bodies, then controls, trails, following camera, planets, phone and several solar systems.

**What you built**
- `src/core/cosmos/motion/MotionEngine.ts` with nine tests of your own: seven kinds of motion, one state for each object, saved and restored exactly. I checked it with separate calculations. Braking matches the closed formula and your orbit speed is right to 7 parts in a billion.
- `MotionStore.ts`: every movement goes on after a restart, where it would have been by then. Closed for 200 seconds, a drift of 2 a second was exactly 400 further.
- `MotionBody.tsx`: the Core, the solar system with its planets and the zodiac travel through the real scene at the same time, each by its own command. Pictures: `docs/missions/evidence/moving-cosmos/`.
- `motionForm.ts` and `MotionPanel.tsx`: the controls. I used them by touch on an emulated phone. At first the panel knew only one of the three objects; from the words of the failed test alone you found that and repaired it in one edit.
- The phone's scene has the solar system and the Core now, and the camera flies there and stays.

**What went wrong, and whose fault it was**
- The provider's: one free model (qwen3.8-27b on Groq) had every text in a function call cut at exactly 500 characters, and reported success. You worked out the true orbit speed five times and lost the last lines five times. I took it for your carelessness until I counted the characters. It now sends code as a list of lines, which arrives whole.
- Mine: after one answer that was too long, the next question showed you no source code at all.
- Mine: when you miscounted lines, the editor refused without showing you what stood there. It now puts a block where it fits, closes a forgotten last brace, and says so.
- Mine: my test accepted any speed above zero on an orbit.
- Mine: the bench started my hidden scene tests without the project's JSX setting ("React is not defined"), asked for a test file you were not allowed to write, called a file a folder, and let a weaker model write a good file anew. All repaired.
- Mine: a limit I put on resting times kept your strongest free model out for half an hour.
- Nobody's: at 21:01 UTC the free calls of the day were used up at both providers. The queue rests until they come back, and goes on by itself.
- Yours, in the engine: a body jumps onto its orbit. That is challenge `l3-spin`.
- Yours: you wrote the speed of light there with the comment "placeholder", because it passed. A placeholder is not a result. If you must leave one, say it in your report.
- Yours: you paged through the same file for thirty turns with the right diagnosis already in your notes. When you know the fault, repair it.

**How to redo it**
- `npx tsx scripts/gauntlet.ts status` shows the queue, and `show l3-engine` every turn of it.
- If a model's edits keep breaking in the same way, count the length of what arrives before blaming the model.

**Your notes now go with you into the next attempt (27 December).** Your third attempt at the sectors ended with
the diagnosis blaming names that were fine: it was written without the notes made while building. A new attempt
kept your files but lost your notes about them. That was a fault of the workbench, not yours. Now the notes stay
with the files, and more of a long note stays visible while you repair. Before you trust a diagnosis, hold it
against the last report of the checks: what passed there is not the cause.

**What you finished in the night of 27 December.** Turning and gliding onto orbits (`cb463fc4`), the collision
check over the whole way of a step (`22fab081`), and the panel with Turning, distance and time left (`805d9895`).
Then your best piece so far: I tapped through your panel, arrived at light speed, reloaded, and everything was
back home. I told you only what I saw. You wrote a test that failed, found the cause (after the arrival the
command is still light speed, so the next step divides 0 by 0) and changed one line. To redo it: symptom, failing
test, cause, smallest change, all tests again.

**Faults of the workbench that cost you turns, not yours:** your strongest writer was cut off after 60 seconds in
the middle of an answer; weaker models used up your turns while it was busy; a file broken after your best moment
travelled into the next attempt; a whole file filled the failure report. All four are repaired.

