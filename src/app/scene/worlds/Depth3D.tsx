/**
 * ==========================================================
 * LÉLU — DEPTH 3D (Mission 47.1, round 15)
 *
 * Solid objects with real volume at every depth for all thirteen worlds: the near ones pass by the lens as the
 * camera turns, the far ones stand in haze. Every world's own shapes and colours: sea fans and rocks (ocean),
 * trunks (forest), buds (flower), cut crystals (crystal), relay blocks (circuit), ink stars (doodle), lava bombs
 * (volcano), monoliths (matrix), spray cans (graffiti), plume drops (peacock), chrome balls (chromium), dusk leaf
 * clumps (boondocks) and mirror panes (mirror). One InstancedMesh per world, low-poly real geometry, flat or
 * smooth vertex normals, all lighting and fog in the shader.
 * ==========================================================
 */
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { rng } from "../../../core/worlds/noise";
import { col, num, OUT, type Props } from "./ElementalLayers";

function starGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 0.46 : 1;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1, steps: 1 });
  g.center();
  return g;
}

function geometryFor(style: string): THREE.BufferGeometry {
  switch (style) {
    case "ocean": return new THREE.IcosahedronGeometry(1, 1).scale(1.25, 0.8, 1.05);
    case "forest": return new THREE.CylinderGeometry(0.42, 0.82, 2.6, 7, 3);
    case "flower": return new THREE.SphereGeometry(1, 9, 7).scale(0.8, 1.5, 0.8);
    case "crystal": { const g = new THREE.OctahedronGeometry(1, 0).scale(0.74, 1.95, 0.74).toNonIndexed(); g.computeVertexNormals(); return g; }
    case "circuit": return new THREE.BoxGeometry(1.1, 1.5, 1.1);
    case "doodle": return starGeometry();
    case "volcano": { const g = new THREE.DodecahedronGeometry(1, 0).toNonIndexed(); g.computeVertexNormals(); return g; }
    case "matrix": return new THREE.BoxGeometry(0.9, 2.6, 0.9);
    case "graffiti": return new THREE.CylinderGeometry(0.48, 0.48, 1.75, 11, 1).translate(0, 0.88, 0);
    case "peacock": return new THREE.ConeGeometry(0.5, 2.0, 6, 1).scale(1, 1, 0.45);
    case "chromium": return new THREE.SphereGeometry(1, 14, 9);
    case "boondocks": { const g = new THREE.IcosahedronGeometry(1, 1).toNonIndexed(); g.computeVertexNormals(); return g; }
    case "mirror": return new THREE.BoxGeometry(1.5, 2.3, 0.14);
    default: return new THREE.IcosahedronGeometry(1, 1);
  }
}

/** Per style: how high objects stand, how far to the sides, how big, whether they float, and the colours. */
const PLAN: Record<string, { ground: [number, number]; float: boolean; sides: number; spread: number; size: [number, number]; tint: "metal" | "toon" | "crystal" | "plain" }> = {
  ocean: { ground: [-4.6, -2.6], float: false, sides: 5.2, spread: 15, size: [1.2, 3.2], tint: "plain" },
  forest: { ground: [-4.4, -3.6], float: false, sides: 5.8, spread: 17, size: [1.0, 2.6], tint: "plain" },
  flower: { ground: [-4.2, -2.6], float: false, sides: 5.4, spread: 16, size: [0.8, 2.0], tint: "plain" },
  crystal: { ground: [-4.4, -2.8], float: false, sides: 5.6, spread: 16, size: [1.0, 3.0], tint: "crystal" },
  circuit: { ground: [-4.6, -3.2], float: false, sides: 5.6, spread: 20, size: [1.2, 3.2], tint: "plain" },
  doodle: { ground: [-4.5, 2.0], float: true, sides: 6.0, spread: 19, size: [0.9, 2.2], tint: "toon" },
  volcano: { ground: [-4.6, -3.0], float: false, sides: 5.4, spread: 18, size: [1.0, 3.4], tint: "plain" },
  matrix: { ground: [-4.6, 4.0], float: true, sides: 6.4, spread: 22, size: [1.0, 2.6], tint: "plain" },
  graffiti: { ground: [-4.2, -3.2], float: false, sides: 4.6, spread: 8, size: [1.0, 1.8], tint: "plain" },
  peacock: { ground: [-3.0, 6.0], float: true, sides: 6.8, spread: 20, size: [0.9, 2.2], tint: "crystal" },
  chromium: { ground: [-3.8, 6.0], float: true, sides: 6.0, spread: 18, size: [0.9, 2.8], tint: "metal" },
  boondocks: { ground: [-3.2, -1.2], float: false, sides: 8.6, spread: 16, size: [1.2, 3.0], tint: "toon" },
  mirror: { ground: [-3.0, 5.0], float: true, sides: 5.6, spread: 11, size: [1.1, 2.4], tint: "metal" },
};

