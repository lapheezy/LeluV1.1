/**
 * The Boondocks cosmos (round 7): the reference photos drawn in code as cel-shaded 2.5D art.
 *
 *   SuburbanStreet     A hill street rising to a crest: a detailed cel suburb (painted houses with porches, siding,
 *                      lit windows, shutters and shingle roofs; picket fences; striped lawns; jointed pavements;
 *                      lamp posts with real light cones; sagging power lines; mailboxes; parked cars; layered leaf
 *                      canopies; hedge rows; a distant skyline with a water tower) at several depths.
 *   BoondocksCharacters  Huey, Riley and Granddad as layered 2D cel paintings on separate depth planes (hair, body,
 *                      head / front), drawn from the reference photos: ink line weight, flat cel fills, cel shadows,
 *                      warm rim light, cool shadows, subtle 2.5D parallax sway.
 *   BoondocksTitle     The title card: crisp tall condensed serif "THE BOONDOCKS", orange card, Huey silhouette on
 *                      grass, and LÉLU.
 *   DuskClouds         A hot dusty dusk sky: painted layered cloud banks with warm tops and cool undersides, a low
 *                      sun with layered bloom, horizon dust glow and a drifting flock of birds.
 *
 * All procedural: no image is loaded. A personal fan tribute to The Boondocks, not for commercial use.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng } from "../../../core/worlds/noise";
import { num, OUT, type Props } from "./ElementalLayers";

const INK = "#150d0b";
const GROUND = -1.3;
const CREST = 8.2; // the hill crest: figures and houses stand above the eye line so they clear the phone UI
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Street height at depth z: low under the camera, rising to the crest at z <= -10. */
const hill = (z: number) => GROUND + (CREST - GROUND) * smooth(4, -10, z);

/* ------------------------------------------------------------------ *
 * Canvas helpers (cel painting in code)
 * ------------------------------------------------------------------ */
type G = CanvasRenderingContext2D;
const p = (g: G, fill: string | null, stroke: string | null, lw: number, fn: () => void) => {
  g.beginPath(); fn();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.lineJoin = "round"; g.lineCap = "round"; g.stroke(); }
};
const rr = (g: G, x: number, y: number, w: number, h: number, r: number) => {
  const k = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  g.moveTo(x + k, y); g.arcTo(x + w, y, x + w, y + h, k); g.arcTo(x + w, y + h, x, y + h, k); g.arcTo(x, y + h, x, y, k); g.arcTo(x, y, x + w, y, k); g.closePath();
};
const line = (g: G, x1: number, y1: number, x2: number, y2: number, colour = INK, lw = 5) => {
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.strokeStyle = colour; g.lineWidth = lw; g.lineCap = "round"; g.stroke();
};
const strokePts = (g: G, pts: Array<[number, number]>, colour = INK, lw = 5) => {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) { const xc = (pts[i][0] + pts[i + 1][0]) / 2, yc = (pts[i][1] + pts[i + 1][1]) / 2; g.quadraticCurveTo(pts[i][0], pts[i][1], xc, yc); }
  const n = pts.length - 1; g.lineTo(pts[n][0], pts[n][1]);
  g.strokeStyle = colour; g.lineWidth = lw; g.lineCap = "round"; g.lineJoin = "round"; g.stroke();
};
const tex = (w: number, h: number, draw: (g: G) => void, aniso = 8): THREE.CanvasTexture => {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const g = cv.getContext("2d")!; g.lineJoin = "round"; g.lineCap = "round"; draw(g);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.needsUpdate = true; return t;
};

/* ------------------------------------------------------------------ *
 * Geometry helpers for the cel street
 * ------------------------------------------------------------------ */
type Part = { geo: THREE.BufferGeometry; colour: string; ink?: number };
function place(geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
  return geo;
}
/** The ink outline of a shape: the same shape grown by t on every side, drawn from behind in ink. */
function inked(g: THREE.BufferGeometry, t: number): THREE.BufferGeometry {
  g.computeBoundingBox(); const b = g.boundingBox!, c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
  const o = g.clone(), k = (v: number) => (v + 2 * t) / Math.max(0.05, v);
  o.translate(-c.x, -c.y, -c.z); o.scale(k(s.x), k(s.y), k(s.z)); o.translate(c.x, c.y, c.z);
  return o;
}
/** Flat colour meshes (one per colour) and one merged ink hull behind them. */
function celMeshes(parts: Part[], hull = 0.15): { fills: THREE.Mesh[]; ink: THREE.Mesh } {
  const byColour = new Map<string, THREE.BufferGeometry[]>(), hulls: THREE.BufferGeometry[] = [];
  for (const q of parts) {
    const a = byColour.get(q.colour) ?? []; a.push(q.geo); byColour.set(q.colour, a);
    if (q.ink) hulls.push(inked(q.geo, q.ink));
  }
  const fills = [...byColour].map(([colour, gs]) => { const m = new THREE.Mesh(mergeGeometries(gs)!, new THREE.MeshBasicMaterial({ color: colour, side: THREE.DoubleSide })); gs.forEach((g) => g.dispose()); return m; });
  const ink = new THREE.Mesh(mergeGeometries(hulls)!, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }));
  hulls.forEach((g) => g.dispose());
  return { fills, ink };
}
const disposeGroup = (g: THREE.Object3D) => g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); const ms = Array.isArray(m.material) ? m.material : [m.material]; ms.forEach((mat) => { (mat as THREE.ShaderMaterial).uniforms?.uMap?.value?.dispose?.(); (mat as THREE.MeshBasicMaterial).map?.dispose?.(); mat.dispose(); }); } });
const B = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const SP = (r: number, sx = 1, sy = 1, sz = 1, ws = 12, hs = 9) => { const g = new THREE.SphereGeometry(r, ws, hs); g.scale(sx, sy, sz); return g; };
const CY = (rt: number, rb: number, h: number, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg);

/** A flat strip that follows the hill (road, kerb, pavement, lawn, lane mark…). */
function stripGeo(x0: number, x1: number, z0: number, z1: number, yOff: number, steps = 1): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const z = z0 + (z1 - z0) * (i / steps), y = hill(z) + yOff;
    pos.push(x0, y, z, x1, y, z);
    if (i < steps) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/** A sloped box rail between two z positions on the hill. */
function railGeo(x: number, z1: number, z2: number, y: number, w: number, h: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, Math.abs(z2 - z1));
  const dy = hill(z2) - hill(z1), dz = z2 - z1;
  return place(g, x, (hill(z1) + hill(z2)) / 2 + y, (z1 + z2) / 2, Math.atan2(-dy, dz), 0, 0);
}

/* ------------------------------------------------------------------ *
 * Painted houses (four variants) and the distant skyline strip
 * ------------------------------------------------------------------ */
const HOUSE_PAL = [
  { wall: "#f0d8b4", shade: "#c7a37c", roof: "#8a3a2e", roofShade: "#5c2520", shutter: "#3d6a5a", door: "#7a2e26", brick: "#9c5a44" },
  { wall: "#cfe0b8", shade: "#9bad85", roof: "#5d4a6e", roofShade: "#3d2f4b", shutter: "#8a3a2e", door: "#2f4a6a", brick: "#8a5a48" },
  { wall: "#e8b49e", shade: "#b5826f", roof: "#7a4a2a", roofShade: "#4d2d19", shutter: "#3a4f72", door: "#3d6a4a", brick: "#94513d" },
  { wall: "#f0c98e", shade: "#bf985f", roof: "#3f5a6e", roofShade: "#283a48", shutter: "#7a3a2e", door: "#8a2f3a", brick: "#8f5846" },
];

function houseTexture(variant: number): THREE.CanvasTexture {
  const pal = HOUSE_PAL[variant % 4], two = variant % 2 === 0, r = rng(300 + variant * 17);
  return tex(640, 640, (g) => {
    const base = 606, bodyTop = two ? 250 : 330, peak = two ? 86 : 148, trim = "#fff3dd";
    // ---- chimney behind the roof
    p(g, pal.brick, INK, 7, () => g.rect(428, peak + 30, 46, 96));
    for (let y = peak + 42; y < peak + 120; y += 14) line(g, 430, y, 472, y, "#00000030", 2.5);
    p(g, trim, INK, 6, () => g.rect(422, peak + 22, 58, 14));
    // ---- roof
    const roof = () => { g.moveTo(56, bodyTop + 12); g.lineTo(320, peak); g.lineTo(584, bodyTop + 12); g.closePath(); };
    p(g, pal.roof, INK, 10, roof);
    g.save(); g.beginPath(); roof(); g.clip();
    p(g, pal.roofShade, null, 0, () => { g.moveTo(56, bodyTop + 12); g.lineTo(320, peak); g.lineTo(320, bodyTop + 12); g.closePath(); });
    for (let y = peak + 14; y < bodyTop + 12; y += 22) {
      const row = Math.round((y - peak) / 22);
      line(g, 40, y, 600, y, "#00000038", 3);
      for (let x = 60 + (row % 2) * 22; x < 600; x += 44) line(g, x, y - 20, x, y, "#0000002c", 2.5);
    }
    g.strokeStyle = "#ffb466"; g.lineWidth = 12; g.globalAlpha = 0.75; g.beginPath(); g.moveTo(322, peak + 2); g.lineTo(580, bodyTop + 10); g.stroke(); g.globalAlpha = 1;
    g.restore();
    p(g, trim, INK, 7, () => g.rect(52, bodyTop + 8, 536, 20));
    // ---- wall with clapboard siding
    p(g, pal.wall, INK, 9, () => g.rect(100, bodyTop + 18, 440, base - bodyTop - 18));
    g.save(); g.beginPath(); g.rect(102, bodyTop + 20, 436, base - bodyTop - 22); g.clip();
    p(g, pal.shade, null, 0, () => g.rect(102, bodyTop + 20, 82, base));
    p(g, "#ffd28e", null, 0, () => { g.globalAlpha = 0.4; g.rect(514, bodyTop + 20, 26, base); });
    g.globalAlpha = 1;
    for (let y = bodyTop + 38; y < base; y += 18) line(g, 102, y, 538, y, "#00000026", 2.5);
    // eave shadow on the wall
    p(g, "#00000030", null, 0, () => g.rect(102, bodyTop + 22, 436, 22));
    g.restore();
    // floor band
    if (two) { p(g, trim, INK, 5, () => g.rect(98, 392, 444, 12)); }
    // ---- second-storey windows
    const windowBox = (x: number, y: number, w: number, h: number, lit: boolean, flower: boolean) => {
      for (const sx of [-1, 1]) {
        const bx = sx < 0 ? x - w * 0.36 : x + w + w * 0.06;
        p(g, pal.shutter, INK, 4.5, () => g.rect(bx, y - 4, w * 0.3, h + 8));
        for (let sy = y + 6; sy < y + h; sy += 12) line(g, bx + 4, sy, bx + w * 0.3 - 4, sy, "#00000040", 2.5);
        line(g, bx + w * 0.15, y, bx + w * 0.15, y + h, INK, 2.5);
      }
      p(g, trim, INK, 6.5, () => g.rect(x - 8, y - 8, w + 16, h + 16));
      const gr = g.createLinearGradient(0, y, 0, y + h);
      if (lit) { gr.addColorStop(0, "#fff2b8"); gr.addColorStop(0.55, "#ffd067"); gr.addColorStop(1, "#f2933a"); } else { gr.addColorStop(0, "#6d86a8"); gr.addColorStop(1, "#2f3d5c"); }
      p(g, gr as unknown as string, INK, 5, () => g.rect(x, y, w, h));
      g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
      if (lit) {
        p(g, "#fff8dc", null, 0, () => { g.globalAlpha = 0.5; g.beginPath(); g.rect(x, y, w * 0.42, h); g.fill(); g.globalAlpha = 1; });
        p(g, "#d97a35", null, 0, () => { g.globalAlpha = 0.35; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x + w * 0.55, y + h); g.lineTo(x + w * 0.3, y + h - 26); g.lineTo(x, y + h - 26); g.fill(); g.globalAlpha = 1; });
      } else {
        p(g, "#bcd4ee", null, 0, () => { g.globalAlpha = 0.45; g.beginPath(); g.moveTo(x + w * 0.1, y + h); g.lineTo(x + w * 0.55, y); g.lineTo(x + w * 0.75, y); g.lineTo(x + w * 0.3, y + h); g.closePath(); g.fill(); g.globalAlpha = 1; });
      }
      g.restore();
      g.save(); g.globalAlpha = 0.5; p(g, null, "#ffffff", 5, () => { g.moveTo(x + 5, y + h * 0.62); g.lineTo(x + w * 0.52, y + 5); }); g.restore();
      line(g, x + w / 2, y, x + w / 2, y + h, INK, 5); line(g, x, y + h / 2, x + w, y + h / 2, INK, 5);
      p(g, trim, INK, 5, () => g.rect(x - 14, y + h + 8, w + 28, 10));
      p(g, "#00000030", null, 0, () => g.rect(x - 10, y + h + 18, w + 20, 7));
      if (flower) {
        p(g, "#6b4428", INK, 4, () => g.rect(x - 6, y + h + 18, w + 12, 16));
        for (let i = 0; i < 6; i++) { const fx = x + 4 + i * (w - 8) / 5; p(g, i % 2 ? "#ff6b8a" : "#ffd166", INK, 2.5, () => { g.arc(fx, y + h + 15, 5, 0, 7); }); }
        p(g, "#4f9147", null, 0, () => { g.beginPath(); g.ellipse(x + w * 0.5, y + h + 22, w * 0.5, 9, 0, 0, 7); g.fill(); });
      }
    };
    if (two) {
      windowBox(166, 286, 62, 88, true, true); windowBox(412, 286, 62, 88, true, false);
      p(g, trim, INK, 5.5, () => { g.ellipse(320, 330, 24, 24, 0, 0, 7); });
      p(g, "#ffd977", INK, 4, () => { g.ellipse(320, 330, 16, 16, 0, 0, 7); });
      line(g, 320, 314, 320, 346, INK, 4); line(g, 304, 330, 336, 330, INK, 4);
    } else {
      windowBox(168, 456, 64, 92, true, true); windowBox(408, 456, 64, 92, true, false);
      p(g, trim, INK, 5.5, () => { g.ellipse(320, 350, 22, 22, 0, 0, 7); });
      p(g, "#ffd977", INK, 4, () => { g.ellipse(320, 350, 14, 14, 0, 0, 7); });
      line(g, 320, 336, 320, 364, INK, 4); line(g, 306, 350, 334, 350, INK, 4);
    }
    // ---- porch: roof, posts, railing, steps
    const roofY = 400, floorY = 560;
    p(g, "#00000032", null, 0, () => { g.globalAlpha = 0.55; g.fillStyle = "#2a1a24"; g.beginPath(); g.rect(126, roofY + 18, 388, 92); g.fill(); g.globalAlpha = 1; });
    p(g, pal.roof, INK, 7, () => g.rect(128, roofY, 384, 20));
    p(g, trim, INK, 4, () => g.rect(128, roofY + 16, 384, 6));
    for (const px of [134, 482]) {
      p(g, trim, INK, 6, () => g.rect(px, roofY + 20, 16, floorY - roofY - 20));
      p(g, "#00000038", null, 0, () => g.rect(px + 10, roofY + 22, 6, floorY - roofY - 24));
    }
    p(g, trim, INK, 6, () => g.rect(126, floorY - 4, 388, 12));
    // railing with a gap for the steps
    for (const [rx0, rx1] of [[152, 276], [364, 480]] as const) {
      line(g, rx0, floorY - 46, rx1, floorY - 46, INK, 7); line(g, rx0, floorY - 42, rx1, floorY - 42, trim, 3.5);
      for (let x = rx0 + 10; x < rx1; x += 14) line(g, x, floorY - 42, x, floorY - 6, trim, 5.5), line(g, x - 2.4, floorY - 42, x - 2.4, floorY - 6, INK, 2);
    }
    // steps
    for (let i = 0; i < 3; i++) {
      const sw = 92 + i * 12, sy = floorY + 6 + i * 14;
      p(g, i % 2 ? "#d9c6a8" : trim, INK, 5, () => g.rect(320 - sw / 2, sy, sw, 15));
      p(g, "#00000030", null, 0, () => g.rect(320 - sw / 2 + 4, sy + 11, sw - 8, 4));
    }
    // ---- door, panels, transom, knob, porch light
    p(g, trim, INK, 7, () => g.rect(280, 416, 80, floorY - 416));
    p(g, pal.door, INK, 6, () => g.rect(287, 424, 66, floorY - 424));
    p(g, "#00000040", null, 0, () => g.rect(287, 424, 12, floorY - 424));
    p(g, pal.shade, INK, 4, () => g.rect(296, 486, 20, 62)); p(g, pal.shade, INK, 4, () => g.rect(324, 486, 20, 62));
    p(g, "#ffd977", INK, 4, () => g.rect(298, 436, 44, 38));
    line(g, 320, 436, 320, 474, INK, 4); line(g, 298, 455, 342, 455, INK, 4);
    p(g, "#ffe08a", INK, 3.5, () => { g.arc(346, 520, 5.5, 0, 7); });
    p(g, "#ffe9a8", INK, 5, () => { g.ellipse(320, 408, 9, 9, 0, 0, 7); });
    const glow = g.createRadialGradient(320, 408, 2, 320, 408, 56); glow.addColorStop(0, "rgba(255,230,150,0.55)"); glow.addColorStop(1, "rgba(255,200,110,0)");
    p(g, glow as unknown as string, null, 0, () => g.arc(320, 408, 56, 0, 7));
    // ---- foundation, downpipe, bushes and flowers
    p(g, "#9b9084", INK, 6, () => g.rect(96, 588, 448, 18));
    for (let x = 120; x < 540; x += 44) line(g, x, 590, x + 8, 604, "#00000038", 2.5);
    line(g, 524, bodyTop + 28, 524, 590, trim, 7); line(g, 528, bodyTop + 28, 528, 590, INK, 2.5);
    line(g, 524, bodyTop + 28, 524, bodyTop + 46, darken(trim), 4);
    const bush = (cx: number, cy: number, s: number) => {
      for (const [dx, dy, rr0, col] of [[-16, 4, 22, "#2f6438"], [14, 6, 20, "#2f6438"], [0, -6, 26, "#468a44"], [-6, -16, 18, "#63a84f"]] as const) {
        p(g, col, INK, 5, () => { g.ellipse(cx + dx * s, cy + dy * s, rr0 * s, rr0 * 0.86 * s, 0, 0, 7); });
      }
      p(g, "#ffb466", null, 0, () => { g.globalAlpha = 0.55; g.beginPath(); g.ellipse(cx + 14 * s, cy - 16 * s, 9 * s, 5 * s, -0.5, 0, 7); g.fill(); g.globalAlpha = 1; });
    };
    bush(140, 574, 1.05); bush(504, 574, 1.1); bush(236, 590, 0.55);
    for (let i = 0; i < 5; i++) { const fx = 108 + r() * 48, fy = 578 + r() * 14; p(g, i % 2 ? "#ffd166" : "#ff7a9c", null, 0, () => { g.arc(fx, fy, 4, 0, 7); }); }
    void r;
  });
}

