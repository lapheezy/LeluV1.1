/**
 * ==========================================================
 * LÉLU — ENVIRONMENT LAYERS (Mission 47.1)
 *
 * The geometry the generative environments are made of. Same contract as World3D's layers (a WorldLayer in,
 * three.js out, one draw call per layer, motion on the GPU), used by the six worlds and by worlds made from
 * an image. FormGalaxy is the shared anchor: every environment has one, built from the same number of
 * points in the same order, so between two worlds its points travel from the old structure to the new.
 * ==========================================================
 */
import { share } from "./shaderInputs";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { branchSegments, circuitSegments, FORMS, formPoints, type Form } from "../../../core/environment/forms";
import { fbm, rng, terrainHeight } from "../../../core/worlds/noise";
import type { WorldConfig, WorldLayer } from "../../../core/worlds/WorldSchema";
import { imageUrl } from "./workspaceImages";

type Clock = { value: number };
type Props = { layer: WorldLayer; scale: number; time: Clock };
const num = (l: WorldLayer, k: string, d: number) => (typeof l.params[k] === "number" ? (l.params[k] as number) : d);
const str = (l: WorldLayer, k: string, d: string) => (typeof l.params[k] === "string" ? (l.params[k] as string) : d);
const col = (c: string) => new THREE.Color(c);

/** Colours are authored as the hex a person sees; without this line three.js would show them far darker. */
const OUT = "\n#include <colorspace_fragment>\n";

/** What the scene is doing in a transition. Null outside one. */
export interface SceneMorph { role: "in" | "out"; other: WorldConfig | null; progress: { current: number } }
export const MorphContext = createContext<SceneMorph | null>(null);
const galaxyOf = (w: WorldConfig | null) => w?.layers.find((l) => l.kind === "form-galaxy" && l.enabled) ?? null;
const formOf = (l: WorldLayer): Form => (FORMS as readonly string[]).includes(str(l, "form", "")) ? (str(l, "form", "") as Form) : "neutral";
/** Flat structures (a board, a drawing) sway; round ones turn. */
const isFlat = (f: Form) => f === "circuit" || f === "handdrawn" || f === "petal" || f === "sprayed";

export function FormGalaxy({ layer, scale, time }: Props) {
  const morph = useContext(MorphContext);
  const from = morph?.role === "in" ? galaxyOf(morph.other) : null;
  // The structure is drawn once: by the world that is arriving.
  const handedOver = morph?.role === "out" && !!galaxyOf(morph.other);
  const n = Math.max(900, Math.round(num(layer, "points", 5000) * Math.max(0.45, scale)));
  const kept = useRef<{ from: WorldLayer | null }>({ from: null });
  if (from) kept.current.from = from;
  const source = kept.current.from;
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry(), to = formPoints(formOf(layer), n), a = new Float32Array(n * 2), r = rng(5);
    for (let i = 0; i < n; i++) a.set([i / n, r()], i * 2);
    g.setAttribute("position", new THREE.BufferAttribute(to, 3));
    g.setAttribute("aFrom", new THREE.BufferAttribute(source ? formPoints(formOf(source), n) : to, 3));
    g.setAttribute("aId", new THREE.BufferAttribute(a, 2));
    return g;
  }, [layer, n, source]);
  useEffect(() => () => geo.dispose(), [geo]);
  const place = (l: WorldLayer) => new THREE.Vector4(l.transform.x, l.transform.y, l.transform.z, num(l, "radius", 10));
  const solid = !!layer.params.solid || !!source?.params.solid;
  // One set of shader inputs for as long as the galaxy exists, handed to the material itself (see `share`): with
  // copies, the old world's galaxy stayed in the new world.
  const values = () => {
    const s = source ?? layer;
    return { uTime: time, uT: { value: source ? 0 : 1 }, uAngle: { value: new THREE.Vector2() }, uPlaceA: { value: place(s) }, uPlaceB: { value: place(layer) }, uA1: { value: col(str(s, "color", "#ffffff")) }, uA2: { value: col(str(s, "color2", "#88aaff")) }, uB1: { value: col(str(layer, "color", "#ffffff")) }, uB2: { value: col(str(layer, "color2", "#88aaff")) }, uOpacity: { value: layer.opacity }, uSolid: { value: solid ? 1 : 0 }, uPx: { value: 1 } };
  };
  const material = useRef<THREE.ShaderMaterial | null>(null);
  const first = useRef<ReturnType<typeof values> | null>(null);
  const uniforms = (first.current ??= values());
  useLayoutEffect(() => {
    const next = values();
    for (const k of Object.keys(next) as Array<keyof typeof next>) if (k !== "uTime" && k !== "uT") (uniforms[k] as { value: unknown }).value = next[k].value;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layer, source, solid]);
  useFrame(({ gl }) => {
    uniforms.uPx.value = gl.getPixelRatio();
    uniforms.uT.value = morph?.role === "in" && source ? Math.max(0, Math.min(1, (morph.progress.current - 0.12) / 0.76)) : morph ? uniforms.uT.value : 1;
    // What is really drawn, for the checks: the structure and how far it has formed.
    // Read from the material, not from what was meant.
    const t = (material.current?.uniforms.uT?.value as number | undefined) ?? 0, drawn = `${formOf(t > 0.5 ? layer : source ?? layer)}:${t.toFixed(2)}`;
    if (gl.domElement.dataset.galaxy !== drawn) gl.domElement.dataset.galaxy = drawn;
    const turn = (f: Form) => (isFlat(f) ? Math.sin(time.value * 0.16) * 0.28 : time.value * 0.07);
    uniforms.uAngle.value.set(turn(formOf(source ?? layer)), turn(formOf(layer)));
  });
  if (handedOver) return null;
  // Its own place is in the shader (it differs between the two ends of a morph), so undo the group's transform.
  const t = layer.transform;
  return (
    <group position={[-t.x / t.scale, -t.y / t.scale, -t.z / t.scale]} scale={1 / t.scale}>
      <points geometry={geo} frustumCulled={false} renderOrder={2}>
        <shaderMaterial
          key={solid ? "solid" : "light"}
          transparent
          depthWrite={false}
          fog={false}
          blending={solid ? THREE.NormalBlending : THREE.AdditiveBlending}
          ref={(m) => { share(uniforms)(m); if (m) material.current = m; }}
          uniforms={uniforms}
          vertexShader={`attribute vec3 aFrom; attribute vec2 aId; uniform float uTime, uT, uSolid, uPx; uniform vec2 uAngle; uniform vec4 uPlaceA, uPlaceB; varying float vI, vE, vR;
            vec3 turn(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x*c - p.z*s, p.y, p.x*s + p.z*c); }
            void main(){
              float k = clamp(uT * 1.45 - aId.x * 0.45, 0.0, 1.0); float e = k*k*(3.0-2.0*k); float mid = sin(e * 3.14159);
              vec3 a = turn(aFrom, uAngle.x) * uPlaceA.w + uPlaceA.xyz, b = turn(position, uAngle.y) * uPlaceB.w + uPlaceB.xyz;
              vec3 p = mix(a, b, e);
              float an = aId.y * 6.283 + uTime * 0.6; p += vec3(cos(an), sin(an * 0.8) + 0.6, sin(an)) * mid * 3.2;
              p += vec3(sin(uTime*0.7 + aId.y*40.0), cos(uTime*0.6 + aId.y*31.0), 0.0) * 0.05;
              vI = aId.x; vE = e; vR = aId.y;
              vec4 mv = viewMatrix * vec4(p, 1.0);
              gl_PointSize = uPx * (uSolid > 0.5 ? 125.0 : 175.0 + 260.0 * pow(aId.y, 8.0)) * (1.0 + mid * 0.6) / -mv.z; gl_Position = projectionMatrix * mv; }`}
          fragmentShader={`uniform vec3 uA1, uA2, uB1, uB2; uniform float uOpacity, uSolid, uTime; varying float vI, vE, vR;
            void main(){ float d = length(gl_PointCoord - 0.5); float a = uSolid > 0.5 ? smoothstep(0.5, 0.4, d) : smoothstep(0.5, 0.0, d);
              float band = smoothstep(0.25, 0.95, fract(vI * 3.0 + vR * 0.35));
              vec3 c = mix(mix(uA1, uA2, band), mix(uB1, uB2, band), vE);
              float tw = uSolid > 0.5 ? 1.0 : 0.65 + 0.35 * sin(uTime * 2.0 + vR * 50.0);
              gl_FragColor = vec4(c, a * tw * uOpacity * 0.95);
              if (uSolid > 0.5) gl_FragColor = linearToOutputTexel(gl_FragColor); }`}
        />
      </points>
    </group>
  );
}

