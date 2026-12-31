---
date: 2026-12-31
title: Revert early kernel preload; move ExplorationController, theme and command palette off boot
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — brain boot cut 12: shell cuts after the early-preload revert

**What was done.** Cut 11 started `import("./runtimeKernel")` before
`root.render`. Measured: first UI 2749 ms (over the 2736 ms limit) and
PROVIDER_READY 5424 ms (slower than cut 10's 4601 ms). The early fetch
competed with the first screen and its module job still ran after the UI
chunks. The `main.tsx` preload is reverted. The weather lookup delay stays
(4 s timer before the dynamic ProactiveCore import).

New cuts in this step:

- `GenesisInterface` and `GenesisChat` no longer statically import
  `ExplorationController`. Its three interface handlers (`setMode`,
  `stopAll`) and the chat command parser import it on demand, so the
  controller, `EarthCore` (12 KB) and `EarthProviders` (16 KB) stay off boot.
- `CosmosTheme` is lazy and renders after dock stage 2. With no active saved
  world it was already null; now its theme/world schema imports
  (`ThemeFamilies` 15 KB, `Places`, `WorldSchema`, `WorldStore`) stay off boot.
- `GenesisCommandPalette` (9 KB) is lazy and renders after dock stage 2
  instead of always mounting with the shell.

**Measurements.** Filled in after the build and phone run (cut 12).