function darken(hex: string): string { const n = parseInt(hex.slice(1), 16); const d = (c: number) => Math.max(0, Math.round(c * 0.7)); return `rgb(${d((n >> 16) & 255)},${d((n >> 8) & 255)},${d(n & 255)})`; }

/** Far skyline: layered plum rooftops, trees, a church spire and a water tower, hazy and low in contrast. */
function skylineTexture(): THREE.CanvasTexture {
  const r = rng(91);
  return tex(2048, 384, (g) => {
    // far ridge
    p(g, "#b06468", null, 0, () => { g.moveTo(0, 384); g.lineTo(0, 300); for (let x = 0; x <= 2048; x += 32) g.lineTo(x, 292 + Math.sin(x * 0.006) * 18 + Math.sin(x * 0.021 + 1.3) * 7); g.lineTo(2048, 384); g.closePath(); });
    // second layer rooftops
    for (let x = -20; x < 2060;) {
      const w = 46 + r() * 60, h = 48 + r() * 62, y = 330 - r() * 22;
      if (r() > 0.72) { // tree
        for (let k = 0; k < 4; k++) p(g, "#8a4a60", null, 0, () => { g.ellipse(x + w / 2 + (r() - 0.5) * w * 0.8, y - 20 - k * 9, 28 + r() * 18, 24 + r() * 12, 0, 0, 7); });
      } else {
        p(g, "#7a3f5c", null, 0, () => g.rect(x, y - h, w, h + 30));
        p(g, "#5e2f4d", null, 0, () => { g.moveTo(x - 6, y - h); g.lineTo(x + w / 2, y - h - 24 - r() * 14); g.lineTo(x + w + 6, y - h); g.closePath(); });
        p(g, "#ffb06a", null, 0, () => { g.globalAlpha = 0.4; g.rect(x + w - 5, y - h + 2, 4, h - 8); g.globalAlpha = 1; });
        if (r() > 0.5) p(g, "#ffd27a", null, 0, () => { g.globalAlpha = 0.75; g.fillRect(x + 12 + r() * (w - 24), y - h + 16 + r() * 22, 6, 9); g.globalAlpha = 1; });
      }
      x += w * (0.72 + r() * 0.3);
    }
    // water tower
    const wx = 1520, wy = 196;
    p(g, "#5a2c48", null, 0, () => { g.beginPath(); g.moveTo(wx - 44, 330); g.lineTo(wx - 30, wy + 40); g.lineTo(wx - 18, wy + 40); g.lineTo(wx - 24, 330); g.closePath(); g.moveTo(wx + 44, 330); g.lineTo(wx + 30, wy + 40); g.lineTo(wx + 18, wy + 40); g.lineTo(wx + 24, 330); g.closePath(); });
    line(g, wx - 34, 260, wx + 34, 300, "#5a2c48", 5); line(g, wx + 34, 260, wx - 34, 300, "#5a2c48", 5);
    p(g, "#5a2c48", null, 0, () => { rr(g, wx - 48, wy - 44, 96, 92, 10); g.fill(); g.beginPath(); g.moveTo(wx - 56, wy - 42); g.lineTo(wx, wy - 96); g.lineTo(wx + 56, wy - 42); g.closePath(); g.fill(); });
    p(g, "#ffb06a", null, 0, () => { g.globalAlpha = 0.5; g.beginPath(); g.ellipse(wx + 34, wy, 10, 38, 0.1, 0, 7); g.fill(); g.globalAlpha = 1; });
    for (let y = wy - 26; y < wy + 44; y += 18) line(g, wx - 46, y, wx + 46, y, "#3a1c36", 3);
    // church spire
    const sx = 1180;
    p(g, "#54294a", null, 0, () => { g.rect(sx - 26, 190, 52, 150); g.beginPath(); g.moveTo(sx - 34, 190); g.lineTo(sx, 84); g.lineTo(sx + 34, 190); g.closePath(); g.fill(); });
    line(g, sx, 52, sx, 86, "#54294a", 5); line(g, sx - 10, 66, sx + 10, 66, "#54294a", 5);
    p(g, "#ffd27a", null, 0, () => { g.globalAlpha = 0.8; g.beginPath(); g.ellipse(sx, 208, 8, 13, 0, 0, 7); g.fill(); g.globalAlpha = 1; });
    // near tree line and ground haze
    for (let x = -10; x < 2060; x += 34 + r() * 30) {
      const hh = 40 + r() * 56, col = r() > 0.5 ? "#4c2647" : "#3e1f3d";
      for (let k = 0; k < 4; k++) p(g, col, null, 0, () => { g.ellipse(x + (r() - 0.5) * 34, 384 - hh + k * 8, 26 + r() * 16, 22 + r() * 12, 0, 0, 7); });
    }
    const gr = g.createLinearGradient(0, 280, 0, 384); gr.addColorStop(0, "rgba(255,150,90,0)"); gr.addColorStop(0.7, "rgba(255,150,90,0.22)"); gr.addColorStop(1, "rgba(255,170,100,0.42)");
    p(g, gr as unknown as string, null, 0, () => g.rect(0, 280, 2048, 104));
  });
}

/* ------------------------------------------------------------------ *
 * Painted cloud atlas, the low sun and the title card
 * ------------------------------------------------------------------ */
function cloudAtlas(): THREE.CanvasTexture {
  const r = rng(53);
  return tex(2048, 1024, (g) => {
    const paint = (cx: number, cy: number, w: number, h: number, top: string, mid: string, under: string, rim: string) => {
      const puffs: Array<[number, number, number]> = [];
      for (let i = 0; i < 8; i++) {
        const u = i / 7, rad = h * (0.2 + 0.3 * Math.sin(Math.PI * u) + 0.13 * r());
        puffs.push([cx + (u - 0.5) * w * 0.8 + (r() - 0.5) * w * 0.05, cy - rad * 0.2 + (r() - 0.5) * h * 0.12, rad]);
      }
      // soft painted puffs: radial gradients (cheap; no canvas blur filter on the startup path)
      const puff = (x: number, y: number, rx: number, ry: number, col: string, a: number) => {
        const n = parseInt(col.slice(1), 16), R = (n >> 16) & 255, Gc = (n >> 8) & 255, Bc = n & 255;
        g.save(); g.translate(x, y); g.scale(1, ry / rx);
        const gr = g.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
        gr.addColorStop(0, `rgba(${R},${Gc},${Bc},${a})`); gr.addColorStop(0.68, `rgba(${R},${Gc},${Bc},${a})`); gr.addColorStop(1, `rgba(${R},${Gc},${Bc},0)`);
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, 7); g.fill(); g.restore();
      };
      // base shadow, then layered lit puffs
      puff(cx, cy + h * 0.22, w * 0.48, h * 0.2, under, 0.55);
      for (const [x, y, rad] of puffs) puff(x + rad * 0.08, y + rad * 0.42, rad * 1.3, rad * 0.74, under, 0.8);
      for (const [x, y, rad] of puffs) puff(x, y, rad * 1.2, rad * 0.98, mid, 0.92);
      for (const [x, y, rad] of puffs) puff(x - rad * 0.18, y - rad * 0.28, rad * 0.92, rad * 0.68, top, 0.88);
      for (const [x, y, rad] of puffs) puff(x, y + rad * 0.08, rad * 0.76, rad * 0.6, mid, 0.9);
      for (const [x, y, rad] of puffs) puff(x - rad * 0.2, y - rad * 0.3, rad * 0.56, rad * 0.4, top, 0.9);
      for (const [x, y, rad] of puffs) puff(x + rad * 0.1, y + rad * 0.5, rad * 0.72, rad * 0.3, under, 0.5);
      for (const [x, y, rad] of puffs) puff(x - rad * 0.3, y - rad * 0.46, rad * 0.46, rad * 0.24, rim, 0.7);
    };
    // four cloud banks in a 2x2 atlas
    paint(512, 300, 760, 250, "#fff4dc", "#f7cfa6", "#b06e86", "#ffe9c2");
    paint(1536, 300, 700, 230, "#ffe6d2", "#f0b0a6", "#7c5a92", "#ffd9b8");
    paint(512, 812, 720, 220, "#ffd9a0", "#f0a070", "#8a4a6a", "#ffe6b8");
    paint(1536, 812, 680, 240, "#fff0e0", "#e8c2c8", "#8a6a9c", "#fff2d4");
  });
}

