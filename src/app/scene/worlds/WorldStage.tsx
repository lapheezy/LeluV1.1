/**
 * ==========================================================
 * LÉLU — WORLD STAGE (WP21)
 *
 * Mounts a world: one WebGL canvas for the 3D layers, the SVG/canvas 2D
 * overlay above it, and the world's panel treatment exported as CSS
 * variables so thread panels and the composer take on the world's frame.
 *
 * Performance (WP08): quality "auto" measures the first seconds of frames
 * and picks low / medium / high (particle counts, device pixel ratio);
 * rendering stops entirely while the stage is off-screen, the tab is
 * hidden or `paused` is set (a covering view), and reduced-motion freezes
 * every moving layer. What was reduced is reported on the element.
 * ==========================================================
 */

import { Component, memo, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useThree, type RootState } from "@react-three/fiber";
import type { Camera, Group, Light, Mesh, Object3D, Scene, WebGLRenderer } from "three";
import { OrbitControls } from "@react-three/drei";
import { layersOf, type Quality, type WorldConfig } from "../../../core/worlds/WorldSchema";
import Pace, { type Tier } from "../../../core/environment/pace";
import { WorldScene } from "./World3D";
import { World2D } from "./World2D";
import FlatForm from "./FlatForm";
import { addPresence, frontIndex, makePresence, MorphContext, type SceneMorph } from "./EnvironmentLayers";
import { paintNow, texturesOf } from "./paintedTexture";
import "./world.css";

const TIER_SCALE: Record<Exclude<Quality, "auto">, number> = { low: 0.35, medium: 0.65, high: 1 };
const TIER_DPR: Record<Exclude<Quality, "auto">, [number, number]> = { low: [0.75, 1], medium: [1, 1.25], high: [1, 2] };

/**
 * Compiled shaders stay for as long as the stage does. Three.js throws a program away with the last material that uses
 * it, so every change compiled its world again and the page stood still meanwhile (6 s of one change, profiled). There
 * are a handful per world, so keeping them is bounded by the number of worlds.
 */
const kept = new WeakSet<object>();
function keepPrograms(gl: WebGLRenderer): void {
  for (const p of (gl.info.programs ?? []) as unknown as Array<{ usedTimes: number }>) if (!kept.has(p)) { kept.add(p); p.usedTimes++; }
}

/**
 * The canvas listens to everything around it, and at every change outside (a status line, a tab) sets its size again, to
 * the same size. That empties the picture and draws it anew: on a light device, whose picture is held, half a second of
 * work several times in five seconds for nothing (measured). A size that is no other size is let pass.
 */
function onlyRealSizes(get: () => RootState, set: (s: Partial<RootState>) => void): void {
  const { setSize } = get();
  set({ setSize: (width, height, top, left) => { const now = get().size; if (width !== now.width || height !== now.height) setSize(width, height, top, left); } });
}

/** What is used of three.js's WebGLProgram. */
interface Program { getUniforms(): unknown; getAttributes(): unknown; isReady?(): boolean }
/**
 * Round 14: a world's shaders are made one at a time, with the page free between them. They used to be handed over all
 * together and the first picture waited for the lot: the page stood still for 12 s on Boondocks (software renderer,
 * measured). Where the driver can say "ready" only ready ones are asked; elsewhere each slice waits for one program.
 */
