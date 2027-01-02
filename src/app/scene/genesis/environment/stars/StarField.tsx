/**
 * ==========================================================
 * LÉLUVERSE
 * STAR FIELD
 *
 * Living celestial field surrounding the FULL cosmic
 * environment. Rendered as a single GPU point cloud laid out
 * as a layered spherical shell, so stars wrap the whole scene
 * — left, right, above, below, front, and behind the Core and
 * the workspace worlds. No side of the viewport is left dead.
 *
 * Layers:
 * - near shell (large, sparse, warm)
 * - mid shell (dense, varied color)
 * - far shell (tiny, cool tint)
 *
 * Connected to:
 * - Genesis universe state
 * - celestial energy
 * - cosmic evolution
 * ==========================================================
 */

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  ShaderMaterial,
} from "three";

import { useGenesisScene } from "../../useGenesisScene";
import { mobile } from "../../qualityLimits";

/*
 * One draw call either way, and a star is two or three pixels, so a count costs
 * almost nothing. A phone gets more of them, not fewer: its view is narrow and
 * would otherwise hold only a few dozen.
 */
const STAR_COUNT = mobile ? 4200 : 2400;
const NEAR_COUNT = mobile ? 200 : 320;
const MID_COUNT = mobile ? 1500 : 1100;

const vertexShader = `
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute vec3 aColor;

  uniform float uTime;
  uniform float uPixels;

  varying vec3 vColor;
  varying float vLight;

  void main() {
    vColor = aColor;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    // A star is a point: it differs by brightness, hardly by size. Below one
    // and a half pixels it is dimmed instead of shrunk, so it cannot flicker.
    float want = aSize * 900.0 / max(1.0, -mvPosition.z);
    float size = clamp(want, 1.5, 3.4);
    float twinkle = 0.9 + 0.1 * sin(uTime * aSpeed + aPhase);
    vLight = twinkle * min(1.0, want / size) * mix(0.22, 1.0, smoothstep(0.035, 0.13, aSize));
    gl_PointSize = size * uPixels;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const fragmentShader = `
  varying vec3 vColor;
  varying float vLight;

  void main() {
    vec2 q = gl_PointCoord - 0.5;
    float light = exp(-dot(q, q) * 18.0) - 0.011;
    if (light <= 0.0) discard;
    gl_FragColor = vec4(vColor, light * vLight);
  }
