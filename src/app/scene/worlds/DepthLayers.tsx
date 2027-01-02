/**
 * Round 7 — depth and contrast layers shared by every cosmos.
 *
 *   parallax-far   a soft, hazy far silhouette (ridge, skyline, reef, spires…) behind everything: low contrast,
 *                  low detail, slowly drifting — the "out of focus" distance.
 *   parallax-mid   mid-depth props in the world's own shapes (coral, ferns, flowers, crystals, chips, planets,
 *                  basalt, glyph slabs, banners, feathers, chrome, mirrors) on both sides of the view.
 *   parallax-fg    near-camera foreground pieces that frame the corners and drift in front of the field of view.
 *   haze-bands     several layers of drifting atmospheric haze at different depths.
 *   light-shafts   additive shafts and glows of light from the world's light sources.
 *
 * All procedural shader and geometry code: no pictures are loaded. Detail and counts scale with the measured
 * quality tier (`scale = TIER_SCALE[tier] * density`), never with the viewport width. Same contract as
 * ElementalLayers.
 */
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { rng } from "../../../core/worlds/noise";
import { OUT, type Props } from "./ElementalLayers";

const S = (l: Props["layer"], k: string, d: string) => (typeof l.params[k] === "string" ? (l.params[k] as string) : d);
const N = (l: Props["layer"], k: string, d: number) => (typeof l.params[k] === "number" ? (l.params[k] as number) : d);
const C = (l: Props["layer"], k: string, d: string) => new THREE.Color(typeof l.params[k] === "string" ? (l.params[k] as string) : d);
const disposeMesh = (o: THREE.Object3D) => o.traverse((m) => { const x = m as THREE.Mesh; if (!x.isMesh) return; x.geometry.dispose(); const ms = Array.isArray(x.material) ? x.material : [x.material]; ms.forEach((mm) => mm.dispose()); });

const NOISE = `
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n21(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm21(vec2 p){ float s = 0.0, a = 0.55; for (int i = 0; i < 5; i++) { s += a * n21(p); p = p * 2.03 + vec2(17.3, 9.1); a *= 0.5; } return s; }
float sdSeg21(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
`;

/* ------------------------------------------------------------------ *
 * Far silhouettes (soft, hazy, low contrast: the out-of-focus distance)
 * ------------------------------------------------------------------ */

const FAR: Record<string, string> = {
  ocean: `
    float r1 = fbm21(vec2(x * 0.03 + 2.0, 0.0)), r2 = fbm21(vec2(x * 0.11 + 9.0, 4.0));
    hs = -17.0 + r1 * 12.0 + r2 * 4.0 + smoothstep(26.0, 105.0, abs(x)) * 12.0;
    hs += pow(abs(sin(x * 0.09 + r1 * 3.0)), 16.0) * 6.0 * smoothstep(18.0, 70.0, abs(x));
    glow = 0.22 * smoothstep(hs - 14.0, hs, p.y);
    grain = 0.94;`,
  forest: `
    float r1 = fbm21(vec2(x * 0.035 + 1.0, 0.0));
    hs = -19.0 + r1 * 12.0 + fbm21(vec2(x * 0.12, 7.0)) * 3.0;
    float cellF = floor(x * 0.16 + 0.17), fracF = abs(fract(x * 0.16 + 0.17) - 0.5) * 2.0;
    hs += (1.0 - fracF) * 8.0 * (0.3 + 0.7 * h21(vec2(cellF, 3.0)));
    glow = 0.28 * pow(1.0 - fracF, 3.0) * smoothstep(hs - 16.0, hs, p.y);
    grain = 0.9;`,
  flower: `
    float r1 = fbm21(vec2(x * 0.03 + 4.0, 2.0));
    hs = -15.0 + r1 * 9.0 + fbm21(vec2(x * 0.1, 5.0)) * 2.5;
    float c1 = fract(x * 0.09 + 0.3) - 0.5;
    hs += max(0.0, 1.0 - c1 * c1 * 16.0) * 4.4;
    float c2 = fract(x * 0.17 + 0.6) - 0.5;
    hs += max(0.0, 1.0 - c2 * c2 * 20.0) * 2.8;
    glow = 0.2 * smoothstep(hs - 10.0, hs, p.y);
    grain = 1.02;`,
  crystal: `
    float r1 = fbm21(vec2(x * 0.045 + 2.0, 1.0));
    float cellC = floor(x * 0.11 + 0.4), cf = abs(fract(x * 0.11 + 0.4) - 0.5) * 2.0;
    hs = -17.0 + r1 * 6.0 + (1.0 - cf) * (7.0 + h21(vec2(cellC, 7.0)) * 22.0);
    glow = smoothstep(0.72, 1.0, cf) * 0.55 + 0.1;
    grain = 0.95;`,
  circuit: `
    float cellC = floor(x * 0.14), cf = fract(x * 0.14);
    float bh = h21(vec2(cellC, 2.0));
    hs = -17.0 + (0.22 + bh * 0.78) * 25.0 + step(0.28, cf) * 0.0;
    glow = step(0.86, h21(floor(vec2(x * 1.1, p.y * 1.4)))) * step(hs - 1.5, p.y) * (0.18 + 0.16 * sin(uTime + x));
    grain = 0.92;`,
  doodle: `
    float r1 = fbm21(vec2(x * 0.03 + 1.0, 3.0));
    hs = -15.0 + r1 * 10.0 + (0.5 - abs(fract(x * 0.13 + 0.2) - 0.5)) * 6.0;
    grain = 0.9 + 0.1 * sin((x + p.y) * 4.0);`,
  volcano: `
    float r1 = fbm21(vec2(x * 0.04 + 5.0, 0.0));
    float cellV = floor(x * 0.08 + 0.15), cfV = abs(fract(x * 0.08 + 0.15) - 0.5) * 2.0;
    hs = -17.0 + r1 * 9.0 + (1.0 - cfV) * 19.0 * (0.3 + 0.7 * h21(vec2(cellV, 4.0)));
    float fissure = smoothstep(0.94, 1.0, n21(vec2(x * 0.3, p.y * 0.2))) * smoothstep(hs - 18.0, hs - 2.0, p.y);
    glow = fissure * 0.8 + 0.1;
    grain = 0.9;`,
  matrix: `
    float cellM = floor(x * 0.12), bhM = h21(vec2(cellM, 5.0));
    hs = -16.0 + (0.3 + 0.7 * bhM) * 27.0;
    float glyph = step(0.8, h21(floor(vec2(x * 1.6, p.y * 1.6))));
    glow = glyph * 0.4 * smoothstep(0.0, 6.0, hs - p.y) * (0.6 + 0.4 * sin(uTime * 2.0 + p.y * 0.5 + x)) + 0.06;
    grain = 0.82;`,
  graffiti: `
    float cellG = floor(x * 0.1 + 0.2), cfG = fract(x * 0.1 + 0.2);
    float bhG = h21(vec2(cellG, 1.0));
    float roofG = step(0.55, h21(vec2(cellG, 4.0))) * max(0.0, 1.0 - abs((cfG - 0.5) * 2.0) * 2.0) * 3.0;
    hs = -16.0 + (0.22 + 0.42 * bhG) * 20.0 + roofG;
    glow = step(0.88, h21(floor(vec2(x * 0.9, p.y * 1.1)))) * 0.32 * smoothstep(hs - 12.0, hs, p.y) + 0.08;
    grain = 0.88;`,
  peacock: `
    float r1 = fbm21(vec2(x * 0.03 + 6.0, 1.0));
    hs = -15.0 + r1 * 8.0;
    tint = mix(uColor, uGlow, 0.2 + 0.2 * sin(x * 0.06 + uTime * 0.2));
    grain = 0.95;`,
  chromium: `
    float cellH = floor(x * 0.16);
    hs = -18.0 + (h21(vec2(cellH, 2.0)) > 0.45 ? 6.0 + h21(vec2(cellH, 8.0)) * 13.0 : 1.0);
    glow = 0.16 + 0.2 * smoothstep(-10.0, 2.0, p.y);
    grain = 0.95;`,
  mirror: `
    float cellR = floor(x * 0.07 + 0.5), cfR = abs(fract(x * 0.07 + 0.5) - 0.5) * 2.0;
    hs = -15.0 + 3.0 + (1.0 - cfR) * 9.0 * (0.4 + 0.6 * h21(vec2(cellR, 6.0)));
    glow = smoothstep(0.55, 0.95, cfR) * 0.35;
    grain = 0.95;`,
  boondocks: `
    float cellB = floor(x * 0.12 + 0.3), cfB = fract(x * 0.12 + 0.3);
    float bhB = h21(vec2(cellB, 3.0));
    float roofB = max(0.0, 1.0 - abs((cfB - 0.5) * 2.0) * 1.4) * 3.2;
    hs = -16.0 + 3.0 + bhB * 5.5 + roofB;
    float dome = max(0.0, 1.0 - pow((fract(x * 0.3 + 0.1) - 0.5) * 3.4, 2.0)) * 4.6 * step(0.5, h21(vec2(floor(x * 0.3 + 0.1), 6.0)));
    hs = max(hs, -16.0 + 4.0 + dome);
    glow = step(0.9, h21(floor(vec2(x * 1.2, p.y * 1.5)))) * 0.26 * smoothstep(hs - 6.0, hs, p.y) + 0.1;
    grain = 1.0;`,
};

