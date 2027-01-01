/**
 * ==========================================================
 * LÉLU — LIVING REGIONS (3D, inside the existing Cosmos scene)
 *
 * Draws the simulated regions the agent society founds and builds. Every
 * planet, structure and storm comes from the server's saved world, placed
 * by the same functions the simulation uses (core/society/livingCosmos).
 * The scene animates only between two saved ticks; what exists, what is
 * damaged and what the weather is are never decided here.
 *
 * Budget: one instanced mesh per structure shape and region, one
 * light at the star you are visiting, no shadows, labels only near the camera. `lean` (phones, software
 * rendering) drops the weather particles and the glow shells.
 * ==========================================================
 */

import { memo, useEffect, useMemo, useRef, useState, type JSX } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { AdditiveBlending, Color, Object3D, Vector3, type Group, type InstancedMesh, type Mesh, type Points } from "three";
import { hash32, planetPosition, structurePosition, type StructureKind, type Terrain, type WeatherKind } from "../../../../core/society/livingCosmos";
import type { RegionView, SocietyView } from "../../../../core/society/view";
import { syncCosmosMap } from "../../../../core/cosmos/CosmosLiveMap";
import { ROOMS_Z_OFFSET } from "../../../../core/cosmos/roomHazards";
import WorldLabelGuard from "../worldLabelGuard";
import { useSociety } from "./useSociety";
import { visitRegion } from "./visitRegion";

/** Beyond this a region is drawn as its star and planets only. */
const NEAR = 60;

