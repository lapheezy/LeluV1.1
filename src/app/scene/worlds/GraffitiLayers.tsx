/**
 * The Graffiti cosmos: a painted brick wall standing deeper in a night-city street. The viewer is inside the block:
 * wet asphalt with neon reflections, two rows of dark tenements with lit windows and shop neon, street lamps, wires,
 * a parked car, drifting paint chips and aerosol mist. The letters are drawn here as strokes, the way a throw-up is
 * built (halo, outline, block shadow, fill, shine), so they are ours and no picture is loaded. Same contract as
 * ElementalLayers.
 */
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng } from "../../../core/worlds/noise";
import { col, num, OUT, useDispose, type Props } from "./ElementalLayers";

const hex = (l: Props["layer"], k: string, d: string) => (typeof l.params[k] === "string" ? (l.params[k] as string) : d);
/** One-line letters in a box 100 wide and 140 tall. */
const STROKES: Record<string, string> = {
  L: "M22 4L14 130L84 122", "É": "M82 10L20 8L14 130L86 124M18 68L68 64M44 -20L72 -42", U: "M14 6C8 104 16 134 48 134C86 134 86 100 84 4", C: "M86 28C68 -8 12 2 12 70C12 140 68 146 88 106", O: "M50 6C4 6 2 134 50 134C98 134 96 6 50 6Z",
  S: "M84 24C68 -8 14 2 18 40C22 74 84 62 84 100C84 142 22 144 10 106", M: "M8 132L18 8L50 86L82 8L94 130", R: "M14 132L18 8C96 -2 94 74 20 70L88 130", B: "M18 8L14 130C100 136 92 68 20 68C86 66 88 0 18 8", I: "M50 6L47 132", T: "M6 12L96 6M52 8L46 134", A: "M6 134L48 4L94 132M26 90L76 86", N: "M12 134L18 8L80 130L88 4", V: "M8 6L46 132L92 4",
};
type Pen = CanvasRenderingContext2D;

/** A finished piece: every pass goes over the whole word, so the letters lock into each other. */
function piece(g: Pen, word: string, x: number, y: number, w: number, h: number, fill: [string, string], shade: string, r: () => number): void {
  const letters = [...word], pitch = w / letters.length, sx = pitch / 104, sy = h / 140, paths = letters.map((c) => new Path2D(STROKES[c] ?? STROKES.O));
  const tilt = letters.map((_, i) => ((i % 2 ? 1 : -1) * (0.03 + r() * 0.05))), lift = letters.map(() => (r() - 0.5) * h * 0.07);
  const pass = (c: Pen, lw: number, style: string | CanvasGradient, dx = 0, dy = 0, dash: number[] = []) => {
    c.lineWidth = lw; c.strokeStyle = style; c.setLineDash(dash); c.lineCap = "round"; c.lineJoin = "round";
    paths.forEach((p, i) => { c.save(); c.translate(x + i * pitch + dx, y + lift[i] + dy); c.scale(sx, sy); c.translate(50, 70); c.rotate(tilt[i]); c.translate(-50, -70); c.stroke(p); c.restore(); });
  };
  const deep = h * 0.09;
  g.save(); g.shadowColor = fill[1]; g.shadowBlur = h * 0.16; pass(g, 60, "#fffaf0"); g.restore();
  for (let k = 8; k >= 0; k--) pass(g, 52, "#0c0712", (deep * k) / 8, (deep * k) / 8);
  for (let k = 8; k > 0; k--) pass(g, 40, shade, (deep * k) / 8, (deep * k) / 8);
  pass(g, 44, "#0c0712");
  const own = document.createElement("canvas"); own.width = g.canvas.width; own.height = g.canvas.height;
  const f = own.getContext("2d")!, grad = f.createLinearGradient(0, 0, 0, 140);
  grad.addColorStop(0.08, fill[0]); grad.addColorStop(0.52, fill[1]); grad.addColorStop(0.53, "#fff6df"); grad.addColorStop(0.62, fill[0]); grad.addColorStop(1, fill[1]);
  pass(f, 33, grad);
  f.globalCompositeOperation = "source-atop";
  for (let i = 0; i < 70; i++) { f.globalAlpha = 0.25 + r() * 0.4; f.fillStyle = r() > 0.4 ? "#ffffff" : shade; f.beginPath(); f.arc(x + r() * w, y + (0.1 + r()) * h, 1.5 + r() ** 3 * h * 0.05, 0, 7); f.fill(); }
  g.drawImage(own, 0, 0);
  pass(g, 5, "#ffffff", -h * 0.03, -h * 0.035, [34, 13, 5, 170]);
}