export function ParallaxFar({ layer, time }: Props) {
  const style = S(layer, "style", "ocean");
  const mesh = useMemo(() => {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: time, uColor: { value: C(layer, "color", "#08131f") }, uHaze: { value: C(layer, "haze", "#3b6f8a") }, uGlow: { value: C(layer, "glow", "#9fe8ff") }, uOpacity: { value: typeof layer.opacity === "number" ? layer.opacity : 1 } },
      vertexShader: `varying vec3 vP; void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform float uTime, uOpacity; uniform vec3 uColor, uHaze, uGlow; varying vec3 vP;
        ${NOISE}
        void main(){
          vec2 p = vP.xy; float x = p.x + uTime * 0.55; float t = uTime;
          float hs = -20.0; float glow = 0.0; vec3 tint = uColor; float grain = 1.0;
          ${FAR[style] ?? FAR.ocean}
          float mask = smoothstep(hs + 1.8, hs - 1.2, p.y);
          if (mask < 0.003) discard;
          float rise = smoothstep(-18.0, 6.0, p.y);
          vec3 c = mix(uHaze, tint, clamp(0.26 + 0.56 * rise, 0.0, 1.0));
          c *= grain * (0.82 + 0.34 * fbm21(vec2(x * 0.08, p.y * 0.09)));
          c += uGlow * glow;
          c += uGlow * smoothstep(2.8, 0.0, abs(p.y - hs)) * 0.28;
          gl_FragColor = vec4(c, mask * (0.58 + 0.26 * rise) * uOpacity);${OUT}
        }`,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(260, 96), mat);
    m.position.set(0, 8, -95); m.frustumCulled = false; m.renderOrder = -6;
    return m;
  }, [layer, style, time]);
  useEffect(() => () => disposeMesh(mesh), [mesh]);
  return <primitive object={mesh} />;
}

/* ------------------------------------------------------------------ *
 * Mid-depth props
 * ------------------------------------------------------------------ */