const SHAPE: Record<StructureKind, JSX.Element> = {
  beacon: <coneGeometry args={[0.16, 0.8, 6]} />,
  habitat: <dodecahedronGeometry args={[0.3, 0]} />,
  garden: <torusKnotGeometry args={[0.2, 0.06, 40, 6]} />,
  observatory: <capsuleGeometry args={[0.16, 0.4, 4, 10]} />,
  bridge: <torusGeometry args={[0.42, 0.05, 6, 24, Math.PI]} />,
  shield: <icosahedronGeometry args={[0.36, 1]} />,
  monument: <octahedronGeometry args={[0.38, 0]} />,
  canopy: <sphereGeometry args={[0.36, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />,
};

const TERRAIN: Record<Terrain, { saturation: number; light: number; roughness: number; metalness: number }> = {
  rock: { saturation: 0.25, light: 0.42, roughness: 0.95, metalness: 0.05 },
  ocean: { saturation: 0.7, light: 0.42, roughness: 0.25, metalness: 0.2 },
  ice: { saturation: 0.35, light: 0.78, roughness: 0.3, metalness: 0.1 },
  gas: { saturation: 0.55, light: 0.6, roughness: 0.8, metalness: 0 },
  verdant: { saturation: 0.55, light: 0.4, roughness: 0.85, metalness: 0 },
  crystal: { saturation: 0.75, light: 0.62, roughness: 0.12, metalness: 0.5 },
};

const STORM: Record<Exclude<WeatherKind, "calm">, { colour: string; speed: number }> = {
  "solar-wind": { colour: "#fde68a", speed: 0.5 },
  "ion-storm": { colour: "#a78bfa", speed: 1.6 },
  "meteor-shower": { colour: "#fb923c", speed: 2.4 },
  aurora: { colour: "#6ee7b7", speed: 0.25 },
  "stellar-rain": { colour: "#7dd3fc", speed: 1.1 },
};

/** Simulated time between two readings, so orbits glide instead of stepping. */
function useTick(view: SocietyView | null): () => number {
  const seen = useRef({ tick: 0, at: 0, every: 10_000 });
  useEffect(() => {
    if (view) seen.current = { tick: view.cosmos.tick, at: Date.now(), every: view.simEveryMs };
  }, [view]);
  return () => {
    const { tick, at, every } = seen.current;
    // Never more than one poll ahead: if the server falls silent, the region holds still.
    return tick + Math.min(6_000, Date.now() - at) / every;
  };
}

function Structures({ region, kind, tick }: { region: RegionView; kind: StructureKind; tick: () => number }) {
  const mesh = useRef<InstancedMesh>(null);
  const mine = useMemo(() => region.structures.filter((s) => s.kind === kind), [region.structures, kind]);
  const helper = useMemo(() => new Object3D(), []);
  useEffect(() => {
    // Damage is visible: colour drains and darkens as integrity falls.
    mine.forEach((s, i) => mesh.current?.setColorAt(i, new Color().setHSL(s.hue / 360, 0.25 + s.integrity * 0.6, 0.18 + s.integrity * 0.42)));
    if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, [mine]);
  useFrame(({ clock }) => {
    if (!mesh.current) return;
    const now = tick();
    mine.forEach((s, i) => {
      const [x, y, z] = structurePosition(region, s, now);
      helper.position.set(x, y, z);
      // A sound structure turns; a broken one hangs tilted and still.
      const broken = s.integrity < 0.55;
      helper.rotation.set(broken ? 0.7 : 0, broken ? i : clock.elapsedTime * 0.2 + i, broken ? 0.4 : 0);
      helper.scale.setScalar(s.scale);
      helper.updateMatrix();
      mesh.current!.setMatrixAt(i, helper.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, mine.length]} frustumCulled={false}>
      {SHAPE[kind]}
      <meshStandardMaterial roughness={0.35} metalness={0.45} emissive="#ffffff" emissiveIntensity={0.08} />
    </instancedMesh>
  );
}

function Planets({ region, tick }: { region: RegionView; tick: () => number }) {
  const refs = useRef<Array<Mesh | null>>([]);
  useFrame(() => {
    const now = tick();
    region.planets.forEach((p, i) => refs.current[i]?.position.set(...planetPosition(p, now)));
  });
  return (
    <>
      {region.planets.map((p, i) => {
        const t = TERRAIN[p.terrain];
        // A living world greens as its plants spread.
        const colour = new Color().setHSL(p.hue / 360, t.saturation, t.light).lerp(new Color("#4ade80"), p.terrain === "gas" ? 0 : Math.min(0.55, region.ecosystem.flora));
        return (
          <mesh key={p.id} ref={(m) => void (refs.current[i] = m)}>
            {p.terrain === "crystal" ? <icosahedronGeometry args={[p.size, 1]} /> : <sphereGeometry args={[p.size, 24, 16]} />}
            <meshStandardMaterial color={colour} roughness={t.roughness} metalness={t.metalness} flatShading={p.terrain === "crystal" || p.terrain === "rock"} emissive={colour} emissiveIntensity={0.22} />
          </mesh>
        );
      })}
      {region.planets.map((p) => (
        <mesh key={`${p.id}-orbit`} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[p.orbit, 0.012, 4, 80]} />
          <meshBasicMaterial color={`hsl(${region.accent}, 70%, 65%)`} transparent opacity={0.28} depthWrite={false} />
        </mesh>
      ))}
    </>
  );
}

function Weather({ region }: { region: RegionView }) {
  const points = useRef<Points>(null);
  const { kind, intensity } = region.weather;
  const positions = useMemo(() => {
    const out = new Float32Array(160 * 3);
    for (let i = 0; i < out.length; i += 1) out[i] = ((hash32(region.seed, i) % 1000) / 1000 - 0.5) * (i % 3 === 1 ? 9 : 17);
    return out;
  }, [region.seed]);
  useFrame((_, delta) => {
    if (points.current && kind !== "calm") points.current.rotation.y += delta * STORM[kind].speed * 0.4;
  });
  if (kind === "calm") return null;
  return (
    <points ref={points}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color={STORM[kind].colour} size={0.13} transparent opacity={0.25 + intensity * 0.55} blending={AdditiveBlending} depthWrite={false} />
    </points>
  );
}

/** Who is at work here now: only agents whose current work names this region. */
function Visitors({ region, view }: { region: RegionView; view: SocietyView }) {
  const here = view.agents.flatMap((a) => {
    const work = a.current && view.work.find((w) => w.id === a.current!.id);
    return work && work.regionId === region.id ? [{ key: a.key, name: a.name, title: work.title }] : [];
  });
  const group = useRef<Group>(null);
  useFrame(({ clock }) => {
    if (group.current) group.current.rotation.y = clock.elapsedTime * 0.15;
  });
  return (
    <group ref={group}>
      {here.map((v, i) => {
        const angle = (i / Math.max(1, here.length)) * Math.PI * 2;
        return (
          <group key={v.key} position={[Math.cos(angle) * 3, 2.4, Math.sin(angle) * 3]}>
            <mesh>
              <sphereGeometry args={[0.16, 12, 12]} />
              <meshBasicMaterial color="#a7f3d0" />
            </mesh>
            <Html center distanceFactor={16} position={[0, 0.5, 0]} style={{ pointerEvents: "none" }}>
              <WorldLabelGuard>
                <div data-region-visitor={v.key} style={{ color: "#d1fae5", font: "600 11px system-ui", whiteSpace: "nowrap", textShadow: "0 0 8px #000" }}>
                  {v.name}: {v.title}
                </div>
              </WorldLabelGuard>
            </Html>
          </group>
        );
      })}
    </group>
  );
}

const Region = memo(function Region({ region, view, tick, lean }: { region: RegionView; view: SocietyView; tick: () => number; lean: boolean }) {
  const [near, setNear] = useState(false);
  const centre = useMemo(() => new Vector3(region.position[0], region.position[1], region.position[2] + ROOMS_Z_OFFSET), [region.position]);
  useFrame(({ camera }) => {
    const is = camera.position.distanceTo(centre) < NEAR;
    if (is !== near) setNear(is);
  });
  const star = `hsl(${region.star.hue}, 85%, 68%)`;
  const kinds = useMemo(() => [...new Set(region.structures.map((s) => s.kind))], [region.structures]);
  return (
    <group position={centre} name={`region-${region.id}`}>
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          visitRegion(region);
        }}
      >
        <sphereGeometry args={[region.star.size, 24, 16]} />
        <meshBasicMaterial color={star} />
      </mesh>
      {lean ? null : (
        <mesh>
          <sphereGeometry args={[region.star.size * 1.5, 16, 12]} />
          <meshBasicMaterial color={star} transparent opacity={0.1 + region.star.luminosity * 0.1} blending={AdditiveBlending} depthWrite={false} />
        </mesh>
      )}
      <Planets region={region} tick={tick} />
      {near ? (
        <>
          <pointLight color={star} intensity={40 * region.star.luminosity} distance={16} decay={1.6} />
          {kinds.map((k) => <Structures key={`${k}-${region.structures.filter((s) => s.kind === k).length}`} region={region} kind={k} tick={tick} />)}
          {lean ? null : <Weather region={region} />}
          <Visitors region={region} view={view} />
        </>
      ) : null}
      {near ? (
        <Html center distanceFactor={22} position={[0, region.star.size + 1, 0]} style={{ pointerEvents: "none" }}>
          <WorldLabelGuard>
            <div data-living-region={region.id} style={{ color: star, font: "700 12px system-ui", whiteSpace: "nowrap", textShadow: "0 0 10px #000" }}>
              {region.name}
            </div>
          </WorldLabelGuard>
        </Html>
      ) : null}
    </group>
  );
});

export default function LivingRegions({ lean = false }: { lean?: boolean }) {
  const { view } = useSociety();
  const tick = useTick(view);
  // A region founded while you watch becomes a destination at once.
  const known = view?.cosmos.regions.map((r) => `${r.id}:${r.name}`).join("|") ?? "";
  useEffect(() => {
    if (known) void syncCosmosMap();
  }, [known]);
  if (!view) return null;
  return (
    <>
      {view.cosmos.regions.map((r) => (
        <Region key={r.id} region={r} view={view} tick={tick} lean={lean} />
      ))}
    </>
  );
}
