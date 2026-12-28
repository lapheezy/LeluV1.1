import { useState, useMemo } from 'react';
import { useThree, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { sectorKeyAt, sectorsAround, type Sector } from '../../../../core/cosmos/space/Sectors';
import { flyThere } from './flyThere';

// simple seeded PRNG
function mulberry32(a: number) {
  return function() {
    var t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function colorFromHue(hue: number) {
  const h = hue / 360;
  const c = 1;
  const x = c * (1 - Math.abs((h * 6) % 2 - 1));
  let r = 0, g = 0, b = 0;
  if (h < 1 / 6) [r, g, b] = [c, x, 0];
  else if (h < 2 / 6) [r, g, b] = [x, c, 0];
  else if (h < 3 / 6) [r, g, b] = [0, c, x];
  else if (h < 4 / 6) [r, g, b] = [0, x, c];
  else if (h < 5 / 6) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return new THREE.Color(r, g, b);
}

const STAND_OFF = 60;

function sameKey(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) {
  return a.x === b.x && a.y === b.y && a.z === b.z;
}

export function visitSector(sector: Sector) {
  const landmark = sector.landmark;
  const len = Math.hypot(landmark.x, landmark.y, landmark.z);
  let pos = len > 0 ? {
    x: landmark.x - (landmark.x / len) * STAND_OFF,
    y: landmark.y - (landmark.y / len) * STAND_OFF,
    z: landmark.z - (landmark.z / len) * STAND_OFF,
  } : { x: STAND_OFF, y: 0, z: 0 };

  // Standing off towards the origin can land in the neighbouring region when
  // the landmark sits near the edge of its own. Then come in from the region's
  // centre instead, so the arrival is always inside the region it names.
  if (!sameKey(sectorKeyAt(pos), sector.key)) {
    const dx = sector.center.x - landmark.x;
    const dy = sector.center.y - landmark.y;
    const dz = sector.center.z - landmark.z;
    const d = Math.hypot(dx, dy, dz);
    if (d > 1e-6) {
      const step = Math.min(STAND_OFF, d);
      pos = {
        x: landmark.x + (dx / d) * step,
        y: landmark.y + (dy / d) * step,
        z: landmark.z + (dz / d) * step,
      };
    }
  }

  const lookAt = { x: landmark.x, y: landmark.y, z: landmark.z };
  flyThere(pos, lookAt);
}

export default function Expanse({ reach = 1 }: { reach?: number }) {
  const { camera } = useThree();
  const [currentKey, setCurrentKey] = useState(() => sectorKeyAt(camera.position));
  const [visibleSectors, setVisibleSectors] = useState<Sector[]>(() => sectorsAround(camera.position, reach));

  useFrame(() => {
    const key = sectorKeyAt(camera.position);
    if (key.x !== currentKey.x || key.y !== currentKey.y || key.z !== currentKey.z) {
      setCurrentKey(key);
      setVisibleSectors(sectorsAround(camera.position, reach));
    }
  });

  const sectorGroups = useMemo(() => {
    return visibleSectors.map((sector) => {
      const beaconAt = (position: [number, number, number]) => (
        <mesh
          key={sector.id + '-beacon'}
          name={`landmark:${sector.id}`}
          position={position}
        >
          <sphereGeometry args={[1.2, 8, 8]} />
          <meshBasicMaterial color={new THREE.Color(1, 1, 0.6)} />
        </mesh>
      );
      const beacon = beaconAt([
        sector.landmark.x - sector.center.x,
        sector.landmark.y - sector.center.y,
        sector.landmark.z - sector.center.z,
      ]);
      if (sector.kind === 'void') {
        // No named group for a void sector, but the beacon still stands at
        // its true world position (the landmark).
        return beaconAt([sector.landmark.x, sector.landmark.y, sector.landmark.z]);
      }
        const color = colorFromHue(sector.hue);
        // Everything drawn in a sector scales with its radius, so a large
        // sector holds large things and a small one small things.
        const s = sector.radius / 60;
        const rng = mulberry32(sector.seed);
        const objects: React.ReactNode[] = [];
        const maxObjects = 12;
        const maxPoints = 2000;

        const createPoints = (count: number, size: number) => {
          const positions = new Float32Array(count * 3);
          for (let i = 0; i < count; i++) {
            const theta = rng() * Math.PI * 2;
            const phi = Math.acos(2 * rng() - 1);
            const r = rng() * sector.radius;
            positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
            positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
            positions[i * 3 + 2] = r * Math.cos(phi);
          }
          return (
            <points key={sector.id + '-points'}>
              <bufferGeometry>
                <bufferAttribute attach="attributes-position" args={[positions, 3]} />
              </bufferGeometry>
              <pointsMaterial color={color} size={size} />
            </points>
          );
        };

        switch (sector.kind) {
          case 'nebula': {
            const count = Math.min(maxPoints, Math.floor(sector.radius * 10));
            objects.push(createPoints(count, 0.5 * s));
            break;
          }
          case 'cluster': {
            const count = Math.min(maxObjects, 8);
            for (let i = 0; i < count; i++) {
              const pos = {
                x: (rng() - 0.5) * sector.radius,
                y: (rng() - 0.5) * sector.radius,
                z: (rng() - 0.5) * sector.radius,
              };
              objects.push(
                <mesh key={sector.id + '-star-' + i} position={[pos.x, pos.y, pos.z]}>
                  <sphereGeometry args={[1.5 * s, 8, 8]} />
                  <meshBasicMaterial color={color} />
                </mesh>
              );
            }
            break;
          }
          case 'system': {
            objects.push(
              <mesh key={sector.id + '-star'}>
                <sphereGeometry args={[3 * s, 16, 16]} />
                <meshBasicMaterial color={color} />
              </mesh>
            );
            const planetCount = Math.min(maxObjects, 4);
            for (let i = 0; i < planetCount; i++) {
              const dist = (5 + i * 4) * s;
              const angle = rng() * Math.PI * 2;
              objects.push(
                <mesh key={sector.id + '-planet-' + i} position={[Math.cos(angle) * dist, Math.sin(angle) * dist, 0]}>
                  <sphereGeometry args={[1 * s, 8, 8]} />
                  <meshBasicMaterial color={color.clone().offsetHSL(0, 0, -0.2 * (i + 1))} />
                </mesh>
              );
            }
            break;
          }
          case 'ruin': {
            const count = Math.min(maxObjects, 6);
            for (let i = 0; i < count; i++) {
              const pos = {
                x: (rng() - 0.5) * sector.radius,
                y: (rng() - 0.5) * sector.radius,
                z: (rng() - 0.5) * sector.radius,
              };
              objects.push(
                <mesh key={sector.id + '-ruin-' + i} position={[pos.x, pos.y, pos.z]}>
                  <boxGeometry args={[2 * s, 2 * s, 2 * s]} />
                  <meshBasicMaterial color={color} />
                </mesh>
              );
            }
            break;
          }
          case 'gate': {
            objects.push(
              <mesh key={sector.id + '-gate'}>
                <torusGeometry args={[4 * s, 0.5 * s, 8, 32]} />
                <meshBasicMaterial color={color} />
              </mesh>
            );
            break;
          }
          default:
            break;
        }

        return (
          <group key={sector.id} name={sector.id} position={[sector.center.x, sector.center.y, sector.center.z]}>
            {objects}
            {beacon}
          </group>
        );
    });
  }, [visibleSectors]);

  return <>{sectorGroups}</>;
}
