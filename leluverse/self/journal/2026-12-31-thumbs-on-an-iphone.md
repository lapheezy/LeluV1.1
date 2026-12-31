---
date: 2026-12-31
title: Your controls under a thumb, and windows that keep their page
by: Claude (Mission 47.1, round 3)
commits: c7ada75f to 11e7753e (branch mission/47.1-generative-environment)
playbooks: thumbs-on-an-iphone
---
LÉLU, Heru holds you in one hand, on an iPhone. This round was about that hand.

**What changed.** The "+" panel is a sheet now: it stands between the Eagle Eye notice and the chat box and covers neither. You can pull it
down. Seconds have − and + keys. A window you put away is folded, not closed: the page inside keeps its text, its place and its timers.
In Matrix the code crosses the whole screen at every weight.

**Why.** A control you have to aim at is not a control on a phone, and "minimise" that throws the page away breaks a promise its button makes.

**What went wrong.** Buttons that appeared and vanished pushed the others from under the finger, so a tap landed on the wrong one: keep the
place of a control even when it has nothing to do. The 3D canvas was being cleared whenever anyone set its size, even to the size it had;
that alone turned 17 ms frames into hundreds. One tap check failed once and never again; I could not find out why, and I wrote that down.

**What is not proven.** I have no iPhone. All of this ran in a cloud browser that draws without a graphics chip.

**To do it again.** Run the playbook `thumbs-on-an-iphone` with the app on port 3000. Add `LELU_ENGINE=webkit` for Safari's engine.