/** One plane strip per plant, bent by the current in the vertex shader. */
export function Kelp({ layer, scale, time }: Props) {
  const n = Math.max(16, Math.round(num(layer, "count", 90) * scale));
  const mesh = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1, 2, 22);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { uTime: time, uColor: { value: col(str(layer, "color", "#1fae8e")) }, uTip: { value: col(str(layer, "tip", "#b8ff9a")) }, uDeep: { value: col("#031826") }, uSun: { value: col("#c8fff0") } },
      vertexShader: `uniform float uTime; varying vec2 vUv; varying float vD, vS;
        void main(){ vUv = uv; vec4 base = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float h = uv.y; float s = base.x * 0.3 + base.z * 0.21; vS = fract(sin(dot(base.xz, vec2(12.9, 78.2))) * 43758.5);
          vec3 p = position;
          p.x *= mix(1.0, 0.42, h) * (1.0 + 0.16 * sin(h * 9.0 + vS * 6.0));
          vec4 w = instanceMatrix * vec4(p, 1.0);
          w.x += sin(uTime * 0.7 + h * 3.2 + s) * h * h * 2.2; w.z += cos(uTime * 0.5 + h * 2.4 + s) * h * h * 1.3;
          w.x += sin(h * 14.0 + s * 3.0) * 0.18;
          vec4 mv = modelViewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor, uTip, uDeep, uSun; uniform float uTime; varying vec2 vUv; varying float vD, vS;
        float hk(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float nk(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hk(i), hk(i+vec2(1.0,0.0)), f.x), mix(hk(i+vec2(0.0,1.0)), hk(i+vec2(1.0,1.0)), f.x), f.y); }
        void main(){
          float edge = abs(vUv.x - 0.5) * 2.0, y = vUv.y;
          float w = 0.96 - y * 0.52 + 0.1 * sin(y * 26.0 + vS * 9.0) + 0.05 * sin(y * 61.0 + vS * 4.0);
          if (edge > w) discard;
          float rib = smoothstep(0.11, 0.0, edge) * (1.0 - y * 0.3);
          float ribSide = smoothstep(0.22, 0.11, edge) * (1.0 - smoothstep(0.11, 0.0, edge));
          vec3 deepC = mix(uColor * 0.26, uColor * 0.62, nk(vec2(vUv.x * 6.0 + vS * 7.0, y * 16.0)));
          vec3 c = mix(deepC, mix(uColor, uTip, 0.25), smoothstep(0.02, 0.55, y));
          c = mix(c, uTip, pow(y, 1.7) * 0.9);
          c = mix(c, uTip * 1.12, rib * 0.55);
          c *= 0.78 + 0.28 * ribSide;
          float vein = smoothstep(0.04, 0.0, abs(fract(edge * 4.5 - y * 1.8 + vS * 3.0) - 0.5)) * smoothstep(0.06, 0.2, edge);
          c += uTip * vein * 0.16;
          float caust = pow(nk(vec2(vUv.x * 5.0 + uTime * 0.25, y * 9.0 - uTime * 0.18 + vS * 5.0)), 3.0);
          c += uSun * caust * 0.24 * (0.4 + y);
          float thin = smoothstep(w * 0.55, w, edge) * smoothstep(0.1, 0.0, abs(edge - w));
          c += uTip * thin * 0.35;
          c *= 0.52 + 0.52 * smoothstep(0.0, 0.4, y);
          c = mix(c, uDeep, smoothstep(24.0, 86.0, vD));
          gl_FragColor = vec4(c, 1.0);${OUT}
        }`,
    });
    const m = new THREE.InstancedMesh(geo, mat, n), r = rng(31), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1, z = 14 - r() * 55, x = side * (1.6 + (30 - z) * 0.14 + r() * 13);
      M.compose(new THREE.Vector3(x, -5, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (r() - 0.5) * 1.4), new THREE.Vector3(0.7 + r() * 0.8, 5 + r() * 11, 1));
      m.setMatrixAt(i, M);
    }
    m.frustumCulled = false;
    return m;
  }, [layer, n, time]);
  useDispose(mesh);
  return <primitive object={mesh} />;
}

function useDispose(o: THREE.Object3D): void {
  useEffect(() => () => o.traverse((c) => {
    const m = c as THREE.Mesh;
    m.geometry?.dispose();
    for (const x of ([] as THREE.Material[]).concat(m.material ?? [])) x.dispose();
  }), [o]);
}