/** Painted layered dusk clouds, low sun with layered bloom, horizon dust glow and a drifting flock of birds. */
export function DuskClouds({ layer, scale, time }: Props) {
  const built = useMemo(() => {
    const atlas = cloudAtlas(), group = new THREE.Group();
    const n = Math.max(8, Math.round(num(layer, "count", 13))), r = rng(29);
    const geo = new THREE.PlaneGeometry(1, 1);
    const cells = new Float32Array(n), seeds = new Float32Array(n), tints = new Float32Array(n * 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: time, uMap: { value: atlas } },
      vertexShader: `attribute float aCell, aSeed; attribute vec2 aTint; uniform float uTime; varying vec2 vUv, vTint; varying float vCell;
        void main(){ vUv = uv; vCell = aCell; vTint = aTint; vec4 wp = instanceMatrix * vec4(position, 1.0);
          wp.x += sin(uTime * 0.03 + aSeed * 6.283) * 3.4 + sin(uTime * 0.08 + aSeed * 11.0) * 0.8;
          gl_Position = projectionMatrix * modelViewMatrix * wp; }`,
      fragmentShader: `uniform sampler2D uMap; varying vec2 vUv, vTint; varying float vCell;
        void main(){ float c = mod(vCell, 4.0), col = mod(c, 2.0), row = floor(c / 2.0);
          vec4 t = texture2D(uMap, vec2((vUv.x + col) * 0.5, (vUv.y + row) * 0.5));
          vec3 colr = t.rgb * vTint.x; colr = mix(colr, colr * vec3(1.04, 0.82, 0.9), vTint.y);
          if (t.a < 0.004) discard;
          gl_FragColor = vec4(colr, t.a);${OUT} }`,
    });
    const clouds = new THREE.InstancedMesh(geo, mat, n);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      let x: number, y: number, z: number, w: number;
      if (i < 6) { x = -60 + i * 22 + (r() - 0.5) * 10; y = 36 + r() * 19; z = -88 - r() * 44; w = 36 + r() * 24; }
      else if (i < 10) { x = (i % 2 ? 1 : -1) * (24 + r() * 24); y = 10.5 + r() * 5.5; z = -88 - r() * 16; w = 42 + r() * 20; }
      else { x = (r() - 0.5) * 54; y = 22 + r() * 7; z = -72 - r() * 12; w = 27 + r() * 12; }
      M.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(w, w * 0.5, 1)); clouds.setMatrixAt(i, M);
      cells[i] = Math.floor(r() * 4); seeds[i] = r();
      const low = i >= 6 && i < 10; tints[i * 2] = low ? 1.02 : 1.0; tints[i * 2 + 1] = low ? 0.35 : 0.08 + r() * 0.14;
    }
    geo.setAttribute("aCell", new THREE.InstancedBufferAttribute(cells, 1));
    geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 1));
    geo.setAttribute("aTint", new THREE.InstancedBufferAttribute(tints, 2));
    clouds.frustumCulled = false; clouds.renderOrder = -4;
    // horizon dust glow behind everything
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(380, 110), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: time },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv; void main(){ float d = vUv.y - 0.3; float a = exp(-d * d * 26.0) * (0.6 + 0.22 * sin(vUv.x * 16.0 + uTime * 0.1)); vec3 c = mix(vec3(1.0, 0.55, 0.3), vec3(1.0, 0.82, 0.5), smoothstep(0.1, 0.5, vUv.y)); gl_FragColor = vec4(c, a * 0.5);${OUT} }`,
    }));
    glow.position.set(0, 17, -150); glow.renderOrder = -8; glow.frustumCulled = false;
    // the low sun: hot core, corona, wide pink bloom
    const sun = new THREE.Mesh(new THREE.CircleGeometry(9.4, 48), new THREE.ShaderMaterial({
      uniforms: { uTime: time },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv; void main(){ float d = length((vUv - 0.5) * 2.0); vec3 c = mix(vec3(1.0, 0.97, 0.86), vec3(1.0, 0.82, 0.5), smoothstep(0.0, 0.55, d)); c = mix(c, vec3(1.0, 0.62, 0.32), smoothstep(0.55, 1.0, d)); c += vec3(1.0, 0.9, 0.7) * 0.05 * sin(uTime * 0.7); gl_FragColor = vec4(c, 1.0);${OUT} }`,
    }));
    sun.position.set(11, 16.8, -97); sun.renderOrder = -7;
    const halos = [new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vUv; void main(){ float d = length((vUv - 0.5) * 2.0); float a = pow(max(0.0, 1.0 - d), 2.6); gl_FragColor = vec4(1.0, 0.78, 0.5, a * 0.62); }`,
    })), new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vUv; void main(){ float d = length((vUv - 0.5) * 2.0); float a = pow(max(0.0, 1.0 - d), 1.8); gl_FragColor = vec4(1.0, 0.55, 0.38, a * 0.34); }`,
    }))];
    halos[0].position.set(11, 16.8, -97.5); halos[0].scale.set(62, 62, 1); halos[0].renderOrder = -6;
    halos[1].position.set(11, 16.8, -98); halos[1].scale.set(150, 130, 1); halos[1].renderOrder = -6;
    // birds
    const birdParts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) {
      const bx = -46 + i * 11 + r() * 6, by = 27 + r() * 10, bz = -50 - r() * 24, sp = 0.7 + r() * 0.5;
      birdParts.push(place(B(1.15 * sp, 0.15, 0.15), bx, by, bz, 0, 0, 0.4), place(B(1.15 * sp, 0.15, 0.15), bx + 1.05 * sp, by, bz, 0, 0, -0.4), place(B(0.3 * sp, 0.2, 0.2), bx + 0.5 * sp, by - 0.02, bz, 0, 0, 0));
    }
    const birds = new THREE.Mesh(mergeGeometries(birdParts)!, new THREE.ShaderMaterial({
      uniforms: { uTime: time },
      vertexShader: `uniform float uTime; void main(){ vec3 p = position; p.x = mod(p.x + uTime * 1.4 + 70.0, 140.0) - 70.0; p.y += sin(uTime * 1.5 + position.x * 0.5) * 0.45 + sin(p.x * 0.19) * 1.6; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `void main(){ gl_FragColor = vec4(0.08, 0.05, 0.06, 1.0);${OUT} }`,
    }));
    birds.frustumCulled = false; birdParts.forEach((g) => g.dispose());
    group.add(glow, halos[1], halos[0], sun, clouds, birds);
    void scale;
    return group;
  }, [layer, scale, time]);
  useEffect(() => () => disposeGroup(built), [built]);
  return <primitive object={built} />;
}

/* ------------------------------------------------------------------ *
 * The title card
 * ------------------------------------------------------------------ */
function titleTexture(): THREE.CanvasTexture {
  const W = 1536, H = 640, r = rng(7);
  return tex(W, H, (g) => {
    // deep warm ink card, as in the u07 title reference
    const grad = g.createLinearGradient(0, 0, W * 0.35, H);
    grad.addColorStop(0, "#2b1713"); grad.addColorStop(0.55, "#1d100e"); grad.addColorStop(1, "#140b0a");
    g.fillStyle = grad; g.beginPath(); rr(g, 10, 10, W - 20, H - 20, 48); g.fill();
    g.save(); g.beginPath(); rr(g, 10, 10, W - 20, H - 20, 48); g.clip();
    // paper grain, halftone dots and a faint warm sheen
    for (let i = 0; i < 1400; i++) { g.globalAlpha = 0.03 + r() * 0.05; g.fillStyle = r() > 0.55 ? "#f4c890" : "#000000"; g.fillRect(r() * W, r() * H, 2 + r() * 34, 1 + r() * 3); }
    g.globalAlpha = 0.08; g.fillStyle = "#f2c27a";
    for (let y = 0; y < H; y += 14) for (let x = (y / 14) % 2 ? 0 : 7; x < W; x += 14) { g.beginPath(); g.arc(x + 40, y + 8, 1.6, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    const sheen = g.createLinearGradient(0, 0, W, H); sheen.addColorStop(0.1, "rgba(255,190,110,0.16)"); sheen.addColorStop(0.45, "rgba(255,190,110,0)"); sheen.addColorStop(1, "rgba(255,150,80,0.12)");
    g.save(); g.globalAlpha = 0.6; g.fillStyle = sheen; g.beginPath(); g.moveTo(560, 0); g.lineTo(1010, 0); g.lineTo(780, H); g.lineTo(330, H); g.closePath(); g.fill(); g.restore();
    // the big dark-brown afro mass behind the lettering (u07)
    g.fillStyle = "#40231a"; g.beginPath(); g.ellipse(1190, 330, 290, 268, 0.12, 0, 7); g.fill();
    g.beginPath(); g.ellipse(950, 250, 140, 124, -0.2, 0, 7); g.ellipse(1400, 220, 122, 116, 0.3, 0, 7); g.fill();
    g.fillStyle = "#2e1913"; g.beginPath(); g.ellipse(1085, 450, 190, 150, 0.2, 0, 7); g.fill();
    // thin cream inner rule and thick ink edge
    g.strokeStyle = "#fff0d0"; g.lineWidth = 4; g.globalAlpha = 0.55; g.beginPath(); rr(g, 36, 36, W - 72, H - 72, 28); g.stroke(); g.globalAlpha = 1;
    g.strokeStyle = INK; g.lineWidth = 26; g.beginPath(); rr(g, 10, 10, W - 20, H - 20, 48); g.stroke();
    // white grass line and standing Huey silhouette under the title, as in the reference
    const baseX = 1240, baseY = 520;
    for (let i = 0; i < 26; i++) { const gx = baseX - 128 + r() * 270, gh = 6 + r() * 16, lean = (r() - 0.5) * 8; p(g, "#fff7e2", null, 0, () => { g.beginPath(); g.moveTo(gx - 3, baseY + 2); g.lineTo(gx + lean, baseY + 2 - gh); g.lineTo(gx + 3, baseY + 2); g.closePath(); g.fill(); }); }
    p(g, "#fff7e2", null, 0, () => g.rect(baseX - 150, baseY - 2, 310, 7));
    g.save(); g.translate(baseX, baseY); g.fillStyle = "#fff7e2";
    // afro, ears, head, neck
    g.beginPath(); g.ellipse(0, -286, 72, 60, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(-54, -252, 34, 32, 0, 0, 7); g.ellipse(54, -252, 34, 32, 0, 0, 7); g.ellipse(-60, -212, 28, 30, 0, 0, 7); g.ellipse(60, -212, 28, 30, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(0, -204, 38, 38, 0, 0, 7); g.fill();
    g.beginPath(); g.rect(-16, -176, 32, 26); g.fill();
    // jacket with collar, arms at his sides, trousers, shoes
    g.beginPath(); g.moveTo(-20, -158); g.lineTo(-62, -148); g.quadraticCurveTo(-72, -110, -64, -62); g.lineTo(-58, -40); g.lineTo(58, -40); g.lineTo(64, -62); g.quadraticCurveTo(72, -110, 62, -148); g.lineTo(20, -158); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-60, -146); g.quadraticCurveTo(-88, -112, -82, -62); g.lineTo(-66, -58); g.quadraticCurveTo(-64, -100, -50, -128); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(60, -146); g.quadraticCurveTo(88, -112, 82, -62); g.lineTo(66, -58); g.quadraticCurveTo(64, -100, 50, -128); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-52, -40); g.lineTo(-46, -8); g.lineTo(-22, -8); g.lineTo(-6, -40); g.lineTo(6, -40); g.lineTo(22, -8); g.lineTo(46, -8); g.lineTo(52, -40); g.closePath(); g.fill();
    g.beginPath(); g.ellipse(-34, -3, 30, 10, 0, 0, 7); g.ellipse(34, -3, 30, 10, 0, 0, 7); g.fill();
    // ink cuts in the card colour: collar notch, zip and pocket line
    g.strokeStyle = "#1d100e"; g.lineWidth = 5; g.lineCap = "round"; g.beginPath(); g.moveTo(-16, -156); g.lineTo(0, -138); g.lineTo(16, -156); g.moveTo(0, -138); g.lineTo(0, -44); g.stroke();
    g.restore();
    // lettering: tall condensed white serif capitals with a deep ink shadow
    const drawTitle = (text: string, x: number, baseline: number, size: number, maxW: number, track: number, stretchY: number) => {
      g.save(); g.font = `900 ${size}px "Times New Roman", "Liberation Serif", Georgia, serif`;
      const ws = [...text].map((ch) => g.measureText(ch).width), total = ws.reduce((a, b) => a + b, 0) + track * (text.length - 1);
      const sx = Math.min(1.3, maxW / total);
      for (const pass of [0, 1]) {
        g.save(); g.translate(x + (pass ? 0 : 9), baseline + (pass ? 0 : 9)); g.scale(sx, stretchY); g.fillStyle = pass ? "#fff6e6" : "#070404";
        let cx = 0; [...text].forEach((ch, i) => { g.fillText(ch, cx, 0); cx += ws[i] + track; });
        g.restore();
      }
      g.restore();
      return total * sx;
    };
    drawTitle("THE", 92, 150, 76, 250, 12, 1.0);
    drawTitle("BOONDOCKS", 88, 400, 212, 980, 2, 1.72);
    // small LÉLU plaque, quiet in the lower left
    p(g, "#fff0d0", null, 0, () => rr(g, 90, 468, 176, 52, 12));
    p(g, "#1b0e0c", null, 0, () => { g.font = "800 30px \"Arial Black\", Arial, sans-serif"; g.fillText("L É L U", 108, 505); });
    p(g, "#f2c27a", null, 0, () => { g.globalAlpha = 0.7; g.font = "700 20px Arial, sans-serif"; g.fillText("WOODCREST  ·  DUSK", 290, 502); g.globalAlpha = 1; });
    g.restore();
  }, 16);
}
export function BoondocksTitle({ layer, time }: Props) {
  const ref = useRef<THREE.Group>(null);
  const built = useMemo(() => {
    const g = new THREE.Group();
    const mapTex = titleTexture();
    const card = new THREE.Mesh(new THREE.PlaneGeometry(29, 12.08), new THREE.MeshBasicMaterial({ map: mapTex, transparent: true, depthWrite: false, toneMapped: false }));
    card.renderOrder = 4;
    const aura = new THREE.Mesh(new THREE.PlaneGeometry(38, 18), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vUv; void main(){ vec2 q = (vUv - 0.5) * vec2(1.0, 1.9); float d = length(q); float a = pow(max(0.0, 1.0 - d * 2.0), 2.2); gl_FragColor = vec4(1.0, 0.72, 0.4, a * 0.3); }`,
    }));
    aura.renderOrder = 3;
    g.add(aura, card);
    g.position.y = 5.6;
    return g;
  }, []);
  useEffect(() => () => disposeGroup(built), [built]);
  useFrame(() => { if (ref.current) { ref.current.position.y = 5.6 + Math.sin(time.value * 0.5) * 0.18; ref.current.rotation.z = Math.sin(time.value * 0.33) * 0.008; } });
  void layer;
  return <group ref={ref}><primitive object={built} /></group>;
}

/* ------------------------------------------------------------------ *
 * The street: a hill suburb in several depths
 * ------------------------------------------------------------------ */
