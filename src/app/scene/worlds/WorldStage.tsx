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

import { Component, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { Group, Light } from "three";
import { OrbitControls } from "@react-three/drei";
import { layersOf, type Quality, type WorldConfig } from "../../../core/worlds/WorldSchema";
import { WorldScene } from "./World3D";
import { World2D } from "./World2D";
import FlatForm from "./FlatForm";
import { addPresence, frontIndex, makePresence, MorphContext, type SceneMorph } from "./EnvironmentLayers";
import "./world.css";

const TIER_SCALE: Record<Exclude<Quality, "auto">, number> = { low: 0.35, medium: 0.65, high: 1 };
const TIER_DPR: Record<Exclude<Quality, "auto">, [number, number]> = { low: [0.75, 1], medium: [1, 1.25], high: [1, 2] };

/** One world turning into another inside this stage (see EnvironmentEngine). A null end is the primary Cosmos behind it. */
export interface StageMorph { from: WorldConfig | null; to: WorldConfig | null; progress: { current: number } }

/** A world in the shared scene. Its materials know how much of the screen is theirs; its lights fade with it. */
function SceneSlot({ world, budget, morph }: { world: WorldConfig; budget: { scale: number; motion: number }; morph: SceneMorph | null }) {
  const group = useRef<Group>(null);
  const presence = useMemo(makePresence, []);
  const three = useThree();
  useLayoutEffect(() => { if (group.current) addPresence(group.current, presence); });
  // A held stage (light mode) draws only when asked. When a journey ends, ask: otherwise the last frame of the
  // crossing stays on screen, with the old world's galaxy in the new one. Again a little later, for late layers.
  const { invalidate } = three;
  useEffect(() => {
    invalidate();
    const later = [80, 500, 1800].map((ms) => window.setTimeout(() => invalidate(), ms));
    return () => later.forEach((t) => window.clearTimeout(t));
  }, [morph, world, invalidate]);
  const n = useRef(0);
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    if (n.current++ % 20 === 0) addPresence(g, presence); // layers that load late (an image's ground)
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

function CameraRig({ world, morph }: { world: WorldConfig; morph: StageMorph | null }) {
  const camera = useThree((s) => s.camera);
  useFrame(() => {
    const a = morph?.from?.camera, b = (morph ? morph.to ?? morph.from : world)?.camera ?? world.camera;
    const t = morph ? morph.progress.current : 1, e = t * t * (3 - 2 * t);
    const pull = morph ? Math.sin(e * Math.PI) * 2.5 : 0;
    // An environment looks a little upward: on a tall phone the ground stays under the chat box and the galaxy above it.
    camera.rotation.set(world.id.startsWith("env-") ? 0.13 : 0, 0, 0);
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

function FrameMeter({ onMeasured }: { onMeasured: (msPerFrame: number) => void }) {
  const acc = useRef({ t: 0, n: 0, done: false, skip: 20 });
  useFrame((_, dt) => {
    const a = acc.current;
    if (a.done) return;
    if (a.skip-- > 0) return; // shader compilation and warm-up
    a.t += dt;
    a.n++;
    if (a.t > 2.5) {
      a.done = true;
      onMeasured((a.t / a.n) * 1000);
    }
  });
  return null;
}

export default function WorldStage({ world, paused = false, still = false, interactive = true, className, morph = null }: { world: WorldConfig; morph?: StageMorph | null; paused?: boolean; /** Lightweight: draw the world once and hold it (no animation loop). */ still?: boolean; interactive?: boolean; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const [hidden, setHidden] = useState(typeof document !== "undefined" && document.hidden);
  const [measured, setMeasured] = useState<number | null>(null);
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
  // A new composition re-measures (a city costs more than a starfield).
  const signature = world.layers.filter((l) => l.enabled && (l.slot === "foundation" || l.slot === "atmosphere" || l.slot === "objects3d")).map((l) => l.id).join("|");
  useEffect(() => setMeasured(null), [signature, world.quality]);

  const tier: Exclude<Quality, "auto"> = world.quality !== "auto" ? world.quality : measured === null ? "medium" : measured < 22 ? "high" : measured < 45 ? "medium" : "low";
  const stopped = paused || !visible || hidden;
  const motion = reduced ? 0 : world.motion;
  const show3d = world.mode !== "2d";
  const show2d = world.mode !== "3d";
  const frame = layersOf(world, "spatialUI")[0];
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
      data-world-layers={world.layers.filter((l) => l.enabled).length}
      data-world-tier={tier}
      data-world-quality={world.quality}
      data-world-ms={measured === null ? "" : measured.toFixed(1)}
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
          gl={{ antialias: tier !== "low", powerPreference: "high-performance" }}
        >
          <Suspense fallback={null}>
            {(morph ? [morph.from, morph.to] : [world]).map((w, i, all) =>
              w && !(i === 1 && all[0]?.id === w.id) ? (
                <SceneSlot key={w.id} world={w} budget={{ scale: TIER_SCALE[tier] * w.density, motion: reduced ? 0 : w.motion }} morph={morph ? { role: i === 0 ? "out" : "in", other: all[1 - i] ?? null, progress: morph.progress } : null} />
              ) : null,
            )}
            {interactive ? null : <CameraRig world={world} morph={morph} />}
          </Suspense>
          {interactive ? <OrbitControls makeDefault enablePan={false} enableZoom minDistance={8} maxDistance={90} maxPolarAngle={Math.PI * 0.53} target={[0, 4, -16]} autoRotate={world.camera.auto && motion > 0} autoRotateSpeed={0.25 * (Number(motionLayer?.params.parallax ?? 0.5) + 0.2)} /> : null}
          {world.quality === "auto" && measured === null && !stopped && !morph ? <FrameMeter onMeasured={setMeasured} /> : null}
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