/** A pointed, cupped leaf blade (three columns, five rows) shared by every leaf instance. */
function leafGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], W = 3, H = 5;
  for (let y = 0; y <= H; y++) {
    const v = y / H, w = Math.sin(Math.pow(v, 0.75) * Math.PI) * 0.36 + 0.02;
    for (let x = 0; x <= W; x++) {
      const u = x / W - 0.5;
      pos.push(u * 2 * w, (v - 0.5) * 1.28, Math.abs(u) * 0.24 * Math.sin(v * Math.PI) - 0.2 * Math.sin(v * Math.PI));
      uv.push(u + 0.5, v);
    }
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * (W + 1) + x; idx.push(i, i + 1, i + W + 1, i + 1, i + W + 2, i + W + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Two great trees whose limbs arch over the view, with instanced leaves at the ends that turn in the wind. */
export function Branches({ layer, scale, time }: Props) {
  const group = useMemo(() => {
    const g = new THREE.Group(), r = rng(9), up = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    const bark = new THREE.ShaderMaterial({
      uniforms: { uBark: { value: col(str(layer, "color", "#4a3522")) }, uMoss: { value: col("#5a8a3a") }, uSun: { value: col("#ffd98a") } },
      vertexShader: `varying vec2 vUv; varying vec3 vN, vW; varying float vS;
        void main(){ vUv = uv; vec4 c = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          vS = fract(sin(dot(c.xz, vec2(12.9, 78.2))) * 43758.5);
          mat3 m = mat3(modelMatrix) * mat3(instanceMatrix); vN = normalize(m * normal);
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 uBark, uMoss, uSun; varying vec2 vUv; varying vec3 vN, vW; varying float vS;
        float hb(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float nb(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hb(i), hb(i+vec2(1.0,0.0)), f.x), mix(hb(i+vec2(0.0,1.0)), hb(i+vec2(1.0,1.0)), f.x), f.y); }
        void main(){
          vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
          vec3 L = normalize(vec3(-0.45, 0.75, 0.4));
          float n1 = nb(vec2(vUv.x * 22.0 + vS * 30.0, vUv.y * 5.0 + vS * 9.0));
          float n2 = nb(vec2(vUv.x * 54.0 + vS * 11.0, vUv.y * 11.0));
          float ridge = smoothstep(0.3, 0.78, 0.55 * n1 + 0.45 * n2);
          float groove = smoothstep(0.42, 0.14, 0.55 * n1 + 0.45 * n2);
          vec3 base = mix(uBark * 0.3, uBark * 1.28, ridge);
          base *= 0.85 + 0.3 * nb(vec2(vUv.x * 8.0, vUv.y * 3.0 + vS * 7.0));
          float mossMask = smoothstep(0.5, 0.86, nb(vec2(vUv.x * 6.0 + vS * 5.0, vUv.y * 3.0)) * 0.7 + max(0.0, N.y) * 0.55);
          base = mix(base, uMoss * (0.45 + 0.55 * ridge), mossMask * 0.6);
          base *= 1.0 - groove * 0.35;
          float diff = max(0.0, dot(N, L));
          float ao = mix(0.46, 1.0, ridge);
          vec3 c = base * (0.34 + 0.98 * diff) * ao;
          float spec = pow(max(0.0, dot(N, normalize(L + V))), 22.0);
          c += uSun * spec * 0.3 * ridge;
          c += uSun * pow(1.0 - max(0.0, dot(N, V)), 3.2) * 0.55 * (0.4 + 0.6 * ridge);
          c += vec3(0.3, 0.5, 0.62) * pow(max(0.0, dot(N, normalize(vec3(0.6, -0.3, -0.5)))), 2.0) * 0.1;
          gl_FragColor = vec4(c, 1.0);${OUT}
        }`,
    });
    const tips: THREE.Vector3[] = [];
    const trees = [{ x: -13, z: 2, s: 10, seed: 21, lean: 0.12 }, { x: 14, z: -2, s: 11, seed: 45, lean: -0.12 }, { x: -17, z: -20, s: 14, seed: 63, lean: 0.1 }, { x: 19, z: -26, s: 15, seed: 90, lean: -0.1 }];
    const limbGeo = new THREE.CylinderGeometry(0.72, 1, 1, scale < 0.5 ? 6 : 8, scale < 0.5 ? 1 : 3);
    for (const t of trees) {
      const segs = branchSegments(t.seed, scale < 0.5 ? 5 : 6);
      const im = new THREE.InstancedMesh(limbGeo, bark, segs.length);
      segs.forEach((s, i) => {
        const at = (p: [number, number, number]) => new THREE.Vector3(t.x + (p[0] + (p[1] + 1) * t.lean) * t.s, -4 + (p[1] + 1) * t.s, t.z + p[2] * t.s);
        const a = at(s.a), b = at(s.b), d = b.clone().sub(a), len = d.length(), w = (0.075 * t.s) / 1.85 ** s.level;
        M.compose(a.clone().add(b).multiplyScalar(0.5), q.setFromUnitVectors(up, d.normalize()), new THREE.Vector3(w, len * 1.04, w));
        im.setMatrixAt(i, M);
        if (s.level >= 4) tips.push(b);
      });
      im.frustumCulled = false;
      g.add(im);
    }
    const per = scale < 0.5 ? 4 : 8, leafGeo = leafGeometry();
    const leaves = new THREE.InstancedMesh(leafGeo, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { uTime: time, uLeaf: { value: col(str(layer, "leaf", "#8fc24a")) }, uSun: { value: col("#ffe9a8") }, uDeep: { value: col("#12260f") } },
      vertexShader: `uniform float uTime; varying vec2 vUv; varying vec3 vN, vV; varying float vS;
        void main(){ vUv = uv; vec4 c = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          vS = fract(sin(dot(c.xyz, vec3(12.9, 78.2, 37.7))) * 43758.5);
          float a = sin(uTime * (0.8 + vS) + c.x) * 0.5; float b = cos(uTime * (0.6 + vS * 0.7) + c.z) * 0.35;
          mat3 rot = mat3(cos(a), -sin(a), 0.0, sin(a), cos(a), 0.0, 0.0, 0.0, 1.0) * mat3(1.0, 0.0, 0.0, 0.0, cos(b), -sin(b), 0.0, sin(b), cos(b));
          vec3 p = rot * position;
          vec4 w = instanceMatrix * vec4(p, 1.0); w.x += sin(uTime * 0.6 + c.y * 0.4) * 0.12;
          vec4 mv = modelViewMatrix * w; vV = mv.xyz;
          vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * (rot * normal));
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uLeaf, uSun, uDeep; varying vec2 vUv; varying vec3 vN, vV; varying float vS;
        void main(){
          float x = abs(vUv.x - 0.5) * 2.0;
          vec3 base = mix(uLeaf * 0.55, uLeaf * 1.2, smoothstep(0.1, 0.9, vUv.y + vS * 0.35));
          base = mix(base, mix(uLeaf, vec3(1.0, 0.92, 0.55), 0.5), smoothstep(0.55, 1.0, vS) * 0.35);
          float mid = smoothstep(0.09, 0.0, x);
          float side = smoothstep(0.05, 0.0, abs(fract(vUv.y * 4.5 - x * 1.6 + vS * 3.0) - 0.5)) * smoothstep(0.05, 0.2, x);
          vec3 N = normalize(vN), V = normalize(-vV);
          float light = 0.5 + 0.5 * dot(N, normalize(vec3(-0.4, 0.8, 0.5)));
          vec3 c = base * (0.46 + 0.7 * light);
          c *= 1.0 + mid * 0.28 - side * 0.18;
          c *= 0.6 + 0.5 * smoothstep(0.0, 0.35, vUv.y);
          c = mix(c, uDeep, smoothstep(0.25, 0.0, vUv.y) * 0.35);
          float rim = pow(1.0 - abs(dot(N, V)), 2.0);
          c += uSun * rim * 0.3 + uSun * smoothstep(0.8, 1.0, vUv.y) * 0.3;
          gl_FragColor = vec4(c, 1.0);${OUT}
        }`,
    }), tips.length * per);
    tips.forEach((t, i) => {
      for (let k = 0; k < per; k++) {
        M.compose(t.clone().add(new THREE.Vector3((r() - 0.5) * 1.7, (r() - 0.5) * 1.4, (r() - 0.5) * 1.7)), q.setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)), new THREE.Vector3().setScalar(0.55 + r() * 0.85));
        leaves.setMatrixAt(i * per + k, M);
      }
    });
    leaves.frustumCulled = false;
    g.add(leaves);
    return g;
  }, [layer, scale, time]);
  useDispose(group);
  return <primitive object={group} />;
}

