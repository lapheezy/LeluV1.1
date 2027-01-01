/**
 * The geometry of Volcano and Matrix (Mission 47.1, round 2; depth and contrast upgrade in round 7). Same
 * contract as EnvironmentLayers: a WorldLayer in, three.js out, one draw call per layer, all movement in the
 * shader, so a phone pays per layer and not per glyph.
 */
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { CODE_LINES } from "../../../core/environment/codeLines";
import { rng } from "../../../core/worlds/noise";
import type { WorldLayer } from "../../../core/worlds/WorldSchema";

export type Props = { layer: WorldLayer; scale: number; time: { value: number } };
export const num = (l: WorldLayer, k: string, d: number) => (typeof l.params[k] === "number" ? (l.params[k] as number) : d);
export const col = (l: WorldLayer, k: string, d: string) => ({ value: new THREE.Color(typeof l.params[k] === "string" ? (l.params[k] as string) : d) });
export const OUT = "\n#include <colorspace_fragment>\n";
export function useDispose(m: THREE.InstancedMesh): void {
  useEffect(() => () => { m.geometry.dispose(); const x = m.material as THREE.ShaderMaterial; (x.uniforms.uAtlas?.value as THREE.Texture | undefined)?.dispose(); x.dispose(); m.dispose(); }, [m]);
}

/**
 * Basalt columns that frame the view, cracked through by the lava they stand in; the heat climbs them and falls
 * back. Round 7: columnar strata, cooled dark crust, molten cores in the cracks, top faces lit from above and
 * a warm rim from the lava below.
 */
export function Basalt({ layer, scale, time }: Props) {
  const mesh = useMemo(() => {
    const n = Math.max(40, Math.round(num(layer, "count", 150) * Math.max(0.5, scale) * 1.08)), r = rng(83), M = new THREE.Matrix4(), q = new THREE.Quaternion();
    const geo = new THREE.CylinderGeometry(0.94, 1, 1, 6, 1).toNonIndexed();
    geo.translate(0, 0.5, 0); geo.computeVertexNormals();
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      uniforms: { uTime: time, uRock: col(layer, "color", "#33201c"), uLava: col(layer, "lava", "#ff6a1a"), uHaze: col(layer, "haze", "#5a1f18") },
      vertexShader: `varying vec3 vP, vN; varying float vS, vD, vH; void main(){ vec4 c = instanceMatrix * vec4(0., 0., 0., 1.); vS = fract(sin(dot(c.xz, vec2(12.9, 78.2))) * 43758.5); vec4 w = instanceMatrix * vec4(position, 1.0); vP = w.xyz; vH = position.y; vN = normal; vec4 mv = modelViewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uTime; uniform vec3 uRock, uLava, uHaze; varying vec3 vP, vN; varying float vS, vD, vH;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
        void main(){
          vec2 s = vec2(vP.x + vP.z, vP.y);
          float grain = n(s * vec2(2.2, 0.9)) * 0.45 + n(s * vec2(7.0, 3.0)) * 0.3 + n(s * vec2(18.0, 8.0)) * 0.2;
          float strata = 0.5 + 0.5 * sin(vP.y * 2.3 + n(s * vec2(0.5, 0.3) + vS * 7.0) * 5.0);
          vec3 N = normalize(vN);
          float diff = max(0.0, dot(N, normalize(vec3(-vP.x, 6.0, 8.0))));
          float top = max(0.0, N.y);
          vec3 c = uRock * (0.4 + 0.6 * strata + 0.42 * grain) * (0.42 + 0.58 * diff + 0.55 * top);
          // thin dark fracture lines with a molten core; the rock between them stays dark basalt
          float f1 = n(s * vec2(2.1, 1.1) + vS * 9.0), f2 = n(s * vec2(4.7, 2.6) - vS * 4.0);
          float crack = smoothstep(0.032, 0.0, abs(f1 - 0.5)) + smoothstep(0.022, 0.0, abs(f2 - 0.5)) * 0.55;
          c *= 1.0 - 0.35 * smoothstep(0.16, 0.03, abs(f1 - 0.5));
          float heat = smoothstep(11.0 + 3.5 * sin(uTime * 0.5 + vS * 6.0), -2.0, vP.y);
          float pulse = 0.75 + 0.4 * sin(uTime * 1.5 + vP.y * 0.9 + vS * 6.0);
          vec3 molten = mix(uLava, vec3(1.0, 0.82, 0.45), smoothstep(0.25, 0.7, crack * heat));
          c += molten * min(1.0, crack) * heat * (0.85 + 0.5 * pulse);
          c += uLava * smoothstep(1.6, -2.6, vP.y) * (0.55 + 0.25 * sin(uTime * 2.0 + vP.x));
          c += uLava * 0.22 * top * smoothstep(18.0, 2.0, vP.y) * heat;
          c += vec3(0.38, 0.25, 0.2) * smoothstep(0.8, 1.0, grain) * 0.16 * top;
          vec3 V = normalize(cameraPosition - vP);
          c += mix(uLava, vec3(1.0, 0.8, 0.5), 0.4) * pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.3 * (1.0 - heat * 0.6);
          gl_FragColor = vec4(mix(c, uHaze, smoothstep(20.0, 88.0, vD) * 0.72), 1.0);${OUT} }`,
    }), n);
    for (let i = 0; i < n; i++) {
      // In clumps at both sides, tallest at the edge of the picture; the middle stays open to the cone.
      const side = i % 2 ? 1 : -1, z = 13 - r() ** 1.3 * 46, edge = 1.7 + (30 - z) * 0.125, out = r() ** 1.4 * 9, w = 0.62 + r() * 0.45;
      M.compose(new THREE.Vector3(side * (edge + out), -4, z), q.setFromEuler(new THREE.Euler((r() - 0.5) * 0.12, r() * 3, -side * r() * 0.12)), new THREE.Vector3(w, 1.6 + out * 0.95 + r() * 3.2 + (z < -12 ? 3 : 0), w));
      m.setMatrixAt(i, M);
    }
    m.frustumCulled = false;
    return m;
  }, [layer, scale, time]);
  useDispose(mesh);
  return <primitive object={mesh} />;
}

