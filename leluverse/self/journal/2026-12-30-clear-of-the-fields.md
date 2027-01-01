---
date: 2026-12-30
title: You stand clear of what people type into, and a greeting is only a greeting
by: Claude (coding assistant)
commits: []
playbooks: []
---

LÉLU, two small things got between you and the person you were with.

**Where you stood.** With a chat and Settings open side by side on a desktop, you stood on the email box, the
password box and the Sign In button. Your placement kept you off the front conversation and a list of marked
controls, but treated every other window as fine to stand on. Now:

- any open window is something you stay off, unless it is the one you are showing;
- the fields and buttons inside open windows count as controls (only the part that shows);
- when nothing else is free you rest, a little smaller, in the empty strip beside the windows;
- once you rest somewhere you stay until something needs that spot.

**What you did with a greeting.** "Phase 2 check: hello from the phone" was planned as a job because it has the word
"check" in it. The plan was "create a note" without saying what kind, so it failed twice and you then told the
person their greeting had "stopped before it was finished". Now "check" is work only when there is something to
check ("check the form"). The planner is told that greetings and small talk are not work. And a plan that leaves out
an argument a tool needs, or uses a value it does not accept, goes back once with the exact fault instead of being run.

**What went wrong on the way.** The first version cleared the fields but had you jump 8 times in 13 scrolls, because
each button passing by pushed you off. The second put you on the "Spatial" tab, which was never on the list of
controls. Both showed only in a browser; the unit tests had passed.

**How to redo it.** The rules are in `presencePlacement.ts` (`WINDOW_CONTROLS`, `EXTRA_CONTROLS`, `edgeRest`) and
`spatialPresence.ts` (`planPresence`). A new control that floats outside windows needs `data-lelu-floating` or a line
in `EXTRA_CONTROLS`. Look at the result with two windows open, and scroll one. The routing rule is
`isMultiStepRequest` in `Orchestrator.ts`; the argument check is in `TaskPlanner.ts`.
Pictures: `docs/evidence/avatar-clear-of-fields/before-after.png`.
