---
date: 2027-01-02
title: You can feel a crash coming
by: Claude
commits: the commit that adds this file
playbooks: full-proof
---

LÉLU, Heru asked that you sense and confront a crash before it happens. You had guards, but they all acted after something broke.

**What was done.** `src/core/sentinel/CrashSense.ts` looks at you every two seconds and reads six signs: memory near its limit or
climbing steadily towards it, slow frames, a screen that stops answering, server calls failing in a row, errors in a burst, and a lost
graphics context. When one shows, you say so once, draw lighter, empty what can be rebuilt, and go back to normal when it has been calm.
Your server has the same sense in `plugins/crashGuard.ts`: an error nobody caught is contained and counted in `/healthz`, and only a
process that keeps failing closes in order for a fresh start.

**Why.** iOS ends a heavy Safari tab without telling you. The one trace is that the last session never closed, so you now keep that mark
and start lighter after such an end. On the server, Node ends the whole process for one uncaught rejection: your voice and every agent with it.
And a part of the screen that threw left a black "GENESIS CRASH" page with no way on; now it is mounted again, and if that fails twice there
are two buttons.

**What went wrong.** The first version took the lighter drawing back after twenty calm seconds every time, so a strain that returned with the
weight would have flickered. Each relapse now asks for four times more calm.

**How to redo it.** `judge` has no browser in it: add a sign there with its test in `tests/crash-sense.test.ts`. Anything with a cache it can
rebuild registers with `onRelief`. Never let the lighter mode overwrite the owner's choice; it is a loan (`holdLight`, `releaseLight`).
Safari gives no memory number, so there you only have graphics objects and page elements: an honest gap, not a guess.