const MID: Record<string, string> = {
  ocean: `
    float bend = sin(p.y * 2.0 + s * 6.0 + t * 0.25) * 0.16;
    float stem = smoothstep(0.075, 0.02, abs(p.x - bend)) * step(-0.98, p.y) * step(p.y, 0.72);
    float a0 = stem;
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      vec2 b = vec2(sin(fi * 1.7 + s * 9.0) * 0.62, -0.35 + fi * 0.28);
      float br = smoothstep(0.06, 0.018, sdSeg21(p, vec2(bend, -0.3 + fi * 0.1), b));
      a0 = max(a0, br);
      a0 = max(a0, smoothstep(0.11, 0.04, length(p - b)));
    }
    c = mix(uColor, uColor2, clamp(p.y * 0.5 + 0.62, 0.0, 1.0));
    c *= 0.85 + 0.28 * fbm21(vec2(p.x * 6.0 + s, p.y * 4.0));
    c += uGlow * a0 * 0.22 + uGlow * smoothstep(0.35, 0.05, abs(p.x - bend)) * stem * 0.25;
    a = a0 * smoothstep(1.05, 0.9, length(p * vec2(0.85, 0.9)));`,
  forest: `
    float bend = sin(p.y * 2.0 + s * 6.0 + t * 0.2) * 0.2;
    float x = p.x - bend;
    float stem = smoothstep(0.05, 0.015, abs(x)) * step(-0.96, p.y) * step(p.y, 0.97);
    float leaf = 0.0;
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      float ly = -0.7 + fi * 0.24;
      float len = (1.0 - abs(ly) * 0.55) * 0.6;
      vec2 q = vec2((abs(x) - 0.04) / max(0.08, len), (p.y - ly) * 2.6);
      leaf = max(leaf, smoothstep(0.55, 0.36, length(q / vec2(1.0, 0.42))));
    }
    c = mix(uColor, uColor2, smoothstep(-0.8, 0.9, p.y + x * 0.3));
    c *= 0.8 + 0.32 * fbm21(vec2(p.x * 7.0 + s, p.y * 4.0));
    c += uGlow * smoothstep(0.5, 0.0, abs(x)) * stem * 0.2 + uGlow * leaf * 0.06;
    a = max(stem, leaf);`,
  flower: `
    float bend = sin(p.y * 1.6 + s * 6.0 + t * 0.25) * 0.09;
    float x = p.x - bend;
    float stem = smoothstep(0.04, 0.012, abs(x)) * step(-0.96, p.y) * step(p.y, 0.25);
    float lf = smoothstep(0.42, 0.3, length(vec2((abs(x) - 0.22) / 0.22, (p.y + 0.45) * 2.2))) * step(-0.75, p.y);
    vec2 c0 = vec2(sin(0.6 + s * 6.0) * 0.09, 0.46);
    vec2 q = p - c0; float r = length(q), a0 = atan(q.y, q.x);
    // round 14: seven round petals in one colour that deepens to the heart; the striped star clashed with the meadow
    float lobe = pow(abs(cos(a0 * 3.5 + s * 3.0)), 0.55), reach = 0.24 + 0.26 * lobe;
    float petal = smoothstep(reach + 0.02, reach - 0.02, r);
    float center = smoothstep(0.2, 0.14, r);
    vec3 leafy = mix(vec3(0.20, 0.38, 0.20), vec3(0.42, 0.60, 0.32), clamp(p.y + 0.9, 0.0, 1.0));
    vec3 bloom = mix(uColor, uColor2, 0.35 + 0.65 * smoothstep(0.10, 0.46, r)) * (0.80 + 0.28 * lobe);
    c = mix(leafy, bloom, petal);
    c = mix(c, uGlow, center * petal);
    c *= 0.85 + 0.25 * fbm21(q * 6.0 + s);
    c += uGlow * petal * smoothstep(0.6, 0.5, r) * 0.15;
    a = max(max(stem, lf * 0.9), petal);`,
  crystal: `
    float w = 0.44 * (1.0 - smoothstep(-0.9, 0.96, p.y) * 0.86);
    float cx = p.x + p.y * 0.1;
    float body = smoothstep(w + 0.03, w - 0.03, abs(cx)) * step(-0.97, p.y) * step(p.y, 0.97);
    float facet = smoothstep(0.035, 0.0, abs(cx + 0.02 * sin(p.y * 7.0 + s * 6.0)));
    float edge = smoothstep(0.055, 0.0, abs(abs(cx) - w + 0.02)) * body;
    c = mix(uColor, uColor2, step(0.0, cx) * 0.6 + 0.2) * (0.72 + 0.45 * fbm21(vec2(cx * 9.0 + s, p.y * 4.0)));
    c += uGlow * edge * 0.65 + uGlow * facet * 0.5 + uGlow * smoothstep(0.25, 1.0, p.y) * smoothstep(w, 0.0, abs(cx)) * 0.3;
    a = body;`,
  circuit: `
    float q = max(abs(p.x), abs(p.y) * 0.78);
    float body = smoothstep(0.9, 0.85, q);
    float border = body * smoothstep(0.78, 0.82, q); // round 14: it was turned inside out and filled the whole board with light
    vec2 g = floor((p + 1.0) * 4.0);
    float trace = step(0.8, h21(g + s * 7.0)) * step(abs(fract(p.x * 3.0 + s * 2.0) - 0.5), 0.12) * body;
    float pins = step(0.9, fract((p.x + 1.0) * 6.0)) * step(0.86, abs(p.y)) * body;
    c = mix(uColor, uColor2, 0.12 + 0.25 * fbm21(p * 5.0 + s));
    float chip = smoothstep(0.34, 0.30, max(abs(p.x - 0.1), abs(p.y + 0.15)));
    c = mix(c, uColor * 0.55, chip); c = mix(c, uGlow, border * 0.6 + trace * 0.45 * (1.0 - chip) + pins * 0.7 + 0.5 * (chip - smoothstep(0.30, 0.26, max(abs(p.x - 0.1), abs(p.y + 0.15)))));
    c += uGlow * 0.05 * body;
    a = body * 0.94;`,
  doodle: `
    float circ = length(p) - 0.62;
    float ring = smoothstep(0.11, 0.04, abs(circ));
    float body = step(circ, 0.0);
    float hatch = step(0.5, fract((p.x + p.y) * 9.0 + s * 4.0)) * body;
    // round 14: a ringed planet, each in its own crayon; the bar across a red oval read as a stop sign. The ring
    // passes behind the upper half.
    vec3 wax = 0.62 + 0.34 * cos(6.28318 * (floor(s * 6.0) / 6.0 + vec3(0.02, 0.36, 0.68)));
    c = mix(wax, wax * 0.80, hatch) * (1.0 - 0.14 * smoothstep(-0.1, 0.5, p.x - p.y));
    c = mix(c, uColor, ring);
    vec2 o = vec2(0.94 * p.x + 0.34 * p.y, 0.94 * p.y - 0.34 * p.x);
    float orbit = smoothstep(0.10, 0.045, abs(length(o * vec2(1.0, 3.4)) - 0.93)) * (1.0 - body * step(0.0, o.y));
    c = mix(c, uColor * 0.8, orbit);
    a = max(max(body * 0.92, ring), orbit);`,
  volcano: `
    float w = 0.34 + 0.07 * sin(p.y * 3.0 + s * 6.0);
    float cx = p.x + p.y * 0.06;
    float body = smoothstep(w + 0.03, w - 0.03, abs(cx)) * smoothstep(-0.98, -0.9, p.y) * smoothstep(0.98, 0.9, p.y + abs(cx) * 0.4);
    float seam = smoothstep(0.05, 0.0, abs(abs(cx) - w * 0.55)) * smoothstep(-0.9, 0.3, p.y);
    float crack = smoothstep(0.04, 0.0, abs(sin(p.y * 9.0 + cx * 5.0 + s * 8.0))) * body;
    c = mix(uColor, uColor2, smoothstep(-0.9, 0.9, p.y) * 0.6) * (0.75 + 0.4 * fbm21(vec2(cx * 9.0 + s, p.y * 5.0)));
    c += uGlow * (seam * 0.2 + crack * 0.5);
    a = body;`,
  matrix: `
    float gx = floor((p.x + 1.0) * 5.0), gy = floor((p.y + 1.0) * 7.0);
    float cellOn = step(0.62, h21(vec2(gx, gy + s * 13.0)));
    float box = step(0.1, fract((p.x + 1.0) * 5.0)) * step(fract((p.x + 1.0) * 5.0), 0.74) * step(0.12, fract((p.y + 1.0) * 7.0)) * step(fract((p.y + 1.0) * 7.0), 0.8);
    float stream = 0.55 + 0.45 * sin(t * 2.0 + p.y * 4.0 + s * 6.0);
    c = mix(uColor, uColor2, stream) + uGlow * 0.22;
    a = step(abs(p.x), 0.64) * cellOn * box * stream * 0.6;`,
  graffiti: `
    float w = 0.64;
    float top = step(p.y, 0.84) * smoothstep(w, w - 0.04, abs(p.x));
    float rip = step(p.y, 0.32 * abs(p.x) - 0.06 + 0.12 * sin(p.x * 9.0 + s * 6.0));
    float body = top * rip;
    float border = body * smoothstep(w - 0.14, w - 0.07, abs(p.x));
    c = mix(uColor, uColor2, smoothstep(-0.1, 0.7, p.y));
    c *= 0.82 + 0.3 * fbm21(vec2(p.x * 5.0 + s, p.y * 4.0));
    c = mix(c, uColor2 * 0.55, border);
    c = mix(c, uColor2, step(0.84, fract(p.y * 4.0 + s * 3.0)) * body * 0.6);
    c += uGlow * smoothstep(0.18, 0.0, abs(abs(p.x) - w + 0.1)) * 0.22;
    a = body;`,
  peacock: `
    // round 14: a slim loose feather with open barbs and one eye, not a striped blade
    float x = p.x - sin(p.y * 1.7 + s * 6.0) * 0.10, along = (p.y + 1.0) * 0.5, ax = abs(x);
    float w = (0.04 + 0.26 * pow(sin(3.14159 * clamp(along * 0.96, 0.0, 1.0)), 0.7)) * smoothstep(1.0, 0.93, along);
    float hair = fract(p.y * 15.0 - ax * 13.0 + s * 5.0), open = smoothstep(0.0, 0.15, hair) * smoothstep(0.72, 0.5, hair);
    vec2 e = vec2(x / 0.17, (p.y - 0.58) / 0.20); float d = length(e);
    c = mix(uColor * 1.6, vec3(0.05, 0.46, 0.38), 0.55 + 0.35 * sin(along * 5.0 + s * 9.0)) * (0.7 + 0.4 * hair + 0.14 * sign(x));
    c = mix(c, vec3(0.42, 0.24, 0.08), smoothstep(1.0, 0.94, d)); c = mix(c, vec3(0.02, 0.56, 0.62), smoothstep(0.74, 0.66, d)); c = mix(c, vec3(0.03, 0.05, 0.30), smoothstep(0.46, 0.36, d));
    c = mix(c, vec3(0.80, 0.72, 0.48), smoothstep(0.035, 0.015, ax) * step(p.y, 0.36));
    a = max(smoothstep(w, w * 0.86, ax) * max(open, step(d, 1.0)), smoothstep(0.035, 0.015, ax) * step(p.y, 0.5) * step(-0.98, p.y));`,
  chromium: `
    float cx = p.x - sin(p.y * 2.0 + s * 5.0) * 0.06;
    float body = smoothstep(0.42, 0.38, abs(cx)) * step(-0.92, p.y) * step(p.y, 0.92) * smoothstep(0.98, 0.9, length(vec2(cx, max(0.0, abs(p.y) - 0.62))));
    float spec = smoothstep(0.2, 0.0, abs(cx + 0.16 + 0.04 * sin(p.y * 3.0 + s * 5.0)));
    float dark = smoothstep(0.0, -0.4, cx);
    c = mix(uColor, uColor2, smoothstep(-0.8, 0.9, p.y) * 0.72 + 0.18);
    c = mix(c, uColor * 0.35, dark * 0.75);
    c += uGlow * spec * 0.85 + uGlow * smoothstep(0.14, 0.0, abs(p.x)) * 0.1;
    a = body;`,
  mirror: `
    float w = 0.56, hh = 0.8;
    float outer = smoothstep(w + 0.02, w - 0.02, abs(p.x)) * smoothstep(hh + 0.02, hh - 0.02, abs(p.y));
    float inner = smoothstep(w - 0.12, w - 0.16, abs(p.x)) * smoothstep(hh - 0.12, hh - 0.16, abs(p.y));
    float rim = outer * (1.0 - inner);
    c = mix(uColor, uColor2 * 0.4, inner);
    c += uGlow * rim * 0.85 + uGlow * inner * (0.1 + 0.12 * sin(p.y * 6.0 + t + s * 5.0)) * smoothstep(-0.7, 0.7, p.y);
    a = outer;`,
  boondocks: `
    float w = 0.34 * (1.0 - 0.55 * smoothstep(-0.9, 0.95, p.y));
    float body = smoothstep(w + 0.03, w - 0.03, abs(p.x)) * step(-0.7, p.y) * step(p.y, 0.9);
    float dome = max(0.0, 1.0 - pow((p.x - 0.0) * 1.7, 2.0)) * step(0.25, p.y) * smoothstep(1.05, 0.9, p.y);
    c = mix(uColor, uColor2, smoothstep(-0.6, 0.9, p.y)) * (0.86 + 0.24 * fbm21(p * 6.0 + s));
    c += uGlow * smoothstep(0.07, 0.0, abs(p.x)) * body * 0.4;
    a = max(body, dome * 0.9);`,
};

