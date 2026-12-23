/**
 * ==========================================================
 * LÉLUVERSE — HIGH-QUALITY EARTH PLANET
 *
 * Uses procedural Canvas2D textures for:
 * - Earth surface (oceans + continents + terrain + ice caps)
 * - Cloud layers
 * - City lights (night side)
 * - Atmospheric scattering (rim glow)
 * - Sunset/warm glow during SUNSET phase
 * - Explosion particles during REBIRTH phase
 *
 * All lifecycle-connected. Each phase adds/removes visual layers.
 * ==========================================================
 */

import { useRef, useState, useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  Group,
  Mesh,
  Color,
  AdditiveBlending,
  DoubleSide,
  Vector3,
} from "three";
import WorldLifecycle from "../engines/WorldLifecycle";
import { WorldPhase, type WorldPhaseType } from "../engines/EngineDomains";
import { createPlanetTexture } from "./planetTextureSource";
import {
  PlanetCities,
  PlanetPopulation,
  PlanetVehicles,
  PlanetWeather,
  PlanetFloatingCities,
} from "./PlanetCivilization";
import { lifecycleView, type LifecycleView } from "./lifecycleView";
import { phoneBudgetActive } from "../phoneBudget";
import {
  PlanetSurfaceLOD,
  AtlantisWorld,
  UnderwaterEffect,
  CountryBoundaryLayer,
} from "./PlanetExplorer";
import EagleEyeEarth3D from "../eagleEye/EagleEyeEarth3D";
import { cameraFlightActive } from "../cameraFlight";
import {
  earthSafeRect,
  placeEarthDisc,
  type EarthSafeRect,
} from "../eagleEye/earthPlacement";

// ── Explosion particles ──

interface EjectedParticle {
  pos: [number, number, number];
  vel: [number, number, number];
  size: number;
  type: "energy" | "city" | "person" | "vehicle" | "element" | "memory";
  color: Color;
}

