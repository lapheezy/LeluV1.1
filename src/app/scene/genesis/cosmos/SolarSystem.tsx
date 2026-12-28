/**
 * ==========================================================
 * LÉLUVERSE — SOLAR SYSTEM
 *
 * Visible solar system in the cosmos with:
 * - Sun (glowing star)
 * - Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune
 * - Earth has a Moon orbiting it
 * - Orbital paths visible as rings
 * - All standard Three.js materials (no custom shaders)
 * ==========================================================
 */

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  Group,
  Color,
  AdditiveBlending,
  DoubleSide,
  BufferGeometry,
  Float32BufferAttribute,
} from "three";
import { orbitPosition, type Orbit } from "../../../../core/cosmos/motion/kinematics";

interface PlanetDef {
  name: string;
  radius: number;
  orbitRadius: number;
  orbitSpeed: number;
  color: number;
  emissive: number;
  hasRing?: boolean;
  hasMoon?: boolean;
  moonColor?: number;
  moonOrbitRadius?: number;
  moonOrbitSpeed?: number;
}

const PLANETS: PlanetDef[] = [
  { name: "Mercury", radius: 0.18, orbitRadius: 5.5, orbitSpeed: 4.15, color: 0x8c7e6d, emissive: 0x1a1510 },
  { name: "Venus", radius: 0.25, orbitRadius: 8, orbitSpeed: 1.62, color: 0xd4a574, emissive: 0x2a1f15 },
  {
    name: "Earth",
    radius: 0.28,
    orbitRadius: 11,
    orbitSpeed: 1.0,
    color: 0x2266aa,
    emissive: 0x0a2244,
    hasMoon: true,
    moonColor: 0x999999,
    moonOrbitRadius: 0.6,
    moonOrbitSpeed: 13.0,
  },
  { name: "Mars", radius: 0.22, orbitRadius: 14, orbitSpeed: 0.53, color: 0xcc4422, emissive: 0x2a0d05 },
  { name: "Jupiter", radius: 0.7, orbitRadius: 20, orbitSpeed: 0.084, color: 0xc8a55a, emissive: 0x1a1508 },
  {
    name: "Saturn",
    radius: 0.55,
    orbitRadius: 27,
    orbitSpeed: 0.034,
    color: 0xdbc48e,
    emissive: 0x1a1808,
    hasRing: true,
  },
  { name: "Uranus", radius: 0.4, orbitRadius: 33, orbitSpeed: 0.012, color: 0x66aacc, emissive: 0x0a1a22 },
  { name: "Neptune", radius: 0.38, orbitRadius: 38, orbitSpeed: 0.006, color: 0x3355aa, emissive: 0x0a0f22 },
];

// ── Real orbits, one per planet ──
// semiMajor is the planet's orbitRadius, period is the speed it has today,
// eccentricity and inclination are the real ones. Each planet has its own
// phase, node and periapsis so the system does not look like a clock face.
export const PLANET_ORBITS: Record<string, Orbit> = {
  Mercury: {
    semiMajor: 5.5,
    eccentricity: 0.206,
    inclination: (7 * Math.PI) / 180,
    node: 0.7,
    periapsis: 1.3,
    period: (2 * Math.PI) / (4.15 * 0.3),
    phase: 0.11,
  },
  Venus: {
    semiMajor: 8,
    eccentricity: 0.007,
    inclination: (3.4 * Math.PI) / 180,
    node: 1.9,
    periapsis: 2.6,
    period: (2 * Math.PI) / (1.62 * 0.3),
    phase: 0.37,
  },
  Earth: {
    semiMajor: 11,
    eccentricity: 0.017,
    inclination: 0,
    node: 0,
    periapsis: 1.8,
    period: (2 * Math.PI) / (1.0 * 0.3),
    phase: 0.63,
  },
  Mars: {
    semiMajor: 14,
    eccentricity: 0.093,
    inclination: (1.85 * Math.PI) / 180,
    node: 0.9,
    periapsis: 5.0,
    period: (2 * Math.PI) / (0.53 * 0.3),
    phase: 0.82,
  },
  Jupiter: {
    semiMajor: 20,
    eccentricity: 0.049,
    inclination: (1.3 * Math.PI) / 180,
    node: 1.75,
    periapsis: 0.25,
    period: (2 * Math.PI) / (0.084 * 0.3),
    phase: 0.19,
  },
  Saturn: {
    semiMajor: 27,
    eccentricity: 0.057,
    inclination: (2.49 * Math.PI) / 180,
    node: 1.98,
    periapsis: 1.6,
    period: (2 * Math.PI) / (0.034 * 0.3),
    phase: 0.54,
  },
  Uranus: {
    semiMajor: 33,
    eccentricity: 0.046,
    inclination: (0.77 * Math.PI) / 180,
    node: 1.29,
    periapsis: 2.9,
    period: (2 * Math.PI) / (0.012 * 0.3),
    phase: 0.71,
  },
  Neptune: {
    semiMajor: 38,
    eccentricity: 0.01,
    inclination: (1.77 * Math.PI) / 180,
    node: 2.3,
    periapsis: 0.6,
    period: (2 * Math.PI) / (0.006 * 0.3),
    phase: 0.93,
  },
};

