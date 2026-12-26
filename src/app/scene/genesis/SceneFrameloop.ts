/**
 * The frame-loop decision, without react-three-fiber. It lives apart from
 * SceneFrameGovernor.tsx (which imports r3f and three) so the app shell can read
 * the budgeted frameloop without pulling the 3D renderer into the first paint.
 */
import { useSceneRenderMode, type SceneRenderMode } from "./SceneRenderBudget";

export type Frameloop = "always" | "demand" | "never";

export function frameloopFor(mode: SceneRenderMode): Frameloop {
  return mode === "full" ? "always" : mode === "paused" ? "never" : "demand";
}

/** The frameloop prop for a governed <Canvas>. */
export function useSceneFrameloop(): Frameloop {
  return frameloopFor(useSceneRenderMode());
}