function ExplosionParticles({ active, progress }: { active: boolean; progress: number }) {
  const groupRef = useRef<Group>(null);

  const particles = useMemo(() => {
    const pts: EjectedParticle[] = [];

    // Energy particles (60)
    for (let i = 0; i < 60; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 2 + Math.random() * 8;
      pts.push({
        pos: [Math.sin(phi) * Math.cos(theta) * 0.5, Math.sin(phi) * Math.sin(theta) * 0.5, Math.cos(phi) * 0.5],
        vel: [Math.sin(phi) * Math.cos(theta) * speed, Math.sin(phi) * Math.sin(theta) * speed, Math.cos(phi) * speed],
        size: 0.02 + Math.random() * 0.04,
        type: "energy",
        color: new Color(1.0, 0.6 + Math.random() * 0.4, 0.2),
      });
    }

    // City fragments (20) — larger, rectangular
    for (let i = 0; i < 20; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 1.5 + Math.random() * 5;
      pts.push({
        pos: [Math.sin(phi) * Math.cos(theta) * 0.8, Math.sin(phi) * Math.sin(theta) * 0.8, Math.cos(phi) * 0.8],
        vel: [Math.sin(phi) * Math.cos(theta) * speed, Math.sin(phi) * Math.sin(theta) * speed, Math.cos(phi) * speed],
        size: 0.04 + Math.random() * 0.08,
        type: "city",
        color: new Color(0.5, 0.6, 0.8),
      });
    }

    // People silhouettes (15) — small capsules
    for (let i = 0; i < 15; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 2 + Math.random() * 6;
      pts.push({
        pos: [Math.sin(phi) * Math.cos(theta) * 0.6, Math.sin(phi) * Math.sin(theta) * 0.6, Math.cos(phi) * 0.6],
        vel: [Math.sin(phi) * Math.cos(theta) * speed, Math.sin(phi) * Math.sin(theta) * speed, Math.cos(phi) * speed],
        size: 0.015,
        type: "person",
        color: new Color(0.9, 0.85, 0.8),
      });
    }

    // Vehicles (10)
    for (let i = 0; i < 10; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 3 + Math.random() * 7;
      pts.push({
        pos: [Math.sin(phi) * Math.cos(theta) * 0.7, Math.sin(phi) * Math.sin(theta) * 0.7, Math.cos(phi) * 0.7],
        vel: [Math.sin(phi) * Math.cos(theta) * speed, Math.sin(phi) * Math.sin(theta) * speed, Math.cos(phi) * speed],
        size: 0.025,
        type: "vehicle",
        color: new Color(1.0, 0.9, 0.6),
      });
    }

    // Element streams (30) — water, minerals, atmosphere
    for (let i = 0; i < 30; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 4 + Math.random() * 10;
      pts.push({
        pos: [Math.sin(phi) * Math.cos(theta) * 0.4, Math.sin(phi) * Math.sin(theta) * 0.4, Math.cos(phi) * 0.4],
        vel: [Math.sin(phi) * Math.cos(theta) * speed, Math.sin(phi) * Math.sin(theta) * speed, Math.cos(phi) * speed],
        size: 0.01 + Math.random() * 0.03,
        type: "element",
        color: new Color(0.3 + Math.random() * 0.5, 0.5 + Math.random() * 0.5, 0.8 + Math.random() * 0.2),
      });
    }

    // Memory/knowledge (15) — glowing data streams
    for (let i = 0; i < 15; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 1 + Math.random() * 4;
      pts.push({
        pos: [Math.sin(phi) * Math.cos(theta) * 0.3, Math.sin(phi) * Math.sin(theta) * 0.3, Math.cos(phi) * 0.3],
        vel: [Math.sin(phi) * Math.cos(theta) * speed, Math.sin(phi) * Math.sin(theta) * speed, Math.cos(phi) * speed],
        size: 0.015,
        type: "memory",
        color: new Color(0.6, 0.8, 1.0),
      });
    }

    return pts;
  }, []);

  useFrame(() => {
    if (!groupRef.current || !active) return;
    const t = progress;
    groupRef.current.children.forEach((child, i) => {
      if (i >= particles.length) return;
      const p = particles[i];
      const mesh = child as Mesh;
      mesh.position.set(
        p.pos[0] + p.vel[0] * t,
        p.pos[1] + p.vel[1] * t,
        p.pos[2] + p.vel[2] * t,
      );
      const fade = Math.max(0, 1 - t * 1.5);
      const scale = fade * p.size * 10;
      mesh.scale.setScalar(scale);
      (mesh.material as any).opacity = fade * 0.8;
    });
  });

  if (!active) return null;

  return (
    <group ref={groupRef}>
      {particles.map((p, i) => (
        <mesh key={i} position={p.pos}>
          {p.type === "city" ? (
            <boxGeometry args={[p.size, p.size * 1.5, p.size]} />
          ) : p.type === "person" ? (
            <sphereGeometry args={[p.size, 4, 4]} />
          ) : p.type === "vehicle" ? (
            <boxGeometry args={[p.size * 2, p.size * 0.5, p.size]} />
          ) : (
            <sphereGeometry args={[p.size, 4, 4]} />
          )}
          <meshBasicMaterial
            color={p.color}
            transparent
            opacity={0.8}
            blending={p.type === "memory" ? AdditiveBlending : undefined}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}

// ── Shockwave ring ──

function ShockwaveRing({ active, progress }: { active: boolean; progress: number }) {
  const ref = useRef<Mesh>(null);

  useFrame(() => {
    if (!ref.current || !active) return;
    const scale = progress * 15;
    ref.current.scale.setScalar(scale);
    (ref.current.material as any).opacity = Math.max(0, 0.6 - progress * 0.8);
  });

  if (!active) return null;

  return (
    <mesh ref={ref} renderOrder={200}>
      <ringGeometry args={[0.9, 1.0, 64]} />
      <meshBasicMaterial
        color={new Color(1.0, 0.8, 0.4)}
        transparent
        opacity={0.6}
        side={DoubleSide}
        depthWrite={false}
        blending={AdditiveBlending}
      />
    </mesh>
  );
}

// ── HIGH-QUALITY EARTH PLANET ──

export function TestPlanet({
  center = [0, 1.15, 0],
  scale = 1,
  secondary = false,
}: {
  /** World position of the Earth centre. */
  center?: [number, number, number];
  /** Extra scale on top of the lifecycle scale (secondary Earth is small). */
  scale?: number;
  /** Secondary Earth: keeps the surface and adds Eagle Eye 3D, skips LOD/civ. */
  secondary?: boolean;
} = {}) {
  const groupRef = useRef<Group>(null);
  const surfaceRef = useRef<Mesh>(null);
  const cloudsRef = useRef<Mesh>(null);
  const atmosphereRef = useRef<Mesh>(null);
  const cityLightsRef = useRef<Mesh>(null);
  const nightGlowRef = useRef<Mesh>(null);

  const [phase, setPhase] = useState<WorldPhaseType>(() =>
    WorldLifecycle.getInstance().getState().phase
  );
  const [progress, setProgress] = useState(0);

  /*
   * The lifecycle ticks every 100 ms and hands subscribers a fresh snapshot.
   *
   * This used to copy BOTH fields into state on every emit, so the planet —
   * and every civilization layer under it, and the LOD patch and the country
   * boundaries — re-rendered ten times a second for a phase that changes
   * about once a minute and a progress value that only matters while the
   * world is forming or collapsing.
   *
   * Phase is always taken (it gates whole layers). Progress is quantised to
   * ~4% steps and only while something reads it; React bails out when the
   * value is identical, so a stable phase now costs this subtree nothing at
   * all.
   */
  const view = useRef<LifecycleView>({ phase, progress });
  useEffect(() => {
    return WorldLifecycle.getInstance().subscribe((state) => {
      const next = lifecycleView(state.phase, state.phaseProgress, view.current);
      // Same object: nothing visible moved, so nothing is set and React is
      // not asked to re-render this subtree. See ./lifecycleView.
      if (next === view.current) return;
      view.current = next;
      setPhase(next.phase);
      setProgress(next.progress);
    });
  }, []);

  // Procedural textures: usable at once, filled in off the main thread
  // (see ./planetTextureSource — this was 1.8 s of synchronous boot work).
  const low = phoneBudgetActive();
  const texSize = low ? 512 : 1024;
  // A secondary Earth is small on screen: a lighter sphere keeps the phone
  // triangle budget and reads smoothly at ~70-150 px.
  const surfaceSegments = secondary && low ? 16 : low ? 24 : 64;
  const shellSegments = secondary && low ? 12 : low ? 16 : 48;
  const lightSegments = secondary && low ? 12 : low ? 16 : 48;
  const surfaceTexture = useMemo(() => createPlanetTexture("earth", texSize, "rgb(15,60,120)"), [texSize]);
  const cloudTexture = useMemo(() => createPlanetTexture("clouds", texSize), [texSize]);
  const cityLightsTexture = useMemo(() => createPlanetTexture("cityLights", texSize), [texSize]);
  useEffect(() => () => {
    surfaceTexture.dispose();
    cloudTexture.dispose();
    cityLightsTexture.dispose();
  }, [surfaceTexture, cloudTexture, cityLightsTexture]);

  // Phase-driven values
  const isRebirth = phase === WorldPhase.REBIRTH;
  const isCollapse = phase === WorldPhase.COLLAPSE;
  const isSunset = phase === WorldPhase.SUNSET;
  const isExplosion = phase === WorldPhase.REBIRTH && progress > 0.3 && progress < 0.8;

  // Planet scale (grows during formation, shrinks during collapse)
  const planetScale = useMemo(() => {
    switch (phase) {
      case WorldPhase.CORE_SEED: return 0.6;
      case WorldPhase.FORMATION: return 0.6 + progress * 0.4;
      case WorldPhase.EXPANSION: return 0.9 + progress * 0.15;
      case WorldPhase.PLANET:
      case WorldPhase.LIFE:
      case WorldPhase.MIND:
      case WorldPhase.FULL_WORLD:
      case WorldPhase.SUNSET:
        return 1.05;
      case WorldPhase.COLLAPSE:
        return 1.05 * (1 - progress * 0.5);
      case WorldPhase.REBIRTH:
        return 0.5 + Math.sin(progress * Math.PI * 3) * 0.3;
      default: return 0.6;
    }
  }, [phase, progress]);

  // The secondary Eagle Eye Earth keeps a steady size: the lifecycle's
  // formation/collapse breathing stays on the primary core world, while the
  // small Earth's zoom frame, markers and traffic must not shrink or balloon
  // between phases (its on-screen radius stays ~55 px in world view).
  const lifeScale = secondary ? 1.05 : planetScale;

  // Surface visibility
  const surfaceOpacity = phase === WorldPhase.REBIRTH ? 0.3 : 1.0;

  // Atmosphere
  const atmosphereOpacity = (() => {
    if (phase === WorldPhase.CORE_SEED) return 0.12;
    if (phase === WorldPhase.FORMATION) return 0.12 + progress * 0.08;
    if (isCollapse) return 0.15 * (1 - progress);
    if (isSunset) return 0.15 + progress * 0.08;
    if (isRebirth) return 0.05;
    return 0.12;
  })();

  // Sunset warm color
  const atmosphereColor = isSunset
    ? new Color(1.0, 0.5 + progress * 0.3, 0.2 + progress * 0.1)
    : isRebirth
      ? new Color(0.8, 0.9, 1.0)
      : new Color(0.3, 0.6, 1.0);

  // Clouds
  const showClouds = phase !== WorldPhase.REBIRTH;
  const cloudOpacity = isCollapse ? 0.35 * (1 - progress) : 0.5;

  // City lights
  const showCityLights = phase === WorldPhase.FULL_WORLD || phase === WorldPhase.SUNSET ||
    (phase === WorldPhase.MIND && progress > 0.5);

  // Night glow
  const showNightGlow = showCityLights;

  // Civilization visibility
  const showCivilization = phase === WorldPhase.FULL_WORLD || phase === WorldPhase.SUNSET;
  const showPopulation = phase === WorldPhase.LIFE || phase === WorldPhase.MIND || showCivilization;
  const showVehicles = showCivilization;
  const showWeather = phase === WorldPhase.LIFE || phase === WorldPhase.MIND || showCivilization;
  const showFloatingCities = showCivilization;
  const civilizationOpacity = isCollapse ? (1 - progress) : 1.0;

  // Screen-safe placement for the secondary Earth. The phone dock ("Your
  // workspace" pill, composer, avatar) and the top readout leave a band the
  // whole globe must stay inside; the ambient camera drift and the zoom
  // flight would otherwise carry it behind that fixed UI or clip it at the
  // edge. Each frame the disc centre is clamped to the free band and the
  // world position is nudged along the camera axes, so the Earth stays a 3D
  // object beside the core but is never cut by the pill or the composer.
  const safeRef = useRef<Group>(null);
  const safeObstacles = useRef<{ at: number; rect: EarthSafeRect | null }>({ at: -1, rect: null });
  const safeScratch = useMemo(
    () => ({
      base: new Vector3(),
      edge: new Vector3(),
      ndc: new Vector3(),
      target: new Vector3(),
      right: new Vector3(),
      up: new Vector3(),
      local: new Vector3(),
      coreLocal: new Vector3(),
    }),
    [],
  );
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);

  // Rotation
  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.06;
      if (cloudsRef.current) cloudsRef.current.rotation.y += delta * 0.012;
    }
    const g = safeRef.current;
    if (!secondary || !g || !g.parent) return;
    const parent = g.parent;
    const nowMs = typeof performance !== "undefined" ? performance.now() : 0;
    const cache = safeObstacles.current;
    if (cache.rect === null || nowMs - cache.at > 500) {
      cache.at = nowMs;
      const readout = document.querySelector('[data-testid="eagle-eye-readout"]')?.getBoundingClientRect();
      const caption = document.querySelector('[data-testid="eagle-eye-earth-status"]')?.getBoundingClientRect();
      const pill = document.querySelector('[data-workspace-pill]')?.getBoundingClientRect();
      const input = document.querySelector("textarea")?.getBoundingClientRect();
      cache.rect = earthSafeRect({
        width: size.width,
        height: size.height,
        readoutBottom: readout ? readout.bottom : 0,
        captionBottom: caption ? caption.bottom : 0,
        pillTop: pill && pill.height > 0 ? pill.top : undefined,
        inputTop: input && input.height > 0 ? input.top : undefined,
      });
    }
    const rect = cache.rect;
    if (!rect) return;
    const s = safeScratch;
    parent.updateWorldMatrix(true, false);
    // Work from where the Earth IS (not the base centre): every correction is
    // a small move from the current position, so no frame can overshoot and
    // send the globe flying off screen.
    s.base.copy(g.position);
    parent.localToWorld(s.base);
    const k = 1 - Math.exp(-10 * Math.max(0.001, delta));
    s.ndc.copy(s.base).applyMatrix4(camera.matrixWorldInverse);
    const camDepth = -s.ndc.z;
    if (camDepth > 0.05 && size.width > 0 && size.height > 0) {
      const worldRadius = 2.0 * scale * lifeScale;
      s.right.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
      s.up.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
      s.ndc.copy(s.base).project(camera);
      let px = (s.ndc.x * 0.5 + 0.5) * size.width;
      let py = (-s.ndc.y * 0.5 + 0.5) * size.height;
      s.edge.copy(s.base).addScaledVector(s.right, worldRadius).project(camera);
      const ex = (s.edge.x * 0.5 + 0.5) * size.width;
      const ey = (-s.edge.y * 0.5 + 0.5) * size.height;
      let rPx = Math.hypot(ex - px, ey - py);
      // Project the primary core so the Earth can stay beside it, not behind it.
      s.coreLocal.set(0, 1.15, 0);
      parent.localToWorld(s.coreLocal);
      s.ndc.copy(s.coreLocal).applyMatrix4(camera.matrixWorldInverse);
      const coreDepth = -s.ndc.z;
      let core: { x: number; y: number; r: number } | undefined;
      if (coreDepth > 0.05) {
        s.ndc.copy(s.coreLocal).project(camera);
        const coreX = (s.ndc.x * 0.5 + 0.5) * size.width;
        const coreY = (-s.ndc.y * 0.5 + 0.5) * size.height;
        s.edge.copy(s.coreLocal).addScaledVector(s.right, 0.9).project(camera);
        const coreEx = (s.edge.x * 0.5 + 0.5) * size.width;
        const coreEy = (-s.edge.y * 0.5 + 0.5) * size.height;
        core = { x: coreX, y: coreY, r: Math.hypot(coreEx - coreX, coreEy - coreY) };
      }
      const zoomed = camDepth / Math.max(0.0001, worldRadius) < 11;
      // Zoomed in, the globe can outgrow the free band when the lifecycle
      // scale grows while the camera holds still. Ease the Earth back along
      // the camera's line of sight until the whole disc fits the band, so it
      // is never clipped by the viewport or covered by the dock/caption.
      if (zoomed && !cameraFlightActive()) {
        const maxR = Math.max(1, Math.min((rect.right - rect.left) / 2, (rect.bottom - rect.top) / 2));
        if (rPx > maxR) {
          const grow = Math.min(2, rPx / maxR);
          s.base.sub(camera.position).multiplyScalar(grow).add(camera.position);
          s.ndc.copy(s.base).project(camera);
          px = (s.ndc.x * 0.5 + 0.5) * size.width;
          py = (-s.ndc.y * 0.5 + 0.5) * size.height;
          s.edge.copy(s.base).addScaledVector(s.right, worldRadius).project(camera);
          const rx = (s.edge.x * 0.5 + 0.5) * size.width;
          const ry = (-s.edge.y * 0.5 + 0.5) * size.height;
          rPx = Math.hypot(rx - px, ry - py);
        }
      }
      const [tx, ty] = placeEarthDisc(px, py, rPx, rect, core, zoomed);
      // Move the world point so its projection lands on the target pixel.
      // Pixels → world at the Earth's camera-space depth (camDepth, not NDC z).
      const fov = (camera as unknown as { fov?: number }).fov ?? 50;
      const worldPerPx = (camDepth * 2 * Math.tan((fov * Math.PI) / 360)) / Math.max(1, size.height);
      const clampPx = Math.max(size.width, size.height) * 0.5;
      const dx = Math.max(-clampPx, Math.min(clampPx, tx - px));
      const dy = Math.max(-clampPx, Math.min(clampPx, ty - py));
      s.target
        .copy(s.base)
        .addScaledVector(s.right, dx * worldPerPx)
        .addScaledVector(s.up, -dy * worldPerPx);
      parent.worldToLocal(s.target);
      g.position.lerp(s.target, k);
      return;
    }
    // Behind the camera or degenerate: come back to the base slot.
    g.position.lerp(s.local.set(center[0], center[1], center[2]), k);
  });

  return (
    <group ref={safeRef} position={center} userData={{ __earthBase: center }}>
      {/* Main planet group (scales with lifecycle) */}
      <group ref={groupRef} scale={[lifeScale * scale, lifeScale * scale, lifeScale * scale]}>
        {/* Surface sphere with procedural Earth texture */}
        {/*
          Segment counts are a MEASURED cost, not a taste.

          At 384x661 the world was drawing 228k triangles and 147 calls for
          about 1 fps on a software renderer. This planet alone was the bulk of
          it: 128x128 (32k tris) surface plus two 96x96 shells (18k each) for a
          sphere that fills a few hundred pixels. 64/48 keeps the silhouette
          and the terminator smooth at every camera distance the scene uses and
          removes roughly three quarters of that geometry.
        */}
        <mesh
          ref={surfaceRef}
          renderOrder={150}
          onClick={
            secondary
              ? (event) => {
                  event.stopPropagation();
                  window.dispatchEvent(new Event("eagle-eye-fly-earth"));
                }
              : undefined
          }
          onPointerOver={
            secondary
              ? () => {
                  document.body.style.cursor = "pointer";
                }
              : undefined
          }
          onPointerOut={
            secondary
              ? () => {
                  document.body.style.cursor = "default";
                }
              : undefined
          }
        >
          <sphereGeometry args={[2.0, surfaceSegments, surfaceSegments]} />
          <meshStandardMaterial
            map={surfaceTexture}
            emissive={isSunset ? new Color(0.4, 0.15, 0.05) : new Color(0x050a15)}
            emissiveIntensity={isSunset ? 0.15 + progress * 0.1 : 0.05}
            metalness={0.1}
            roughness={0.7}
            transparent={surfaceOpacity < 1}
            opacity={surfaceOpacity}
          />
        </mesh>

        {/* Cloud sphere */}
        {showClouds && (
          <mesh ref={cloudsRef} renderOrder={152}>
            <sphereGeometry args={[2.03, shellSegments, shellSegments]} />
            <meshStandardMaterial
              map={cloudTexture}
              transparent
              opacity={cloudOpacity}
              depthWrite={false}
              side={DoubleSide}
            />
          </mesh>
        )}

        {/* City lights (visible on dark side) */}
        {showCityLights && (
          <mesh ref={cityLightsRef} renderOrder={153}>
            <sphereGeometry args={[2.01, lightSegments, lightSegments]} />
            <meshBasicMaterial
              map={cityLightsTexture}
              transparent
              opacity={0.8}
              depthWrite={false}
              blending={AdditiveBlending}
            />
          </mesh>
        )}

        {/* Night-side warm glow */}
        {showNightGlow && (
          <mesh ref={nightGlowRef} renderOrder={154}>
            <sphereGeometry args={[2.06, secondary && low ? 10 : low ? 12 : 32, secondary && low ? 10 : low ? 12 : 32]} />
            <meshBasicMaterial
              color={new Color(0.8, 0.5, 0.2)}
              transparent
              opacity={0.04}
              depthWrite={false}
              blending={AdditiveBlending}
            />
          </mesh>
        )}

        {/* Atmosphere (rim glow) */}
        <mesh ref={atmosphereRef} renderOrder={160}>
          <sphereGeometry args={[2.2, secondary && low ? 12 : low ? 16 : 40, secondary && low ? 12 : low ? 16 : 40]} />
          <meshBasicMaterial
            color={atmosphereColor}
            transparent
            opacity={atmosphereOpacity}
            side={DoubleSide}
            depthWrite={false}
            blending={AdditiveBlending}
          />
        </mesh>

        {/* Rebirth flash */}
        {isRebirth && (
          <mesh renderOrder={170}>
            <sphereGeometry args={[3.0, 24, 24]} />
            <meshBasicMaterial
              color={new Color(1.0, 0.9, 0.7)}
              transparent
              opacity={0.4 + Math.sin(progress * Math.PI * 8) * 0.3}
              depthWrite={false}
              blending={AdditiveBlending}
            />
          </mesh>
        )}

        {/* ── CIVILIZATION LAYERS ──
            Phone budget: these add ~1,300 meshes and ~250k triangles for
            detail sub-pixel at phone size. The planet surface, clouds,
            atmosphere and city lights stay; the tiny civilization meshes do
            not mount on a phone-sized measured device. */}
        {!low && !secondary && (
          <>
            {/* 3D Cities (buildings on surface) */}
            <PlanetCities
              visible={showCivilization}
              planetRadius={2.0}
              opacity={civilizationOpacity}
            />

            {/* Population (people dots) */}
            <PlanetPopulation
              visible={showPopulation}
              planetRadius={2.0}
              opacity={isCollapse ? 0.4 : 0.7}
            />

            {/* Vehicles (moving dots) */}
            <PlanetVehicles
              visible={showVehicles}
              planetRadius={2.0}
              opacity={civilizationOpacity * 0.8}
            />

            {/* Weather systems */}
            <PlanetWeather
              visible={showWeather}
              planetRadius={2.0}
              opacity={civilizationOpacity * 0.6}
            />

            {/* Floating cities above planet */}
            <PlanetFloatingCities
              visible={showFloatingCities}
              planetRadius={2.0}
              opacity={civilizationOpacity * 0.9}
            />

            {/* Atlantis — fixed discoverable underwater city on the surface */}
            <AtlantisWorld />
          </>
        )}

        {/* Eagle Eye on the secondary Earth: 3D activity markers, links,
            planes and ships moving along real routes. Same canvas, same
            camera, no new context. */}
        {secondary && <EagleEyeEarth3D radius={2.0} />}
      </group>

      {/* Camera-facing surface patch — streams biome/street LOD as you zoom in */}
      {!low && !secondary && <PlanetSurfaceLOD />}

      {/* Real country border lines (streamed GeoJSON) at planet/continent scale */}
      {!low && !secondary && <CountryBoundaryLayer />}

      {/* Blue depth haze when the camera dives below the ocean surface */}
      {!secondary && <UnderwaterEffect />}

      {/* Explosion effects (outside planet group, don't scale with it) */}
      <ExplosionParticles active={isExplosion} progress={(progress - 0.3) / 0.5} />
      <ShockwaveRing active={isExplosion} progress={(progress - 0.3) / 0.5} />

      {/* Directional sunlight from the upper front-right keeps the camera-facing
          hemisphere clearly lit as the Earth (day side) while the far side stays
          dark for city lights and night glow. */}
      <directionalLight position={[6, 5, 8]} intensity={2.8} color="#fff4e6" />
      {/* The secondary Earth is small and off to the side: a soft fill from the
          viewer side keeps its oceans and continents readable at world view. */}
      {secondary ? <directionalLight position={[-2, 3, 4]} intensity={1.7} color="#dbeafe" /> : null}
      <ambientLight intensity={secondary ? 0.42 : isSunset ? 0.24 : 0.22} color="#4f78b8" />
    </group>
  );
}