// ── Single planet mesh ──
function Planet({
  def,
  orbit,
  clock,
}: {
  def: PlanetDef;
  orbit: Orbit;
  clock: () => number;
}) {
  const groupRef = useRef<Group>(null);
  const moonRef = useRef<Group>(null);

  // The orbit line is the true ellipse, built once and never rebuilt.
  const orbitGeometry = useMemo(() => {
    const samples = 1024;
    const points = new Float32Array(samples * 3);
    for (let i = 0; i < samples; i += 1) {
      const p = orbitPosition(orbit, (i / samples) * orbit.period);
      points[i * 3] = p.x;
      points[i * 3 + 1] = p.y;
      points[i * 3 + 2] = p.z;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
    return geometry;
  }, [orbit]);

  // Where the planet is right now — the same answer after any reload.
  const start = orbitPosition(orbit, clock() / 1000);

  // The Moon keeps the pace it had (moonOrbitSpeed × 0.3 rad/s) and its place
  // comes from the clock too, so a reload puts it back where it belongs.
  const moonRadius = def.moonOrbitRadius ?? 0.6;
  const moonAngle = (t: number) => t * (def.moonOrbitSpeed ?? 0) * 0.3;
  const moonStartAngle = moonAngle(clock() / 1000);
  const moonStart = {
    x: Math.cos(moonStartAngle) * moonRadius,
    y: 0,
    z: Math.sin(moonStartAngle) * moonRadius,
  };

  useFrame(() => {
    const t = clock() / 1000;
    const group = groupRef.current;
    if (group) {
      const p = orbitPosition(orbit, t);
      group.position.set(p.x, p.y, p.z);
    }
    const moon = moonRef.current;
    if (moon && def.hasMoon) {
      const angle = moonAngle(t);
      moon.position.set(Math.cos(angle) * moonRadius, 0, Math.sin(angle) * moonRadius);
    }
  });

  return (
    <>
      {/* Orbit path — the true ellipse, centered at the origin */}
      <lineLoop name={`orbit:${def.name}`} geometry={orbitGeometry}>
        <lineBasicMaterial color={0x446688} transparent opacity={0.12} depthWrite={false} />
      </lineLoop>

      {/* Planet body — this group moves */}
      <group
        ref={groupRef}
        name={`planet:${def.name}`}
        position={[start.x, start.y, start.z]}
      >
        <mesh>
          <sphereGeometry args={[def.radius, 32, 32]} />
          <meshStandardMaterial
            color={def.color}
            emissive={def.emissive}
            emissiveIntensity={0.2}
            metalness={0.2}
            roughness={0.7}
          />
        </mesh>

        {/* Saturn ring */}
        {def.hasRing && (
          <mesh rotation={[Math.PI * 0.45, 0, 0]}>
            <ringGeometry args={[def.radius * 1.3, def.radius * 2.2, 48]} />
            <meshStandardMaterial
              color={0xcca86a}
              transparent
              opacity={0.55}
              side={DoubleSide}
            />
          </mesh>
        )}

        {/* Earth's Moon */}
        {def.hasMoon && (
          <group
            ref={moonRef}
            name={`planet:${def.name}-moon`}
            position={[moonStart.x, moonStart.y, moonStart.z]}
          >
            <mesh>
              <sphereGeometry args={[0.1, 16, 16]} />
              <meshStandardMaterial
                color={def.moonColor ?? 0x999999}
                emissive={0x222222}
                emissiveIntensity={0.1}
              />
            </mesh>
          </group>
        )}
      </group>
    </>
  );
}

// ── MAIN SOLAR SYSTEM ──

export default function SolarSystem({
  clock = Date.now,
  light = true,
  tilt = 0,
}: {
  clock?: () => number;
  light?: boolean;
  tilt?: number;
}) {
  return (
    <group>
      <group rotation={[tilt, 0, 0]}>
        {/* Sun */}
        <group>
          {/* Sun body */}
          <mesh>
            <sphereGeometry args={[4, 32, 32]} />
            <meshBasicMaterial color={new Color(1.0, 0.95, 0.7)} />
          </mesh>
          {/* Sun corona */}
          <mesh>
            <sphereGeometry args={[6, 32, 32]} />
            <meshBasicMaterial
              color={new Color(1.0, 0.85, 0.3)}
              transparent
              opacity={0.15}
              blending={AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
          {/* Sun glow */}
          <mesh>
            <sphereGeometry args={[8, 24, 24]} />
            <meshBasicMaterial
              color={new Color(1.0, 0.7, 0.2)}
              transparent
              opacity={0.06}
              blending={AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
          {/* Sun light — every light costs drawing time, so it can be left out */}
          {light && (
            <pointLight
              color={new Color(1.0, 0.95, 0.85)}
              intensity={4}
              distance={150}
              decay={0.4}
            />
          )}
        </group>

        {/* Planets */}
        {PLANETS.map((planet) => (
          <Planet
            key={planet.name}
            def={planet}
            orbit={PLANET_ORBITS[planet.name]}
            clock={clock}
          />
        ))}
      </group>
    </group>
  );
}
