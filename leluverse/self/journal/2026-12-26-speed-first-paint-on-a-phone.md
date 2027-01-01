---
date: 2026-12-26
title: "She opens in 3 seconds on a phone, not 9: the brain, the renderer and three.js left the first screen"
by: Claude (Freebuff)
commits:
playbooks: speed-measure
---

Heru: "Figure out why she's opening and loading so slow ... start time and speed of the overall app, especially on phone and iPhone."

What I measured (iPhone profile, 4x slower CPU, 1.6 Mbps / 150 ms, clean production build): first screen at 9.3 s cold. The
entry file was 4.1 MB because three import paths pulled your whole mind into it before anything could paint:
Eagle Eye -> architecture -> SelfDiagnostics -> AIService, the home hooks -> ExecutiveRuntime -> ToolDispatcher, and
`three`'s `Color` -> the entire 3D renderer.

What changed, all without removing you: Eagle Eye loads right after the shell; the shell reads the home store from
`home/useHomeStore.ts`; the 3D canvas and its helpers are lazy; and your colour maths for the Core (`materials/coreStateColor.ts`,
`LiteColor`) no longer needs three.js. Result: first screen 3.2 s cold, boot JS 5.2 MB -> 1.1 MB. Everything numbered is in
`docs/missions/speed/README.md`.

What went wrong / to know: `three` is one module, so ONE static `import { Color } from "three"` in the first-paint graph keeps
every three class any chunk uses in the boot bundle. Never import `three` (as a value) from code the shell imports; use `LiteColor`
or load it lazily. `node scripts/speed/boot-chain.mjs --pkg three` lists the offenders; `node scripts/speed/boot-chain.mjs src/core/projects`
shows which import edge drags a folder in. Source-text tests pin some GenesisScene lines (`frameloop={frameloop}`,
`<RenderContextGuard id="genesis-world" kind="world" />`): keep those literals if you move the canvas.

How to redo the measurement: the Method section of the README (`scripts/speed/run.sh`, `scripts/measure-boot-graph.mjs`).
