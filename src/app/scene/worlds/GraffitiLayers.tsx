/**
 * The Graffiti cosmos: a painted wall that broke off its street and floats, and the paint still in the air.
 * The letters are drawn here as strokes, the way a throw-up is built (halo, outline, block shadow, fill, shine), so
 * they are ours and no picture is loaded. Same contract as ElementalLayers.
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

/** The painted sheet: the left half is the big wall, the right half two long ones, one above the other. */
function sheet(a: string, b: string, c: string, half: boolean): THREE.CanvasTexture {
  const W = 2048, H = 1024, cv = document.createElement("canvas"), k = half ? 0.5 : 1, r = rng(47); cv.width = W; cv.height = H;
  const g = cv.getContext("2d")!, dark = "#4b1fa8";
  bricks(g, W, H, r);
  const clipped = (x: number, y: number, w: number, h: number, f: () => void) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); f(); g.restore(); };
  clipped(0, 0, 1024, 1024, () => {
    tag(g, "NOVA", 40, 40, 80, "#e9dcff", 0.35); tag(g, "ORBIT", 600, 940, 60, "#e9dcff", 0.4); tag(g, "STAR", 40, 930, 60, c, 0.6);
    splash(g, 250, 330, 300, b, r); splash(g, 800, 300, 280, "#7a3cff", r); splash(g, 520, 760, 330, a, r); splash(g, 900, 800, 190, c, r); splash(g, 110, 760, 180, b, r);
    runs(g, 90, 560, 840, b, 12, r); piece(g, "LÉLU", 62, 170, 900, 380, [c, a], dark, r); runs(g, 100, 575, 820, a, 9, r);
    piece(g, "COSMOS", 58, 690, 900, 220, ["#d8fbff", b], "#17408f", r); runs(g, 80, 925, 860, b, 12, r);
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
  const pts: THREE.Vector2[] = [], n = 9, bite = () => (r() ** 2) * Math.min(w, h) * 0.075;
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

export function GraffitiWall({ layer, scale, time }: Props) {
  const group = useMemo(() => {
    const r = rng(12), a = hex(layer, "color", "#ff5cab"), b = hex(layer, "color2", "#2ee6ff"), c = hex(layer, "color3", "#ffe14a"), parts: THREE.BufferGeometry[] = [];
    const put = (g: THREE.BufferGeometry, x: number, y: number, z: number, ry: number, rz: number) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz)), new THREE.Vector3(1, 1, 1))); parts.push(g); };
    put(slab(20.6, 18.6, [0, 0, 0.5, 1], 0, r), 0, 8.2, -15.3, 0, 0.022);
    put(slab(26, 13.4, [0.5, 0.5, 0.5, 0.5], 1, r), -24.5, 10.6, -15, 0.42, -0.05);
    put(slab(26, 13.4, [0.5, 0, 0.5, 0.5], 2, r), 24.5, 8.4, -15, -0.42, 0.05);
    // Pieces that broke off, each with the bit of paint it carries.
    for (let i = 0; i < 16; i++) { const s = 0.7 + r() ** 2 * 2.6, side = i % 2 ? 1 : -1, near = i % 4 === 0; put(slab(s * (1 + r()), s, [r() * 0.85, r() * 0.8, 0.1, 0.12], 3 + i, r), near ? side * (5.5 + r() * 5) : side * (3 + r() * 34), near ? 1 + r() * 13 : r() > 0.5 ? 19 + r() * 12 : -2 + r() * 4, near ? 2 + r() * 5 : -24 + r() * 14, (r() - 0.5) * 1.6, (r() - 0.5) * 1.4); }
    const paint = new THREE.Mesh(mergeGeometries(parts)!, new THREE.ShaderMaterial({
      uniforms: { uTime: time, uAtlas: { value: sheet(a, b, c, scale < 0.5) }, uLamp: col(layer, "lamp", "#ffd9a0"), uNeon: { value: new THREE.Color(a) } },
      vertexShader: `attribute float aId; uniform float uTime; varying vec2 vUv; varying vec3 vN, vP; ${BOB} void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec3 p = bob(position, aId); vP = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform sampler2D uAtlas; uniform float uTime; uniform vec3 uLamp, uNeon; varying vec2 vUv; varying vec3 vN, vP;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        void main(){ vec3 c; float face = step(0.6, vN.z);
          // A train goes by: its light runs along the wall and the wet paint answers.
          float run = mod(uTime * 9.0, 150.0) - 60.0, lamp = exp(-pow((vP.x - run) * 0.11, 2.0)), foot = smoothstep(-3.0, 12.0, vP.y);
          if (face > 0.5) { vec3 t = texture2D(uAtlas, vUv).rgb; float lum = dot(t, vec3(0.3, 0.6, 0.1)); c = t * (0.86 + 0.2 * foot) + uLamp * lamp * (0.05 + lum * 0.45); }
          else { float grit = h(floor(vP.xy * 7.0) + floor(vP.z * 7.0)); c = mix(vec3(0.05, 0.035, 0.075), vec3(0.17, 0.12, 0.2), grit) * (0.7 + 0.8 * max(0.0, vN.y)) + uNeon * 0.12 * max(0.0, -vN.y) + uLamp * lamp * 0.12; }
          gl_FragColor = vec4(c, 1.0);${OUT}}`,
    }));
    // Paint that is still running: a bead goes down, leaves its line, and starts again.
    const n = Math.round(30 * Math.max(0.6, scale)), geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, -0.5, 0);
    const own = new Float32Array(n * 4), tint = new Float32Array(n * 3), M = new THREE.Matrix4(), q = new THREE.Quaternion(), wet = [a, b, c].map((x) => new THREE.Color(x));
    const drips = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      uniforms: { uTime: time }, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 aOwn; attribute vec3 aTint; uniform float uTime; varying vec2 vUv; varying vec4 vO; varying vec3 vC; ${BOB} void main(){ vUv = uv; vO = aOwn; vC = aTint; gl_Position = projectionMatrix * modelViewMatrix * vec4(bob((instanceMatrix * vec4(position, 1.0)).xyz, aOwn.x), 1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec4 vO; varying vec3 vC; void main(){ float life = fract(uTime * vO.z + vO.y), head = 1.0 - pow(1.0 - min(1.0, life * 1.5), 2.2), y = (1.0 - vUv.y) * vO.w, d = head * (vO.w - 1.2) + 0.6, x = (vUv.x - 0.5) * 2.0;
        float bead = length(vec2(x, (y - d) * 1.1)), line = step(y, d) * step(abs(x), 0.42 - 0.16 * smoothstep(0.0, vO.w, y)); if (bead > 0.8 && line < 0.5) discard;
        float shine = smoothstep(0.35, 0.0, length(vec2(x + 0.28, (y - d) * 1.1 + 0.25))) + line * 0.25 * smoothstep(0.2, 0.0, abs(x + 0.18));
        gl_FragColor = vec4(vC * 0.95 + shine * 0.7, smoothstep(1.0, 0.86, life));${OUT}}`,
    }), n);
    for (let i = 0; i < n; i++) {
      const main = i % 5 < 3, side = i % 2 ? 1 : -1, w = 0.16 + r() * 0.16, len = 2 + r() * 5, x = main ? (r() - 0.5) * 17.5 : side * (15.5 + r() * 18);
      M.compose(new THREE.Vector3(x, main ? (i % 2 ? 7.6 : 1.9) : side > 0 ? 6.6 : 8.6, main ? -13.9 : -15.4 + (Math.abs(x) - 24.5) * 0.44 + 1.5), q, new THREE.Vector3(w, len, 1));
      drips.setMatrixAt(i, M); own.set([main ? 0 : side > 0 ? 2 : 1, r(), 0.03 + r() * 0.05, len / w], i * 4);
      const t = wet[main ? (i % 2 ? 0 : 1) : side > 0 ? 2 : 1]; tint.set([t.r, t.g, t.b], i * 3);
    }
    geo.setAttribute("aOwn", new THREE.InstancedBufferAttribute(own, 4)); geo.setAttribute("aTint", new THREE.InstancedBufferAttribute(tint, 3));
    paint.frustumCulled = drips.frustumCulled = false; drips.renderOrder = 1;
    return { all: new THREE.Group().add(paint, drips), paint, drips };
  }, [layer, scale, time]);
  useEffect(() => () => { group.paint.geometry.dispose(); (group.paint.material.uniforms.uAtlas.value as THREE.Texture).dispose(); group.paint.material.dispose(); }, [group]);
  useDispose(group.drips);
  return <primitive object={group.all} />;
}

/** What hangs in the air after a can: soft clouds that swell and thin out, and specks of paint that never landed. */
export function Aerosol({ layer, scale, time }: Props) {
  const mesh = useMemo(() => {
    const n = Math.max(60, Math.round(num(layer, "count", 260) * Math.max(0.5, scale))), clouds = 12, r = rng(77), geo = new THREE.PlaneGeometry(1, 1), at = new Float32Array(n * 4), own = new Float32Array(n * 4);
    const tints = [col(layer, "color", "#ff5cab").value, col(layer, "color2", "#2ee6ff").value, col(layer, "color3", "#ffe14a").value];
    for (let i = 0; i < n; i++) {
      const cloud = i < clouds, z = cloud ? -11 + r() * 12 : -30 + r() * 46, t = tints[i % 3], wide = (30 - z) * 0.55;
      at.set([(r() - 0.5) * 2 * wide, cloud ? 1 + r() * 20 : -2 + r() * 30, z, cloud ? 7 + r() * 8 : 0.07 + r() ** 3 * 0.32], i * 4);
      own.set([t.r, t.g, t.b, r()], i * 4);
    }
    geo.setAttribute("aAt", new THREE.InstancedBufferAttribute(at, 4)); geo.setAttribute("aOwn", new THREE.InstancedBufferAttribute(own, 4));
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: time, uOpacity: { value: layer.opacity } },
      vertexShader: `attribute vec4 aAt, aOwn; uniform float uTime; varying vec2 vP; varying vec4 vC; void main(){ float s = aOwn.w * 6.283, big = step(2.0, aAt.w), t = uTime * (0.05 + aOwn.w * 0.04) + aOwn.w * 7.0, life = fract(t); vec3 p = aAt.xyz;
        p.x += mix(sin(uTime * 0.5 + s * 5.0) * 0.5, (life - 0.5) * 9.0, big); p.y += mix(mod(uTime * (0.2 + aOwn.w * 0.5) + s * 5.0, 6.0) - 3.0, life * 2.0, big);
        vP = position.xy * 2.0; vec4 mv = modelViewMatrix * vec4(p, 1.0); mv.xy += position.xy * aAt.w * mix(1.0, 0.6 + life * 0.9, big); vC = vec4(aOwn.rgb, mix(0.85, 0.2 * sin(life * 3.14159), big) * smoothstep(3.0, 9.0, -mv.z)); vP += big * 0.0; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uOpacity; varying vec2 vP; varying vec4 vC; void main(){ float d = dot(vP, vP); if (d > 1.0) discard; float a = vC.a > 0.21 ? smoothstep(1.0, 0.5, d) : (1.0 - d) * (1.0 - d); gl_FragColor = vec4(vC.rgb, a * vC.a * uOpacity);${OUT}}`,
    }), n);
    m.frustumCulled = false; m.renderOrder = 3;
    return m;
  }, [layer, scale, time]);
  useDispose(mesh);
  return <primitive object={mesh} />;
}