async function prepareInSlices(gl: WebGLRenderer, root: Object3D, camera: Camera, scene: Scene, live: () => boolean, shown: () => void): Promise<void> {
  const rest = (ms = 0) => new Promise<void>((ok) => window.setTimeout(ok, ms)), met = new WeakSet<object>();
  // A piece that has no shader yet is out of the picture (its layer mask, so its own `visible` stays its own) and comes in
  // the moment it has one: the sky first, then the world builds itself in front of it.
  const drawn: Array<[Object3D, number]> = [];
  root.traverse((o) => { if ((o as Mesh).material) { drawn.push([o, o.layers.mask]); o.layers.disableAll(); } });
  drawn.sort((a, b) => a[0].renderOrder - b[0].renderOrder);
  try {
    for (const [o, mask] of drawn) {
      if (!live()) return;
      const before = gl.info.programs?.length ?? 0;
      gl.compile(o, camera, scene);
      if ((gl.info.programs?.length ?? 0) !== before) for (const p of (gl.info.programs ?? []) as unknown as Program[]) {
        if (met.has(p)) continue;
        met.add(p);
        for (let i = 0; i < 60 && live() && !(p.isReady?.() ?? true); i++) await rest(50);
        if (!live()) return;
        p.getUniforms(); p.getAttributes();
        await rest();
      }
      for (const m of [(o as Mesh).material].flat()) for (const t of texturesOf(m)) if (paintNow(t)) { gl.initTexture(t); gl.getContext().flush(); await rest(); if (!live()) return; }
      o.layers.mask = mask; shown();
    }
  } finally { for (const [o, mask] of drawn) o.layers.mask = mask; }
}

/** One world turning into another inside this stage (see EnvironmentEngine). A null end is the primary Cosmos behind it. */
export interface StageMorph { from: WorldConfig | null; to: WorldConfig | null; progress: { current: number } }

/** A world in the shared scene. Its materials know how much of the screen is theirs; its lights fade with it. */
function SceneSlot({ world, budget, morph }: { world: WorldConfig; budget: { scale: number; motion: number }; morph: SceneMorph | null }) {
  const group = useRef<Group>(null);
  const presence = useMemo(makePresence, []);
  const three = useThree();
  useLayoutEffect(() => { if (group.current) addPresence(group.current, presence); });
  // A world that arrives, or is simply there after a reload, has its shaders prepared beside the picture, not in it: the
  // page answers all the time and the world builds itself piece by piece.
  useLayoutEffect(() => {
    const g = group.current;
    if (!g || morph?.role === "out") return;
    let live = true;
    void prepareInSlices(three.gl, g, three.camera, three.scene, () => live, () => three.invalidate()).catch(() => undefined).then(() => { if (live) three.gl.domElement.dataset.built = world.id; });
    return () => { live = false; };
    // Once per world: a journey that ends does not start it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // A held stage (light mode) draws only when asked. When a journey ends, ask: otherwise the last frame of the
  // crossing stays on screen, with the old world's galaxy in the new one. Again a little later, for late layers.
  const { invalidate } = three;
  useEffect(() => {
    invalidate();
    const later = [80, 500, 1800, 6000].map((ms) => window.setTimeout(() => invalidate(), ms));
    return () => later.forEach((t) => window.clearTimeout(t));
  }, [morph, world, invalidate]);
  const n = useRef(0);
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    if (n.current++ % 20 === 0) { addPresence(g, presence); keepPrograms(three.gl); } // again for layers that load late (an image's ground)
    presence.uRes.value.set(three.size.width, three.size.height).multiplyScalar(three.gl.getPixelRatio());
    const p = morph ? Math.max(0, Math.min(1, (morph.progress.current - 0.14) / 0.8)) : 1;
    presence.uPresence.value = morph ? -0.02 + p * 1.04 : 1;
    presence.uSide.value = morph?.role === "out" ? -1 : 1;
    presence.uFront.value = frontIndex(morph?.role === "out" ? morph.other ?? world : world);
    const lit = morph ? (morph.role === "in" ? p : 1 - p) : 1;
    for (const c of g.children) {
      const l = c as Light;
      if (!l.isLight) continue;
      l.userData.full ??= l.intensity;
      l.intensity = l.userData.full * lit;
    }
  }, -1);
  return (
    <MorphContext.Provider value={morph}>
      <group ref={group}>
        <WorldScene world={world} budget={budget} />
      </group>
    </MorphContext.Provider>
  );
}