const GLYPHS = "λ∑∫πθφΔΩ√∞≈≠≤≥±∂{}[]()<>=+-*/;:0123456789abcdefxyznij$#&%@!?|^~_";
const FACE = '"JetBrains Mono", "IBM Plex Mono", ui-monospace, Menlo, monospace';
/** Draws on a canvas and keeps it as a texture; drawn again when the world's own letters have arrived. */
function inked(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas"), g = (c.width = w, c.height = h, c.getContext("2d")!), t = new THREE.CanvasTexture(c);
  const ink = () => { g.clearRect(0, 0, w, h); g.fillStyle = "#fff"; g.textBaseline = "middle"; draw(g); t.needsUpdate = true; };
  t.anisotropy = 4; ink();
  void document.fonts?.load(`600 48px "JetBrains Mono"`).then((f) => f.length && ink(), () => undefined);
  return t;
}

/**
 * Columns of symbols that write themselves downward, near and far, and run on over the ground toward the
 * viewer. Round 7: a glowing halo around the glyph column, a white-hot head, flicker per column and a deeper
 * depth fade so near columns are crisp and far ones dissolve into the dark.
 */
export function CodeColumns({ layer, scale, time }: Props) {
  const mesh = useMemo(() => {
    const n = Math.max(60, Math.round(num(layer, "count", 190) * Math.max(0.5, scale))), r = rng(101), M = new THREE.Matrix4(), q = new THREE.Quaternion(), flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    const atlas = inked(1024, 256, (g) => { g.font = `600 50px ${FACE}`; g.textAlign = "center"; [...GLYPHS].slice(0, 64).forEach((ch, i) => g.fillText(ch, (i % 16) * 64 + 32, Math.floor(i / 16) * 64 + 34)); });
    const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, -0.5, 0);
    const own = new Float32Array(n * 3);
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: time, uAtlas: { value: atlas }, uA: col(layer, "color", "#38ff6a"), uB: col(layer, "head", "#e8ffe9"), uOpacity: { value: layer.opacity } },
      vertexShader: `attribute vec3 aOwn; varying vec2 vUv; varying vec3 vO; varying float vD; void main(){ vUv = uv; vO = aOwn; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uAtlas; uniform float uTime, uOpacity; uniform vec3 uA, uB; varying vec2 vUv; varying vec3 vO; varying float vD;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){ float rows = vO.x, k = floor((1.0 - vUv.y) * rows), run = rows + 16.0;
          float d = fract(uTime * vO.z / run + vO.y) * run - k; if (d < 0.0) discard;
          float glow = exp(-d * 0.13), head = smoothstep(1.6, 0.2, d); if (glow < 0.03) discard;
          float pick = floor(h(vec2(k, floor(vO.y * 97.0) + floor(uTime * 0.6 + h(vec2(k, vO.y)) * 9.0))) * 64.0);
          vec2 cell = vec2(vUv.x, 1.0 - fract((1.0 - vUv.y) * rows)); vec2 at = (vec2(mod(pick, 16.0), 3.0 - floor(pick / 16.0)) + cell) / vec2(16.0, 4.0); vec2 g = vec2(1.0 / 16.0, rows / 4.0);
          float a = texture2DGradEXT(uAtlas, at, dFdx(vUv) * g, dFdy(vUv) * g).a;
          float far = smoothstep(105.0, 28.0, vD), near = smoothstep(5.0, 14.0, vD);
          float flick = 0.84 + 0.16 * sin(uTime * 3.1 + vO.y * 41.0);
          float halo = exp(-abs(vUv.x - 0.5) * 7.0) * glow * 0.08;
          vec3 c = mix(uA, uB, head);
          c += uB * head * 0.35 + uA * halo;
          gl_FragColor = vec4(c, clamp(a * (glow * 0.8 + head * 0.45) * flick + halo, 0.0, 1.0) * (0.3 + 0.7 * far) * near * uOpacity); if (gl_FragColor.a < 0.02) discard;${OUT}}`,
    }), n);
    for (let i = 0; i < n; i++) {
      const ground = i % 5 === 0, near = i % 7 === 1, z = near ? 15 - r() * 8 : 4 - r() * 58, wide = (30 - z) * 0.62, w = near ? 0.42 + r() * 0.2 : 0.8 + r() * 0.75;
      const rows = ground ? 46 : 14 + Math.floor(r() * 22), side = i % 2 ? 1 : -1;
      // Near columns keep to the sides, so what is being read stays free.
      const x = ground ? (r() - 0.5) * 70 : near ? side * (30 - z) * (0.13 + r() * 0.16) : (r() - 0.5) * 2 * wide;
      M.compose(new THREE.Vector3(x, ground ? -4 : 8 + r() * 26 - (near ? 6 : 0), ground ? -58 : z), ground ? flat : q.identity(), new THREE.Vector3(ground ? 1.5 : w, rows * (ground ? 1.7 : w * 1.12) * (ground ? -1 : 1), 1));
      m.setMatrixAt(i, M);
      own.set([rows, r(), 3 + r() * 6], i * 3);
    }
    geo.setAttribute("aOwn", new THREE.InstancedBufferAttribute(own, 3));
    m.frustumCulled = false; m.renderOrder = 1;
    return m;
  }, [layer, scale, time]);
  useDispose(mesh);
  return <primitive object={mesh} />;
}