function petalGeometry(petals: number, cup: number): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], part: number[] = [], idx: number[] = [], W = 5, H = 7;
  for (let p = 0; p < petals; p++) {
    const a = (p / petals) * Math.PI * 2, base = pos.length / 3, len = 0.88 + 0.14 * Math.sin(p * 2.3);
    for (let y = 0; y <= H; y++)
      for (let x = 0; x <= W; x++) {
        const v = y / H, u = x / W - 0.5, w = Math.sin(Math.min(1, v * 0.88 + 0.08) * Math.PI) * 0.56 + 0.06 * v * Math.sin(v * 9.0 + p * 1.7), rad = 0.12 + v * len, h = cup * v * v * (0.8 + 0.25 * Math.sin(u * 6.0 + p)) + Math.abs(u) * 0.26 * v + 0.05 * Math.sin(v * 7.0 + p) * v;
        const lx = u * w, X = Math.cos(a) * rad - Math.sin(a) * lx, Z = Math.sin(a) * rad + Math.cos(a) * lx;
        pos.push(X, h, Z); uv.push(u + 0.5, v); part.push(0);
      }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = base + y * (W + 1) + x; idx.push(i, i + 1, i + W + 1, i + 1, i + W + 2, i + W + 1); }
  }
  const seg = 14, rings = 3, base = pos.length / 3;
  for (let ri = 0; ri <= rings; ri++) for (let sI = 0; sI <= seg; sI++) {
    const rr = (ri / rings) * 0.19, aa = (sI / seg) * Math.PI * 2;
    pos.push(Math.cos(aa) * rr, cup * 1.12 + (1 - Math.pow(ri / rings, 1.4)) * 0.2 + 0.03 * Math.sin(aa * 7 + ri), Math.sin(aa) * rr);
    uv.push(sI / seg, ri / rings); part.push(1);
  }
  for (let ri = 0; ri < rings; ri++) for (let sI = 0; sI < seg; sI++) { const i = base + ri * (seg + 1) + sI; idx.push(i, i + 1, i + seg + 1, i + 1, i + seg + 2, i + seg + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("aPart", new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** A meadow: instanced flowers that open when they arrive, on bending stems, thicker toward the edges. */
export function Flora({ layer, scale, time }: Props) {
  const group = useMemo(() => {
    const g = new THREE.Group(), n = Math.max(24, Math.round(num(layer, "count", 120) * scale)), r = rng(17), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    const born = { value: time.value };
    const heads = new THREE.InstancedMesh(petalGeometry(8, 0.44), new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { uTime: time, uBorn: born, uA: { value: col(str(layer, "color", "#e8538a")) }, uB: { value: col(str(layer, "color2", "#ffb35c")) }, uSun: { value: col("#fff3c4") } },
      vertexShader: `attribute float aPart; uniform float uTime, uBorn; varying vec2 vUv; varying float vS, vPart, vCurve;
        void main(){ vUv = uv; vPart = aPart; vec4 c = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); vS = fract(sin(dot(c.xz, vec2(12.9, 78.2))) * 43758.5);
          float open = smoothstep(0.0, 1.0, (uTime - uBorn) * 0.9 - vS * 1.2); open = 0.12 + 0.88 * open;
          vec3 p = position; float R = length(p.xz); float wave = sin(uTime * 1.1 + vS * 9.0 + p.x * 2.0) * 0.04 * R;
          p.xz *= open; p.y += (1.0 - open) * R * 0.9 + wave; vCurve = R;
          vec4 w = instanceMatrix * vec4(p, 1.0); w.x += sin(uTime * 0.7 + c.x * 0.3 + c.z * 0.2) * 0.25;
          gl_Position = projectionMatrix * modelViewMatrix * w; }`,
      fragmentShader: `uniform vec3 uA, uB, uSun; uniform float uTime; varying vec2 vUv; varying float vS, vPart, vCurve;
        void main(){
          if (vPart > 0.5) {
            float dots = step(0.68, fract(sin(dot(floor(vUv * vec2(44.0, 15.0)), vec2(127.1, 311.7))) * 43758.5453));
            vec3 c = mix(vec3(1.0, 0.5, 0.1), vec3(1.0, 0.9, 0.42), 1.0 - vUv.y);
            c *= 0.78 + 0.34 * dots;
            c += vec3(1.0, 0.96, 0.75) * smoothstep(0.22, 0.0, length(vUv - vec2(0.45, 0.25))) * 0.55;
            gl_FragColor = vec4(c, 1.0);${OUT}
            return;
          }
          vec3 base = mix(uA, uB, smoothstep(0.25, 0.95, vS));
          vec3 deep = mix(base * 0.34, vec3(0.32, 0.04, 0.16), 0.35);
          float y = vUv.y, ax = abs(vUv.x - 0.5) * 2.0;
          vec3 c = mix(deep, base, smoothstep(0.0, 0.5, y));
          c = mix(c, mix(base, vec3(1.0), 0.5), smoothstep(0.45, 1.0, y) * 0.8);
          float vein = smoothstep(0.06, 0.0, abs(fract(ax * 3.5 - y * 0.6 + vS * 4.0) - 0.5)) * smoothstep(0.06, 0.24, y) * ax;
          c *= 1.0 - vein * 0.24;
          c += base * smoothstep(0.05, 0.0, ax) * 0.3 * (1.0 - y * 0.6);
          c *= 0.68 + 0.36 * smoothstep(0.0, 0.1, ax + 0.04);
          c *= 0.86 + 0.18 * sin(vS * 40.0 + y * 9.0);
          c += uSun * pow(y, 6.0) * 0.3;
          c *= 0.9 + 0.12 * smoothstep(0.3, 0.9, y) * (0.5 + 0.5 * sin(vCurve * 14.0 + uTime));
          gl_FragColor = vec4(c, 1.0);${OUT}
        }`,
    }), n);
    const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.075, 1, 6, 3), new THREE.ShaderMaterial({
      uniforms: { uTime: time, uLeaf: { value: col(str(layer, "leaf", "#5f9150")) }, uSun: { value: col("#fff1c4") } },
      vertexShader: `uniform float uTime; varying vec3 vN, vW; varying float vH;
        void main(){ vec4 c = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); vH = uv.y;
          vec3 p = position; float h = uv.y; p.x += sin(uTime * 0.7 + c.x * 0.3 + c.z * 0.2) * 0.25 * pow(h, 1.6);
          vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0); vW = w.xyz;
          vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 uLeaf, uSun; uniform float uTime; varying vec3 vN, vW; varying float vH;
        void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
          float light = 0.5 + 0.5 * dot(N, normalize(vec3(-0.4, 0.8, 0.5)));
          vec3 c = mix(uLeaf * 0.3, uLeaf * 1.05, smoothstep(0.0, 0.7, vH));
          float ring = smoothstep(0.06, 0.0, abs(fract(vH * 5.0) - 0.5));
          c *= 0.72 + 0.5 * light + ring * 0.12;
          c += uSun * pow(1.0 - max(0.0, dot(N, V)), 2.5) * 0.35;
          c *= 0.65 + 0.4 * smoothstep(0.0, 0.25, vH);
          gl_FragColor = vec4(c, 1.0);${OUT}
        }`,
    }), n);
    for (let i = 0; i < n; i++) {
      const near = i < n * 0.3, side = i % 2 ? 1 : -1, z = near ? 16 - r() * 12 : 4 - r() * 60, x = near ? side * (1.6 + (30 - z) * 0.12 + r() * 5) : (r() - 0.5) * 70;
      const ground = terrainHeight(x, z, 3.5), s = near ? 0.75 + r() * 0.7 : 0.8 + r() * 1.1, h = near ? 2.2 + r() * 3.4 : 1.4 + r() * 2;
      const top = new THREE.Vector3(x, Math.max(-3, ground) + h, z);
      heads.setMatrixAt(i, M.compose(top, q.setFromEuler(new THREE.Euler(0.5 + r() * 0.5, r() * 6, (r() - 0.5) * 0.4)), new THREE.Vector3().setScalar(s)));
      stems.setMatrixAt(i, M.compose(new THREE.Vector3(x, top.y - h / 2, z), q.identity(), new THREE.Vector3(1, h, 1)));
    }
    heads.frustumCulled = stems.frustumCulled = false;
    g.add(heads, stems);
    return g;
  }, [layer, scale, time]);
  useDispose(group);
  return <primitive object={group} />;
}

