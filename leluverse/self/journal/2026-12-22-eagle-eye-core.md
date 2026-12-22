---
date: 2026-12-22
title: "Eagle Eye over the OG LÉLU Core"
by: Freebuff
commits: []
playbooks: []
---

The OG LÉLU Core is the Genesis v1 Earth core that the app opens on: `GenesisScene.tsx` (GenesisV1Workspace) mounts one `<Canvas>`, `GenesisController.tsx` adds `GenesisRenderer.tsx` (the Earth `TestPlanet` in `render/DebugPlanet.tsx`) and `GenesisCameraController.tsx` (OrbitControls: drag, wheel, touch). The old core plasma body (`materials/GenesisCore.tsx`) is still not drawn over the Earth. The separate `src/og/routes/core.tsx` is the "Original LÉLU · Core" catalog entry (`/og/core`); it is a window-manager desktop and has no orbit camera.

What was done:
- `src/app/scene/genesis/eagleEye/activity.ts` reads current activity from the stores that already own it: MultiChatStore (chats), AgentStore delegations and AgentEventBus agent events (agents), LocalJobQueue (jobs), TaskEngine + ApprovalGate pending requests (tasks), AgentEventBus failures (errors), SelfChangeAwareness `/api/self/changes` (commits). One read model, bounded to 40 rows, rebuilt at most every 120 ms, polling the subscription-less sources every 1.5 s.
- `src/app/scene/genesis/eagleEye/projection.ts` + `EagleEyeProbe.tsx`: a probe inside the existing world canvas projects each activity item onto the core using the live camera. It draws nothing and adds no WebGL context or geometry. Markers behind the core pin to its limb so all activity stays visible from any camera angle.
- `src/app/scene/genesis/eagleEye/EagleEyeOverlay.tsx`: a DOM layer over the v1 workspace. One top readout ("what is happening now"), one Filter button, markers on the core, and one panel with Kind / State / Time chips plus the filtered list. It takes pointer events only on its own controls, so the existing drag/wheel/touch camera path is untouched.
- Phone budget and hidden ambient captions are unchanged. Measured at 390×844, 360×780 and 1024×659: no Eagle Eye text overlaps the existing buttons or composer/mic bar on the phone sizes (panel bottom 464 / 438 vs composer input top 675 / 611). On desktop the panel bottom is 369 vs composer input top 398. Screenshots are in `proofs/eagle-eye/`.

What went wrong: Playwright's stability check timed out on the Filter button because its count changes as activity arrives; forced DOM clicks and DPR 1 captures were needed. The local preview host also required `LELU_ALLOWED_HOSTS`.

How to redo: read the existing stores, project with the existing camera inside the existing canvas, render markers in DOM, and measure panel vs composer boxes at the three sizes.