export function SuburbanStreet({ layer, scale, time }: Props) {
  const built = useMemo(() => {
    const group = new THREE.Group(), parts: Part[] = [], r = rng(41);
    const add = (geo: THREE.BufferGeometry, colour: string, ink = 0) => parts.push({ geo, colour, ink });
    const rich = scale > 0.45;

    /* ---- hill ground: road, kerbs, jointed pavements, mown lawns ---- */
    add(stripGeo(-4.3, 4.3, 16, -54, 0, 28), "#3d3a4b");
    add(stripGeo(-4.3, -4.0, 16, -54, 0.012, 28), "#322f3d");
    add(stripGeo(4.0, 4.3, 16, -54, 0.012, 28), "#322f3d");
    for (let z = 10; z > -46; z -= 5.2) add(stripGeo(-0.14, 0.14, z, z - 2.4, 0.03, 2), "#ffd166");
    add(stripGeo(-4.2, 4.2, 6.4, 5.7, 0.028, 1), "#e7dcc6");
    add(stripGeo(-4.2, 4.2, 6.0, 5.86, 0.03, 1), "#b9ad98");
    for (const s of [-1, 1]) {
      add(stripGeo(s * 4.3, s * 4.62, 16, -54, 0.07, 28), "#eadfc8");
      add(stripGeo(s * 4.62, s * 4.76, 16, -54, 0.085, 28), INK);
      add(stripGeo(s * 4.62, s * 6.35, 16, -54, 0.06, 28), "#c8b79c");
      add(stripGeo(s * 6.14, s * 6.35, 16, -54, 0.07, 28), "#e6d7bd");
      for (let z = 13; z > -46; z -= 2.6) add(stripGeo(s * 4.64, s * 6.36, z, z - 0.075, 0.078, 1), "#8a7a6a");
      let i = 0;
      for (let z = 16; z > -46; z -= 2.6, i++) add(stripGeo(s * 6.35, s * 20, z, z - 2.6, 0.02, 2), i % 2 ? "#4f7d38" : "#5d8d45");
      add(stripGeo(s * 6.35, s * 6.85, 16, -46, 0.032, 28), "#375c2a");
    }
    // garden paths to the near houses
    const nearLo = [-9.2, -19.6, -30.0], nearRo = [-11.8, -22.2, -32.6];
    for (const s of [-1, 1]) for (const gz of s < 0 ? nearLo : nearRo) {
      add(stripGeo(s * 6.35, s * 9.2, gz + 0.72, gz - 0.72, 0.055, 2), "#d8c8ae");
      add(stripGeo(s * 6.35, s * 9.2, gz + 0.72, gz + 0.66, 0.06, 2), "#8a7a6a");
      add(stripGeo(s * 6.35, s * 9.2, gz - 0.66, gz - 0.72, 0.06, 2), "#8a7a6a");
    }

    /* ---- houses: near rows angled to show their porches, a second row, and a far row closing the block ---- */
    const houses: Array<{ x: number; z: number; ry: number; v: number; size: number; far?: boolean }> = [
      { x: -9.0, z: -9.5, ry: 0.95, v: 0, size: 9.2 }, { x: 9.1, z: -11.8, ry: -0.95, v: 1, size: 9.2 },
      { x: -9.1, z: -19.6, ry: 0.95, v: 2, size: 8.9 }, { x: 9.2, z: -22.2, ry: -0.95, v: 3, size: 8.9 },
      { x: -9.2, z: -30.0, ry: 0.95, v: 1, size: 8.5 }, { x: 9.2, z: -32.6, ry: -0.95, v: 0, size: 8.5 },
      { x: -12.6, z: -43, ry: 0.16, v: 2, size: 7.4, far: true }, { x: -4.2, z: -44.5, ry: 0.06, v: 0, size: 7.0, far: true },
      { x: 4.4, z: -44.5, ry: -0.06, v: 3, size: 7.0, far: true }, { x: 12.8, z: -43, ry: -0.16, v: 1, size: 7.4, far: true },
    ];
    if (rich) houses.push(
      { x: -15.4, z: -14.5, ry: 0.8, v: 3, size: 9.4 }, { x: 15.2, z: -17.0, ry: -0.8, v: 2, size: 9.4 },
      { x: -15.8, z: -25.5, ry: 0.8, v: 0, size: 9.2 }, { x: 15.8, z: -28.0, ry: -0.8, v: 1, size: 9.2 },
      { x: -16.0, z: -36.5, ry: 0.72, v: 2, size: 8.8 }, { x: 16.0, z: -38.5, ry: -0.72, v: 3, size: 8.8 },
    );

    /* ---- trees: layered cel canopies, layered greens, warm rim on the sun side ---- */
    const addTree = (x: number, z: number, s: number, warm = 0) => {
      const base = hill(z), trunk = warm ? "#4a2f20" : "#573824";
      add(place(CY(0.24 * s, 0.42 * s, 3.4 * s, 8), x, base + 1.7 * s, z), trunk, 0.085 * s);
      add(place(CY(0.1 * s, 0.16 * s, 1.8 * s, 6), x - 0.42 * s, base + 2.7 * s, z, 0, 0, 0.55), trunk, 0.05 * s);
      add(place(CY(0.1 * s, 0.16 * s, 1.8 * s, 6), x + 0.42 * s, base + 2.7 * s, z, 0, 0, -0.55), trunk, 0.05 * s);
      const clumps: Array<[number, number, number, number, number, string]> = [
        [-1.15, 3.9, 1.6, 1.35, 0.9, "#1e4428"], [1.0, 3.7, 1.55, 1.3, 0.9, "#234d2c"], [0, 3.45, 1.9, 1.5, 0.92, "#2a5a32"],
        [-0.45, 4.95, 1.7, 1.35, 0.92, "#34703a"], [1.15, 4.75, 1.35, 1.15, 0.9, "#4c8c44"], [-1.35, 4.6, 1.2, 1.05, 0.9, "#2c6234"],
        [0.55, 5.65, 1.25, 1.0, 0.9, "#6ba84d"], [-0.65, 5.75, 1.05, 0.9, 0.9, "#5a9a46"], [1.75, 4.25, 0.8, 0.7, 0.85, "#d99a4e"],
      ];
      for (const [dx, dy, rx, ry, rz, col] of clumps) add(place(SP(1, rx * s, ry * s, rz * s, 12, 9), x + dx * s, base + dy * s, z + dx * 0.12 * s), col, 0.11 * s);
      add(place(SP(1, 0.62 * s, 0.42 * s, 0.5 * s, 8, 6), x - 0.95 * s, base + 4.55 * s, z + 0.9 * s), "#1b3d24", 0);
    };
    for (const [x, z, s, w] of [
      [-6.9, -14.2, 0.8, 0], [6.9, -6.6, 0.8, 0], [-6.9, -24.7, 0.78, 0], [6.9, -17.0, 0.8, 0],
      [-7.0, -35.0, 0.74, 0], [6.9, -27.4, 0.78, 0], [7.0, -37.8, 0.74, 0], [-6.9, -4.0, 0.82, 0],
      [-15.5, -8.5, 1.35, 0], [15.2, -10.5, 1.35, 0], [-16.2, -22.5, 1.3, 0], [16.5, -25.5, 1.3, 0],
      [-15.0, -38.5, 1.25, 0], [15.0, -40.5, 1.2, 0], [-19.5, -48.5, 1.3, 0], [19.5, -49, 1.3, 0], [0.4, -50.5, 1.25, 0],
      [-16.4, 3.2, 1.2, 1], [16.8, -1.0, 1.18, 1],
    ] as const) addTree(x, z, s, w);

    /* ---- picket fences with gaps at the paths, and hedge rows ---- */
    for (const side of [-1, 1]) {
      const gaps = side < 0 ? nearLo : nearRo;
      const inGap = (z: number) => gaps.some((gz) => Math.abs(z - gz) < 0.95 || Math.abs(z - 1.5 - gz) < 0.8);
      for (let z = 12; z > -38; z -= 1.5) {
        if (inGap(z)) continue;
        add(place(B(0.13, 1.02, 0.24), side * 6.55, hill(z) + 0.62, z), "#f7efe0", 0.042);
        add(place(new THREE.ConeGeometry(0.16, 0.22, 4), side * 6.55, hill(z) + 1.24, z, 0, Math.PI / 4, 0), "#f7efe0", 0.034);
        for (const ry of [0.46, 0.92]) add(railGeo(side * 6.55, z, z - 1.5, ry, 0.09, 0.13), "#f7efe0", 0.026);
      }
    }
    for (const [hx, hz0, hz1, s] of [[-7.9, -10.6, -14.2, 1], [7.9, -8.2, -10.8, 1], [-7.9, -21.2, -24.2, 0.9], [7.9, -25.8, -29.2, 0.95], [-7.9, -35.5, -38.5, 0.9]] as const) {
      for (let z = hz0; z > hz1; z -= 0.85) {
        add(place(SP(1, 0.72 * s, 0.62 * s, 0.7 * s, 10, 8), hx, hill(z) + 0.62 * s, z), (Math.round(z * 3) % 2 ? "#2f5c33" : "#3b6e3c"), 0.085 * s);
        if (rich) add(place(SP(1, 0.4 * s, 0.24 * s, 0.4 * s, 8, 6), hx - 0.1, hill(z) + 1.05 * s, z - 0.2), "#5f9a4a", 0);
      }
    }

    /* ---- street lamps with real light cones and pools ---- */
    const lampLights: Array<[number, number, number]> = [];
    for (const side of [-1, 1]) for (const z of [8, -4, -16, -28, -40]) {
      const by = hill(z);
      add(place(CY(0.11, 0.17, 6.2, 9), side * 5.1, by + 3.1, z), "#2a2530", 0.075);
      add(place(B(0.62, 0.22, 0.62), side * 5.1, by + 0.11, z), "#23202a", 0.05);
      add(place(B(1.0, 0.13, 0.13), side * 4.6, by + 6.14, z), "#2a2530", 0.055);
      add(place(B(0.72, 0.18, 0.46), side * 4.2, by + 6.03, z), "#2a2530", 0.055);
      add(place(SP(1, 0.32, 0.2, 0.28, 12, 8), side * 4.2, by + 5.86, z), "#ffe9a8", 0.04);
      lampLights.push([side * 4.2, by + 5.86, z]);
    }

    /* ---- power poles, crossbars and sagging wires ---- */
    const poleTop: number[] = [];
    for (const side of [-1, 1]) for (const z of [-6, -26, -44]) {
      const by = hill(z);
      add(place(CY(0.16, 0.24, 9.2, 9), side * 6.2, by + 4.6, z), "#5a4332", 0.085);
      for (const cy of [8.35, 7.65]) {
        add(place(B(2.2, 0.14, 0.14), side * 6.2, by + cy, z), "#5a4332", 0.05);
        for (const ox of [-0.85, 0, 0.85]) add(place(CY(0.06, 0.08, 0.26, 6), side * 6.2 + ox, by + cy + 0.2, z), "#3a2c22", 0.03);
      }
      poleTop.push(side, by + 8.48, z);
    }
    const wireGeos: THREE.BufferGeometry[] = [];
    const wire = (a: THREE.Vector3, b: THREE.Vector3, sag: number) => {
      const mid = a.clone().add(b).multiplyScalar(0.5); mid.y -= sag;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      wireGeos.push(new THREE.TubeGeometry(curve, 14, 0.045, 4, false));
    };
    for (const side of [-1, 1]) {
      const bases = [-6, -26, -44].map((z) => new THREE.Vector3(side * 6.2, hill(z) + 8.48, z));
      for (const ox of [-0.85, 0, 0.85]) for (let i = 0; i < 2; i++) {
        const a = bases[i].clone(); a.x += ox; const b = bases[i + 1].clone(); b.x += ox; wire(a, b, 1.15);
      }
    }
    for (const ox of [-0.85, 0, 0.85]) {
      const a = new THREE.Vector3(-6.2 + ox, hill(-14) + 8.48, -14), b = new THREE.Vector3(6.2 + ox, hill(-14) + 8.48, -14);
      wire(a, b, 0.95);
    }
    // extra crossbar at the mid pole line
    for (const side of [-1, 1]) { const by = hill(-14); add(place(CY(0.16, 0.22, 9.2, 9), side * 6.2, by + 4.6, -14), "#5a4332", 0.085); add(place(B(2.2, 0.14, 0.14), side * 6.2, by + 8.35, -14), "#5a4332", 0.05); }

    /* ---- mailboxes, hydrant, bin ---- */
    for (const side of [-1, 1]) (side < 0 ? nearLo : nearRo).forEach((gz, i) => {
      const mz = gz + 1.35, by = hill(mz);
      add(place(B(0.12, 0.95, 0.12), side * 6.12, by + 0.55, mz), "#6b4428", 0.05);
      add(place(B(0.42, 0.34, 0.7), side * 6.12, by + 1.16, mz), ["#e0504a", "#3f6fa0", "#e0a33a"][(i + (side > 0 ? 1 : 0)) % 3], 0.055);
      add(place(B(0.46, 0.06, 0.74), side * 6.12, by + 1.36, mz), "#2a2530", 0.03);
    });
    { const by = hill(2.6); add(place(CY(0.2, 0.25, 0.9, 9), -4.95, by + 0.5, 2.6), "#e0504a", 0.06); add(place(SP(0.28, 1, 0.9, 1, 10, 8), -4.95, by + 1.02, 2.6), "#e0504a", 0.05); add(place(B(0.74, 0.2, 0.24), -4.95, by + 0.72, 2.6), "#c03d3a", 0.04); }
    { const by = hill(-8.6); add(place(B(0.9, 1.15, 0.9), 6.05, by + 0.62, -8.6), "#3d6b4a", 0.075); add(place(B(1.02, 0.16, 1.02), 6.05, by + 1.26, -8.6), "#2f4a3a", 0.05); }

    /* ---- parked cars ---- */
    const addCar = (cx: number, cz: number, ry: number, body: string, dark: string, light: string) => {
      const base = hill(cz);
      const car = (geo: THREE.BufferGeometry, col: string, lx: number, ly: number, lz: number, ink = 0.07) => {
        place(geo, lx, ly, lz); geo.applyMatrix4(new THREE.Matrix4().makeRotationY(ry)); geo.translate(cx, base, cz); parts.push({ geo, colour: col, ink });
      };
      car(B(2.05, 0.62, 4.5), body, 0, 0.86, 0, 0.085);
      car(B(1.95, 0.5, 1.25), body, 0, 1.24, 1.55, 0.06); car(B(1.95, 0.5, 0.9), body, 0, 1.24, -1.72, 0.06);
      car(B(1.78, 0.72, 2.05), body, 0, 1.72, -0.15, 0.075);
      car(B(1.6, 0.48, 0.06), "#242b40", 0, 1.76, 0.9, 0.02); car(B(1.6, 0.48, 0.06), "#242b40", 0, 1.76, -1.2, 0.02);
      for (const sx of [-1, 1]) {
        car(B(0.06, 0.46, 1.5), "#242b40", sx * 0.9, 1.76, -0.15, 0.02);
        car(B(0.05, 0.1, 1.25), "#b9cfe2", sx * 0.935, 1.88, -0.15, 0);
        car(B(0.75, 0.11, 0.08), "#fff0b8", sx * 0.62, 1.08, 2.26, 0.02);
        car(B(0.7, 0.11, 0.08), "#e0442f", sx * 0.62, 1.1, -2.26, 0.02);
        for (const wz of [-1.45, 1.45]) { car(CY(0.44, 0.44, 0.3, 14), "#1b1720", sx * 0.98, 0.44, wz, 0.05); car(CY(0.23, 0.23, 0.33, 12), "#d6cdbc", sx * 1.0, 0.44, wz, 0); }
      }
      car(B(2.1, 0.2, 0.24), "#d9d0c0", 0, 0.52, 2.28, 0.04); car(B(2.1, 0.2, 0.24), "#d9d0c0", 0, 0.52, -2.28, 0.04);
      car(B(2.08, 0.16, 4.6), dark, 0, 0.5, 0, 0.03); car(B(0.5, 0.04, 0.9), light, 0, 2.1, -0.15, 0.02);
    };
    addCar(3.0, -19.5, 0, "#9c3f33", "#6d2a24", "#e8a66a");
    addCar(-3.0, -26.5, Math.PI, "#3f6f7c", "#2f4f5c", "#8fc2cc");
    addCar(3.05, -33.5, 0, "#d9a15b", "#9a6a30", "#ffe0a0");
    void r;

    /* ---- merge the cel geometry ---- */
    const cel = celMeshes(parts, 0.12);
    group.add(cel.ink, ...cel.fills);

    /* ---- houses as painted planes, merged per variant ---- */
    const byV = new Map<number, THREE.BufferGeometry[]>();
    for (const h of houses) {
      const pg = new THREE.PlaneGeometry(h.size, h.size);
      place(pg, h.x, hill(h.z) + h.size * 0.4469, h.z, 0, h.ry, 0);
      const a = byV.get(h.v) ?? []; a.push(pg); byV.set(h.v, a);
    }
    byV.forEach((gs, v) => {
      const geo = mergeGeometries(gs)!; gs.forEach((g) => g.dispose());
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: houseTexture(v), transparent: true, depthWrite: false, toneMapped: false }));
      m.renderOrder = -1; group.add(m);
    });

    /* ---- distant skyline with water tower ---- */
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(80, 15), new THREE.MeshBasicMaterial({ map: skylineTexture(), transparent: true, depthWrite: false, toneMapped: false }));
    sky.position.set(0, hill(-70) - 0.5 + 7.5, -70); sky.renderOrder = -3; group.add(sky);

    /* ---- wires ---- */
    if (wireGeos.length) { const wm = new THREE.Mesh(mergeGeometries(wireGeos)!, new THREE.MeshBasicMaterial({ color: "#181219" })); wireGeos.forEach((g) => g.dispose()); group.add(wm); }

    /* ---- lamp light cones, halos and ground pools (additive) ---- */
    const coneGeos: THREE.BufferGeometry[] = [];
    for (const [lx, ly, lz] of lampLights) { const cg = new THREE.ConeGeometry(2.35, 5.4, 14, 1, true); place(cg, lx, ly - 2.78, lz); coneGeos.push(cg); }
    const cones = new THREE.Mesh(mergeGeometries(coneGeos)!, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: time },
      vertexShader: `uniform float uTime; varying vec2 vUv; void main(){ vUv = uv; vec3 p = position; p.x += sin(uTime * 0.7 + position.z * 0.4) * 0.06; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv; void main(){ float a = pow(vUv.y, 1.6) * (0.55 + 0.2 * sin(vUv.y * 9.0 + uTime * 0.8 + vUv.x * 6.28)) * 0.17; gl_FragColor = vec4(1.0, 0.8, 0.48, a); }`,
    }));
    cones.renderOrder = 3; cones.frustumCulled = false; group.add(cones);
    coneGeos.forEach((g) => g.dispose());

    const haloMat = (size: number, alpha: number, color: string) => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uSize: { value: size }, uAlpha: { value: alpha }, uColor: { value: new THREE.Color(color) } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uSize, uAlpha; uniform vec3 uColor; varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 2.2) * uAlpha; gl_FragColor = vec4(uColor, a);${OUT} }`,
    });
    const hg = new THREE.PlaneGeometry(1, 1), halo = new THREE.InstancedMesh(hg, haloMat(1, 0.62, "#ffd98a"), lampLights.length);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), qd = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    lampLights.forEach(([lx, ly, lz], i) => { M.compose(new THREE.Vector3(lx, ly + 0.05, lz + 0.3), q, new THREE.Vector3(6.8, 6.8, 1)); halo.setMatrixAt(i, M); });
    halo.frustumCulled = false; halo.renderOrder = 3; group.add(halo);
    const pool = new THREE.InstancedMesh(hg, haloMat(1, 0.26, "#ffcf7a"), lampLights.length);
    lampLights.forEach(([lx, , lz], i) => { M.compose(new THREE.Vector3(lx, hill(lz) + 0.085, lz), qd, new THREE.Vector3(6.4, 5.2, 1)); pool.setMatrixAt(i, M); });
    pool.frustumCulled = false; pool.renderOrder = 1; group.add(pool);
    void one;

    /* ---- soft cool shadows on the ground under the big trees and cars ---- */
    const shGeos: THREE.BufferGeometry[] = [];
    for (const [sx, sz, sr] of [[-16.4, 3.2, 3.0], [16.8, -1.0, 2.9], [3.0, -19.5, 2.6], [-3.0, -26.5, 2.6], [3.05, -33.5, 2.6], [-6.9, -14.2, 1.9], [6.9, -17.0, 1.9]] as const) {
      const cg = new THREE.CircleGeometry(1, 18); place(cg, sx, hill(sz) + 0.045, sz, -Math.PI / 2, 0, 0); cg.scale(sr, sr * 0.52, 1); shGeos.push(cg);
    }
    const sh = new THREE.Mesh(mergeGeometries(shGeos)!, new THREE.MeshBasicMaterial({ color: "#22143a", transparent: true, opacity: 0.34, depthWrite: false }));
    shGeos.forEach((g) => g.dispose()); sh.renderOrder = 0; group.add(sh);
    void layer;
    return group;
  }, [layer, scale, time]);
  useEffect(() => () => disposeGroup(built), [built]);
  return <primitive object={built} />;
}

/* ------------------------------------------------------------------ *
 * The characters: layered 2D cel paintings on depth planes
 * ------------------------------------------------------------------ */
const CH_H = 8.25, CH_W = CH_H * (768 / 1344), CH_Y = CH_H / 2 - ((1344 - 1300) / 1344) * CH_H;
function blobInk(g: G, lobes: Array<[number, number, number, number, number?]>, fill: string, inkW = 28) {
  g.save(); g.strokeStyle = INK; g.lineWidth = inkW; g.lineJoin = "round";
  for (const [x, y, rx, ry, rot = 0] of lobes) { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, 7); g.stroke(); }
  g.beginPath(); for (const [x, y, rx, ry, rot = 0] of lobes) { g.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot)); g.ellipse(x, y, rx, ry, rot, 0, 7); }
  g.fillStyle = fill; g.fill(); g.restore();
}
function blobClip(g: G, lobes: Array<[number, number, number, number, number?]>, draw: () => void) {
  g.save(); g.beginPath(); for (const [x, y, rx, ry, rot = 0] of lobes) { g.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot)); g.ellipse(x, y, rx, ry, rot, 0, 7); }
  g.clip(); draw(); g.restore();
}
/** One cel eye: white almond, brown iris, dark pupil, highlight, heavy upper lid, thin lower lid. */
function eye(g: G, cx: number, cy: number, w: number, h: number, look = 0, lidLift = 0) {
  const lid = () => { g.moveTo(cx - w + 2, cy + 5); g.quadraticCurveTo(cx - w * 0.5, cy - h * 0.56 + lidLift, cx + w * 0.1, cy - h * 0.5 + lidLift); g.quadraticCurveTo(cx + w * 0.85, cy - h * 0.44 + lidLift, cx + w - 2, cy + 1); g.quadraticCurveTo(cx + w * 0.5, cy + h * 0.9, cx - w * 0.15, cy + h * 0.86); g.quadraticCurveTo(cx - w * 0.7, cy + h * 0.76, cx - w + 2, cy + 5); g.closePath(); };
  p(g, "#fbf6ea", INK, 9, lid);
  g.save(); g.beginPath(); lid(); g.clip();
  const ix = cx + w * (0.1 + look), iy = cy + h * 0.16;
  p(g, "#8a5a34", null, 0, () => { g.arc(ix, iy, h * 0.9, 0, 7); });
  p(g, "#3f2414", null, 0, () => { g.arc(ix, iy + h * 0.04, h * 0.74, 0, 7); });
  p(g, "#150c08", null, 0, () => { g.arc(ix, iy, h * 0.5, 0, 7); });
  p(g, "#fff8ee", null, 0, () => { g.arc(ix - h * 0.3, iy - h * 0.34, h * 0.22, 0, 7); });
  // lid shadow across the top of the eye
  g.fillStyle = "rgba(30,16,14,0.3)"; g.beginPath(); g.ellipse(cx, cy - h * 0.46 + lidLift, w * 1.1, h * 0.34, 0, 0, 7); g.fill();
  g.restore();
  strokePts(g, [[cx - w - 3, cy + 5], [cx - w * 0.5, cy - h * 0.62 + lidLift], [cx + w * 0.1, cy - h * 0.56 + lidLift], [cx + w * 0.85, cy - h * 0.5 + lidLift], [cx + w + 3, cy + 1]], INK, 12);
  strokePts(g, [[cx - w * 0.82, cy + h * 0.62], [cx, cy + h * 1.0], [cx + w * 0.78, cy + h * 0.5]], "#5e3c2c", 3.5);
}

/* ---- Huey: big rounded afro, wide brow, stern angled brows, straight mouth, olive-green shirt with black fist ---- */
function hueyTextures() {
  const afro: Array<[number, number, number, number, number?]> = [
    [384, 336, 276, 268, 0], [205, 250, 96, 92, -0.3], [560, 250, 96, 92, 0.3], [384, 150, 112, 92, 0],
    [132, 420, 80, 122, -0.1], [636, 420, 80, 122, 0.1], [180, 560, 84, 96, -0.4], [590, 560, 86, 100, 0.4],
    [275, 648, 82, 76, 0.2], [500, 648, 82, 78, -0.2], [386, 620, 140, 96, 0],
  ];
  const hair = tex(768, 1344, (g) => {
    blobInk(g, afro, "#2c1c17", 30);
    blobClip(g, afro, () => {
      p(g, "#160e0c", null, 0, () => { g.beginPath(); g.ellipse(190, 560, 240, 170, -0.35, 0, 7); g.fill(); g.beginPath(); g.ellipse(384, 710, 300, 110, 0, 0, 7); g.fill(); });
      for (const [x, y, rad] of [[210, 300, 56], [300, 180, 62], [420, 130, 50], [150, 420, 46], [520, 150, 40], [618, 330, 42], [252, 520, 40]] as const) p(g, "#3b261d", null, 0, () => { g.arc(x, y, rad, 0, 7); });
      g.lineCap = "round"; g.strokeStyle = "#b96a3c"; g.lineWidth = 16; g.beginPath(); g.arc(384, 336, 248, -1.1, 0.12); g.stroke();
      g.strokeStyle = "#7a4227"; g.lineWidth = 10; g.beginPath(); g.arc(560, 250, 78, -0.9, 0.9); g.stroke();
      g.strokeStyle = "#120b0a"; g.lineWidth = 5;
      for (const [x, y, rad, a0, a1] of [[250, 260, 46, 0.2, 2.4], [470, 200, 52, 3.2, 5.0], [580, 430, 40, 2.6, 4.8], [160, 500, 36, -0.8, 1.6], [330, 110, 34, 1.0, 3.4], [520, 590, 34, 3.4, 5.4], [420, 640, 36, 0.4, 2.2], [150, 360, 30, 0.4, 2.2]] as const) { g.beginPath(); g.arc(x, y, rad, a0, a1); g.stroke(); }
    });
  });
  const body = tex(768, 1344, (g) => {
    // sneakers
    const shoe = (cx: number) => {
      p(g, "#f2ecdf", INK, 9, () => { g.moveTo(cx - 50, 1292); g.quadraticCurveTo(cx - 56, 1264, cx - 24, 1258); g.lineTo(cx + 26, 1256); g.quadraticCurveTo(cx + 54, 1262, cx + 54, 1288); g.quadraticCurveTo(cx + 30, 1300, cx - 14, 1298); g.quadraticCurveTo(cx - 42, 1298, cx - 50, 1292); g.closePath(); });
      p(g, "#cfc6b4", INK, 6, () => { g.moveTo(cx - 52, 1288); g.quadraticCurveTo(cx, 1304, cx + 54, 1286); g.lineTo(cx + 52, 1298); g.quadraticCurveTo(cx, 1316, cx - 50, 1298); g.closePath(); });
      p(g, "#d9d2c2", null, 0, () => { g.moveTo(cx - 46, 1284); g.quadraticCurveTo(cx - 48, 1266, cx - 24, 1262); g.lineTo(cx - 20, 1272); g.quadraticCurveTo(cx - 36, 1276, cx - 38, 1288); g.closePath(); });
      line(g, cx - 6, 1266, cx + 24, 1264, "#8f8678", 4); line(g, cx - 2, 1276, cx + 26, 1274, "#8f8678", 4);
      p(g, "#e0504a", null, 0, () => { g.beginPath(); g.ellipse(cx + 6, 1272, 20, 4, -0.08, 0, 7); g.fill(); });
    };
    shoe(332); shoe(438);
    // trousers
    p(g, "#2c3546", INK, 10, () => { g.moveTo(282, 970); g.lineTo(378, 970); g.lineTo(374, 1120); g.lineTo(368, 1262); g.lineTo(298, 1262); g.lineTo(290, 1120); g.closePath(); });
    p(g, "#2c3546", INK, 10, () => { g.moveTo(390, 970); g.lineTo(486, 970); g.lineTo(478, 1120); g.lineTo(470, 1262); g.lineTo(400, 1262); g.lineTo(394, 1120); g.closePath(); });
    p(g, "#1a2130", null, 0, () => { g.beginPath(); g.moveTo(282, 970); g.lineTo(316, 970); g.lineTo(322, 1262); g.lineTo(298, 1262); g.lineTo(290, 1120); g.closePath(); g.fill(); g.beginPath(); g.moveTo(390, 970); g.lineTo(418, 970); g.lineTo(420, 1262); g.lineTo(400, 1262); g.lineTo(394, 1120); g.closePath(); g.fill(); });
    p(g, "#3f4d66", null, 0, () => { g.beginPath(); g.moveTo(472, 1000); g.lineTo(482, 1004); g.lineTo(472, 1254); g.lineTo(464, 1250); g.closePath(); g.fill(); });
    line(g, 300, 1128, 362, 1136, INK, 5); line(g, 406, 1120, 468, 1126, INK, 5); line(g, 306, 1040, 330, 1052, INK, 4); line(g, 440, 1028, 462, 1046, INK, 4);
    // shirt body
    const torso = () => { g.moveTo(244, 690); g.quadraticCurveTo(286, 652, 338, 642); g.lineTo(430, 642); g.quadraticCurveTo(486, 652, 526, 690); g.quadraticCurveTo(544, 760, 540, 860); g.lineTo(530, 978); g.quadraticCurveTo(384, 1000, 238, 978); g.lineTo(228, 860); g.quadraticCurveTo(224, 760, 244, 690); g.closePath(); };
    p(g, "#40522f", INK, 11, torso);
    g.save(); g.beginPath(); torso(); g.clip();
    p(g, "#232f1c", null, 0, () => { g.beginPath(); g.moveTo(210, 660); g.lineTo(306, 660); g.lineTo(292, 1004); g.lineTo(210, 1004); g.closePath(); g.fill(); });
    p(g, "#232f1c", null, 0, () => { g.beginPath(); g.moveTo(300, 700); g.quadraticCurveTo(340, 800, 320, 900); g.quadraticCurveTo(296, 800, 300, 700); g.closePath(); g.fill(); });
    p(g, "#2c3b22", null, 0, () => { g.beginPath(); g.moveTo(420, 900); g.quadraticCurveTo(470, 940, 536, 930); g.lineTo(536, 1000); g.lineTo(420, 1000); g.closePath(); g.fill(); });
    g.globalAlpha = 0.85; strokePts(g, [[522, 700], [534, 800], [534, 880], [524, 966]], "#eab269", 13); g.globalAlpha = 1;
    strokePts(g, [[300, 662], [384, 690], [470, 660]], "#f0b973", 6);
    for (let i = 0; i < 8; i++) { const y = 730 + i * 28; line(g, 330 + (i % 3) * 12, y, 360 + (i % 3) * 12, y + 8, "#1c2817", 3); line(g, 472 + (i % 2) * 8, y + 10, 498, y + 6, "#1c2817", 3); }
    g.restore();
    // arms
    p(g, "#40522f", INK, 10, () => { g.moveTo(250, 688); g.quadraticCurveTo(208, 730, 196, 830); g.lineTo(180, 948); g.lineTo(246, 964); g.lineTo(262, 850); g.lineTo(276, 730); g.closePath(); });
    p(g, "#232f1c", null, 0, () => { g.beginPath(); g.moveTo(250, 688); g.quadraticCurveTo(210, 734, 198, 832); g.lineTo(192, 900); g.lineTo(222, 890); g.lineTo(236, 790); g.lineTo(272, 710); g.closePath(); g.fill(); });
    p(g, "#2c3b22", INK, 5, () => { g.moveTo(180, 928); g.lineTo(250, 944); g.lineTo(246, 964); g.lineTo(180, 948); g.closePath(); });
    p(g, "#b9835c", INK, 8, () => { g.ellipse(212, 992, 30, 36, 0.08, 0, 7); });
    p(g, "#8a5a48", null, 0, () => { g.beginPath(); g.ellipse(200, 1000, 14, 22, 0.1, 0, 7); g.fill(); });
    line(g, 206, 1012, 210, 1026, INK, 4); line(g, 220, 1010, 222, 1026, INK, 4); line(g, 230, 996, 234, 1004, INK, 4);
    p(g, "#40522f", INK, 10, () => { g.moveTo(520, 688); g.quadraticCurveTo(562, 730, 574, 830); g.lineTo(592, 948); g.lineTo(528, 966); g.lineTo(512, 850); g.lineTo(498, 730); g.closePath(); });
    p(g, "#232f1c", null, 0, () => { g.beginPath(); g.moveTo(510, 780); g.lineTo(540, 780); g.lineTo(556, 956); g.lineTo(528, 964); g.lineTo(512, 850); g.closePath(); g.fill(); });
    g.globalAlpha = 0.85; strokePts(g, [[552, 716], [574, 830], [588, 936]], "#eab269", 12); g.globalAlpha = 1;
    p(g, "#2c3b22", INK, 5, () => { g.moveTo(588, 926); g.lineTo(526, 944); g.lineTo(528, 966); g.lineTo(592, 948); g.closePath(); });
    p(g, "#b9835c", INK, 8, () => { g.ellipse(560, 996, 30, 36, -0.08, 0, 7); });
    p(g, "#ffc078", null, 0, () => { g.beginPath(); g.ellipse(572, 986, 9, 20, -0.2, 0, 7); g.fill(); });
    line(g, 556, 1016, 558, 1030, INK, 4); line(g, 572, 1012, 570, 1028, INK, 4);
    // dark tee, collar flaps, placket, buttons, pocket, fist emblem
    p(g, "#18181c", INK, 7, () => { g.moveTo(336, 640); g.lineTo(432, 640); g.lineTo(410, 720); g.lineTo(384, 806); g.lineTo(356, 720); g.closePath(); });
    p(g, "#546b3b", INK, 8, () => { g.moveTo(336, 640); g.lineTo(288, 664); g.lineTo(306, 716); g.lineTo(380, 780); g.lineTo(384, 672); g.closePath(); });
    p(g, "#4c6236", INK, 8, () => { g.moveTo(432, 640); g.lineTo(480, 664); g.lineTo(462, 716); g.lineTo(388, 780); g.lineTo(384, 672); g.closePath(); });
    p(g, "#2c3b22", null, 0, () => { g.beginPath(); g.moveTo(288, 664); g.lineTo(306, 716); g.lineTo(380, 780); g.lineTo(372, 756); g.lineTo(306, 700); g.closePath(); g.fill(); });
    line(g, 384, 780, 384, 984, INK, 6); line(g, 390, 782, 390, 980, "#546b3b", 3);
    for (const by2 of [836, 892, 946]) p(g, "#2a3521", INK, 3.5, () => { g.arc(384, by2, 7, 0, 7); });
    p(g, "#4a5f35", INK, 5, () => { g.rect(432, 806, 56, 62); });
    line(g, 436, 816, 484, 816, "#2c3b22", 3.5);
    p(g, INK, null, 0, () => { rr(g, 436, 726, 56, 46, 8); g.fill(); for (let i = 0; i < 4; i++) { rr(g, 438 + i * 13.4, 708, 11.6, 24, 4); g.fill(); } rr(g, 430, 744, 18, 26, 6); g.fill(); rr(g, 480, 738, 14, 22, 5); g.fill(); });
    g.strokeStyle = "#5d7542"; g.lineWidth = 3;
    for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(449.5 + i * 13.4, 720); g.lineTo(449.5 + i * 13.4, 734); g.stroke(); }
    g.beginPath(); g.moveTo(444, 748); g.lineTo(480, 748); g.stroke();
  });
  const head = tex(768, 1344, (g) => {
    // neck
    p(g, "#b9835c", INK, 9, () => { g.moveTo(340, 578); g.lineTo(430, 578); g.lineTo(438, 676); g.lineTo(332, 676); g.closePath(); });
    p(g, "#8a5a48", null, 0, () => { g.beginPath(); g.moveTo(340, 578); g.lineTo(430, 578); g.lineTo(434, 640); g.quadraticCurveTo(384, 668, 336, 640); g.closePath(); g.fill(); });
    // ears
    for (const s of [-1, 1]) {
      p(g, "#b9835c", INK, 9, () => { g.ellipse(384 + s * 126, 478, 24, 38, s * 0.12, 0, 7); });
      p(g, s > 0 ? "#ffc078" : "#8a5a48", null, 0, () => { g.beginPath(); g.ellipse(384 + s * 126, 480, 9, 22, s * 0.12, 0, 7); g.fill(); });
      strokePts(g, [[384 + s * 124, 462], [384 + s * 134, 478], [384 + s * 124, 496]], INK, 4);
    }
    // face: wide brow, tapered jaw
    const facePath = () => { g.moveTo(266, 372); g.quadraticCurveTo(300, 330, 384, 326); g.quadraticCurveTo(468, 330, 502, 372); g.quadraticCurveTo(514, 430, 506, 480); g.quadraticCurveTo(500, 540, 452, 580); g.quadraticCurveTo(416, 604, 384, 606); g.quadraticCurveTo(350, 604, 316, 580); g.quadraticCurveTo(268, 540, 262, 480); g.quadraticCurveTo(254, 430, 266, 372); g.closePath(); };
    p(g, "#b57d57", INK, 12, facePath);
    g.save(); g.beginPath(); facePath(); g.clip();
    p(g, "#8a5a48", null, 0, () => { g.beginPath(); g.moveTo(250, 380); g.lineTo(310, 380); g.quadraticCurveTo(284, 470, 306, 540); g.quadraticCurveTo(322, 574, 360, 596); g.lineTo(300, 610); g.lineTo(240, 540); g.closePath(); g.fill(); g.globalAlpha = 0.55; g.beginPath(); g.ellipse(320, 556, 44, 22, 0.4, 0, 7); g.fill(); g.globalAlpha = 1; });
    p(g, "#d09a6f", null, 0, () => { g.globalAlpha = 0.65; g.beginPath(); g.ellipse(436, 384, 52, 26, -0.25, 0, 7); g.fill(); g.globalAlpha = 1; });
    g.globalAlpha = 0.9; strokePts(g, [[498, 380], [506, 470], [488, 534], [448, 578]], "#ffc078", 11); g.globalAlpha = 1;
    g.restore();
    // hairline peeking from the afro
    p(g, "#2c1c17", INK, 7, () => { g.moveTo(262, 384); g.quadraticCurveTo(272, 330, 330, 318); g.quadraticCurveTo(384, 306, 438, 318); g.quadraticCurveTo(496, 330, 506, 384); g.quadraticCurveTo(478, 352, 440, 348); g.quadraticCurveTo(410, 366, 384, 352); g.quadraticCurveTo(356, 368, 326, 350); g.quadraticCurveTo(290, 354, 262, 384); g.closePath(); });
    p(g, "#2c1c17", INK, 6, () => { g.moveTo(262, 382); g.lineTo(256, 442); g.lineTo(276, 430); g.lineTo(276, 380); g.closePath(); });
    p(g, "#2c1c17", INK, 6, () => { g.moveTo(506, 382); g.lineTo(512, 436); g.lineTo(492, 426); g.lineTo(492, 380); g.closePath(); });
    // brows: thick black shapes angled down to the centre
    p(g, INK, null, 0, () => { g.moveTo(282, 404); g.lineTo(304, 396); g.lineTo(356, 448); g.lineTo(356, 474); g.lineTo(338, 470); g.quadraticCurveTo(316, 440, 282, 420); g.closePath(); g.fill(); g.beginPath(); g.moveTo(486, 404); g.lineTo(464, 396); g.lineTo(412, 448); g.lineTo(412, 474); g.lineTo(430, 470); g.quadraticCurveTo(452, 440, 486, 420); g.closePath(); g.fill(); });
    line(g, 378, 448, 374, 480, INK, 4); line(g, 390, 448, 394, 478, INK, 4);
    eye(g, 322, 494, 39, 27, -0.04); eye(g, 446, 492, 39, 27, 0.04);
    strokePts(g, [[284, 462], [322, 450], [358, 470]], "#6b4234", 4); strokePts(g, [[410, 470], [446, 448], [484, 460]], "#6b4234", 4);
    // nose and straight mouth
    p(g, "#8a5a48", null, 0, () => { g.beginPath(); g.moveTo(380, 508); g.quadraticCurveTo(402, 514, 400, 542); g.quadraticCurveTo(392, 552, 372, 544); g.quadraticCurveTo(380, 532, 380, 508); g.closePath(); g.fill(); });
    strokePts(g, [[364, 546], [384, 554], [398, 546]], INK, 5);
    p(g, INK, null, 0, () => { g.beginPath(); g.ellipse(374, 546, 5.5, 3.2, 0.3, 0, 7); g.fill(); });
    strokePts(g, [[344, 572], [384, 570], [426, 568]], INK, 7.5);
    line(g, 356, 576, 360, 582, INK, 4); line(g, 414, 575, 410, 581, INK, 4);
    strokePts(g, [[364, 586], [384, 588], [406, 586]], "#8a5a48", 4);
    line(g, 372, 583, 396, 582, "#8a5a48", 3);
  });
  return { body, head, hair };
}

/* ---- Riley: faded sides with top tuft and braided ridges, cocky brow and smirk, orange-red track jacket with
 * cream panels and charcoal stripes, open hand reaching out (as in the reference) ---- */
function rileyTextures() {
  const hair = tex(768, 1344, (g) => {
    // dark faded sides
    p(g, "#1c1311", INK, 9, () => { g.moveTo(272, 448); g.lineTo(288, 498); g.lineTo(296, 572); g.lineTo(264, 568); g.lineTo(256, 500); g.closePath(); });
    p(g, "#1c1311", INK, 9, () => { g.moveTo(496, 448); g.lineTo(482, 498); g.lineTo(474, 572); g.lineTo(506, 566); g.lineTo(512, 500); g.closePath(); });
    // top hair with a jagged hairline
    p(g, "#33211b", INK, 12, () => {
      g.moveTo(274, 450); g.quadraticCurveTo(280, 350, 322, 290); g.quadraticCurveTo(384, 240, 446, 290); g.quadraticCurveTo(488, 350, 496, 450);
      g.lineTo(478, 450); g.lineTo(468, 428); g.lineTo(458, 460); g.lineTo(444, 434); g.lineTo(432, 464); g.lineTo(416, 440); g.lineTo(402, 466); g.lineTo(386, 440);
      g.lineTo(370, 466); g.lineTo(356, 440); g.lineTo(342, 464); g.lineTo(326, 436); g.lineTo(312, 460); g.lineTo(300, 432); g.lineTo(288, 454); g.closePath();
    });
    // braided ridges running over the crown
    for (let k = -2; k <= 2; k++) {
      const pts: Array<[number, number]> = [[384 + k * 32, 444], [384 + k * 40, 388], [384 + k * 46, 330], [384 + k * 34, 278]];
      strokePts(g, pts, INK, 17); strokePts(g, pts, "#5e3a2c", 8);
      for (let i = 0; i < 3; i++) { const y = 420 - i * 46; line(g, 384 + k * 36 - 8 + i * 2, y + 8, 384 + k * 38 + 8 + i * 2, y - 4, INK, 3); }
    }
    // top tuft spikes
    p(g, "#33211b", INK, 10, () => { g.moveTo(336, 286); g.lineTo(318, 236); g.lineTo(356, 262); g.closePath(); });
    p(g, "#33211b", INK, 10, () => { g.moveTo(400, 276); g.lineTo(438, 226); g.lineTo(444, 282); g.closePath(); });
    p(g, "#3d271f", INK, 10, () => { g.moveTo(366, 268); g.lineTo(380, 212); g.lineTo(396, 268); g.closePath(); });
    // warm rim and cool shadow inside the cap
    g.save(); g.beginPath(); g.moveTo(274, 450); g.quadraticCurveTo(280, 350, 322, 290); g.quadraticCurveTo(384, 240, 446, 290); g.quadraticCurveTo(488, 350, 496, 450); g.lineTo(478, 450); g.lineTo(440, 380); g.lineTo(310, 390); g.lineTo(288, 454); g.closePath(); g.clip();
    strokePts(g, [[452, 306], [484, 372], [490, 440]], "#c9783f", 12);
    g.restore();
  });
  const body = tex(768, 1344, (g) => {
    const shoe = (cx: number) => {
      p(g, "#f2ecdf", INK, 9, () => { g.moveTo(cx - 48, 1292); g.quadraticCurveTo(cx - 54, 1264, cx - 22, 1258); g.lineTo(cx + 26, 1256); g.quadraticCurveTo(cx + 54, 1262, cx + 54, 1288); g.quadraticCurveTo(cx + 30, 1300, cx - 14, 1298); g.quadraticCurveTo(cx - 40, 1298, cx - 48, 1292); g.closePath(); });
      p(g, "#e0504a", INK, 5, () => { g.moveTo(cx - 36, 1274); g.quadraticCurveTo(cx, 1254, cx + 44, 1274); g.quadraticCurveTo(cx, 1288, cx - 36, 1274); g.closePath(); });
      p(g, "#cfc6b4", INK, 6, () => { g.moveTo(cx - 50, 1288); g.quadraticCurveTo(cx, 1304, cx + 54, 1286); g.lineTo(cx + 52, 1298); g.quadraticCurveTo(cx, 1316, cx - 48, 1298); g.closePath(); });
      line(g, cx - 4, 1266, cx + 22, 1264, "#f7f2e6", 4); line(g, cx, 1276, cx + 24, 1274, "#f7f2e6", 4);
    };
    shoe(332); shoe(442);
    // trousers
    p(g, "#30313d", INK, 10, () => { g.moveTo(286, 986); g.lineTo(378, 986); g.lineTo(372, 1130); g.lineTo(368, 1262); g.lineTo(298, 1262); g.lineTo(292, 1130); g.closePath(); });
    p(g, "#30313d", INK, 10, () => { g.moveTo(392, 986); g.lineTo(486, 986); g.lineTo(478, 1130); g.lineTo(470, 1262); g.lineTo(400, 1262); g.lineTo(396, 1130); g.closePath(); });
    p(g, "#1b1c26", null, 0, () => { g.beginPath(); g.moveTo(286, 986); g.lineTo(318, 986); g.lineTo(322, 1262); g.lineTo(298, 1262); g.lineTo(292, 1130); g.closePath(); g.fill(); g.beginPath(); g.moveTo(392, 986); g.lineTo(420, 986); g.lineTo(420, 1262); g.lineTo(400, 1262); g.lineTo(396, 1130); g.closePath(); g.fill(); });
    p(g, "#4a4c5e", null, 0, () => { g.beginPath(); g.moveTo(474, 1010); g.lineTo(484, 1014); g.lineTo(472, 1254); g.lineTo(464, 1250); g.closePath(); g.fill(); });
    line(g, 302, 1140, 360, 1148, INK, 5); line(g, 406, 1128, 468, 1136, INK, 5); line(g, 306, 1052, 328, 1064, INK, 4);
    // jacket body
    const torso = () => { g.moveTo(252, 760); g.quadraticCurveTo(292, 722, 338, 712); g.lineTo(430, 712); g.quadraticCurveTo(476, 722, 516, 760); g.quadraticCurveTo(538, 830, 532, 900); g.lineTo(524, 992); g.quadraticCurveTo(384, 1014, 244, 992); g.lineTo(234, 900); g.quadraticCurveTo(230, 830, 252, 760); g.closePath(); };
    p(g, "#e0522a", INK, 11, torso);
    g.save(); g.beginPath(); torso(); g.clip();
    p(g, "#9a2d1c", null, 0, () => { g.beginPath(); g.moveTo(220, 740); g.lineTo(304, 740); g.lineTo(286, 1016); g.lineTo(220, 1016); g.closePath(); g.fill(); });
    p(g, "#b83a1e", null, 0, () => { g.beginPath(); g.moveTo(250, 960); g.quadraticCurveTo(384, 1010, 530, 960); g.lineTo(530, 1020); g.lineTo(250, 1020); g.closePath(); g.fill(); });
    // racing stripes across the chest and waist
    p(g, "#3a3744", INK, 4, () => { g.moveTo(226, 876); g.lineTo(540, 792); g.lineTo(540, 812); g.lineTo(226, 896); g.closePath(); });
    p(g, "#f2e2c1", INK, 4, () => { g.moveTo(226, 902); g.lineTo(540, 818); g.lineTo(540, 852); g.lineTo(226, 936); g.closePath(); });
    p(g, "#3a3744", INK, 4, () => { g.moveTo(226, 942); g.lineTo(540, 858); g.lineTo(540, 876); g.lineTo(226, 960); g.closePath(); });
    p(g, "#ff8a4a", null, 0, () => { g.beginPath(); g.ellipse(420, 786, 80, 22, -0.25, 0, 7); g.fill(); });
    g.globalAlpha = 0.9; strokePts(g, [[512, 770], [530, 850], [522, 960]], "#ffd08a", 13); g.globalAlpha = 1;
    for (let i = 0; i < 5; i++) line(g, 320 + i * 8, 760 + i * 22, 344 + i * 8, 768 + i * 22, "#7a2316", 3);
    g.restore();
    // collar and dark tee
    p(g, "#1c1c22", INK, 7, () => { g.moveTo(336, 710); g.lineTo(432, 710); g.lineTo(410, 764); g.lineTo(384, 786); g.lineTo(358, 764); g.closePath(); });
    p(g, "#b83a1e", INK, 8, () => { g.moveTo(336, 712); g.lineTo(296, 694); g.lineTo(314, 748); g.lineTo(380, 768); g.lineTo(384, 726); g.closePath(); });
    p(g, "#c94322", INK, 8, () => { g.moveTo(432, 712); g.lineTo(472, 694); g.lineTo(454, 748); g.lineTo(388, 768); g.lineTo(384, 726); g.closePath(); });
    // zip and chest patch
    line(g, 384, 766, 384, 1000, INK, 6); line(g, 390, 768, 390, 996, "#ffb066", 3);
    p(g, "#c9bda6", INK, 4, () => { g.rect(378, 786, 12, 22); });
    p(g, "#7f8f77", INK, 5, () => { g.rect(452, 760, 44, 32); }); line(g, 458, 770, 490, 770, "#4a5748", 3); line(g, 458, 780, 482, 780, "#4a5748", 3);
    // reaching right arm (viewer left): upper sleeve, cream forearm panel, open hand
    p(g, "#e0522a", INK, 10, () => { g.moveTo(254, 762); g.lineTo(226, 892); g.lineTo(268, 918); g.lineTo(304, 842); g.lineTo(292, 780); g.closePath(); });
    p(g, "#9a2d1c", null, 0, () => { g.beginPath(); g.moveTo(254, 762); g.lineTo(236, 838); g.lineTo(258, 840); g.lineTo(268, 780); g.closePath(); g.fill(); });
    line(g, 236, 880, 268, 896, "#3a3744", 6); line(g, 240, 892, 270, 906, "#f2e2c1", 5);
    p(g, "#f2e2c1", INK, 9, () => { g.moveTo(210, 886); g.lineTo(146, 836); g.lineTo(166, 806); g.lineTo(240, 860); g.closePath(); });
    p(g, "#c5b394", null, 0, () => { g.beginPath(); g.moveTo(210, 886); g.lineTo(146, 836); g.lineTo(154, 824); g.lineTo(220, 872); g.closePath(); g.fill(); });
    line(g, 196, 862, 156, 830, "#3a3744", 6); line(g, 208, 850, 168, 818, "#3a3744", 4);
    p(g, "#3e3b46", INK, 6, () => { g.moveTo(144, 840); g.lineTo(166, 802); g.lineTo(182, 812); g.lineTo(160, 850); g.closePath(); });
    // hand: fingers then palm
    for (const [fx, fy, rx2, ry2, rot] of [[112, 748, 9, 24, 0.52], [132, 728, 9.5, 27, 0.28], [154, 722, 9.5, 28, 0.06], [176, 730, 9, 25, -0.16]] as const) {
      p(g, "#c08a60", INK, 8, () => { g.ellipse(fx, fy, rx2, ry2, rot, 0, 7); });
      p(g, "#8a5a48", null, 0, () => { g.beginPath(); g.ellipse(fx - 3, fy + 4, 3, ry2 * 0.6, rot, 0, 7); g.fill(); });
    }
    p(g, "#c08a60", INK, 9, () => { g.ellipse(150, 784, 30, 35, -0.48, 0, 7); });
    p(g, "#8a5a48", null, 0, () => { g.beginPath(); g.ellipse(138, 792, 13, 22, -0.5, 0, 7); g.fill(); });
    p(g, "#c08a60", INK, 8, () => { g.ellipse(186, 794, 22, 12, -0.15, 0, 7); });
    p(g, "#ffc078", null, 0, () => { g.beginPath(); g.ellipse(168, 768, 8, 15, -0.4, 0, 7); g.fill(); });
    line(g, 150, 772, 162, 792, INK, 4); line(g, 162, 766, 174, 786, INK, 4);
    // relaxed arm (viewer right)
    p(g, "#e0522a", INK, 10, () => { g.moveTo(514, 762); g.lineTo(550, 892); g.lineTo(560, 906); g.lineTo(522, 906); g.lineTo(500, 840); g.lineTo(486, 780); g.closePath(); });
    p(g, "#9a2d1c", null, 0, () => { g.beginPath(); g.moveTo(490, 800); g.lineTo(514, 792); g.lineTo(534, 900); g.lineTo(512, 902); g.closePath(); g.fill(); });
    p(g, "#f2e2c1", INK, 9, () => { g.moveTo(522, 906); g.lineTo(560, 906); g.lineTo(536, 976); g.lineTo(498, 966); g.closePath(); });
    p(g, "#7f8f77", INK, 5, () => { g.moveTo(526, 914); g.lineTo(556, 912); g.lineTo(540, 936); g.lineTo(512, 932); g.closePath(); });
    line(g, 512, 950, 532, 954, "#3a3744", 6);
    p(g, "#c08a60", INK, 8, () => { g.ellipse(510, 990, 24, 26, 0.2, 0, 7); });
  });
  const head = tex(768, 1344, (g) => {
    // neck
    p(g, "#b9835c", INK, 9, () => { g.moveTo(344, 650); g.lineTo(430, 650); g.lineTo(438, 730); g.lineTo(336, 730); g.closePath(); });
    p(g, "#8a5a48", null, 0, () => { g.beginPath(); g.moveTo(344, 650); g.lineTo(430, 650); g.lineTo(434, 700); g.quadraticCurveTo(384, 720, 336, 700); g.closePath(); g.fill(); });
    // ears
    for (const s of [-1, 1]) {
      p(g, "#b9835c", INK, 9, () => { g.ellipse(384 + s * 128, 566, 23, 36, s * 0.12, 0, 7); });
      p(g, s > 0 ? "#ffc078" : "#8a5a48", null, 0, () => { g.beginPath(); g.ellipse(384 + s * 128, 568, 8, 20, s * 0.12, 0, 7); g.fill(); });
      strokePts(g, [[384 + s * 126, 550], [384 + s * 136, 566], [384 + s * 126, 584]], INK, 4);
    }
    p(g, "#e8b04a", INK, 4, () => { g.arc(256, 598, 7, 0, 7); });
    // face: wide brow, smaller chin
    const facePath = () => { g.moveTo(270, 440); g.quadraticCurveTo(318, 396, 384, 392); g.quadraticCurveTo(450, 396, 498, 440); g.quadraticCurveTo(508, 500, 498, 548); g.quadraticCurveTo(480, 612, 438, 656); g.quadraticCurveTo(410, 686, 384, 690); g.quadraticCurveTo(354, 686, 326, 654); g.quadraticCurveTo(288, 606, 270, 548); g.quadraticCurveTo(260, 496, 270, 440); g.closePath(); };
    p(g, "#b57d57", INK, 12, facePath);
    g.save(); g.beginPath(); facePath(); g.clip();
    p(g, "#8a5a48", null, 0, () => { g.beginPath(); g.moveTo(254, 440); g.lineTo(308, 440); g.quadraticCurveTo(286, 520, 310, 578); g.quadraticCurveTo(328, 634, 358, 674); g.lineTo(300, 690); g.lineTo(244, 590); g.closePath(); g.fill(); g.globalAlpha = 0.5; g.beginPath(); g.ellipse(318, 626, 38, 18, 0.4, 0, 7); g.fill(); g.globalAlpha = 1; });
    p(g, "#d09a6f", null, 0, () => { g.globalAlpha = 0.6; g.beginPath(); g.ellipse(432, 452, 46, 22, -0.2, 0, 7); g.fill(); g.globalAlpha = 1; });
    g.globalAlpha = 0.9; strokePts(g, [[490, 446], [500, 520], [476, 596], [430, 654]], "#ffc078", 11); g.globalAlpha = 1;
    g.restore();
    // brows: right one cocked up
    p(g, INK, null, 0, () => { g.moveTo(290, 476); g.lineTo(310, 470); g.lineTo(352, 512); g.lineTo(352, 534); g.lineTo(334, 526); g.quadraticCurveTo(312, 500, 290, 488); g.closePath(); g.fill(); g.beginPath(); g.moveTo(478, 458); g.lineTo(458, 454); g.lineTo(416, 498); g.lineTo(416, 520); g.lineTo(436, 512); g.quadraticCurveTo(456, 486, 478, 474); g.closePath(); g.fill(); });
    line(g, 378, 492, 374, 522, INK, 4);
    eye(g, 326, 556, 37, 26, 0.06); eye(g, 444, 546, 37, 25, 0.06);
    strokePts(g, [[288, 524], [326, 512], [360, 532]], "#6b4234", 4); strokePts(g, [[410, 516], [446, 500], [482, 512]], "#6b4234", 4);
    // nose
    p(g, "#8a5a48", null, 0, () => { g.beginPath(); g.moveTo(380, 574); g.quadraticCurveTo(402, 580, 400, 606); g.quadraticCurveTo(392, 616, 372, 608); g.quadraticCurveTo(380, 596, 380, 574); g.closePath(); g.fill(); });
    strokePts(g, [[366, 610], [384, 618], [398, 610]], INK, 5);
    p(g, INK, null, 0, () => { g.beginPath(); g.ellipse(374, 610, 5, 3, 0.3, 0, 7); g.fill(); });
    // smirk and pale lower lip
    p(g, "#c4878a", INK, 4.5, () => { g.moveTo(368, 650); g.quadraticCurveTo(392, 658, 416, 644); g.quadraticCurveTo(394, 668, 368, 650); g.closePath(); });
    strokePts(g, [[342, 634], [380, 644], [412, 638], [430, 620]], INK, 7);
    line(g, 428, 612, 434, 600, INK, 4.5); line(g, 344, 628, 336, 618, INK, 4);
    strokePts(g, [[356, 672], [384, 678], [410, 672]], "#8a5a48", 4);
  });
  return { body, head, hair };
}

/* ---- Granddad: balding grey-white crown tuft and side puffs, rectangular glasses, white brows, moustache and
 * smile, grey-green cardigan over a cream shirt, khakis, loafers ---- */
function granddadTextures() {
  const head = tex(768, 1344, (g) => {
    // neck
    p(g, "#ab7650", INK, 9, () => { g.moveTo(326, 660); g.lineTo(444, 660); g.lineTo(452, 768); g.lineTo(320, 768); g.closePath(); });
    p(g, "#7f5238", null, 0, () => { g.beginPath(); g.moveTo(326, 660); g.lineTo(444, 660); g.lineTo(448, 726); g.quadraticCurveTo(384, 756, 324, 726); g.closePath(); g.fill(); });
    // ears
    for (const s of [-1, 1]) {
      p(g, "#b47c56", INK, 9, () => { g.ellipse(384 + s * 142, 536, 30, 46, s * 0.12, 0, 7); });
      p(g, s > 0 ? "#d49a6e" : "#7f5238", null, 0, () => { g.beginPath(); g.ellipse(384 + s * 142, 538, 11, 26, s * 0.12, 0, 7); g.fill(); });
      strokePts(g, [[384 + s * 138, 514], [384 + s * 152, 534], [384 + s * 140, 558]], INK, 4.5);
    }
    // face with jowls
    const facePath = () => { g.moveTo(262, 366); g.quadraticCurveTo(318, 320, 384, 318); g.quadraticCurveTo(450, 320, 506, 366); g.quadraticCurveTo(526, 450, 520, 520); g.quadraticCurveTo(516, 604, 464, 676); g.quadraticCurveTo(424, 716, 388, 718); g.quadraticCurveTo(346, 716, 304, 676); g.quadraticCurveTo(254, 604, 250, 520); g.quadraticCurveTo(244, 450, 262, 366); g.closePath(); };
    p(g, "#b47c56", INK, 11, facePath);
    g.save(); g.beginPath(); facePath(); g.clip();
    p(g, "#7f5238", null, 0, () => { g.beginPath(); g.moveTo(240, 360); g.lineTo(310, 360); g.quadraticCurveTo(286, 470, 302, 570); g.quadraticCurveTo(322, 644, 366, 690); g.lineTo(300, 720); g.lineTo(232, 600); g.closePath(); g.fill(); g.globalAlpha = 0.5; g.beginPath(); g.ellipse(314, 640, 44, 24, 0.35, 0, 7); g.fill(); g.globalAlpha = 1; });
    p(g, "#d49a6e", null, 0, () => { g.globalAlpha = 0.55; g.beginPath(); g.ellipse(430, 386, 56, 30, -0.2, 0, 7); g.fill(); g.globalAlpha = 1; });
    g.globalAlpha = 0.9; strokePts(g, [[500, 380], [516, 470], [508, 560], [462, 658], [406, 708]], "#ffc58a", 12); g.globalAlpha = 1;
    // forehead wrinkles
    g.globalAlpha = 0.7; strokePts(g, [[296, 392], [384, 376], [474, 392]], "#7f5238", 5); strokePts(g, [[306, 416], [384, 402], [462, 416]], "#7f5238", 4.5);
    strokePts(g, [[364, 446], [356, 468]], "#7f5238", 4); strokePts(g, [[404, 446], [412, 466]], "#7f5238", 4); g.globalAlpha = 1;
    g.restore();
    // eyes, bags and crow's feet
    eye(g, 330, 530, 39, 26, 0.02); eye(g, 448, 530, 39, 26, -0.01);
    strokePts(g, [[300, 558], [330, 570], [362, 558]], "#7f5238", 4.5); strokePts(g, [[414, 558], [446, 570], [478, 558]], "#7f5238", 4.5);
    for (const [cx, dir] of [[286, -1], [492, 1]] as const) { line(g, cx, 522, cx + dir * 16, 512, "#7f5238", 4); line(g, cx, 534, cx + dir * 18, 536, "#7f5238", 4); line(g, cx, 546, cx + dir * 15, 558, "#7f5238", 4); }
    // nose: broad tip, shaded sides and nostrils
    p(g, "#7f5238", null, 0, () => { g.beginPath(); g.moveTo(368, 500); g.lineTo(360, 584); g.quadraticCurveTo(340, 590, 348, 604); g.quadraticCurveTo(368, 616, 388, 612); g.lineTo(384, 520); g.closePath(); g.fill(); });
    p(g, "#c28a62", INK, 5, () => { g.ellipse(390, 588, 28, 20, 0, 0, 7); });
    strokePts(g, [[346, 600], [368, 614], [392, 612], [414, 600]], INK, 5.5);
    p(g, INK, null, 0, () => { g.beginPath(); g.ellipse(360, 604, 7, 4, 0.3, 0, 7); g.fill(); g.beginPath(); g.ellipse(410, 604, 7, 4, -0.3, 0, 7); g.fill(); });
    // laugh lines
    strokePts(g, [[346, 606], [322, 642], [318, 676]], "#7f5238", 5); strokePts(g, [[422, 606], [448, 640], [450, 676]], "#7f5238", 5);
    // smiling mouth: dark interior, teeth, pale lower lip
    p(g, "#3d1e1a", INK, 7, () => { g.moveTo(336, 668); g.quadraticCurveTo(384, 688, 434, 664); g.quadraticCurveTo(426, 712, 386, 716); g.quadraticCurveTo(346, 712, 336, 668); g.closePath(); });
    g.save(); g.beginPath(); g.moveTo(336, 668); g.quadraticCurveTo(384, 688, 434, 664); g.quadraticCurveTo(426, 712, 386, 716); g.quadraticCurveTo(346, 712, 336, 668); g.closePath(); g.clip();
    p(g, "#f4efe2", INK, 3, () => { g.moveTo(344, 674); g.lineTo(428, 670); g.lineTo(420, 690); g.lineTo(352, 692); g.closePath(); });
    p(g, "#d9a0a0", INK, 4, () => { g.moveTo(350, 698); g.quadraticCurveTo(384, 706, 422, 696); g.quadraticCurveTo(410, 718, 386, 720); g.quadraticCurveTo(358, 718, 350, 698); g.closePath(); });
    g.restore();
    // wispy grey temple hairs
    strokePts(g, [[264, 372], [278, 344], [302, 330]], "#d9d6cd", 10); strokePts(g, [[504, 372], [492, 344], [468, 330]], "#e8e4da", 10);
  });
  const front = tex(768, 1344, (g) => {
    // grey-white side puffs
    blobInk(g, [[246, 486, 34, 62, 0.1], [264, 420, 26, 36, 0.2], [240, 548, 25, 32, 0.2]], "#d4d1c8", 20);
    blobInk(g, [[522, 486, 34, 62, -0.1], [504, 420, 26, 36, -0.2], [528, 548, 25, 32, -0.2]], "#e6e2d8", 20);
    blobClip(g, [[246, 486, 34, 62, 0.1], [264, 420, 26, 36, 0.2], [240, 548, 25, 32, 0.2]], () => { p(g, "#a3a098", null, 0, () => { g.beginPath(); g.ellipse(228, 510, 22, 56, 0.1, 0, 7); g.fill(); }); strokePts(g, [[250, 430], [224, 470], [236, 530]], "#7d7b74", 5); });
    blobClip(g, [[522, 486, 34, 62, -0.1], [504, 420, 26, 36, -0.2], [528, 548, 25, 32, -0.2]], () => { strokePts(g, [[548, 436], [560, 490], [546, 548]], "#ffd08a", 10); strokePts(g, [[520, 430], [504, 480], [518, 540]], "#b3b0a8", 5); });
    // crown: receding hairline cap and white tufts
    p(g, "#d9d6cd", INK, 11, () => { g.moveTo(290, 330); g.quadraticCurveTo(322, 274, 384, 268); g.quadraticCurveTo(448, 274, 480, 330); g.quadraticCurveTo(450, 306, 420, 320); g.quadraticCurveTo(400, 302, 384, 326); g.quadraticCurveTo(366, 302, 346, 320); g.quadraticCurveTo(318, 308, 290, 330); g.closePath(); });
    for (const [pts, col] of [
      [[[298, 312], [276, 224], [342, 286]], "#d2cfc6"], [[[334, 286], [326, 190], [378, 270]], "#e2ded4"],
      [[[368, 270], [378, 152], [412, 264]], "#f0ece2"], [[[404, 266], [438, 168], [448, 282]], "#dedad0"], [[[440, 286], [492, 214], [470, 310]], "#eae6dc"],
    ] as const) {
      p(g, col, INK, 10, () => { g.moveTo(pts[0][0], pts[0][1]); g.lineTo(pts[1][0], pts[1][1]); g.lineTo(pts[2][0], pts[2][1]); g.closePath(); });
      line(g, pts[0][0] + 8, pts[0][1] - 16, pts[1][0] + 4, pts[1][1] + 28, "#9a978f", 4);
    }
    // white eyebrows on top of the lenses
    p(g, "#efebe1", INK, 6, () => { g.moveTo(292, 482); g.lineTo(314, 472); g.lineTo(372, 488); g.lineTo(370, 506); g.lineTo(346, 502); g.quadraticCurveTo(316, 494, 292, 496); g.closePath(); });
    p(g, "#efebe1", INK, 6, () => { g.moveTo(478, 482); g.lineTo(456, 472); g.lineTo(398, 488); g.lineTo(400, 506); g.lineTo(424, 502); g.quadraticCurveTo(454, 494, 478, 496); g.closePath(); });
    // rectangular glasses
    const lens = (x: number) => { rr(g, x, 496, 88, 68, 12); };
    for (const x of [292, 398]) {
      p(g, "rgba(210,230,245,0.12)", null, 0, () => lens(x));
      g.save(); g.beginPath(); lens(x); g.clip();
      p(g, "rgba(255,255,255,0.32)", null, 0, () => { g.moveTo(x + 8, 568); g.lineTo(x + 46, 494); g.lineTo(x + 64, 494); g.lineTo(x + 24, 568); g.closePath(); });
      g.restore();
      p(g, null, INK, 11, () => lens(x)); p(g, null, "#8a8f96", 7, () => lens(x));
    }
    strokePts(g, [[378, 524], [388, 518], [400, 524]], "#8a8f96", 8); strokePts(g, [[378, 524], [388, 518], [400, 524]], INK, 2.5);
    strokePts(g, [[292, 518], [272, 508], [256, 500]], "#8a8f96", 8); strokePts(g, [[486, 518], [506, 508], [522, 500]], "#8a8f96", 8);
    // white moustache over the upper lip
    const stache = (s: number) => { g.moveTo(384, 644); g.quadraticCurveTo(362 + s * 12, 620, 330 + s * 38, 632); g.quadraticCurveTo(300 + s * 62, 646, 314 + s * 50, 670); g.quadraticCurveTo(350 + s * 16, 664, 384, 660); g.closePath(); };
    p(g, "#ece8dd", INK, 7, () => stache(-1)); p(g, "#f2eee4", INK, 7, () => { g.moveTo(384, 644); g.quadraticCurveTo(406, 620, 438, 632); g.quadraticCurveTo(468, 646, 454, 670); g.quadraticCurveTo(418, 664, 384, 660); g.closePath(); });
    strokePts(g, [[376, 648], [346, 642], [324, 654]], "#a8a59c", 4); strokePts(g, [[392, 648], [422, 642], [444, 654]], "#a8a59c", 4);
  });
  const body = tex(768, 1344, (g) => {
    // loafers
    const shoe = (cx: number) => {
      p(g, "#5a3524", INK, 9, () => { g.moveTo(cx - 52, 1292); g.quadraticCurveTo(cx - 58, 1264, cx - 26, 1258); g.lineTo(cx + 28, 1256); g.quadraticCurveTo(cx + 56, 1262, cx + 56, 1288); g.quadraticCurveTo(cx + 30, 1302, cx - 14, 1300); g.quadraticCurveTo(cx - 44, 1300, cx - 52, 1292); g.closePath(); });
      p(g, "#3a2218", null, 0, () => { g.beginPath(); g.moveTo(cx - 52, 1292); g.quadraticCurveTo(cx, 1308, cx + 56, 1288); g.lineTo(cx + 54, 1300); g.quadraticCurveTo(cx, 1318, cx - 50, 1300); g.closePath(); g.fill(); });
      p(g, "#c9783f", null, 0, () => { g.beginPath(); g.ellipse(cx + 18, 1274, 22, 6, -0.1, 0, 7); g.fill(); });
      line(g, cx - 10, 1268, cx + 16, 1266, "#8a5a40", 4);
    };
    shoe(334); shoe(452);
    // khaki trousers
    p(g, "#b79e70", INK, 10, () => { g.moveTo(280, 996); g.lineTo(386, 996); g.lineTo(380, 1130); g.lineTo(374, 1262); g.lineTo(300, 1262); g.lineTo(294, 1130); g.closePath(); });
    p(g, "#b79e70", INK, 10, () => { g.moveTo(396, 996); g.lineTo(494, 996); g.lineTo(486, 1130); g.lineTo(478, 1262); g.lineTo(406, 1262); g.lineTo(398, 1130); g.closePath(); });
    p(g, "#7d6947", null, 0, () => { g.beginPath(); g.moveTo(280, 996); g.lineTo(320, 996); g.lineTo(324, 1262); g.lineTo(300, 1262); g.lineTo(294, 1130); g.closePath(); g.fill(); g.beginPath(); g.moveTo(396, 996); g.lineTo(428, 996); g.lineTo(426, 1262); g.lineTo(406, 1262); g.lineTo(398, 1130); g.closePath(); g.fill(); });
    p(g, "#ffd08a", null, 0, () => { g.beginPath(); g.moveTo(480, 1010); g.lineTo(494, 1006); g.lineTo(480, 1256); g.lineTo(472, 1252); g.closePath(); g.fill(); });
    line(g, 304, 1140, 366, 1150, INK, 5); line(g, 410, 1132, 474, 1124, INK, 5); line(g, 310, 1056, 334, 1068, INK, 4);
    // cardigan body
    const torso = () => { g.moveTo(214, 768); g.quadraticCurveTo(276, 726, 332, 714); g.lineTo(438, 714); g.quadraticCurveTo(494, 726, 554, 768); g.quadraticCurveTo(578, 850, 566, 916); g.lineTo(560, 1006); g.quadraticCurveTo(384, 1028, 210, 1006); g.lineTo(198, 916); g.quadraticCurveTo(190, 850, 214, 768); g.closePath(); };
    p(g, "#747568", INK, 11, torso);
    g.save(); g.beginPath(); torso(); g.clip();
    p(g, "#3f423c", null, 0, () => { g.beginPath(); g.moveTo(180, 740); g.lineTo(300, 740); g.lineTo(286, 1030); g.lineTo(180, 1030); g.closePath(); g.fill(); });
    p(g, "#5a5b50", null, 0, () => { g.beginPath(); g.moveTo(230, 960); g.quadraticCurveTo(384, 1024, 552, 960); g.lineTo(552, 1040); g.lineTo(230, 1040); g.closePath(); g.fill(); });
    g.globalAlpha = 0.9; strokePts(g, [[548, 780], [566, 860], [558, 960], [544, 998]], "#ffc58a", 14); g.globalAlpha = 1;
    // knit texture and ribbed hem
    for (let i = 0; i < 26; i++) { const x = 240 + (i * 53) % 300, y = 760 + (i * 31) % 190; line(g, x, y, x + 12, y + 4, "#4c4e44", 3); }
    for (let x = 236; x < 556; x += 14) line(g, x, 986, x, 1012, "#4c4e44", 3.5);
    // shirt front and buttons
    p(g, "#f1e8d2", INK, 6, () => { g.moveTo(344, 722); g.lineTo(424, 722); g.lineTo(432, 1004); g.lineTo(342, 1004); g.closePath(); });
    p(g, "#c9bfa8", null, 0, () => { g.beginPath(); g.moveTo(344, 722); g.lineTo(366, 722); g.lineTo(360, 1004); g.lineTo(342, 1004); g.closePath(); g.fill(); });
    for (const by2 of [800, 860, 920, 974]) p(g, "#8a7f66", INK, 4, () => { g.arc(388, by2, 8, 0, 7); });
    // lapels
    p(g, "#898b7c", INK, 8, () => { g.moveTo(334, 712); g.lineTo(292, 742); g.lineTo(316, 806); g.lineTo(346, 856); g.lineTo(346, 726); g.closePath(); });
    p(g, "#7e8072", INK, 8, () => { g.moveTo(438, 712); g.lineTo(482, 742); g.lineTo(456, 806); g.lineTo(428, 856); g.lineTo(426, 726); g.closePath(); });
    g.restore();
    // shirt collar flaps
    p(g, "#f6eedb", INK, 6, () => { g.moveTo(338, 714); g.lineTo(312, 686); g.lineTo(326, 750); g.lineTo(352, 734); g.closePath(); });
    p(g, "#f1e8d2", INK, 6, () => { g.moveTo(432, 714); g.lineTo(458, 686); g.lineTo(444, 750); g.lineTo(418, 734); g.closePath(); });
    // pocket flaps
    for (const px of [244, 462]) { p(g, "#66675c", INK, 5.5, () => { g.rect(px, 892, 66, 54); }); line(g, px, 908, px + 66, 908, INK, 4); line(g, px + 8, 884, px + 58, 884, "#4c4e44", 3); }
    // arms and hands
    p(g, "#747568", INK, 10, () => { g.moveTo(216, 772); g.quadraticCurveTo(180, 820, 172, 910); g.lineTo(176, 1016); g.lineTo(240, 1024); g.lineTo(248, 920); g.lineTo(262, 800); g.closePath(); });
    p(g, "#3f423c", null, 0, () => { g.beginPath(); g.moveTo(216, 772); g.quadraticCurveTo(184, 822, 176, 912); g.lineTo(180, 970); g.lineTo(212, 962); g.lineTo(224, 856); g.lineTo(256, 786); g.closePath(); g.fill(); });
    for (let x = 180; x < 240; x += 12) line(g, x, 1004, x + 2, 1022, "#4c4e44", 3.5);
    p(g, "#ab7650", INK, 8, () => { g.ellipse(208, 1052, 30, 30, 0.08, 0, 7); });
    p(g, "#7f5238", null, 0, () => { g.beginPath(); g.ellipse(198, 1060, 14, 18, 0.1, 0, 7); g.fill(); });
    line(g, 202, 1072, 206, 1084, INK, 4); line(g, 218, 1070, 220, 1084, INK, 4);
    p(g, "#747568", INK, 10, () => { g.moveTo(552, 772); g.quadraticCurveTo(590, 820, 596, 910); g.lineTo(592, 1016); g.lineTo(528, 1024); g.lineTo(520, 920); g.lineTo(506, 800); g.closePath(); });
    p(g, "#4c4e44", null, 0, () => { g.beginPath(); g.moveTo(520, 800); g.lineTo(548, 800); g.lineTo(560, 1020); g.lineTo(528, 1022); g.closePath(); g.fill(); });
    g.globalAlpha = 0.9; strokePts(g, [[562, 800], [594, 900], [590, 1000]], "#ffc58a", 13); g.globalAlpha = 1;
    p(g, "#5d5e53", INK, 5, () => { g.ellipse(566, 906, 24, 30, 0.1, 0, 7); });
    for (let x = 534; x < 592; x += 12) line(g, x, 1004, x - 2, 1022, "#4c4e44", 3.5);
    p(g, "#ab7650", INK, 8, () => { g.ellipse(560, 1052, 30, 30, -0.08, 0, 7); });
    p(g, "#ffc58a", null, 0, () => { g.beginPath(); g.ellipse(574, 1042, 8, 16, -0.2, 0, 7); g.fill(); });
    line(g, 552, 1072, 554, 1086, INK, 4); line(g, 568, 1070, 566, 1086, INK, 4);
  });
  return { body, head, front };
}

/* ------------------------------------------------------------------ *
 * Huey, Riley and Granddad standing on the hill crest, each built from depth planes
 * ------------------------------------------------------------------ */
export function BoondocksCharacters({ layer, time }: Props) {
  const built = useMemo(() => {
    const all = new THREE.Group(), geo = new THREE.PlaneGeometry(CH_W, CH_H);
    type Person = { root: THREE.Group; head: THREE.Group; hair: THREE.Mesh; hairY: number; baseY: number; phase: number };
    const people: Person[] = [];
    const mkPlane = (map: THREE.Texture, z: number, order: number) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, alphaTest: 0.01 }));
      m.position.set(0, CH_Y, z); m.renderOrder = order; return m;
    };
    const figure = (kind: "huey" | "riley" | "granddad", x: number, z: number, s: number, phase: number, order: number) => {
      const t = kind === "huey" ? hueyTextures() : kind === "riley" ? rileyTextures() : granddadTextures();
      const root = new THREE.Group(); root.position.set(x, hill(z) + 0.02, z); root.scale.setScalar(s); root.rotation.y = x < 0 ? 0.1 : x > 0 ? -0.1 : 0;
      root.add(mkPlane(t.body, 0, order));
      const head = new THREE.Group(); head.add(mkPlane(t.head, 0.06, order + 1));
      let hair: THREE.Mesh;
      if (kind === "huey") { hair = mkPlane(t.hair, -0.26, order - 1); root.add(hair); }
      else { hair = mkPlane(kind === "riley" ? (t as { hair: THREE.CanvasTexture }).hair : (t as { front: THREE.CanvasTexture }).front, 0.12, order + 2); head.add(hair); }
      root.add(head); all.add(root);
      people.push({ root, head, hair, hairY: hair.position.y, baseY: root.position.y, phase });
    };
    // Granddad stands in the centre a little further back; the brothers flank him on the crest.
    figure("granddad", 0.15, -13.8, 1.06, 0.7, 8);
    figure("huey", -4.15, -11.5, 1.2, 0.0, 12);
    figure("riley", 4.2, -11.0, 1.16, 1.9, 16);
    // soft cool contact shadows on the road
    const sg: THREE.BufferGeometry[] = [];
    for (const [sx, sz, sr] of [[-4.15, -11.5, 1.9], [4.2, -11.0, 1.8], [0.15, -13.8, 1.9]] as const) {
      const c = new THREE.CircleGeometry(1, 20); c.rotateX(-Math.PI / 2); c.scale(sr, 1, sr * 0.36); c.translate(sx, hill(sz) + 0.05, sz + 0.15); sg.push(c);
    }
    const sh = new THREE.Mesh(mergeGeometries(sg)!, new THREE.MeshBasicMaterial({ color: "#201235", transparent: true, opacity: 0.42, depthWrite: false }));
    sg.forEach((g) => g.dispose()); sh.renderOrder = 6; all.add(sh);
    return { all, people };
  }, [layer]);
  useEffect(() => () => disposeGroup(built.all), [built]);
  useFrame(() => {
    const t = time.value;
    for (const p of built.people) {
      p.root.position.y = p.baseY + Math.sin(t * (1.05 + p.phase * 0.05) + p.phase * 2.0) * 0.04;
      p.root.rotation.z = Math.sin(t * 0.6 + p.phase * 1.3) * 0.007;
      p.head.rotation.y = Math.sin(t * 0.42 + p.phase * 1.6) * 0.07;
      p.head.rotation.z = Math.sin(t * 0.8 + p.phase) * 0.012;
      if (p.hair.parent === p.root) {
        p.hair.position.x = Math.sin(t * 0.55 + p.phase * 2.2) * 0.04;
        p.hair.position.y = p.hairY + Math.sin(t * 0.9 + p.phase) * 0.018;
      }
    }
  });
  return <primitive object={built.all} />;
}