export function ParallaxMid({ layer, scale, time }: Props) {
  const style = S(layer, "style", "ocean");
  const mesh = useMemo(() => {
    const n = Math.max(6, Math.round(N(layer, "count", 12) * Math.max(0.5, scale)));
    const r = rng(style.length * 13 + 7), geo = new THREE.PlaneGeometry(1, 1), seed = new Float32Array(n);
    // Round 14: pillars, crystals, ferns, flowers and coral stand on the ground. They used to hang in the sky.
    const rooted = style === "crystal" || style === "volcano" || style === "flower" || style === "forest" || style === "ocean";
    const stone = style === "crystal" || style === "volcano";
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: time, uRooted: { value: rooted ? 1 : 0 }, uSway: { value: stone ? 0 : 1.5 }, uColor: { value: C(layer, "color", "#0d3b4a") }, uColor2: { value: C(layer, "color2", "#4fd8d0") }, uGlow: { value: C(layer, "glow", "#d8fff6") }, uOpacity: { value: typeof layer.opacity === "number" ? layer.opacity : 1 } },
      vertexShader: `attribute float aSeed; uniform float uTime, uRooted, uSway; varying vec2 vUv; varying float vSeed;
        void main(){ vUv = uv; vSeed = aSeed; vec4 wp = instanceMatrix * vec4(position, 1.0);
          // What grows from the ground keeps its foot still and only its top sways; what floats drifts whole.
          float free = uRooted > 0.5 ? uSway * uv.y * uv.y : 1.0;
          wp.x += sin(uTime * 0.45 + aSeed * 27.0) * 0.22 * free; wp.y += sin(uTime * 0.6 + aSeed * 19.0) * 0.12 * (1.0 - uRooted);
          gl_Position = projectionMatrix * modelViewMatrix * wp; }`,
      fragmentShader: `uniform float uTime, uOpacity, uRooted; uniform vec3 uColor, uColor2, uGlow; varying vec2 vUv; varying float vSeed;
        ${NOISE}
        void main(){ vec2 p = vUv * 2.0 - 1.0; float s = vSeed; float t = uTime; vec3 c = uColor; float a = 0.0;
          ${MID[style] ?? MID.ocean}
          if (a < 0.005) discard;
          c *= mix(1.0, 0.45 + 0.55 * smoothstep(-0.95, -0.35, p.y), uRooted); // darker where it meets the ground
          gl_FragColor = vec4(c, clamp(a, 0.0, 1.0) * uOpacity);${OUT} }`,
    });
    const m = new THREE.InstancedMesh(geo, mat, n);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const tall = style === "crystal" || style === "volcano" || style === "matrix" || style === "graffiti" || style === "mirror";
    const low = style === "flower" || style === "forest" || style === "boondocks";
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      const z = -9 - r() * 24;
      const x = side * (3.0 + r() * (tall ? 6.2 : 8.4));
      const w = (tall ? 2.8 : 2.3) + r() * 2.5, h = tall ? w * (1.75 + r() * 0.3) : w * (1.15 + r() * 0.35);
      const size = rooted ? (stone ? 0.8 : 0.72) : style === "doodle" ? 0.66 : 1, high = style === "doodle" ? w : h; // a planet is round
      const yb = rooted ? -1.7 : (tall ? 6.0 : low ? 0.6 : 2.5) + r() * (tall ? 11.0 : 10.0);
      e.set(0, 0, (r() - 0.5) * (rooted ? 0.16 : tall ? 0.22 : 0.5));
      M.compose(new THREE.Vector3(x, yb + high * size * 0.5, z), q.setFromEuler(e), new THREE.Vector3(w * size, high * size, 1));
      m.setMatrixAt(i, M); seed[i] = r();
    }
    geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 1));
    m.frustumCulled = false; m.renderOrder = 1;
    return m;
  }, [layer, style, scale, time]);
  useEffect(() => () => disposeMesh(mesh), [mesh]);
  return <primitive object={mesh} />;
}

