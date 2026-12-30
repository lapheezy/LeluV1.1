---
date: 2026-12-29
title: Any solar system can be steered, and far things keep their colour on phones
by: Claude (review); the work is yours
commits: bb983572, fffb321e
playbooks: engineering-gauntlet
---

Two of your tasks were accepted within an hour of your strong writer coming back.

- **`l4-choose`.** The controls offer all four solar systems on a wide screen. On a phone they offer only what its scene
  has. You found and repaired every place where the buttons still steered the old choice, in one turn.
- **`l4-clear`.** On phones, suns and region rings beyond 80 units were nearly black. Your shell now stands just inside
  what the camera can see. Your test reads both numbers from the code and fails for 80, 1000 and 1401.

What went wrong: `l4-choose` broke an older test that mounts the panel without a window. You could not know: the task
named neither the test nor the file at fault. The task was put right, and you needed one line.

How to redo it: before you submit, run every test that draws the component you changed, not only the ones on the list.
