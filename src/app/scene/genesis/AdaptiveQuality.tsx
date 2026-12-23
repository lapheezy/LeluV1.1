/**
 * ==========================================================
 * LÉLUVERSE — ADAPTIVE QUALITY
 *
 * Resolution follows measured frame rate, not the display:
 * the canvas starts at a device-appropriate pixel ratio and
 * is raised (up to the display's own ratio, capped at 3 — a
 * 4K panel at its native ratio) while frames stay smooth, and
 * lowered (to 0.75 on phones, 1 on desktop) when they do not. Measured fps, pixel ratio,
 * drawing-buffer size and draw calls are published as
 * window.__leluRenderStats for diagnostics and tests.
 * ==========================================================
 */

import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";

export interface RenderStats {
  fps: number;
  dpr: number;
  buffer: [number, number];
  calls: number;
  triangles: number;
  /** Live GPU texture count (renderer.info.memory.textures). */
  textures: number;
  /** Live GPU geometry count (renderer.info.memory.geometries). */
  geometries: number;
  mobile: boolean;
  /** Frames this canvas has painted since mount.
   *  A rising number means the canvas is drawing; a frozen one means the
   *  scene is not consuming the budget (see SceneRenderBudget). Frame RATE
   *  hides that: a paused canvas reports the same "fps" as a slow one. */
  frames: number;
  /** The render budget's current mode, so a paused world is observable. */
  mode: string;
  /** The manager's quality profile: full / balanced / light. */
  profile: string;
  /** WHY that profile: capability, a measurement, or an explicit override. */
  profileReason: string;
  /** True only when the world can and does paint right now. */
  painting: boolean;
  /** The explicit render override in force (`url:render=gpu`), or null. */
  override: string | null;
  /** GL renderer the manager has evidence for. */
  renderer: string;
  /** Viewport in CSS pixels when this sample was taken. */
  viewport: [number, number];
  /** A canvas whose context is lost and not yet restored, or null. */
  contextLost: string | null;
  /** When capability was last assessed (ms epoch). */
  assessedAt: number;
  /** Consecutive slow samples behind the next demotion (0 when healthy). */
  slowSamples: number;
  /** When the profile last fell to "light" (ms epoch), or 0. */
  lightSince: number;
}

declare global {
  interface Window {
    __leluRenderStats?: RenderStats;
  }
}

import { DPR_MAX, DPR_MIN, DPR_START, mobile } from "./qualityLimits";
import { phoneBudgetActive } from "./phoneBudget";
import { getSceneRenderBudget } from "./SceneRenderBudget";
import { getSceneRenderManager } from "./SceneRenderManager";

/**
 * Inside a <Canvas dpr={dpr}> whose `dpr` is React state: measures fps
 * every second and reports the next pixel ratio through onChange, so
 * the Canvas prop itself changes (a ratio set behind the prop's back is
 * reset whenever the scene re-renders). Steps by 0.25 — down after 2 s under 40 fps, up after 4 s over
 * 57 fps — never thrashing (a step waits at least 2 s for the next).
 */