/* ------------------------------------------------------------------ *
 * Foreground pieces near the lens (frame the corners, pass in front)
 * ------------------------------------------------------------------ */

const FG: Record<string, string> = {
  ocean: `
    float bend = sin(p.y * 2.0 + t * 0.5 + s * 4.0) * 0.3 * (p.y + 1.0);
    float x = p.x - bend, y = clamp(p.y, -1.0, 1.0);
    float w = 0.27 * (1.0 - 0.55 * (y + 1.0) * 0.5) * (0.85 + 0.15 * sin(y * 8.0 + s * 9.0));
    float body = smoothstep(w, w * 0.72, abs(x)) * step(-1.0, p.y) * step(p.y, 0.97);
    float rib = smoothstep(0.055, 0.01, abs(x)) * body;
    float side = smoothstep(0.11, 0.03, abs(abs(x) - w * 0.78 - 0.2 * sin(y * 6.0 + s * 7.0))) * step(-0.2, p.y) * step(p.y, 0.82);
    c = mix(uColor, uColor2, clamp(0.5 + 0.3 * sin(y * 3.0 + s * 6.0) + (y + 1.0) * 0.22, 0.0, 1.0));
    c *= 0.72 + 0.4 * fbm21(vec2(x * 8.0 + s, y * 5.0));
    c += uGlow * rib * 0.42 + uGlow * smoothstep(w, w * 0.8, abs(x)) * 0.14;
    c = mix(c, uColor2, side * 0.7);
    a = max(body, side * 0.88);`,
  forest: `
    float bend = sin(p.y * 1.5 + t * 0.3 + s * 3.0) * 0.2;
    float x = p.x - bend;
    float stem = smoothstep(0.22 - 0.1 * (p.y + 1.0) * 0.5, 0.04, abs(x)) * step(-1.0, p.y) * step(p.y, 0.96);
    float leaf = 0.0;
    for (int i = 0; i < 5; i++) {
      float fi = float(i); float ly = -0.55 + fi * 0.34;
      float side = mod(fi + s * 5.0, 2.0) > 0.5 ? 1.0 : -1.0;
      vec2 q = vec2((p.x - bend - side * (0.38 + 0.1 * fi)), (p.y - ly) * 2.2);
      leaf = max(leaf, smoothstep(0.54, 0.36, length(q / vec2(0.34, 0.22))));
    }
    vec3 bark = mix(uColor, uColor2, 0.22 + 0.26 * fbm21(vec2(x * 16.0, p.y * 3.0)));
    vec3 lc = mix(uColor2, mix(uColor, uColor2, 0.45), smoothstep(-0.5, 0.7, p.y + (p.x - bend) * 0.6));
    lc += uGlow * smoothstep(0.45, 0.25, length(p - vec2(0.22, 0.65))) * 0.16;
    c = mix(lc, bark, stem);
    c += uGlow * smoothstep(0.06, 0.0, abs(x)) * stem * 0.22;
    a = max(stem, leaf);`,
  flower: `
    float bend = sin(p.y * 1.6 + t * 0.4 + s * 4.0) * 0.08;
    vec2 q = vec2((p.x - bend) / 0.46, (p.y + 0.1) / 0.9);
    float petal = smoothstep(1.0, 0.84, length(q) + 0.09 * sin(atan(q.y, q.x) * 3.0 + s * 6.0));
    float vein = smoothstep(0.05, 0.0, abs(p.x - bend - (p.y + 0.2) * 0.12 * sin(s * 5.0))) * petal;
    float vein2 = 0.0;
    for (int i = 0; i < 4; i++) { float fi = float(i); vein2 = max(vein2, smoothstep(0.028, 0.0, abs((p.x - bend) - (fi - 1.5) * 0.14 * (p.y + 1.0))) * petal); }
    c = mix(uColor, uColor2, clamp((p.y + 1.0) * 0.5 + 0.24 * sin(s * 8.0), 0.0, 1.0));
    c *= 0.82 + 0.32 * fbm21(vec2(p.x * 4.0 + s, p.y * 3.0));
    c = mix(c, uGlow, (vein + vein2 * 0.6) * 0.2);
    c += uGlow * smoothstep(0.22, 0.0, length(q - vec2(0.0, -0.75))) * 0.12;
    a = petal;`,
  crystal: `
    float w = mix(0.46, 0.05, smoothstep(-0.95, 0.98, p.y));
    float cx = p.x - p.y * 0.12;
    float body = smoothstep(w + 0.025, w - 0.025, abs(cx)) * step(-0.98, p.y) * step(p.y, 0.98);
    float edge = smoothstep(0.055, 0.0, abs(abs(cx) - w + 0.02)) * body;
    float facet = smoothstep(0.035, 0.0, abs(cx + 0.02 * sin(p.y * 9.0 + s * 4.0)));
    c = mix(uColor, uColor2, step(0.0, cx) * 0.55 + 0.2) * (0.7 + 0.5 * fbm21(vec2(cx * 9.0 + s, p.y * 4.0)));
    c = mix(c, uGlow, edge * 0.72 + facet * 0.42);
    c += uGlow * smoothstep(w * 0.8, 0.0, abs(cx)) * smoothstep(0.1, 1.0, p.y) * 0.28;
    a = body;`,
  circuit: `
    float bend = sin(p.y * 2.2 + t * 0.3 + s * 3.0) * 0.18;
    float x = p.x - bend;
    float bar = smoothstep(0.42, 0.3, abs(x - 0.2)) * step(-1.0, p.y) * step(p.y, 0.94);
    float trace = 0.0;
    for (int i = 0; i < 3; i++) { float fi = float(i); trace = max(trace, smoothstep(0.04, 0.0, abs(x - (-0.1 + fi * 0.16))) * step(-0.9, p.y) * step(p.y, 0.86)); }
    float pulse = 0.55 + 0.45 * sin(p.y * 10.0 - t * 4.0 + s * 6.0 + trace * 3.0);
    float pad = 0.0;
    for (int i = 0; i < 3; i++) { float fi = float(i); pad = max(pad, smoothstep(0.11, 0.06, length(vec2(x - 0.2, p.y + 0.6 - fi * 0.55)))); }
    c = mix(uColor, uColor2, 0.3 + 0.2 * sin(p.y * 6.0 + s * 8.0));
    c *= 0.8 + 0.26 * fbm21(vec2(x * 12.0, p.y * 6.0));
    c = mix(c, uGlow * pulse, trace * 0.85);
    c = mix(c, uGlow, pad * 0.8);
    a = max(bar * 0.92, max(trace, pad));`,
  doodle: `
    float ang = 0.16 * sin(s * 6.0);
    vec2 r = vec2(cos(ang) * p.x - sin(ang) * p.y, sin(ang) * p.x + cos(ang) * p.y);
    float bw = 0.15;
    float body = smoothstep(bw + 0.02, bw - 0.02, abs(r.x)) * step(-0.56, r.y) * step(r.y, 0.56);
    float cw = bw * (1.0 - clamp((r.y - 0.56) / 0.38, 0.0, 1.0));
    float cone = smoothstep(cw + 0.02, cw - 0.02, abs(r.x)) * step(0.56, r.y) * step(r.y, 0.94);
    float eraser = smoothstep(bw + 0.03, bw, abs(r.x)) * step(r.y, -0.56) * step(-0.86, r.y);
    float ink = smoothstep(bw + 0.07, bw + 0.03, abs(r.x)) * step(-0.88, r.y) * step(r.y, 0.96) * (1.0 - smoothstep(bw, bw - 0.03, abs(r.x)));
    c = mix(uColor2, uGlow, 0.32 + 0.25 * sin(r.y * 8.0));
    c = mix(c, uColor, ink);
    c = mix(c, mix(uGlow, uColor2, 0.45), cone * step(0.8, r.y));
    c = mix(c, uColor2 * 0.8, eraser);
    a = max(max(body, cone), eraser);`,
  volcano: `
    float w = 0.36 * (1.0 - 0.65 * smoothstep(-0.9, 0.96, p.y));
    float cx = p.x - p.y * 0.08;
    float body = smoothstep(w + 0.03, w - 0.03, abs(cx)) * step(-0.98, p.y) * step(p.y, 0.97);
    float seam = smoothstep(0.055, 0.0, abs(sin(p.y * 7.0 + cx * 6.0 + s * 9.0))) * body;
    float line = smoothstep(0.09, 0.0, abs(cx - 0.1 * sin(p.y * 4.0 + s * 5.0))) * body * smoothstep(-0.5, 0.85, p.y);
    c = mix(uColor, uColor2, 0.25 + 0.3 * fbm21(vec2(cx * 10.0 + s, p.y * 5.0)));
    c += uGlow * seam * 0.2 + uGlow * line * 0.48;
    c += uGlow * smoothstep(w, w * 0.8, abs(cx)) * 0.1;
    a = body;`,
  matrix: `
    float gx = floor((p.x + 1.0) * 5.0), gy = floor((p.y + 1.0) * 6.0);
    float cell = step(0.12, fract((p.x + 1.0) * 5.0)) * step(fract((p.x + 1.0) * 5.0), 0.74) * step(0.1, fract((p.y + 1.0) * 6.0)) * step(fract((p.y + 1.0) * 6.0), 0.8);
    float on = step(0.62, h21(vec2(gx, gy + 3.0)));
    float fall = fract(p.y * 0.35 - t * 0.22 + s);
    float bright = pow(1.0 - fall, 2.0) * 0.85 + 0.15;
    c = mix(uColor, uColor2, bright) + uGlow * 0.32;
    c *= 0.82 + 0.45 * bright;
    a = step(abs(p.x), 0.52) * cell * on * (0.26 + 0.34 * bright);`,
  graffiti: `
    // Round 8: wall-painting strokes at the frame edges only (the middle of the view stays clear).
    // Kinds 0/2 are the left-hand pieces, 1/3 the right-hand ones; the centre piece carries no stroke.
    float q = (vKind < 0.5 || (vKind > 1.5 && vKind < 2.5)) ? -p.x : (vKind < 1.5 || (vKind > 2.5 && vKind < 3.5)) ? p.x : -9.0;
    float bend = sin(p.y * 2.2 + t * 0.3 + s * 4.0) * 0.07;
    float cx = q - 0.19 - bend;
    float w = 0.115 * (1.0 - 0.28 * abs(p.y + 0.2)) * (0.9 + 0.1 * sin(p.y * 9.0 + s * 8.0));
    float body = smoothstep(w + 0.025, w - 0.025, abs(cx)) * step(-0.92, p.y) * step(p.y, 0.96);
    float outline = smoothstep(w + 0.07, w + 0.03, abs(cx)) * step(-0.92, p.y) * step(p.y, 0.96) * (1.0 - smoothstep(w + 0.025, w, abs(cx)));
    float shine = smoothstep(0.05, 0.0, abs(cx + 0.06)) * body * 0.45;
    float drops = 0.0;
    for (int i = 0; i < 2; i++) { float fi = float(i); float dy = -0.92 - fi * 0.04; drops = max(drops, smoothstep(0.055, 0.025, length(vec2(cx - (fi - 0.5) * w * 0.7, (p.y - dy) * 0.6)))); }
    c = mix(uColor, uColor2, clamp(0.5 + 0.45 * sin(p.y * 4.0 + s * 6.0), 0.0, 1.0));
    c *= 0.86 + 0.24 * fbm21(vec2(cx * 7.0 + s, p.y * 5.0));
    c += uGlow * shine;
    c = mix(c, vec3(0.03, 0.02, 0.04), max(outline, drops * 0.65));
    a = max(max(body, outline * 0.95), drops);
    a *= smoothstep(0.02, 0.1, q);`,
  peacock: `
    float bend = sin(p.y * 2.1 + t * 0.4 + s * 4.0) * 0.22;
    float x = p.x - bend;
    float w = (0.05 + 0.3 * pow(sin(3.14159 * clamp((p.y + 1.0) * 0.5, 0.0, 1.0)), 0.8)) * smoothstep(0.98, 0.86, p.y) * smoothstep(-1.0, -0.85, p.y);
    float sx = x / max(w, 0.001);
    float barb = 0.55 * sin(x * 60.0 - p.y * 24.0 + sx * 5.0) + 0.3 * sin(x * 130.0 + p.y * 30.0);
    float turn = fract(s * 0.6 + p.y * 0.45 + sx * 0.14 + t * 0.03);
    vec3 spec = mix(uColor, uColor2, smoothstep(0.0, 0.45, turn));
    spec = mix(spec, uGlow, smoothstep(0.45, 0.95, turn));
    vec2 q = vec2(x / 0.24, (p.y - 0.42) / 0.14);
    float rr = length(q);
    vec3 ec = mix(uColor2, uGlow, smoothstep(0.58, 0.9, rr));
    ec = mix(ec, vec3(0.02, 0.02, 0.1), smoothstep(0.3, 0.14, rr));
    c = mix(spec, ec, step(rr, 0.95)) * (0.8 + 0.28 * barb) + uGlow * smoothstep(0.3, 0.0, abs(x)) * 0.35;
    a = smoothstep(w, w * 0.9, abs(x)) * smoothstep(-1.0, -0.9, p.y) * smoothstep(0.99, 0.94, p.y);`,
  chromium: `
    float cx = p.x - sin(p.y * 1.6 + t * 0.3 + s * 4.0) * 0.12;
    float body = smoothstep(0.41, 0.38, abs(cx)) * step(-0.95, p.y) * step(p.y, 0.95);
    float spec = smoothstep(0.16, 0.02, abs(cx + 0.16 + 0.04 * sin(p.y * 4.0 + s * 6.0)));
    float dark = smoothstep(0.0, -0.38, cx);
    float band = smoothstep(0.38, 0.0, abs(p.y - 0.2 * sin(s * 7.0)));
    c = mix(uColor, uColor2, clamp(0.3 + 0.5 * sin(p.y * 2.4 + s * 6.0 + 1.0), 0.0, 1.0));
    c = mix(c, uColor * 0.35, dark * 0.7);
    c += uGlow * spec * 0.9 + uGlow * band * 0.1;
    a = body;`,
  mirror: `
    float edgeX = smoothstep(0.13, 0.02, abs(abs(p.x) - 0.72));
    float edgeY = smoothstep(0.13, 0.02, abs(abs(p.y) - 0.82));
    float inside = step(abs(p.x), 0.8) * step(abs(p.y), 0.9);
    float sheen = smoothstep(0.26, 0.0, abs(p.x * 0.6 + p.y * 0.8 - 0.35 + 0.15 * sin(t * 0.4 + s * 4.0))) * inside;
    c = mix(uColor, uColor2, 0.3 + 0.2 * sin(p.y * 4.0 + s * 6.0));
    c += uGlow * sheen * 0.28;
    c = mix(c, uGlow, max(edgeX, edgeY) * inside * 0.85);
    a = inside * (0.32 + 0.55 * max(edgeX, edgeY) + sheen * 0.22);`,
  boondocks: `
    float bend = sin(p.y * 1.6 + t * 0.25 + s * 3.0) * 0.14;
    float x = p.x - bend;
    float stem = smoothstep(0.14 - 0.06 * (p.y + 1.0) * 0.5, 0.03, abs(x)) * step(-1.0, p.y) * step(p.y, 0.92);
    float leaves = 0.0;
    float ink = 0.0;
    for (int i = 0; i < 4; i++) {
      float fi = float(i); float ly = -0.45 + fi * 0.36;
      float side = mod(fi + s * 4.0, 2.0) > 0.5 ? 1.0 : -1.0;
      vec2 q = vec2((p.x - bend - side * 0.32), (p.y - ly) * 2.0);
      float e = length(q / vec2(0.36, 0.25));
      leaves = max(leaves, smoothstep(0.52, 0.4, e));
      ink = max(ink, smoothstep(0.56, 0.48, e) * (1.0 - smoothstep(0.46, 0.4, e)));
    }
    c = mix(uColor2, uColor, smoothstep(-0.6, 0.8, p.y)) * (0.86 + 0.24 * fbm21(p * 6.0 + s));
    c = mix(c, uColor2 * 1.08, leaves * 0.7);
    c += uGlow * leaves * 0.1;
    c = mix(c, vec3(0.05, 0.03, 0.03), max(ink, smoothstep(0.05, 0.01, abs(x)) * stem));
    a = max(stem, leaves);`,
};