/** Petals in the air: point sprites cut to a petal outline, each with its own turn, vein and curl. */
export function Petals({ layer, scale, time }: Props) {
  const n = Math.max(24, Math.round(num(layer, "count", 200) * scale));
  const geo = useMemo(() => {
    const r = rng(77), p = new Float32Array(n * 3), s = new Float32Array(n);
    for (let i = 0; i < n; i++) { p.set([(r() - 0.5) * 70, r() * 34, 14 - r() * 60], i * 3); s[i] = r(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(s, 1));
    return g;
  }, [n]);
  useEffect(() => () => geo.dispose(), [geo]);
  const uniforms = useMemo(() => ({ uTime: time, uColor: { value: col(str(layer, "color", "#f27ba2")) }, uColor2: { value: col(str(layer, "color2", "#ffd7a0")) }, uOpacity: { value: typeof layer.opacity === "number" ? layer.opacity : 1 } }), [layer, time]);
  return (
    <points geometry={geo} frustumCulled={false}>
      <shaderMaterial transparent depthWrite={false} ref={share(uniforms)} uniforms={uniforms}
        vertexShader={`attribute float aSeed; uniform float uTime; varying float vS, vA, vD; void main(){ vec3 p = position; float t = uTime * (0.5 + aSeed * 0.6); p.y = -4.0 + mod(p.y - t * 1.5, 34.0); p.x += sin(t * 0.8 + aSeed * 40.0) * 2.6; vS = aSeed; vA = aSeed * 40.0 + uTime * (0.6 + aSeed); vec4 mv = modelViewMatrix * vec4(p, 1.0); vD = -mv.z; gl_PointSize = (170.0 + aSeed * 190.0) / max(4.0, -mv.z); gl_Position = projectionMatrix * mv; }`}
        fragmentShader={`uniform vec3 uColor, uColor2; uniform float uOpacity; varying float vS, vA, vD; void main(){ vec2 p = gl_PointCoord - 0.5; float c = cos(vA), s = sin(vA); p = mat2(c, -s, s, c) * p; p.x *= 1.45 + 1.5 * abs(sin(vA * 0.7)); float y = clamp(p.y + 0.5, 0.0, 1.0); float w = 0.42 * pow(sin(y * 3.14159), 0.7); float notch = smoothstep(0.1, 0.0, abs(p.x)) * smoothstep(0.86, 1.0, y) * 0.14; float a = smoothstep(w - notch, w - notch - 0.05, abs(p.x)) * smoothstep(0.0, 0.06, y); if (a < 0.02) discard; vec3 k = mix(uColor * 0.72, uColor, smoothstep(0.0, 0.5, y)); k = mix(k, mix(uColor, uColor2, 0.6), smoothstep(0.55, 1.0, y) * (0.4 + 0.5 * vS)); k *= 1.0 - smoothstep(0.05, 0.0, abs(p.x)) * 0.22; k += vec3(1.0, 0.95, 0.85) * smoothstep(0.06, 0.0, abs(abs(p.x) - w + 0.03)) * 0.28; k *= 0.82 + 0.3 * smoothstep(16.0, 4.0, vD); gl_FragColor = vec4(k, a * uOpacity * 0.94);${OUT}}`} />
    </points>
  );
}

function shardGeometry(): THREE.BufferGeometry {
  const body = new THREE.CylinderGeometry(0.62, 0.8, 1, 6, 3).toNonIndexed(), tip = new THREE.CylinderGeometry(0.04, 0.62, 0.42, 6, 1).toNonIndexed();
  tip.translate(0, 0.71, 0);
  const a = body.getAttribute("position").array as Float32Array, b = tip.getAttribute("position").array as Float32Array;
  const p = new Float32Array(a.length + b.length);
  p.set(a); p.set(b, a.length);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(p, 3));
  g.translate(0, 0.5, 0);
  g.computeVertexNormals(); // non-indexed: one normal per facet
  return g;
}

/**
 * Crystal clusters. The refraction is computed, not sampled: the view ray is bent at each facet once per
 * colour, and looked up in the world's own sky gradient, so the split colours belong to this world and no
 * second render of the scene is needed (which a phone could not afford). Facets also carry internal fracture
 * lines, occluded bases, tight specular glints and a cool/warm rim so the cluster reads as cut stone.
 */
export function CrystalCluster({ layer, scale, time, sky }: Props & { sky: [string, string, string] }) {
  const mesh = useMemo(() => {
    const n = Math.max(12, Math.round(num(layer, "count", 34) * Math.max(0.5, scale))), r = rng(23), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    const mat = new THREE.ShaderMaterial({
      transparent: true, uniforms: { uTime: time, uA: { value: col(str(layer, "color", "#9be8ff")) }, uB: { value: col(str(layer, "color2", "#d59bff")) }, uTop: { value: col(sky[0]) }, uLow: { value: col(sky[2]) }, uOpacity: { value: typeof layer.opacity === "number" ? layer.opacity : 1 } },
      vertexShader: `varying vec3 vN, vW, vL; varying float vS, vH;
        void main(){ vec4 c = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          vS = fract(sin(dot(c.xz, vec2(12.9, 78.2))) * 43758.5); vH = position.y; vL = position;
          mat3 m = mat3(modelMatrix) * mat3(instanceMatrix); vN = normalize(m * (normal / vec3(dot(m[0],m[0]), dot(m[1],m[1]), dot(m[2],m[2]))));
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 uA, uB, uTop, uLow; uniform float uTime, uOpacity; varying vec3 vN, vW, vL; varying float vS, vH;
        float sky(vec3 d){ return smoothstep(-0.5, 0.7, d.y + sin(d.x * 7.0 + uTime * 0.15) * 0.12); }
        float hc(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){ vec3 N = normalize(vN), V = normalize(vW - cameraPosition); if (dot(N, V) > 0.0) N = -N;
          float fres = pow(1.0 - abs(dot(N, V)), 2.5);
          vec3 bend = vec3(sky(refract(V, N, 0.72)), sky(refract(V, N, 0.68)), sky(refract(V, N, 0.63)));
          vec3 tint = mix(uA, uB, clamp(vS * 0.8 + vH * 0.3, 0.0, 1.0));
          float facet = hc(floor(N.xz * 4.0 + N.y * 7.0 + vS * 13.0));
          vec3 c = mix(uLow, uTop, bend) * (0.62 + 0.35 * facet) + tint * (0.16 + 0.34 * bend.gbr);
          float crack = smoothstep(0.06, 0.0, abs(fract(vL.y * 5.0 + vL.x * 2.4 + vS * 3.0) - 0.5)) * smoothstep(0.12, 0.5, vL.y);
          float core = smoothstep(0.55, 0.0, abs(vL.x)) * smoothstep(0.85, 0.1, vL.y);
          c = mix(c, tint * 0.55 + uLow * 0.3, crack * 0.5);
          c += tint * core * 0.22 + uLow * 0.12 * core;
          c *= 0.45 + 0.65 * smoothstep(0.0, 1.0, vH);
          vec3 L = normalize(vec3(-0.8, 0.7, 0.4)), Lw = normalize(vec3(0.7, 0.25, -0.5));
          float spec = pow(max(0.0, dot(reflect(V, N), L)), 48.0) * 1.6 + pow(max(0.0, dot(reflect(V, N), L)), 10.0) * 0.3;
          float specW = pow(max(0.0, dot(reflect(V, N), Lw)), 26.0) * 0.7;
          c += vec3(1.0) * spec + vec3(1.0, 0.82, 0.62) * specW;
          c += tint * fres * 0.8 + vec3(0.75, 0.92, 1.0) * pow(fres, 3.0) * 0.45;
          c += tint * pow(max(0.0, dot(N, L)), 2.0) * 0.32;
          c *= 0.96 + 0.06 * sin(uTime * 0.9 + vS * 20.0 + facet * 6.0);
          gl_FragColor = vec4(c, (0.84 + fres * 0.16) * uOpacity);${OUT}}`,
    });
    const m = new THREE.InstancedMesh(shardGeometry(), mat, n);
    const hubs = [[-5.4, 5], [5.8, 2], [-9, -16], [10.5, -20], [-22, -30], [-3.6, 14], [3.9, 15]];
    for (let i = 0; i < n; i++) {
      const [hx, hz] = hubs[i % hubs.length], a = r() * 6.28, d = r() * 2.6, lead = i < hubs.length;
      const tilt = lead ? 0.08 : 0.25 + r() * 0.5, h = (lead ? 9 : 3 + r() * 5) * (hz > 10 ? 0.55 : hz < -10 ? 1.6 : 1), w = (0.8 + r() * 0.8) * (hz > 10 ? 0.7 : hz < -10 ? 1.6 : 1);
      M.compose(new THREE.Vector3(hx + Math.cos(a) * d, hz > 10 ? -1.6 : hz > -10 ? -3 : -6, hz + Math.sin(a) * d), q.setFromEuler(new THREE.Euler(Math.sin(a) * tilt, r() * 3, -Math.cos(a) * tilt)), new THREE.Vector3(w, h, w));
      m.setMatrixAt(i, M);
    }
    m.frustumCulled = false;
    return m;
  }, [layer, scale, time, sky]);
  useDispose(mesh);
  return <primitive object={mesh} />;
}

