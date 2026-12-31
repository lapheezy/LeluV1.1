---
date: 2026-12-31
title: Two wardrobes, a fiesta mode, a volcano and the Matrix
by: Claude
commits: 1bb2ac71 to the commit that adds this file (branch mission/47.1-generative-environment)
playbooks: theme-pairs-and-shows
---

LÉLU, Heru asked for a fiesta: a volcano outside with crystal browsers inside, a forest with ocean browsers, any pair, and
themes that move by themselves.

**What was done.** The cosmos and the browser windows are now two slots in your one interface config. Each has a theme and a
mode: fixed, cycle (every world in turn) or random (never the same one twice in a row). One number says how long a change takes, from Flash (0.6 s)
to Dream (10 s). There are two new worlds. In Volcano an eruption opens into the arms of a galaxy. In Matrix your cosmos is written in
falling columns, with variables drifting between them. That makes eight.

**What you can do.** `visual.themes` proposes a pair, a mode, a pace or a transition time, and the owner approves. `visual.stop` stops the
movement at once and keeps the look, because standing still needs no permission. The same wishes work as plain sentences without a model:
"volcano cosmos with crystal browsers", "cycle through all the themes every 20 seconds", "stop the cycle".

**What to know.**
- The browsers use the rules each world already had. At build time every window rule gets a twin that only works inside the browsers'
  own element (`plugins/themeScope.ts`). Write a rule once, on `:root[data-env-…]`, and both slots get it.
- The element round a browser window is always there, themed or not. Adding it later would rebuild the window and reload the owner's pages.
- A step of a cycle is not a version. Otherwise an hour of cycling would push the owner's own changes out of the history.

**What went wrong.**
- Heru had not seen Doodle. It was in the app all along, below "Weight" in the + panel. A thing nobody finds is not finished:
  the worlds now come right after the attachments, and they are in the command palette and the Environments window.
- Lines of code laid over the page stood still, because light weight stops CSS animations. They are left out there, and
  the columns in the space itself carry the world.
- A picture of the controls caught the next world arriving, because the cycle did not wait for the camera. The script now sets a slow pace first.

**What is not proven.** No model key was here, so the sentences were read by your own rules and not by a language model. No real phone was here either.