export function ParallaxFg({ layer, time }: Props) {
  const style = S(layer, "style", "ocean");
  const count = N(layer, "count", 5);
  const mesh = useMemo(() => {
    // Round 9: a world can switch its foreground strokes off (Graffiti sets count 0: its walls carry the paint only).
    if (count <= 0) return null;
    const quadDefs = [
      { x: -3.1, y: 0.9, z: 13.5, w: 6.6, h: 13.0, rz: 0.1, kind: 0 },
      { x: 3.1, y: 0.9, z: 13.5, w: 6.6, h: 13.0, rz: 0.1, kind: 1 },
      { x: -3.7, y: 13.2, z: 12.5, w: 6.4, h: 9.0, rz: -0.12, kind: 2 },
      { x: 3.7, y: 13.2, z: 12.5, w: 6.4, h: 9.0, rz: -0.12, kind: 3 },
    ];
    const n = quadDefs.length, geo = new THREE.PlaneGeometry(1, 1), seed = new Float32Array(n), kinds = new Float32Array(n);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: time, uColor: { value: C(layer, "color", "#041c24") }, uColor2: { value: C(layer, "color2", "#127f6e") }, uGlow: { value: C(layer, "glow", "#9ffbe8") }, uOpacity: { value: typeof layer.opacity === "number" ? layer.opacity : 1 } },
      vertexShader: `attribute float aSeed, aKind; uniform float uTime; varying vec2 vUv; varying float vSeed, vKind;
        void main(){ vUv = uv; vSeed = aSeed; vKind = aKind; vec4 wp = instanceMatrix * vec4(position, 1.0);
          wp.x += sin(uTime * 0.42 + aKind * 2.1 + aSeed * 5.0) * 0.28;
          // Round 14: they FRAME the view on every screen. Each stands at the edge of what this window shows at its
          // distance, and is never wider than a third of it: on a phone they crossed the middle like bars.
          vec4 mid = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float side = sign(mid.x), edge = -(modelViewMatrix * mid).z / projectionMatrix[0][0];
          float slim = min(1.0, edge * 0.62 / 6.6);
          wp.x = side * (edge + 0.55 * slim) + (wp.x - mid.x) * slim;
          wp.z += sin(uTime * 0.3 + aSeed * 9.0) * 0.75;
          wp.y += sin(uTime * 0.36 + aSeed * 7.0) * 0.22;
          gl_Position = projectionMatrix * modelViewMatrix * wp; }`,
      fragmentShader: `uniform float uTime, uOpacity; uniform vec3 uColor, uColor2, uGlow; varying vec2 vUv; varying float vSeed, vKind;
        ${NOISE}
        void main(){ vec2 p = vUv * 2.0 - 1.0; if (vKind > 1.5 && vKind < 3.5) p.y = -p.y;
          float s = vSeed; float t = uTime; vec3 c = uColor; float a = 0.0;
          ${FG[style] ?? FG.ocean}
          if (a < 0.005) discard;
          gl_FragColor = vec4(c, clamp(a, 0.0, 1.0) * uOpacity);${OUT} }`,
    });
    const m = new THREE.InstancedMesh(geo, mat, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), r = rng(style.length * 17 + 3);
    quadDefs.forEach((d, i) => {
      const flip = d.kind === 1 || d.kind === 3 ? -1 : 1;
      e.set(0, 0, d.rz * flip);
      M.compose(new THREE.Vector3(d.x, d.y, d.z), q.setFromEuler(e), new THREE.Vector3(d.w, d.h, 1));
      m.setMatrixAt(i, M); seed[i] = r(); kinds[i] = d.kind;
    });
    geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 1));
    geo.setAttribute("aKind", new THREE.InstancedBufferAttribute(kinds, 1));
    m.frustumCulled = false; m.renderOrder = 4;
    return m;
  }, [layer, style, time, count]);
  useEffect(() => () => { if (mesh) disposeMesh(mesh); }, [mesh]);
  if (!mesh) return null;
  return <primitive object={mesh} />;
}