/** Quick one-colour writing under and beside the pieces. */
function tag(g: Pen, word: string, x: number, y: number, h: number, colour: string, alpha: number): void {
  g.save(); g.globalAlpha = alpha; g.strokeStyle = colour; g.lineWidth = 11; g.lineCap = "round"; g.lineJoin = "round"; g.translate(x, y); g.rotate(-0.08); g.scale(h / 140, h / 140);
  for (const c of word) { g.stroke(new Path2D(STROKES[c] ?? STROKES.O)); g.translate(92, 0); }
  g.beginPath(); g.moveTo(-word.length * 92, 160); g.quadraticCurveTo(-word.length * 40, 186, 10, 150); g.stroke(); g.restore();
}

function bricks(g: Pen, w: number, h: number, r: () => number): void {
  g.fillStyle = "#251d30"; g.fillRect(0, 0, w, h);
  for (let y = 0, k = 0; y < h; y += 24, k++) for (let x = k % 2 ? -29 : 0; x < w; x += 58) { const v = r(); g.fillStyle = `hsl(${262 + v * 46} ${16 + v * 12}% ${21 + v * 9}%)`; g.fillRect(x + 1.5, y + 1.5, 55, 21); }
  for (let i = 0; i < 26; i++) { const x = r() * w, len = h * (0.2 + r() * 0.5), s = g.createLinearGradient(0, 0, 0, len); s.addColorStop(0, "#0a071066"); s.addColorStop(1, "#0a071000"); g.fillStyle = s; g.fillRect(x, 0, 10 + r() * 50, len); }
}
function splash(g: Pen, x: number, y: number, size: number, colour: string, r: () => number): void {
  const s = g.createRadialGradient(x, y, 0, x, y, size); s.addColorStop(0, colour); s.addColorStop(0.55, `${colour}b0`); s.addColorStop(1, `${colour}00`); g.fillStyle = s; g.fillRect(x - size, y - size, size * 2, size * 2);
  g.fillStyle = colour; for (let i = 0; i < 60; i++) { const a = r() * 7, d = size * (0.6 + r() ** 2 * 1.1); g.globalAlpha = 0.8 * r(); g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 1 + r() * 4, 0, 7); g.fill(); }
  g.globalAlpha = 1;
}
function runs(g: Pen, x: number, y: number, w: number, colour: string, n: number, r: () => number): void {
  g.strokeStyle = g.fillStyle = colour; g.lineCap = "round"; g.setLineDash([]);
  for (let i = 0; i < n; i++) { const a = x + r() * w, len = 20 + r() ** 2 * 130, t = 3 + r() * 5; g.lineWidth = t; g.beginPath(); g.moveTo(a, y - 24); g.lineTo(a, y + len); g.stroke(); g.beginPath(); g.arc(a, y + len, t * 0.85, 0, 7); g.fill(); }
}