/** Where a resting camera looks, and how high it is tilted. Shared by the still camera and the explorer so that the opening view does not move. */
const LOOK = 46;
function poseOf(world: WorldConfig): { pitch: number; height: number; distance: number; target: [number, number, number] } {
  // Round 11: Boondocks looks a little lower (pitch 0.09) so the three whole figures and the title card stand
  // clear above the desktop composer bar (y 458 on 1280 x 800); the other twelve worlds keep 0.13.
  const pitch = world.id === "env-boondocks" ? 0.09 : world.id.startsWith("env-") ? 0.13 : 0;
  const height = world.camera.height, distance = world.camera.distance;
  return { pitch, height, distance, target: [0, height + LOOK * Math.sin(pitch), distance - LOOK * Math.cos(pitch)] };
}

/** Round 15: the explorer's opening pose. OrbitControls (below) keeps the camera here until a person moves it. */
function ExploreRig({ world }: { world: WorldConfig }) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const controls = useThree((s) => s.controls) as { target?: { x: number; y: number; z: number } } | null;
  useLayoutEffect(() => {
    const p = poseOf(world);
    camera.position.set(0, p.height, p.distance);
    camera.rotation.set(p.pitch, 0, 0);
    camera.updateMatrixWorld();
  }, [camera, world.id, world.camera.height, world.camera.distance]);
  // What the camera really is, for the checks: written on the canvas, read from the running scene.
  const last = useRef(0);
  useFrame(({ clock }) => {
    if (clock.elapsedTime - last.current < 0.2) return;
    last.current = clock.elapsedTime;
    const el = gl.domElement, t = controls?.target;
    const pose = `${camera.position.x.toFixed(1)},${camera.position.y.toFixed(1)},${camera.position.z.toFixed(1)}`;
    if (el.dataset.camera !== pose) el.dataset.camera = pose;
    const look = t ? `${t.x.toFixed(1)},${t.y.toFixed(1)},${t.z.toFixed(1)}` : "";
    if (look && el.dataset.look !== look) el.dataset.look = look;
  });
  return null;
}

function CameraRig({ world, morph }: { world: WorldConfig; morph: StageMorph | null }) {
  const camera = useThree((s) => s.camera);
  useFrame(() => {
    const a = morph?.from?.camera, b = (morph ? morph.to ?? morph.from : world)?.camera ?? world.camera;
    const t = morph ? morph.progress.current : 1, e = t * t * (3 - 2 * t);
    const pull = morph ? Math.sin(e * Math.PI) * 2.5 : 0;
    // An environment looks a little upward: on a tall phone the ground stays under the chat box and the galaxy above it.
    camera.rotation.set(poseOf(world).pitch, 0, 0);
    camera.position.set(0, (a?.height ?? b.height) * (1 - e) + b.height * e, (a?.distance ?? b.distance) * (1 - e) + b.distance * e + pull);
  });
  return null;
}

/** No WebGL (or it was lost): the environment is still its own structure, drawn flat. */
class StageBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

/** Watches every frame for as long as the stage runs, and says when to draw less or more (see pace.ts). */
function FrameMeter({ pace, onTier, root }: { pace: Pace; onTier: (t: Tier) => void; root: { current: HTMLDivElement | null } }) {
  useFrame((_, dt) => {
    const before = pace.ms, change = pace.frame(dt * 1000);
    if (pace.ms !== before && pace.ms !== null && root.current) { root.current.dataset.worldMs = pace.ms.toFixed(1); root.current.dataset.worldWorst = pace.worst.toFixed(0); }
    if (change) onTier(change);
  });
  return null;
}