`;

interface Star {
  x: number;
  y: number;
  z: number;
  size: number;
  phase: number;
  speed: number;
  r: number;
  g: number;
  b: number;
}

function seededUnit(index: number, salt: number): number {
  const value = Math.sin((index + 1) * 12.9898 + (salt + 1) * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function randomStar(index: number): Star {
  // The field is deterministic by star index. The mounted universe can
  // change presentation without changing which star occupies each point.
  // Layered spherical shell so the cosmos truly surrounds the scene: left,
  // right, above, below, in front, and behind the Core/workspaces. Each band
  // is a shell at a different radius; within a band, stars are spread
  // uniformly over the full sphere (no dead side, no flat sheet).
  const band = index < NEAR_COUNT
    ? 0 // near shell: sparse, large, warm
    : index < NEAR_COUNT + MID_COUNT
      ? 1 // mid shell: dense, varied
      : 2; // far shell: tiny, cool

  const minRadius = band === 0 ? 12 : band === 1 ? 22 : 46;
  const maxRadius = band === 0 ? 20 : band === 1 ? 42 : 74;
  const radius = minRadius + seededUnit(index, 1) * (maxRadius - minRadius);

  // Uniform direction on the unit sphere: y uniform in [-1, 1] with the
  // horizontal radius derived from it gives an even density everywhere.
  const theta = seededUnit(index, 2) * Math.PI * 2;
  const y = 1 - 2 * seededUnit(index, 3);
  const horizontal = Math.sqrt(Math.max(0, 1 - y * y));
  const x = horizontal * Math.cos(theta);
  const z = horizontal * Math.sin(theta);

  const sizeRoll = seededUnit(index, 4);
  const size = band === 0
    ? 0.055 + sizeRoll * 0.09
    : band === 1
      ? 0.03 + sizeRoll * 0.07
      : 0.035 + sizeRoll * 0.045;

  const palette =
    band === 0
      ? [
        [1.0, 0.95, 0.82], // warm white
        [0.75, 0.88, 1.0], // cool white
        [1.0, 0.82, 0.62], // amber
      ]
      : band === 1
        ? [
          [1.0, 1.0, 1.0],
          [0.65, 0.86, 1.0],
          [0.82, 0.68, 1.0],
          [1.0, 0.9, 0.72],
          [0.62, 1.0, 0.95],
        ]
        : [
          [0.55, 0.7, 0.9],
          [0.7, 0.72, 0.9],
          [0.6, 0.85, 1.0],
        ];

  const color = palette[Math.floor(seededUnit(index, 5) * palette.length)];
  const brightness = 0.55 + seededUnit(index, 6) * 0.45;

  // Plain numbers, not Vector3/array objects: the old form allocated three
  // objects per star at mount (about 4,200 extra allocations on a phone).
  return {
    x: x * radius,
    y: y * radius,
    z: z * radius,
    size,
    phase: seededUnit(index, 7) * Math.PI * 2,
    speed: 0.4 + seededUnit(index, 8) * 1.4,
    r: color[0] * brightness,
    g: color[1] * brightness,
    b: color[2] * brightness,
  };
}

export default function StarField() {
  const { getLiveUniverse } = useGenesisScene("StarField");
  const group = useRef<Group>(null);

  const { geometry, material } = useMemo(() => {
    const stars = Array.from({ length: STAR_COUNT }, (_, index) => randomStar(index));

    const positions = new Float32Array(STAR_COUNT * 3);
    const sizes = new Float32Array(STAR_COUNT);
    const phases = new Float32Array(STAR_COUNT);
    const speeds = new Float32Array(STAR_COUNT);
    const colors = new Float32Array(STAR_COUNT * 3);

    for (let index = 0; index < stars.length; index += 1) {
      const star = stars[index];
      const i3 = index * 3;
      positions[i3] = star.x;
      positions[i3 + 1] = star.y;
      positions[i3 + 2] = star.z;
      sizes[index] = star.size;
      phases[index] = star.phase;
      speeds[index] = star.speed;
      colors[i3] = star.r;
      colors[i3 + 1] = star.g;
      colors[i3 + 2] = star.b;
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setAttribute("aSize", new BufferAttribute(sizes, 1));
    geometry.setAttribute("aPhase", new BufferAttribute(phases, 1));
    geometry.setAttribute("aSpeed", new BufferAttribute(speeds, 1));
    geometry.setAttribute("aColor", new BufferAttribute(colors, 3));

    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: AdditiveBlending,
      toneMapped: false,
      uniforms: {
        uTime: { value: 0 },
        uPixels: { value: 1 },
      },
      vertexShader,
      fragmentShader,
    });

    return { geometry, material };
  }, []);

  useEffect(() => () => {
    geometry.dispose();
    material.dispose();
  }, [geometry, material]);

  useFrame(({ clock, gl }, delta) => {
    if (!group.current) return;

    const liveUniverse = getLiveUniverse();
    const cosmicEnergy = liveUniverse.celestial?.cosmicEnergy ?? 0;
    const stars = liveUniverse.celestial?.stars ?? 0;

    material.uniforms.uTime.value = clock.elapsedTime;
    material.uniforms.uPixels.value = gl.getPixelRatio();

    group.current.rotation.y += delta * (0.0008 + cosmicEnergy * 0.0024 + stars * 0.002);
    group.current.rotation.x = Math.sin(clock.elapsedTime * 0.05) * 0.012;

    const scale = 1 + cosmicEnergy * 0.05 + stars * 0.04;
    group.current.scale.setScalar(scale);
  });

  return (
    <group ref={group} name="LivingStarField" renderOrder={1}>
      <points
        geometry={geometry}
        material={material}
        frustumCulled={false}
        raycast={() => null}
      />
    </group>
  );
}