/** The painted sheet: a wide main wall (top left), and two long side panels (right half, one above the other). */
function sheet(a: string, b: string, c: string, half: boolean): THREE.CanvasTexture {
  const W = 2048, H = 1024, cv = document.createElement("canvas"), k = half ? 0.5 : 1, r = rng(47); cv.width = W; cv.height = H;
  const g = cv.getContext("2d")!, dark = "#4b1fa8";
  bricks(g, W, H, r);
  const clipped = (x: number, y: number, w: number, h: number, f: () => void) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); f(); g.restore(); };
  clipped(0, 0, 1024, 700, () => {
    tag(g, "NOVA", 34, 10, 64, "#e9dcff", 0.35); tag(g, "ORBIT", 790, 610, 44, "#e9dcff", 0.4); tag(g, "STAR", 34, 628, 46, c, 0.6);
    splash(g, 240, 170, 270, b, r); splash(g, 800, 160, 240, "#7a3cff", r); splash(g, 520, 560, 260, a, r); splash(g, 920, 570, 150, c, r); splash(g, 100, 570, 140, b, r);
    runs(g, 70, 430, 880, b, 10, r); piece(g, "LÉLU", 60, 46, 900, 360, [c, a], dark, r); runs(g, 80, 436, 860, a, 8, r);
    piece(g, "COSMOS", 58, 470, 900, 140, ["#d8fbff", b], "#17408f", r); runs(g, 90, 632, 850, b, 10, r);
  });
  clipped(1024, 0, 1024, 512, () => { splash(g, 1250, 250, 260, a, r); splash(g, 1800, 260, 260, c, r); tag(g, "COSMOS", 1050, 20, 70, "#e9dcff", 0.4); piece(g, "ORBIT", 1070, 120, 920, 270, ["#e9ff6a", "#29d17c"], "#0d5a4a", r); runs(g, 1090, 400, 880, "#29d17c", 10, r); });
  clipped(1024, 512, 1024, 512, () => { splash(g, 1230, 780, 260, b, r); splash(g, 1820, 760, 260, "#7a3cff", r); tag(g, "LÉLU", 1700, 940, 60, c, 0.6); piece(g, "NOVA", 1070, 632, 920, 270, [c, "#ff6a2b"], "#8b1a4a", r); runs(g, 1090, 912, 880, "#ff6a2b", 10, r); });
  let out = cv;
  if (half) { out = document.createElement("canvas"); out.width = W * k; out.height = H * k; out.getContext("2d")!.drawImage(cv, 0, 0, out.width, out.height); }
  const t = new THREE.CanvasTexture(out); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** A slab with a broken outline. `rect` is its part of the sheet: left, foot, width, height, 0 to 1. */
function slab(w: number, h: number, rect: [number, number, number, number], id: number, r: () => number): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [], n = 9, bite = () => (r() ** 2) * Math.min(w, h) * 0.06;
  for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(-w / 2 + (w * i) / n, -h / 2 + bite()));
  for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(w / 2 - bite(), -h / 2 + (h * i) / n));
  for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(w / 2 - (w * i) / n, h / 2 - bite()));
  for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(-w / 2 + bite(), h / 2 - (h * i) / n));
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 1.3, bevelEnabled: false }), p = g.attributes.position, uv = g.attributes.uv, ids = new Float32Array(p.count).fill(id);
  for (let i = 0; i < p.count; i++) uv.setXY(i, rect[0] + (p.getX(i) / w + 0.5) * rect[2], rect[1] + (p.getY(i) / h + 0.5) * rect[3]);
  g.setAttribute("aId", new THREE.BufferAttribute(ids, 1));
  return g;
}
const BOB = "vec3 bob(vec3 p, float id){ float k = 0.25 + 0.5 * step(2.5, id); return p + vec3(sin(uTime * 0.31 + id * 2.1), sin(uTime * 0.43 + id * 1.7), 0.0) * k; }";

/** One merged box with a flat colour in its vertex colours. */
function painted(g: THREE.BufferGeometry, colour: string, x: number, y: number, z: number, ry = 0, rx = 0): THREE.BufferGeometry {
  const c = new THREE.Color(colour), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  if (ry || rx) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0)));
  g.translate(x, y, z);
  return g;
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (r: number, h: number, seg = 8) => new THREE.CylinderGeometry(r, r, h, seg);

const GROUND_Y = -5.2;