// ── Phase Test Buttons (collapsible) ──

const PHASE_BUTTONS: { label: string; phase: WorldPhaseType }[] = [
  { label: "◉ CORE", phase: WorldPhase.CORE_SEED },
  { label: "✦ FORM", phase: WorldPhase.FORMATION },
  { label: "✧ EXPAND", phase: WorldPhase.EXPANSION },
  { label: "🌍 PLANET", phase: WorldPhase.PLANET },
  { label: "🌿 LIFE", phase: WorldPhase.LIFE },
  { label: "🧠 MIND", phase: WorldPhase.MIND },
  { label: "🌐 WORLD", phase: WorldPhase.FULL_WORLD },
  { label: "🌅 SUNSET", phase: WorldPhase.SUNSET },
  { label: "⊗ COLLAPSE", phase: WorldPhase.COLLAPSE },
  { label: "💥 REBIRTH", phase: WorldPhase.REBIRTH },
];

export function PhaseTestButtons() {
  const lifecycle = WorldLifecycle.getInstance();
  const [phase, setPhase] = useState<WorldPhaseType>(() => lifecycle.getState().phase);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    return lifecycle.subscribe((s) => setPhase(s.phase));
  }, []);

  const forcePhase = (p: WorldPhaseType) => {
    try {
      lifecycle.pause();
      lifecycle.advanceToPhase(p);
    } catch (err) {
      console.error("[PhaseTest] Failed:", err);
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        top: 8,
        left: 8,
        zIndex: 9999,
        fontFamily: "system-ui, sans-serif",
        fontSize: 11,
        pointerEvents: "auto",
      }}
    >
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        style={{
          background: "rgba(8,16,32,0.85)",
          color: "#7dd3fc",
          border: "1px solid rgba(125,211,252,0.3)",
          borderRadius: 6,
          padding: "5px 10px",
          cursor: "pointer",
          fontSize: 11,
          fontFamily: "inherit",
          backdropFilter: "blur(8px)",
        }}
      >
        {expanded ? "▾ PHASE" : "▸ " + phase.replace("_", " ").toUpperCase()}
      </button>

      {expanded && (
        <div
          style={{
            marginTop: 4,
            background: "rgba(8,16,32,0.92)",
            border: "1px solid rgba(125,211,252,0.2)",
            borderRadius: 6,
            padding: 6,
            display: "flex",
            flexDirection: "column",
            gap: 3,
            backdropFilter: "blur(12px)",
          }}
        >
          {PHASE_BUTTONS.map((btn) => (
            <button
              key={btn.phase}
              type="button"
              onClick={() => forcePhase(btn.phase)}
              style={{
                background: phase === btn.phase ? "rgba(125,211,252,0.15)" : "transparent",
                color: phase === btn.phase ? "#7dd3fc" : "rgba(200,220,240,0.6)",
                border: `1px solid ${phase === btn.phase ? "rgba(125,211,252,0.4)" : "transparent"}`,
                borderRadius: 4,
                padding: "4px 8px",
                cursor: "pointer",
                fontSize: 10,
                fontFamily: "inherit",
                textAlign: "left",
              }}
            >
              {btn.label}
            </button>
          ))}
          <div style={{ color: "rgba(148,163,184,0.5)", fontSize: 9, marginTop: 2 }}>
            Lifecycle paused. Click a phase.
          </div>
        </div>
      )}
    </div>
  );
}