/* ------------------------------------------------------------------ *
 * Light shafts and glow (additive)
 * ------------------------------------------------------------------ */

export function LightShafts({ layer, scale, time }: Props) {
  const mode = S(layer, "mode", "top");
  const mesh = useMemo(() => {
    const n = Math.max(3, Math.round(N(layer, "count", 7) * Math.max(0.5, scale)));
    const r = rng(mode.length * 7 + 11), geo = new THREE.PlaneGeometry(1, 1), seed = new Float32Array(n);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: time, uColor: { value: C(layer, "color", "#ffe6b0") }, uColor2: { value: C(layer, "color2", "#7ddcff") }, uOpacity: { value: typeof layer.opacity === "number" ? layer.opacity : 1 } },
      vertexShader: `attribute float aSeed; uniform float uTime; varying vec2 vUv; varying float vSeed;
        void main(){ vUv = uv; vSeed = aSeed; vec4 wp = instanceMatrix * vec4(position, 1.0);
          wp.x += sin(uTime * 0.2 + aSeed * 17.0) * 0.8;
          gl_Position = projectionMatrix * modelViewMatrix * wp; }`,
      fragmentShader: `uniform float uTime, uOpacity; uniform vec3 uColor, uColor2; varying vec2 vUv; varying float vSeed;
        ${NOISE}
        void main(){
          float bx = abs(vUv.x - 0.5) * 2.0;
          float beam = pow(max(0.0, 1.0 - bx), 2.1);
          float along = smoothstep(0.0, 0.22, vUv.y) * (0.35 + 0.65 * smoothstep(0.15, 0.95, 1.0 - vUv.y));
          float dust = 0.66 + 0.34 * fbm21(vec2(vUv.x * 3.0 + vSeed * 9.0, vUv.y * 5.0 - uTime * 0.12));
          float a = beam * along * dust * uOpacity * 0.2;
          vec3 c = mix(uColor, uColor2, vUv.y * 0.8 + 0.1 * sin(uTime * 0.4 + vSeed * 8.0));
          gl_FragColor = vec4(c, a);${OUT}
        }`,
    });
    const m = new THREE.InstancedMesh(geo, mat, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < n; i++) {
      let x = 0, y = 14, z = -22, w = 5 + r() * 4, h = 32, rz = (r() - 0.5) * 0.4;
      if (mode === "diagL") { x = -20 + r() * 16; y = 15; z = -16 - r() * 26; rz = -0.55 - r() * 0.2; h = 40; }
      else if (mode === "diagR" || mode === "sun") { x = 6 + r() * 18; y = 16; z = -18 - r() * 26; rz = 0.5 + r() * 0.25; h = 42; w = mode === "sun" ? 6 + r() * 6 : 4 + r() * 4; }
      else if (mode === "up") { x = -9 + r() * 18; y = 10; z = -44 - r() * 10; rz = (r() - 0.5) * 0.3; w = 4 + r() * 4; h = 30; }
      else if (mode === "v") { x = -16 + r() * 32; z = -14 - r() * 30; rz = 0; w = 2.4 + r() * 3; h = 40; }
      else { x = -18 + r() * 36; z = -12 - r() * 30; }
      e.set(0, 0, rz); M.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), new THREE.Vector3(w, h, 1));
      m.setMatrixAt(i, M); seed[i] = r();
    }
    geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 1));
    m.frustumCulled = false; m.renderOrder = 2;
    return m;
  }, [layer, mode, scale, time]);
  useEffect(() => () => disposeMesh(mesh), [mesh]);
  return <primitive object={mesh} />;
}