/** The painted wall and the night street around it: asphalt, tenements, lamps, wires, cars and running paint. */
export function GraffitiWall({ layer, scale, time }: Props) {
  const group = useMemo(() => {
    const r = rng(12), a = hex(layer, "color", "#ff5cab"), b = hex(layer, "color2", "#2ee6ff"), c = hex(layer, "color3", "#ffe14a"), haze = new THREE.Color("#171030");
    const low = scale < 0.6, all = new THREE.Group();

    // ---- The painted wall (deeper now) and two smaller torn panels that flank it at the street edge.
    const parts: THREE.BufferGeometry[] = [];
    const put = (g: THREE.BufferGeometry, x: number, y: number, z: number, ry: number, rz: number) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz)), new THREE.Vector3(1, 1, 1))); parts.push(g); };
    put(slab(19.0, 13.0, [0, 1 - 700 / 1024, 0.5, 700 / 1024], 0, r), 0, 8.4, -33.6, 0, 0.018);
    put(slab(11.5, 7.3, [0.5, 0.5, 0.5, 0.5], 1, r), -15.6, 8.4, -32.0, 0.44, -0.05);
    put(slab(11.5, 7.3, [0.5, 0, 0.5, 0.5], 2, r), 15.6, 8.4, -32.0, -0.44, 0.05);
    // Chips of painted brick that broke off and hang in the street air, near the lens and far away.
    for (let i = 0; i < 18; i++) {
      const s = 0.5 + r() ** 2 * 2.0, side = i % 2 ? 1 : -1, near = i % 3 === 0;
      put(slab(s * (1 + r()), s, [r() * 0.85, r() * 0.8, 0.1, 0.12], 3 + i, r),
        near ? side * (3.2 + r() * 4.6) : side * (4 + r() * 26),
        near ? 0.5 + r() * 9 : r() > 0.5 ? 10 + r() * 14 : -1 + r() * 8,
        near ? 12 + r() * 15 : -44 + r() * 26, (r() - 0.5) * 1.6, (r() - 0.5) * 1.4);
    }
    const paint = new THREE.Mesh(mergeGeometries(parts)!, new THREE.ShaderMaterial({
      uniforms: { uTime: time, uAtlas: { value: sheet(a, b, c, scale < 0.5) }, uLamp: col(layer, "lamp", "#ffd9a0"), uNeon: { value: new THREE.Color(a) }, uCyan: { value: new THREE.Color(b) }, uHaze: { value: haze } },
      vertexShader: `attribute float aId; uniform float uTime; varying vec2 vUv; varying vec3 vN, vP; ${BOB} void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec3 p = bob(position, aId); vP = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform sampler2D uAtlas; uniform float uTime; uniform vec3 uLamp, uNeon, uCyan, uHaze; varying vec2 vUv; varying vec3 vN, vP;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        void main(){ vec3 c; float face = step(0.6, abs(vN.z));
          // An elevated train goes by: its light runs along the wall and the wet paint answers.
          float run = mod(uTime * 11.0, 170.0) - 70.0, lamp = exp(-pow((vP.x - run) * 0.1, 2.0));
          float dist = length(cameraPosition - vP);
          if (face > 0.5) {
            vec2 uvw = vec2(fract(vUv.x), vUv.y); vec3 t = texture2D(uAtlas, vUv).rgb; float lum = dot(t, vec3(0.3, 0.6, 0.1));
            c = t * 0.98 + uLamp * lamp * (0.04 + lum * 0.5);
            // Neon washes in from the shops on both sides of the street, pink left and cyan right.
            c += mix(uNeon, uCyan, smoothstep(9.0, -9.0, vP.x)) * 0.1 * smoothstep(-2.0, 8.0, vP.y) * (0.75 + 0.25 * sin(vP.x * 0.8 + uTime * 1.4));
            // Brick grit and a slight darkening at the wall's foot.
            c *= 0.9 + 0.1 * h(floor(vP.xy * 5.0));
            c *= 0.82 + 0.18 * smoothstep(-2.0, 2.5, vP.y);
          } else {
            float grit = h(floor(vP.xy * 7.0) + floor(vP.z * 7.0)); c = mix(vec3(0.05, 0.035, 0.075), vec3(0.17, 0.12, 0.2), grit) * (0.7 + 0.8 * max(0.0, vN.y));
            c += uNeon * 0.14 * max(0.0, -vN.y) + uCyan * 0.08 * max(0.0, vN.x) + uLamp * lamp * 0.14;
          }
          c = mix(c, uHaze, smoothstep(66.0, 150.0, dist) * 0.45);
          gl_FragColor = vec4(c, 1.0);${OUT}}`,
    }));
    all.add(paint);

    // ---- Wet asphalt with neon reflections running down it.
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.ShaderMaterial({
        uniforms: { uTime: time, uPink: { value: new THREE.Color(a) }, uCyan: { value: new THREE.Color(b) }, uGold: { value: new THREE.Color(c) }, uWarm: col(layer, "lamp", "#ffd9a0"), uHaze: { value: haze } },
        vertexShader: `varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
        fragmentShader: `uniform float uTime; uniform vec3 uPink, uCyan, uGold, uWarm, uHaze; varying vec3 vP;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
          void main(){
            float wet = 0.4 + 0.6 * smoothstep(0.3, 0.78, n(vP.xz * 0.1) * 0.55 + n(vP.xz * 0.42) * 0.45);
            vec3 base = mix(vec3(0.04, 0.036, 0.07), vec3(0.11, 0.1, 0.16), n(vP.xz * 0.6));
            // Asphalt grain and the puddle edges catching the sky.
            base += vec3(0.2, 0.22, 0.34) * (n(vP.xz * 7.0) - 0.5) * 0.16;
            // Tyre lanes and the dashed centre line seen through the wet film.
            float lane = smoothstep(0.12, 0.0, abs(fract(vP.x / 1.6 + 0.5) - 0.5) * 1.6) * 0.0;
            base += vec3(0.06, 0.055, 0.09) * smoothstep(4.5, 4.0, abs(vP.x)) * (0.6 + 0.4 * n(vP.xz * 1.5));
            float wob = sin(vP.z * 0.5 + uTime * 1.1 + sin(vP.x * 0.8) * 1.5) * 0.5 + sin(vP.z * 1.27 - uTime * 1.8) * 0.16;
            vec3 refl = vec3(0.0);
            refl += uPink * exp(-pow((vP.x - wob + 11.2) * 0.34, 2.0)) * 1.35;
            refl += uCyan * exp(-pow((vP.x - wob * 0.8 - 11.2) * 0.34, 2.0)) * 1.25;
            refl += uGold * exp(-pow((vP.x - wob * 1.2 + 6.4) * 0.5, 2.0)) * 0.7;
            refl += uWarm * (exp(-pow((vP.x - 7.2) * 0.3, 2.0)) + exp(-pow((vP.x + 7.2) * 0.3, 2.0))) * 0.7;
            refl += mix(uPink, uCyan, smoothstep(9.0, -9.0, vP.x)) * exp(-pow((vP.z + 31.0 + wob * 0.8) * 0.085, 2.0)) * 0.95;
            // Headlight and tail-light streaks from the traffic layer.
            float tr = exp(-pow((vP.x - wob * 0.4 - 0.8) * 0.6, 2.0)) * exp(-pow((vP.z + 16.0) * 0.05, 2.0));
            refl += mix(uGold, uPink, 0.35) * tr * 0.3 + uWarm * exp(-pow((vP.x + wob * 0.3 + 0.9) * 0.6, 2.0)) * exp(-pow((vP.z + 10.0) * 0.05, 2.0)) * 0.28;
            float reach = smoothstep(-98.0, -64.0, vP.z) * smoothstep(44.0, 12.0, vP.z);
            vec3 c = base + refl * (0.45 + 0.55 * wet) * reach;
            c += vec3(0.55, 0.62, 0.85) * step(0.99, h(floor(vP.xz * 2.4) + floor(uTime * 0.9))) * wet * 0.5;
            c = mix(c, uHaze, smoothstep(62.0, 150.0, length(cameraPosition - vP)) * 0.85);
            gl_FragColor = vec4(c, 1.0);${OUT}
          }`,
      }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, GROUND_Y, -30);
    all.add(ground);

    // ---- Two rows of dark tenements either side of the street plus a far row across its end.
    const blocks: Array<{ x: number; z: number; w: number; h: number; d: number }> = [];
    for (let i = 0; i < 7; i++) blocks.push({ x: -16.0, z: -5 - i * 10.5 + (i % 2) * 1.4, w: 9.6, h: 9.5 + ((i * 7) % 5) * 2.1, d: 9 });
    for (let i = 0; i < 7; i++) blocks.push({ x: 16.0, z: -9.5 - i * 10.5 - (i % 2) * 1.2, w: 9.4, h: 10.5 + ((i * 5 + 2) % 5) * 2.0, d: 9 });
    for (let i = 0; i < 6; i++) blocks.push({ x: -20 + i * 8.1, z: -90, w: 7.4, h: 14 + ((i * 3 + 1) % 4) * 3.4, d: 10 });
    const bGeo = box(1, 1, 1); bGeo.translate(0, 0.5, 0);
    const bMesh = new THREE.InstancedMesh(bGeo, new THREE.ShaderMaterial({
      uniforms: { uTime: time, uA: { value: new THREE.Color("#231a3d") }, uB: { value: new THREE.Color("#15233a") }, uC: { value: new THREE.Color("#2c1c33") }, uWin: { value: new THREE.Color("#ffd27a") }, uNeon: { value: new THREE.Color(a) }, uCyan: { value: new THREE.Color(b) }, uHaze: { value: haze } },
      vertexShader: `varying vec3 vW, vN; varying float vH; void main(){ vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = wp.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vH = wp.y + 5.2; gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform float uTime; uniform vec3 uA, uB, uC, uWin, uNeon, uCyan, uHaze; varying vec3 vW, vN; varying float vH;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        void main(){
          vec3 N = normalize(vN); float wall = step(abs(N.y), 0.5);
          vec3 base = mix(uA, uB, h(floor(vW.zx * 0.11) + 2.0));
          base = mix(base, uC, step(0.72, h(floor(vW.zx * 0.17) + 5.0)));
          base *= 0.62 + 0.16 * step(0.5, fract(vH * 1.6));
          vec3 c = base;
          if (wall > 0.5) {
            float u = abs(N.x) > 0.5 ? vW.z : vW.x;
            vec2 g = vec2(u / 1.85, vH / 2.75), cell = floor(g), f = fract(g);
            float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.24, f.y) * step(f.y, 0.78);
            float on = step(0.45, h(cell + floor(vW.zx * 0.07)));
            float fl = 0.82 + 0.18 * sin(uTime * (0.5 + h(cell) * 2.2) + cell.x * 3.1 + cell.y * 1.7);
            vec3 wc = mix(uWin, step(0.84, h(cell + 9.0)) > 0.5 ? uNeon : uCyan, 0.35);
            c = mix(c, vec3(0.02, 0.022, 0.05), win * 0.75);
            c += wc * win * on * fl * 1.05;
            c += vec3(0.25, 0.3, 0.5) * win * (1.0 - on) * 0.12;
            // A shop band at street level with neon running along it.
            float shop = smoothstep(2.4, 2.0, vH) * smoothstep(0.5, 0.9, vH) * smoothstep(0.08, 0.2, f.x) * (1.0 - smoothstep(0.8, 0.92, f.x));
            c += mix(uNeon, uCyan, step(0.5, h(floor(vec2(u * 0.25, 3.0))))) * shop * (0.35 + 0.25 * sin(u * 1.1 + uTime * 1.6));
            // Roof trim.
            c += uNeon * 0.55 * smoothstep(0.62, 0.5, abs(vH - 17.0)) * 0.0;
          } else { c = vec3(0.045, 0.04, 0.08); }
          c = mix(c, uHaze, smoothstep(58.0, 140.0, length(cameraPosition - vW)) * 0.8);
          gl_FragColor = vec4(c, 1.0);${OUT}
        }`,
    }), blocks.length);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion();
    blocks.forEach((bl, i) => { M.compose(new THREE.Vector3(bl.x, GROUND_Y, bl.z), q, new THREE.Vector3(bl.d, bl.h, bl.w)); bMesh.setMatrixAt(i, M); });
    bMesh.frustumCulled = false;
    all.add(bMesh);

    // ---- Street props as one flat-coloured merged mesh: pavements, kerbs, lane lines, lamp posts and heads,
    // wires, two parked cars with tail lights, a hydrant and a bin.
    const props: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      props.push(painted(box(2.6, 0.5, 100), "#23233a", side * 10.7, GROUND_Y + 0.25, -35));
      props.push(painted(box(0.28, 0.58, 100), "#3c3c60", side * 9.35, GROUND_Y + 0.28, -35));
      for (let i = 0; i < 11; i++) props.push(painted(box(0.3, 0.04, 2.0), "#c9a94a", 0, GROUND_Y + 0.03, 8 - i * 6.4));
      props.push(painted(box(0.14, 0.04, 100), "#454568", side * 4.6, GROUND_Y + 0.03, -35));
      for (const z of [6, -9, -24, -39, -54]) {
        props.push(painted(cyl(0.2, 13.4), "#191a2c", side * 8.7, GROUND_Y + 6.7, z));
        props.push(painted(box(1.9, 0.2, 0.22), "#191a2c", side * 7.85, GROUND_Y + 13.25, z));
        props.push(painted(box(1.0, 0.32, 0.52), "#ffe2a8", side * 7.0, GROUND_Y + 13.05, z));
      }
    }
    for (const z of [-12, -27, -42]) props.push(painted(box(22.5, 0.06, 0.06), "#0b0a16", 0, 9.0 + (z === -27 ? 0.5 : 0), z));
    const car = (x: number, z: number, body: string, cab: string) => {
      props.push(painted(box(2.1, 1.25, 4.5), body, x, GROUND_Y + 0.85, z));
      props.push(painted(box(1.85, 0.95, 2.4), cab, x, GROUND_Y + 1.85, z + 0.1));
      for (const s of [-1, 1]) { props.push(painted(box(0.4, 0.2, 0.08), "#ff3b6b", x + s * 0.68, GROUND_Y + 1.05, z + 2.28)); props.push(painted(box(0.42, 0.22, 0.08), "#fff0c0", x + s * 0.68, GROUND_Y + 1.0, z - 2.28)); }
    };
    car(7.4, -20, "#2a1e4a", "#1d1536"); car(-7.5, -43, "#1e2c4a", "#162038");
    props.push(painted(cyl(0.26, 1.05, 7), "#d6353f", 9.8, GROUND_Y + 1.0, -5.0));
    props.push(painted(box(0.95, 1.25, 0.95), "#26324a", -10.2, GROUND_Y + 1.1, -13.0));
    const flat = new THREE.Mesh(mergeGeometries(props)!, new THREE.MeshBasicMaterial({ vertexColors: true }));
    flat.frustumCulled = false;
    all.add(flat);

    // ---- Neon sign bars on the tenement faces (emissive strips that add the pink, cyan and gold glow).
    const signs: THREE.BufferGeometry[] = [];
    const bar = (w: number, h: number, colour: string, x: number, y: number, z: number, ry: number) => signs.push(painted(box(w, h, 0.18), colour, x, y, z, ry));
    bar(0.35, 4.2, "#ff5cab", -11.45, 2.2, -3.6, Math.PI / 2); bar(0.35, 3.4, "#2ee6ff", -11.45, 3.4, -14.0, Math.PI / 2);
    bar(4.6, 0.5, "#ffe14a", -11.45, 5.6, -8.5, Math.PI / 2); bar(0.35, 4.6, "#2ee6ff", 11.45, 2.4, -2.5, Math.PI / 2);
    bar(0.35, 3.8, "#ff5cab", 11.45, 3.0, -13.5, Math.PI / 2); bar(4.2, 0.5, "#ffe14a", 11.45, 5.2, -8.0, Math.PI / 2);
    const neon = new THREE.Mesh(mergeGeometries(signs)!, new THREE.MeshBasicMaterial({ vertexColors: true }));
    neon.frustumCulled = false;
    all.add(neon);

    // ---- Paint that is still running: a bead goes down, leaves its line, and starts again.
    const n = Math.round(34 * Math.max(0.6, scale)), geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, -0.5, 0);
    const own = new Float32Array(n * 4), tint = new Float32Array(n * 3), wet = [a, b, c].map((x) => new THREE.Color(x));
    const drips = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      uniforms: { uTime: time }, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 aOwn; attribute vec3 aTint; uniform float uTime; varying vec2 vUv; varying vec4 vO; varying vec3 vC; ${BOB} void main(){ vUv = uv; vO = aOwn; vC = aTint; gl_Position = projectionMatrix * modelViewMatrix * vec4(bob((instanceMatrix * vec4(position, 1.0)).xyz, aOwn.x), 1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec4 vO; varying vec3 vC; void main(){ float life = fract(uTime * vO.z + vO.y), head = 1.0 - pow(1.0 - min(1.0, life * 1.5), 2.2), y = (1.0 - vUv.y) * vO.w, d = head * (vO.w - 1.2) + 0.6, x = (vUv.x - 0.5) * 2.0;
        float bead = length(vec2(x, (y - d) * 1.1)), line = step(y, d) * step(abs(x), 0.42 - 0.16 * smoothstep(0.0, vO.w, y)); if (bead > 0.8 && line < 0.5) discard;
        float shine = smoothstep(0.35, 0.0, length(vec2(x + 0.28, (y - d) * 1.1 + 0.25))) + line * 0.25 * smoothstep(0.2, 0.0, abs(x + 0.18));
        gl_FragColor = vec4(vC * 0.95 + shine * 0.7, smoothstep(1.0, 0.86, life));${OUT}}`,
    }), n);
    for (let i = 0; i < n; i++) {
      const main = i % 5 < 3, side = i % 2 ? 1 : -1, w = 0.14 + r() * 0.13, len = 1.8 + r() * 4.0;
      let x: number, y: number, z: number, id: number, ci: number;
      if (main) { x = (r() - 0.5) * 16.6; y = i % 2 ? 7.6 : 3.8; z = -32.2; id = 0; ci = i % 2 ? 0 : 1; }
      else {
        const lx = (r() - 0.5) * 8.6, sx = side > 0 ? 15.6 : -15.6, ry = side > 0 ? -0.44 : 0.44;
        x = sx + lx * Math.cos(ry); z = -32.0 + lx * Math.sin(ry) + 1.5; y = 8.4 + (i % 2 ? 1.4 : -1.2); id = side > 0 ? 2 : 1; ci = side > 0 ? 2 : 1;
      }
      M.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(w, len, 1));
      drips.setMatrixAt(i, M); own.set([id, r(), 0.03 + r() * 0.05, len / w], i * 4);
      const t = wet[ci]; tint.set([t.r, t.g, t.b], i * 3);
    }
    geo.setAttribute("aOwn", new THREE.InstancedBufferAttribute(own, 4)); geo.setAttribute("aTint", new THREE.InstancedBufferAttribute(tint, 3));
    paint.frustumCulled = bMesh.frustumCulled = neon.frustumCulled = flat.frustumCulled = drips.frustumCulled = false; drips.renderOrder = 1;
    all.add(drips);
    return { all, paint, drips, disposables: [bMesh, flat, neon, ground] };
  }, [layer, scale, time]);
  useEffect(() => () => {
    group.paint.geometry.dispose(); (group.paint.material.uniforms.uAtlas.value as THREE.Texture).dispose(); group.paint.material.dispose();
    group.disposables.forEach((m) => { m.geometry.dispose(); (m.material as THREE.Material).dispose(); });
  }, [group]);
  useDispose(group.drips);
  return <primitive object={group.all} />;
}