export function Depth3D({ layer, scale, time }: Props) {
  const mesh = useMemo(() => {
    const style = String(layer.params.style ?? "ocean"), plan = PLAN[style] ?? PLAN.ocean;
    const n = Math.max(10, Math.round(num(layer, "count", 34) * Math.max(0.5, scale)));
    const geo = geometryFor(style), r = rng(style.length * 37 + 11);
    const seed = new Float32Array(n * 4), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) seed.set([r(), r(), r(), r()], i * 4);
    geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 4));
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      uniforms: {
        uTime: time,
        uA: col(layer, "color", "#5fd0ff"), uB: col(layer, "color2", "#ffd166"), uC: col(layer, "glow", "#ffffff"),
        uD: col(layer, "far", "#1a2030"), uFog: col(layer, "colour", "#223044"), uStyle: { value: { metal: 3, toon: 2, crystal: 1, plain: 0 }[plan.tint] },
      },
      vertexShader: `attribute vec4 aSeed; varying vec3 vN, vW; varying vec4 vSeed; varying float vD;
        void main(){
          vSeed = aSeed;
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz;
          mat3 im = mat3(modelMatrix) * mat3(instanceMatrix);
          vN = normalize(im * normal);
          vec4 mv = viewMatrix * w; vD = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform vec3 uA, uB, uC, uD, uFog; uniform float uTime, uStyle; varying vec3 vN, vW; varying vec4 vSeed; varying float vD;
        float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        void main(){
          vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
          if (dot(N, V) < 0.0) N = -N;
          vec3 L = normalize(vec3(-0.35, 0.6, 0.72));
          float nl = clamp(dot(N, L), 0.0, 1.0), fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.4);
          vec3 base = mix(uD, uA, 0.30 + 0.70 * vSeed.x);
          base = mix(base, uB, smoothstep(0.55, 1.0, vSeed.y) * 0.55);
          vec3 c;
          if (uStyle > 2.5) { // polished metal: the room reflected as a bright band and a dark one, plus a tight glint
            vec3 R = reflect(-V, N);
            float band = smoothstep(-0.15, 0.45, R.y) * (0.55 + 0.45 * sin(R.x * 2.2 + vSeed.z * 6.0));
            c = mix(uD * 0.55, mix(uA, uB, 0.5), band) * (0.55 + 0.45 * nl);
            c += uC * pow(max(0.0, dot(R, L)), 26.0) * 1.3 + uC * fres * 0.4;
          } else if (uStyle > 1.5) { // cel: three flat bands and an ink rim
            float band = floor(nl * 3.0 + 0.5) / 3.0;
            c = base * (0.42 + 0.72 * band);
            c = mix(c, uD * 0.35, smoothstep(0.45, 0.9, fres) * 0.85);
            c += uC * smoothstep(0.86, 0.95, fres) * 0.22;
          } else if (uStyle > 0.5) { // crystal: split light, a polished glint
            vec3 R = reflect(-V, N);
            c = mix(base * 0.55, uC, 0.25 + 0.5 * fres) * (0.5 + 0.6 * nl);
            c += uC * pow(max(0.0, dot(R, L)), 22.0) * 1.1 + uB * fres * 0.5;
          } else {
            c = base * (0.34 + 0.8 * nl) + uC * fres * 0.3 + uB * pow(nl, 3.0) * 0.35;
            c *= 0.86 + 0.22 * h3(floor(vW * 1.7));
          }
          c += uC * 0.05 * sin(uTime * 0.7 + vSeed.w * 40.0) * smoothstep(0.3, 1.0, fres);
          c = mix(c, uFog, smoothstep(26.0, 82.0, vD) * 0.72);
          gl_FragColor = vec4(c, 1.0);${OUT}
        }`,
    }), n);
    for (let i = 0; i < n; i++) {
      const s1 = seed[i * 4], s2 = seed[i * 4 + 1], s3 = seed[i * 4 + 2];
      const side = i % 2 ? 1 : -1, z = 12 - s1 * 84, x = side * (plan.sides + Math.max(0, 30 - z) * 0.16 + s2 * plan.spread);
      const s = plan.size[0] + s3 * (plan.size[1] - plan.size[0]), far = z < -28 ? 1.35 : 1;
      const y = plan.ground[0] + s2 * (plan.ground[1] - plan.ground[0]);
      M.compose(
        new THREE.Vector3(x, y, z),
        q.setFromEuler(new THREE.Euler(plan.float ? s1 * 0.5 : 0.05 + s1 * 0.12, s2 * 6.28, plan.float ? s3 * 0.45 : s3 * 0.1)),
        new THREE.Vector3(s * far, s * far, s * far),
      );
      m.setMatrixAt(i, M);
    }
    m.frustumCulled = false;
    m.renderOrder = 1;
    return m;
  }, [layer, scale, time]);
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); mesh.dispose(); }, [mesh]);
  return <primitive object={mesh} />;
}