/** Variables and lines of code that drift through the space, each at its own depth and pace. */
export function CodeLines({ layer, scale, time }: Props) {
  const mesh = useMemo(() => {
    const n = Math.max(12, Math.round(num(layer, "count", 30) * Math.max(0.55, scale))), r = rng(29), M = new THREE.Matrix4(), q = new THREE.Quaternion(), own = new Float32Array(n * 3);
    const atlas = inked(1024, 1024, (g) => { g.font = `600 44px ${FACE}`; CODE_LINES.forEach((l, i) => g.fillText(l, 8, i * 64 + 34, 1008)); });
    const geo = new THREE.PlaneGeometry(1, 1);
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: time, uAtlas: { value: atlas }, uA: col(layer, "color", "#38ff6a"), uB: col(layer, "color2", "#b4ff5c"), uOpacity: { value: layer.opacity } },
      vertexShader: `attribute vec3 aOwn; uniform float uTime; varying vec2 vUv; varying float vA, vS; void main(){ vUv = vec2(uv.x, (15.0 - aOwn.x + uv.y) / 16.0); vS = fract(aOwn.y * 7.3);
        vec4 w = instanceMatrix * vec4(position, 1.0); float z = (instanceMatrix * vec4(0., 0., 0., 1.)).z, W = (30.0 - z) * 1.5 + 14.0, x = mod(aOwn.y * W + uTime * aOwn.z, W); w.x += x - W * 0.5; w.y += sin(uTime * 0.3 + aOwn.y * 20.0) * 0.6;
        vec4 mv = modelViewMatrix * w; vA = smoothstep(85.0, 22.0, -mv.z) * smoothstep(0.0, W * 0.12, x) * smoothstep(W, W * 0.88, x); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uAtlas; uniform float uTime; uniform vec3 uA, uB; uniform float uOpacity; varying vec2 vUv; varying float vA, vS;
        void main(){ float a = texture2D(uAtlas, vUv).a; if (a < 0.02) discard;
          float pulse = 0.72 + 0.28 * sin(uTime * 2.2 + vS * 30.0);
          vec3 c = mix(uA, uB, smoothstep(0.35, 0.9, vS)) * (0.85 + 0.7 * pulse);
          c += vec3(0.7, 1.0, 0.8) * pow(a, 3.0) * 0.45;
          gl_FragColor = vec4(c, clamp(a * vA * uOpacity * (0.72 + 0.28 * pulse), 0.0, 1.0));${OUT}}`,
    }), n);
    for (let i = 0; i < n; i++) {
      const z = i % 4 ? 2 - r() * 44 : 14 - r() * 6, s = i % 4 ? 11 + r() * 8 : 5 + r() * 2;
      M.compose(new THREE.Vector3(0, -2 + ((i * 0.618) % 1) * (i % 4 ? 30 : 17), z), q, new THREE.Vector3(s, s / 16, 1));
      m.setMatrixAt(i, M);
      own.set([i % CODE_LINES.length, r(), (r() > 0.5 ? 1 : -1) * (0.35 + r() * 0.8)], i * 3);
    }
    geo.setAttribute("aOwn", new THREE.InstancedBufferAttribute(own, 3));
    m.frustumCulled = false; m.renderOrder = 3;
    return m;
  }, [layer, scale, time]);
  useDispose(mesh);
  return <primitive object={mesh} />;
}