/** What hangs in the air after a can: soft clouds that swell and thin out, and specks of paint that never landed. */
export function Aerosol({ layer, scale, time }: Props) {
  const mesh = useMemo(() => {
    const n = Math.max(60, Math.round(num(layer, "count", 260) * Math.max(0.5, scale))), clouds = 14, r = rng(77), geo = new THREE.PlaneGeometry(1, 1), at = new Float32Array(n * 4), own = new Float32Array(n * 4);
    const tints = [col(layer, "color", "#ff5cab").value, col(layer, "color2", "#2ee6ff").value, col(layer, "color3", "#ffe14a").value];
    for (let i = 0; i < n; i++) {
      const cloud = i < clouds, z = cloud ? -14 + r() * 20 : -40 + r() * 56, t = tints[i % 3], wide = Math.max(6, (34 - z) * 0.36);
      at.set([(r() - 0.5) * 2 * wide, cloud ? -1 + r() * 13 : -3 + r() * 22, z, cloud ? 3.6 + r() * 4.2 : (z > 8 ? 0.26 + r() * 2 : 0.07 + r() ** 3 * 0.3)], i * 4);
      own.set([t.r, t.g, t.b, r()], i * 4);
    }
    geo.setAttribute("aAt", new THREE.InstancedBufferAttribute(at, 4)); geo.setAttribute("aOwn", new THREE.InstancedBufferAttribute(own, 4));
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: time, uOpacity: { value: layer.opacity } },
      vertexShader: `attribute vec4 aAt, aOwn; uniform float uTime; varying vec2 vP; varying vec4 vC; void main(){ float s = aOwn.w * 6.283, big = step(0.5, aAt.w), near = step(0.2, aAt.w) * big, t = uTime * (0.05 + aOwn.w * 0.04) + aOwn.w * 7.0, life = fract(t); vec3 p = aAt.xyz;
        p.x += mix(sin(uTime * 0.4 + s * 5.0) * 0.8, (life - 0.5) * 14.0, big); p.y += mix(mod(uTime * (0.12 + aOwn.w * 0.25) + s * 5.0, 6.5) - 3.2, life * 2.6, big);
        vP = position.xy * 2.0; vec4 mv = modelViewMatrix * vec4(p, 1.0); mv.xy += position.xy * aAt.w * mix(1.0, 0.7 + life * 1.2, near); 
        float fadeC = smoothstep(3.5, 12.0, -mv.z), fadeF = smoothstep(1.5, 7.0, -mv.z);
        vC = vec4(aOwn.rgb, mix(0.5 * fadeC, mix(0.34, 0.55, near) * sin(life * 3.14159) * fadeF, big)); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uOpacity; varying vec2 vP; varying vec4 vC; void main(){ float d = dot(vP, vP); if (d > 1.0) discard; float a = (1.0 - d) * (1.0 - d); gl_FragColor = vec4(vC.rgb, a * vC.a * uOpacity);${OUT}}`,
    }), n);
    m.frustumCulled = false; m.renderOrder = 3;
    return m;
  }, [layer, scale, time]);
  useDispose(mesh);
  return <primitive object={mesh} />;
}