/* ------------------------------------------------------------------ *
 * Drifting haze bands between the depths
 * ------------------------------------------------------------------ */

export function HazeBands({ layer, time }: Props) {
  const mesh = useMemo(() => {
    const zs = [-86, -66, -48, -33, -21, -12];
    const n = zs.length, geo = new THREE.PlaneGeometry(1, 1), seed = new Float32Array(n);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: time, uColor: { value: C(layer, "color", "#5a7f9e") }, uColor2: { value: C(layer, "color2", "#1b2f44") }, uOpacity: { value: typeof layer.opacity === "number" ? layer.opacity : 1 } },
      vertexShader: `attribute float aSeed; uniform float uTime; varying vec2 vUv; varying float vSeed;
        void main(){ vUv = uv; vSeed = aSeed; vec4 wp = instanceMatrix * vec4(position, 1.0);
          wp.x += sin(uTime * 0.07 + aSeed * 19.0) * 5.0;
          gl_Position = projectionMatrix * modelViewMatrix * wp; }`,
      fragmentShader: `uniform float uTime, uOpacity; uniform vec3 uColor, uColor2; varying vec2 vUv; varying float vSeed;
        ${NOISE}
        void main(){
          float band = sin(3.14159 * clamp(vUv.y, 0.0, 1.0));
          band = band * band;
          float mist = 0.5 + 0.5 * fbm21(vec2(vUv.x * 2.4 + uTime * 0.03 + vSeed * 11.0, vUv.y * 2.0 + vSeed * 5.0));
          float wisp = smoothstep(0.35, 0.85, mist);
          float a = band * (0.4 + 0.6 * wisp) * uOpacity * 0.34;
          vec3 c = mix(uColor2, uColor, clamp(0.2 + 0.7 * vUv.y + 0.3 * (mist - 0.5), 0.0, 1.0));
          gl_FragColor = vec4(c, a);${OUT}
        }`,
    });
    const m = new THREE.InstancedMesh(geo, mat, n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), r = rng(71);
    zs.forEach((z, i) => {
      const y = -3 + i * 0.7 + r() * 1.5;
      M.compose(new THREE.Vector3(0, y, z), q, new THREE.Vector3(300, 20 + r() * 12, 1));
      m.setMatrixAt(i, M); seed[i] = r();
    });
    geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 1));
    m.frustumCulled = false; m.renderOrder = 0;
    return m;
  }, [layer, time]);
  useEffect(() => () => disposeMesh(mesh), [mesh]);
  return <primitive object={mesh} />;
}