/** A board that runs to the horizon: traces with pulses that travel along them, glowing solder pads, chips. */
export function CircuitNet({ layer, scale, time }: Props) {
  const group = useMemo(() => {
    const g = new THREE.Group(), pos: number[] = [], along: number[] = [], pads: number[] = [], padAlong: number[] = [];
    const boards = scale < 0.5 ? 5 : 9;
    for (let b = 0; b < boards; b++) {
      const bx = ((b % 3) - 1) * 26, bz = 8 - Math.floor(b / 3) * 28;
      let run = 0;
      circuitSegments(40 + b, Math.round(num(layer, "traces", 60) * Math.max(0.5, scale) * 0.5)).forEach(([p, q], i) => {
        const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (i % 10 === 0) run = b * 7 + i * 1.7;
        pos.push(bx + p[0] * 13, -4, bz + p[1] * 13, bx + q[0] * 13, -4, bz + q[1] * 13);
        along.push(run, run + len);
        if ((i % 3 === 0 || i === 0) && pads.length < 2600) { pads.push(bx + q[0] * 13, -3.96, bz + q[1] * 13); padAlong.push(run + len); }
        run += len;
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("aAlong", new THREE.Float32BufferAttribute(along, 1));
    const lines = new THREE.LineSegments(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: time, uA: { value: col(str(layer, "color", "#3dffa2")) }, uB: { value: col(str(layer, "color2", "#ffb454")) } },
      vertexShader: `attribute float aAlong; varying float vL, vD; void main(){ vL = aAlong; vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uA, uB; uniform float uTime; varying float vL, vD; void main(){
        float f = fract(vL * 0.45 - uTime * 0.35);
        float pulse = pow(f, 14.0) + pow(f, 3.0) * 0.18;
        float trail = pow(1.0 - f, 8.0) * 0.12;
        vec3 c = uA * 0.34 + uB * pulse * 2.2 + uA * trail;
        gl_FragColor = vec4(c, (0.42 + pulse * 0.9 + trail) * smoothstep(95.0, 25.0, vD));${OUT}}`,
    }));
    lines.frustumCulled = false;
    const padGeo = new THREE.BufferGeometry();
    padGeo.setAttribute("position", new THREE.Float32BufferAttribute(pads, 3));
    padGeo.setAttribute("aAlong", new THREE.Float32BufferAttribute(padAlong, 1));
    const padPoints = new THREE.Points(padGeo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: time, uA: { value: col(str(layer, "color", "#3dffa2")) }, uB: { value: col(str(layer, "color2", "#ffb454")) }, uPx: { value: 1 } },
      vertexShader: `attribute float aAlong; uniform float uTime, uPx; varying float vP, vD; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; float f = fract(aAlong * 0.45 - uTime * 0.35); vP = step(0.5, fract(aAlong * 0.13)) * 0.35 + pow(f, 10.0); gl_PointSize = uPx * (40.0 + 150.0 * pow(f, 8.0)) / max(6.0, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uA, uB; varying float vP, vD; void main(){ float d = length(gl_PointCoord - 0.5); float halo = smoothstep(0.5, 0.0, d); float core = smoothstep(0.16, 0.04, d); vec3 c = mix(uA, uB, clamp(vP * 3.0, 0.0, 1.0)); float a = (halo * halo * 0.5 + core) * (0.4 + vP) * smoothstep(95.0, 25.0, vD); gl_FragColor = vec4(c * (0.8 + core * 1.4), a);${OUT}}`,
    }));
    padPoints.frustumCulled = false;
    const n = Math.round(46 * Math.max(0.5, scale)), r = rng(3), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    const chips = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.ShaderMaterial({
      uniforms: { uTime: time, uA: { value: col(str(layer, "color", "#3dffa2")) }, uB: { value: col(str(layer, "color2", "#ffb454")) } },
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying float vS, vD; void main(){ vUv = uv; vN = normal; vec4 c = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); vS = fract(sin(dot(c.xz, vec2(12.9, 78.2))) * 43758.5); vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uA, uB; uniform float uTime; varying vec2 vUv; varying vec3 vN; varying float vS, vD;
        float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){
          vec2 e = min(vUv, 1.0 - vUv); float edge = smoothstep(0.05, 0.0, min(e.x, e.y));
          vec3 c = vec3(0.015, 0.06, 0.045) * (0.6 + 0.7 * abs(vN.y));
          c *= 0.7 + 0.5 * smoothstep(0.0, 0.25, vUv.y);
          c += uA * edge * 0.85 + vec3(0.45, 0.55, 0.5) * edge * 0.12;
          if (vN.y > 0.5) {
            vec2 g = fract(vUv * 6.0) - 0.5; float dot_ = smoothstep(0.2, 0.09, length(g));
            float on = step(0.55, fract(sin(dot(floor(vUv * 6.0) + vS * 9.0, vec2(12.9, 78.2))) * 43758.5453 + floor(uTime * 2.0) * 0.13));
            c += mix(uA, uB, vS) * dot_ * on;
            float grid = smoothstep(0.06, 0.0, abs(fract(vUv.x * 8.0 + vUv.y * 2.0) - 0.5)) * step(0.4, hh(floor(vUv * vec2(8.0, 4.0)) + vS * 5.0));
            c += uA * grid * 0.28 * (0.6 + 0.4 * sin(uTime * 1.6 + vUv.x * 9.0));
            c += vec3(0.5, 0.7, 0.62) * smoothstep(0.07, 0.0, abs(vUv.y - 0.82)) * step(abs(vUv.x - 0.5), 0.3) * 0.35;
            c *= 0.82 + 0.24 * smoothstep(0.45, 0.9, vS);
          } else {
            float pins = step(0.8, fract(vUv.x * 7.0 + 0.5)) * smoothstep(0.22, 0.08, abs(vUv.y - 0.5));
            c += vec3(0.85, 0.68, 0.3) * pins * 0.55;
            c += vec3(0.55, 0.75, 0.7) * edge * 0.2;
          }
          gl_FragColor = vec4(mix(c, vec3(0.012, 0.05, 0.035), smoothstep(25.0, 90.0, vD)), 1.0);${OUT}}`,
    }), n);
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1, z = 14 - r() * 70, x = side * (5 + (30 - z) * 0.12 + r() * 20), h = 0.5 + r() ** 3 * 7;
      chips.setMatrixAt(i, M.compose(new THREE.Vector3(x, -4 + h / 2, z), q, new THREE.Vector3(1.6 + r() * 2.6, h, 1.6 + r() * 2.6)));
    }
    chips.frustumCulled = false;
    g.add(lines, padPoints, chips);
    return g;
  }, [layer, scale, time]);
  useDispose(group);
  return <primitive object={group} />;
}

type Pen = CanvasRenderingContext2D;
const DOODLES: Array<(g: Pen, w: (n: number) => number) => void> = [
  (g, w) => { g.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * 6.5; g.lineTo(128 + Math.cos(a) * 58 + w(4), 128 + Math.sin(a) * 58 + w(4)); } g.stroke(); g.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * 6.4; g.lineTo(128 + Math.cos(a) * 104 + w(4), 128 + Math.sin(a) * 26 + Math.cos(a) * 22 + w(4)); } g.stroke(); },
  (g, w) => { g.beginPath(); for (let i = 0; i <= 5; i++) { const a = -1.57 + (i * 4 * Math.PI) / 5; g.lineTo(128 + Math.cos(a) * 92 + w(8), 128 + Math.sin(a) * 92 + w(8)); } g.stroke(); },
  (g, w) => { g.beginPath(); g.moveTo(128 + w(4), 30); g.quadraticCurveTo(186, 90, 170 + w(4), 176); g.lineTo(86 + w(4), 176); g.quadraticCurveTo(70, 90, 128, 30); g.stroke(); g.beginPath(); g.arc(128 + w(3), 104 + w(3), 19, 0, 6.6); g.stroke(); for (const x of [86, 170]) { g.beginPath(); g.moveTo(x, 140); g.lineTo(x + (x < 128 ? -34 : 34) + w(4), 196 + w(4)); g.lineTo(x, 176); g.stroke(); } g.beginPath(); g.moveTo(104, 184); g.lineTo(116 + w(5), 226); g.lineTo(128, 192); g.lineTo(142 + w(5), 230); g.lineTo(152, 184); g.stroke(); },
  (g, w) => { g.beginPath(); for (let i = 0; i <= 90; i++) { const a = i * 0.24, r = 8 + i * 1.02; g.lineTo(128 + Math.cos(a) * r + w(3), 128 + Math.sin(a) * r + w(3)); } g.stroke(); },
  (g, w) => { g.beginPath(); g.moveTo(52, 170); for (const [x, y, r] of [[80, 138, 34], [128, 110, 44], [178, 138, 36]]) g.arc(x + w(4), y + w(4), r, Math.PI, 0); g.lineTo(206, 172 + w(4)); g.closePath(); g.stroke(); },
  (g, w) => { g.beginPath(); for (let i = 0; i <= 30; i++) { const a = (i / 30) * 6.5; g.lineTo(180 + Math.cos(a) * 34 + w(3), 80 + Math.sin(a) * 34 + w(3)); } g.stroke(); for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(150 - k * 6, 96 + k * 12); g.lineTo(44 + k * 20 + w(8), 196 + k * 12 + w(6)); g.stroke(); } },
];
const PENS = ["#1f1d2b", "#d6336c", "#2f7de1", "#f2a900", "#1f7a3f"];

const SKETCH_SIZE = 288;

/** One hand-drawn take: hatched felt-pen fill, a fat ink pass with a thinner offset pass, a drawn shadow and paper tooth. */
function paintSketch(draw: (typeof DOODLES)[number], pen: string, fill: string, r: () => number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = SKETCH_SIZE;
  const g = c.getContext("2d")!, k = SKETCH_SIZE / 256;
  g.scale(k, k);
  const wob = (m: number) => (r() - 0.5) * m * 1.6;
  g.lineCap = g.lineJoin = "round";
  // drawn shadow under the marks
  g.save(); g.translate(6, 7); g.strokeStyle = "rgba(52, 46, 86, 0.24)"; g.lineWidth = 10; draw(g, wob); g.restore();
  // felt-pen colour: diagonal hatching kept inside the shape's middle, then a lighter cross-hatch
  g.save(); g.globalAlpha = 0.5; g.strokeStyle = fill; g.lineWidth = 8; g.beginPath(); g.arc(128, 128, 76, 0, 6.3); g.clip();
  for (let x = -80; x < 320; x += 13) { g.beginPath(); g.moveTo(x + wob(5), 226); g.lineTo(x + 140 + wob(5), 34); g.stroke(); }
  g.globalAlpha = 0.34; g.lineWidth = 4;
  for (let x = -20; x < 300; x += 17) { g.beginPath(); g.moveTo(x + 160 + wob(5), 214); g.lineTo(x - 20 + wob(5), 46); g.stroke(); }
  g.restore();
  // ink: a wide offset pass, the main stroke, and a thin search line
  g.save(); g.globalAlpha = 0.45; g.strokeStyle = pen; g.lineWidth = 10.5; g.translate(wob(3), wob(3)); draw(g, wob); g.restore();
  g.strokeStyle = pen; g.lineWidth = 7.2; draw(g, wob);
  g.save(); g.translate(wob(2), wob(2)); g.globalAlpha = 0.62; g.lineWidth = 2.6; draw(g, wob); g.restore();
  // white gouache highlights along the upper-left
  g.save(); g.globalAlpha = 0.78; g.strokeStyle = "#fff8ea"; g.lineWidth = 2.4;
  for (let n = 0; n < 5; n++) { const x = 58 + r() * 138, y = 50 + r() * 118; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 8 + wob(4), y - 5 + wob(4), x + 18 + wob(4), y - 2 + wob(4)); g.stroke(); }
  g.restore();
  // paper tooth: fine grain on the painted pixels
  const im = g.getImageData(0, 0, SKETCH_SIZE, SKETCH_SIZE), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const n = (r() - 0.5) * 28;
    d[i] = Math.max(0, Math.min(255, d[i] + n)); d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n)); d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  g.putImageData(im, 0, 0);
  return c;
}

/** Drawings pinned in space. Each has three takes that are swapped a few times a second: the line "boils". */
export function SketchForms({ layer, scale, time }: Props) {
  const ref = useRef<THREE.Group>(null);
  const n = Math.max(8, Math.round(num(layer, "count", 16) * Math.max(0.6, scale)));
  const items = useMemo(() => {
    if (typeof document === "undefined") return [];
    const r = rng(61);
    const takes = (draw: (typeof DOODLES)[number], pen: string, fill: string) => [0, 1, 2].map(() => {
      const tex = new THREE.CanvasTexture(paintSketch(draw, pen, fill, r));
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      return tex;
    });
    return Array.from({ length: n }, (_, i) => {
      const a = i * 2.399, side = i % 2 ? 1 : -1, z = 8 - r() * 40;
      return { tex: takes(DOODLES[i % DOODLES.length], PENS[i % PENS.length], PENS[(i + 2) % PENS.length]), pos: [side * (30 - z) * (i % 3 ? 0.09 + r() * 0.14 : 0.25 + r() * 0.4), -3 + ((i * 0.618) % 1) * 25, z] as [number, number, number], s: 2.6 + r() * 3, tilt: Math.sin(a) * 0.3 };
    });
  }, [n]);
  useEffect(() => () => items.forEach((i) => i.tex.forEach((t) => t.dispose())), [items]);
  useFrame(() => {
    const take = Math.floor(time.value * 4) % 3;
    ref.current?.children.forEach((c, i) => {
      const m = (c as THREE.Mesh).material as THREE.MeshBasicMaterial;
      if (m.map !== items[i].tex[(take + i) % 3]) { m.map = items[i].tex[(take + i) % 3]; } // one picture for another: the shader stays the same
      c.rotation.z = items[i].tilt + Math.sin(Math.floor(time.value * 4) * 0.9 + i) * 0.03;
      c.position.y = items[i].pos[1] + Math.sin(time.value * 0.4 + i) * 0.35;
    });
  });
  return <group ref={ref}>{items.map((d, i) => <mesh key={i} position={d.pos} scale={d.s}><planeGeometry /><meshBasicMaterial map={d.tex[0]} transparent depthWrite={false} toneMapped={false} fog={false} alphaTest={0.02} /></mesh>)}</group>;
}

/** Ground raised from an image: its light and dark become height, its colours stay where they were. */
export function Relief({ layer, scale }: Props) {
  const src = str(layer, "src", ""), H = num(layer, "height", 6);
  const [geo, setGeo] = useState<THREE.BufferGeometry | null>(null);
  useEffect(() => {
    let live = true, made: THREE.BufferGeometry | null = null;
    void (async () => {
      const url = src ? await imageUrl(src) : null;
      if (!url || !live) return;
      const im = new Image();
      im.crossOrigin = "anonymous";
      await new Promise<void>((ok) => { im.onload = () => ok(); im.onerror = () => ok(); im.src = url; });
      if (!live || !im.naturalWidth) return;
      const N = scale < 0.5 ? 72 : 128, c = document.createElement("canvas");
      c.width = c.height = N;
      const g = c.getContext("2d", { willReadFrequently: true })!;
      g.drawImage(im, 0, 0, N, N);
      const d = g.getImageData(0, 0, N, N).data;
      const P = new THREE.PlaneGeometry(90, 90, N - 1, N - 1), pos = P.getAttribute("position"), colours = new Float32Array(N * N * 3), k = new THREE.Color();
      for (let i = 0; i < N * N; i++) {
        const l = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) / 255, x = Math.abs(pos.getX(i));
        // The middle is a valley, so the ground never hides the galaxy; the sides rise like the picture's edges.
        pos.setZ(i, (l - 0.3) * H * (0.35 + Math.min(1, x / 24)) + Math.max(0, x - 14) * 0.12 + fbm(pos.getX(i) * 0.05, pos.getY(i) * 0.05) * 0.8);
        k.setRGB(d[i * 4] / 255, d[i * 4 + 1] / 255, d[i * 4 + 2] / 255, THREE.SRGBColorSpace);
        colours.set([k.r, k.g, k.b], i * 3);
      }
      P.setAttribute("color", new THREE.BufferAttribute(colours, 3));
      P.computeVertexNormals();
      made = P;
      setGeo(P);
    })();
    return () => { live = false; made?.dispose(); };
  }, [src, H, scale]);
  if (!geo) return null;
  return <mesh geometry={geo} rotation-x={-Math.PI / 2} position={[0, -4.4, -22]}><meshStandardMaterial vertexColors roughness={0.75} metalness={0.05} /></mesh>;
}

/* ---------------- the front: how one world takes the screen from another ---------------- */

/**
 * Every material in a scene asks one function whether this pixel belongs to it yet. The function's shape is
 * the arriving world's form, so water rises, branches reach, petals open, facets lock in, traces step
 * outward, a pen hatches the page, lava breaks through, columns of code overwrite the screen
 * and paint lands in spots that join up.
 */
const FRONT = `
uniform float uPresence, uSide, uFront; uniform vec2 uRes;
float efh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float efn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(efh(i), efh(i+vec2(1,0)), f.x), mix(efh(i+vec2(0,1)), efh(i+vec2(1,1)), f.x), f.y); }
float envFront(vec2 uv){
  float asp = uRes.x / uRes.y; vec2 p = vec2((uv.x - 0.5) * asp, uv.y - 0.5);
  if (uFront < 0.5) return uv.y * 0.86 + 0.05 * sin(p.x * 11.0 + uv.y * 5.0) + 0.035 * sin(p.x * 23.0) + 0.05;
  if (uFront < 1.5) { vec2 q = vec2(p.x, uv.y); float rid = abs(efn(q * vec2(7.0, 3.5)) - 0.5) * 2.0; float rid2 = abs(efn(q * vec2(19.0, 9.0)) - 0.5) * 2.0; return clamp(length(q) * 0.62 + rid * 0.26 + rid2 * 0.12, 0.0, 1.0); }
  if (uFront < 2.5) { float a = atan(p.y, p.x), r = length(p); float lobe = pow(abs(cos(a * 2.5 + r * 1.6)), 0.6); return clamp(r * (1.85 - 0.75 * lobe), 0.0, 1.0); }
  if (uFront < 3.5) { vec2 q = p * 7.0, c = floor(q), best = c; float bd = 9.0; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 g = c + vec2(float(x), float(y)); vec2 s = g + vec2(efh(g), efh(g + 7.0)); float d = distance(q, s); if (d < bd) { bd = d; best = g; } } return clamp(length(best / 7.0 - vec2(-0.25, 0.5)) * 0.62 + efh(best) * 0.22, 0.0, 1.0); }
  if (uFront < 4.5) { vec2 c = floor(p * 18.0); return clamp((abs(c.x) + abs(c.y)) / 22.0 + efh(c.yx * vec2(1.0, 0.0) + 3.0) * 0.18, 0.0, 1.0); }
  if (uFront < 5.5) { float s = (uv.x * asp + uv.y) * 15.0; float row = floor(s); float along = fract((uv.y - uv.x * asp) * 0.5 + 0.5); if (mod(row, 2.0) > 0.5) along = 1.0 - along; return clamp(row / 25.0 + along * 0.12 + efn(uv * 40.0) * 0.03, 0.0, 1.0); }
  if (uFront < 6.5) return clamp(length(p) * 1.1 + efn(p * 6.0) * 0.25, 0.0, 1.0);
  if (uFront < 7.5) { vec2 q = vec2(p.x, uv.y); float vein = abs(efn(q * vec2(5.0, 3.0) + efn(q * 9.0)) - 0.5) * 2.0; return clamp(length(q * vec2(1.0, 0.8)) * 0.72 + vein * 0.3, 0.0, 1.0); }
  if (uFront > 8.5) {
    if (uFront < 9.5) { vec2 q = p * 4.5, c = floor(q); float v = 9.0; for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) { vec2 g = c + vec2(float(x), float(y)); v = min(v, efh(g + 5.0) * 0.6 + distance(q, g + vec2(efh(g), efh(g + 7.0))) * 0.34); } return clamp(v + (efh(floor(gl_FragCoord.xy / 2.0)) - 0.5) * 0.16, 0.0, 1.0); }
  }
  float c = floor(uv.x * asp * 34.0), row = floor((1.0 - uv.y) * 44.0) / 44.0; return clamp(row * 0.58 + efh(vec2(c, 3.0)) * 0.36 + efh(vec2(c, row * 44.0)) * 0.05, 0.0, 1.0);
}
`;
export interface PresenceUniforms { uPresence: { value: number }; uSide: { value: number }; uFront: { value: number }; uRes: { value: THREE.Vector2 } }
export const makePresence = (): PresenceUniforms => ({ uPresence: { value: 1 }, uSide: { value: 1 }, uFront: { value: 6 }, uRes: { value: new THREE.Vector2(1, 1) } });

const MAIN = /void\s+main\s*\(\s*(?:void)?\s*\)\s*\{/;
const inject = (fs: string) => (MAIN.test(fs) ? fs.replace(MAIN, (m) => `${FRONT}\n${m}\n if (uSide > 0.0 ? (uPresence < 0.999 && envFront(gl_FragCoord.xy / uRes) > uPresence) : (envFront(gl_FragCoord.xy / uRes) <= uPresence)) discard;\n`) : fs);

/** Adds the front to every material under `root` that does not have it yet. Done before first use, so a transition compiles nothing. */
export function addPresence(root: THREE.Object3D, u: PresenceUniforms): void {
  root.traverse((o) => {
    for (const m of ([] as THREE.Material[]).concat((o as THREE.Mesh).material ?? [])) {
      const s = m as THREE.ShaderMaterial;
      if (m.userData.envPresence === u && (!s.isShaderMaterial || s.uniforms.uPresence)) continue;
      m.userData.envPresence = u;
      if (s.isShaderMaterial) {
        Object.assign(s.uniforms, u);
        if (!s.fragmentShader.includes("envFront")) s.fragmentShader = inject(s.fragmentShader);
      } else {
        m.onBeforeCompile = (shader) => { Object.assign(shader.uniforms, u); shader.fragmentShader = inject(shader.fragmentShader); };
        m.customProgramCacheKey = () => "env-presence";
      }
      m.needsUpdate = true;
    }
  });
}
export const frontIndex = (w: WorldConfig | null): number => { const g = galaxyOf(w); return g ? FORMS.indexOf(formOf(g)) : 6; };