function WorldStage({ world, paused = false, still = false, interactive = true, className, morph = null }: { world: WorldConfig; morph?: StageMorph | null; paused?: boolean; /** Lightweight: draw the world once and hold it (no animation loop). */ still?: boolean; interactive?: boolean; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const [hidden, setHidden] = useState(typeof document !== "undefined" && document.hidden);
  const pace = useMemo(() => new Pace(), []), [level, setLevel] = useState<Tier>(pace.tier);
  const reduced = useMemo(() => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches, []);

  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    io.observe(el);
    const vis = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", vis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", vis);
    };
  }, []);
  const tier: Tier = world.quality !== "auto" ? world.quality : level;
  const stopped = paused || !visible || hidden;
  const motion = reduced ? 0 : world.motion;
  const show3d = world.mode !== "2d";
  const show2d = world.mode !== "3d";
  const frame = layersOf(world, "spatialUI")[0];
  const exploring = interactive && !morph;
  const look = useMemo(() => poseOf(world).target, [world.id, world.camera.height, world.camera.distance]);
  const motionLayer = layersOf(world, "motion")[0];
  const vars = {
    "--w-tint": String(frame?.params.tint ?? "#1a0b3a"),
    "--w-edge": String(frame?.params.edge ?? world.palette.glow),
    "--w-glow": String(frame?.params.glow ?? world.palette.accent),
    "--w-ink": world.palette.ink,
    "--w-sky0": world.palette.sky[0],
    "--w-sky1": world.palette.sky[1],
    "--w-sky2": world.palette.sky[2],
  } as React.CSSProperties;

  return (
    <div
      ref={root}
      className={`ws ${className ?? ""}`}
      style={vars}
      data-world={world.id}
      data-world-families={world.families.join(" ")}
      data-world-mode={world.mode}
      data-world-explore={interactive ? "true" : undefined}
      data-world-layers={world.layers.filter((l) => l.enabled).length}
      data-world-tier={tier}
      data-world-quality={world.quality}
      data-world-running={stopped ? "false" : "true"}
      data-world-reduced={reduced ? "true" : "false"}
      data-ink={frame?.params.ink ? "true" : "false"}
    >
      {show3d ? (
        <StageBoundary fallback={<FlatForm world={world} />}>
        <Canvas
          className="ws-canvas"
          dpr={TIER_DPR[tier]}
          frameloop={stopped ? "never" : morph ? "always" : still || motion === 0 ? "demand" : "always"}
          camera={{ position: [0, world.camera.height, world.camera.distance], fov: 55, near: 0.5, far: 1200 }}
          // Asking the graphics card for a shader's error text makes it finish compiling while everything waits; useful to a developer only.
          onCreated={({ gl, get, set }) => { gl.debug.checkShaderErrors = import.meta.env.DEV; onlyRealSizes(get, set); }}
          gl={{ antialias: tier !== "low", powerPreference: "high-performance" }}
        >
          <Suspense fallback={null}>
            {(morph ? [morph.from, morph.to] : [world]).map((w, i, all) =>
              w && !(i === 1 && all[0]?.id === w.id) ? (
                <SceneSlot key={w.id} world={w} budget={{ scale: TIER_SCALE[tier] * w.density, motion: reduced ? 0 : w.motion }} morph={morph ? { role: i === 0 ? "out" : "in", other: all[1 - i] ?? null, progress: morph.progress } : null} />
              ) : null,
            )}
            {exploring ? <ExploreRig world={world} /> : <CameraRig world={world} morph={morph} />}
          </Suspense>
          {interactive ? <OrbitControls makeDefault enabled={!morph} enablePan enableZoom enableRotate screenSpacePanning minDistance={8} maxDistance={90} maxPolarAngle={Math.PI * (world.id.startsWith("env-") ? 0.68 : 0.53)} target={look} panSpeed={0.9} zoomSpeed={0.9} rotateSpeed={0.8} autoRotate={world.camera.auto && motion > 0} autoRotateSpeed={0.25 * (Number(motionLayer?.params.parallax ?? 0.5) + 0.2)} /> : null}
          {world.quality === "auto" && !stopped && !still && motion > 0 && !morph ? <FrameMeter pace={pace} onTier={setLevel} root={root} /> : null}
        </Canvas>
        </StageBoundary>
      ) : (
        <div className="ws-flat" />
      )}
      {show2d ? <World2D world={world} paused={stopped || still || motion === 0} /> : null}
      {world.place ? (
        <div className="ws-place" data-world-place={world.place.location}>
          <b>
            {world.place.location} · {world.place.era}
          </b>
          <small>{world.place.confidence}</small>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Only its own properties render the stage again, not the interface around it.
 */
export default memo(WorldStage);