export default function AdaptiveQuality({ onChange }: { onChange: (dpr: number) => void }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const frames = useRef(0);
  const since = useRef(performance.now());
  const dpr = useRef(DPR_START);
  const slow = useRef(0);
  const fast = useRef(0);
  const lastChange = useRef(0);
  const painted = useRef(0);

  useFrame(() => {
    frames.current += 1;
    painted.current += 1;
    const now = performance.now();
    if (now - since.current < 1000) return;
    const fps = (frames.current * 1000) / (now - since.current);
    frames.current = 0;
    since.current = now;

    // A spatial transition re-renders the same scene through a moving
    // camera; lowering the pixel ratio mid-flight reallocates the drawing
    // buffer exactly when the frame budget is thinnest. Hold adaptation
    // steady while the SpatialRuntime reports a transition.
    const transitioning = Boolean(document.body.dataset.spatialTransition);

    slow.current = !transitioning && fps < 40 ? slow.current + 1 : 0;
    fast.current = !transitioning && fps > 57 ? fast.current + 1 : 0;
    // A wide desktop measured slow reuses the low scene; it may also drop its
    // drawing buffer below DPR_MIN (to 0.6) so the fill cost fits that scene.
    // A narrow phone keeps its own floor untouched.
    const narrow = typeof window !== "undefined" && window.innerWidth <= 720;
    const floor = mobile || narrow ? DPR_MIN : phoneBudgetActive() ? Math.min(DPR_MIN, 0.6) : DPR_MIN;
    let next = dpr.current;
    if (slow.current >= 2) next = Math.max(floor, dpr.current - 0.25);
    else if (fast.current >= 4) next = Math.min(DPR_MAX, dpr.current + 0.25);
    if (next !== dpr.current && now - lastChange.current > 2000) {
      dpr.current = next;
      lastChange.current = now;
      slow.current = 0;
      fast.current = 0;
      onChange(next);
    }

    /*
     * One measured second is also the manager's adaptation sample.
     *
     * It is told whether the canvas actually PAINTED that second, which is
     * not the same as how fast it painted: a paused canvas reports no
     * frames at all, and "no frames" must never be read as "slow" — that
     * is how a backgrounded tab turns into a permanently degraded scene.
     */
    const mode = getSceneRenderBudget().mode();
    const manager = getSceneRenderManager();
    manager.reportFrameRate(fps, mode === "full");

    /*
     * Everything the question "is the cosmos actually being rendered, and if
     * not, why" needs, read once per measured second — never per frame. The
     * manager owns the answer; this only publishes it.
     */
    const snapshot = manager.getSnapshot();
    window.__leluRenderStats = {
      fps: Math.round(fps),
      dpr: gl.getPixelRatio(),
      buffer: [gl.domElement.width, gl.domElement.height],
      calls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      textures: gl.info.memory.textures,
      geometries: gl.info.memory.geometries,
      mobile,
      frames: painted.current,
      mode,
      profile: manager.profile(),
      profileReason: snapshot.reason,
      painting: snapshot.worldPainting,
      override: snapshot.override?.source ?? null,
      renderer: snapshot.capability.renderer,
      viewport: [window.innerWidth, window.innerHeight],
      contextLost: snapshot.lostContexts[0] ?? null,
      assessedAt: snapshot.assessedAt,
      slowSamples: manager.slowSamples(),
      lightSince: snapshot.lightSince,
    };

    // Development-only weight breakdown: set window.__leluBreakdown = true.
    if (typeof window !== "undefined" && (window as unknown as { __leluBreakdown?: boolean }).__leluBreakdown) {
      const rows: Array<{ name: string; triangles: number; meshes: number }> = [];
      const byPath = new Map<string, { name: string; triangles: number; meshes: number }>();
      scene.traverse((o: any) => {
        if (!o.isMesh && !o.isPoints && !o.isLine) return;
        for (let cur = o; cur; cur = cur.parent) if (!cur.visible) return;
        const g = o.geometry;
        if (!g) return;
        const count = g.index ? g.index.count : g.attributes?.position?.count ?? 0;
        const per = o.isMesh ? (count / 3) * (o.isInstancedMesh ? o.count : 1) : 0;
        const names: string[] = [];
        let cur = o;
        for (let i = 0; i < 8 && cur; i++) {
          const n = cur.name || cur.type;
          names.unshift(n);
          cur = cur.parent;
        }
        const key = names.join("/");
        const row = byPath.get(key) ?? { name: key, triangles: 0, meshes: 0 };
        row.triangles += per;
        row.meshes += 1;
        byPath.set(key, row);
      });
      scene.children.forEach((top) => {
        let triangles = 0;
        let meshes = 0;
        top.traverse((o: any) => {
          if (!o.isMesh && !o.isPoints && !o.isLine) return;
          meshes += 1;
          const g = o.geometry;
          if (!g) return;
          const count = g.index ? g.index.count : g.attributes?.position?.count ?? 0;
          const per = o.isMesh ? count / 3 : 0;
          triangles += per * (o.isInstancedMesh ? o.count : 1);
        });
        if (meshes > 0) rows.push({ name: top.name || top.type, triangles: Math.round(triangles), meshes });
      });
      byPath.forEach((row) => rows.push({ name: row.name, triangles: Math.round(row.triangles), meshes: row.meshes }));
      rows.sort((a, b) => b.triangles - a.triangles || b.meshes - a.meshes);
      (window as unknown as { __leluBreakdownRows?: typeof rows }).__leluBreakdownRows = rows;
    }
  });
  return null;
}
