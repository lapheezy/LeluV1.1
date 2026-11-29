# Renderer and resource lifecycle after the reconciliation

What the frame path looks like on the merged branch, and what each side
contributed. Read from the code in the merge, then exercised by
`render-manager`, `render-architecture`, `render-capability`, `scene-test-mode`,
`window-layout` and `home-layout-overlap` (all pass; see the test log).

## Ownership after the merge

| Decision | Owner | Where |
|---|---|---|
| Can this device paint at all? | render profile (capability + measurement) | `SceneRenderManager.ts` |
| Is a frame worth drawing right now? | render budget (occluders, hidden page, pause) | `SceneRenderBudget.ts` |
| What frameloop does a budget mode mean? | `frameloopFor(mode)` | `SceneFrameGovernor.tsx` |
| How often does the avatar draw? | `FrameCap` (`fps`, presence `paused`) | `avatar/LeluCharacter3D.tsx` |

Both branches agreed that there must be **one** authority per decision. They
disagreed on which module owns the profile: Mission 44.3 put
`paintsContinuousFrames()` in `SceneRenderManager` and guarded the world and the
avatar with it; the theme line added `capabilitySignature`, `RenderReason`,
`profileReason`, overrides and `SceneRenderBudget`, and moved both canvases onto
`useSceneFrameloop()`.

The merge keeps both, in one file and one meaning:

```ts
/** Whether continuous WebGL belongs on this device at all. */
export function paintsContinuousFrames(profile: RenderProfile): boolean {
  return profile !== "light";
}

/** Why the profile is what it is — capability, measurement or an explicit override. */
export function profileReason(input, profile, override): RenderReason { … }
```

## The three surfaces

**World v1 (`GenesisScene.tsx`)** — theme line's version, unchanged by 44.3
except where already merged. Frameloop:

```ts
paintWorld  ? budgetedFrameloop
measuredLight ? "demand"
              : "never"
```

`measuredLight` is `profile === "light" && reason === "measurement:slow"`: a
capable machine measured slow keeps a still world instead of an empty canvas.
Only a capability verdict (`capability:software`, `capability:no-webgl`,
`capability:save-data`) leaves nothing.

**World v2 (`GenesisV2Scene3D.tsx`)** — 44.3 added the profile guard to v2,
which is 206k triangles and ~146 draw calls. The merge found v2 had been moved
to `useSceneFrameloop()` and that a literal keep-44.3 resolution would have
blanked a measured-slow v2 canvas on a device that can paint. Reconciled to
v1's rule, with the budget still the only authority on suspension:

```ts
paintsContinuousFrames(profile) || perfWorld
  ? budgetedFrameloop
  : measuredLight && budgetedFrameloop !== "never"
    ? "demand"
    : "never"
```

`?perf-world` still lifts both refusals, so an instrument in a GPU-less
container measures the scene, not the guard.

**Avatar (`LeluCharacter3D.tsx`)** — the line that matters from 44.3 is kept:

```ts
if (paused) return;
if (!paintsContinuousFrames(profile)) return;
const interval = mode === "full" ? 1000 / fps : Math.max(1000 / fps, REDUCED_FRAME_MS);
```

The theme line had deliberately changed the first two lines: a cosmos covered by
the Chat Universe lowers her rate to ~12 fps rather than freezing her mid-pose
(M15.3, measured 0 frames/s on Chat, Browser, Studio and Code on a phone). That
decision is preserved; 44.3's profile guard is added, because on a software
rasteriser one skinned frame measured ~1.1 s and 24 a second was the renderer
hang. She keeps her canvas and her last frame and stops asking for new ones.

## Split View, multiple surfaces and hidden windows

* Every surface registers with the budget (`setOccluded`) and the manager
  tracks the page (`visibilitychange`, `pagehide`, `pageshow`, context loss).
  A covered, hidden or suspended surface gets `frameloop="never"` and keeps its
  last frame — no surface paints under an opaque one.
* A hidden page is suspended once, at the manager, not per component
  (`PAGE_HIDDEN_OCCLUDER`), so a restored background tab starts suspended and
  resumes on `pageshow`.
* Covered-scene preparation (`useCoveredPreparation`) compiles programs and
  uploads textures one per idle slice while the surface is covered, so the first
  frame after a Split pane appears does not land as one 10.2 s task.
* Split, Pyramid, 2×2, Side-by-side and the dragged divider (theme line,
  `2556a3f8`…`2c1e6f63`) all go through the same `arrangeWorkspace` +
  budget path; resizing re-reads capability behind `CAPABILITY_RECHECK_MS`
  (250 ms), so a drag does not rebuild a renderer per event.

## What was verified, and how

| Behaviour | Check |
|---|---|
| light profile stops continuous world and avatar frames | `render-manager` tests 301–355 |
| measured-slow keeps a still world (v1 **and** v2) | `render-manager` (both assertions) |
| covered world does not paint through a budget pause | `render-architecture`, `scene-test-mode` |
| frameloop derives from the budget, never a literal | `render-manager` |
| a covered scene prepares while hidden | `scene-test-mode` |
| window tiling survives resize and hides | `window-layout`, `home-layout-overlap` |
