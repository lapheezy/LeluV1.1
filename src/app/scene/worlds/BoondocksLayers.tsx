/**
 * The Boondocks cosmos (round 8; figures rebuilt in round 10): a cel suburb at dusk with characters cut out of the owner's reference art (u08)
 * and the title lettering + Huey silhouette from u07. All scenery is still painted in code.
 *
 *   SuburbanStreet     A hill street rising to a crest: a detailed cel suburb (painted houses with porches, siding,
 *                      lit windows, shutters and shingle roofs; picket fences; striped lawns; jointed pavements;
 *                      lamp posts with real light cones; sagging power lines; mailboxes; parked cars; layered leaf
 *                      canopies; hedge rows; a distant skyline with a water tower) at several depths.
 *   BoondocksCharacters  Huey, Riley and Granddad cut out of the owner's reference art as textured planes in the near
 *                      layer: cel ink outline, warm sunset rim light, cool shade, contact shadows and parallax sway.
 *   BoondocksTitle     The title card: the tall white serif "THE BOONDOCKS" and Huey silhouette cut from u07, crisp
 *                      on the dark warm card.
 *   DuskClouds         A hot dusty dusk sky: painted layered cloud banks with warm tops and cool undersides, a low
 *                      sun with layered bloom, horizon dust glow and a drifting flock of birds.
 *
 * Round 10: the three figures are whole-body cut-outs built from the native-resolution faces in u08 by
 * scripts/environment/boondocks-figures.mjs (no box, no straight cut, feet on the ground with contact shadows).
 * Scenery is procedural; the four Boondocks assets are cut from the owner's reference photos u07 and u08. A personal
 * fan tribute to The Boondocks, not for commercial use.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng } from "../../../core/worlds/noise";
import { num, OUT, type Props } from "./ElementalLayers";
// Round 8: character cutouts and title art taken from the owner's reference photos (u07, u08).
import hueyUrl from "./assets/boondocks/huey.png";
import rileyUrl from "./assets/boondocks/riley.png";
import granddadUrl from "./assets/boondocks/granddad.png";
import { painted } from "./paintedTexture";
import titleArtUrl from "./assets/boondocks/title-art.png";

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
/** One painting: made when its piece is about to be shown, kept afterwards, half width on a phone (paintedTexture.ts). */
const tex = (key: string, w: number, h: number, draw: (g: G) => void, aniso = 8): THREE.CanvasTexture => painted(`boondocks-${key}`, w, h, draw, { aniso });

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
function celMeshes(parts: Part[]): { fills: THREE.Mesh[]; ink: THREE.Mesh } {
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
  const pos: number[] = [], idx: number[] = [], uv: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const z = z0 + (z1 - z0) * (i / steps), y = hill(z) + yOff;
    pos.push(x0, y, z, x1, y, z); uv.push(0, i / steps, 1, i / steps);
    if (i < steps) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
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
  return tex(`house${variant}`, 640, 640, (g) => {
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
  return tex(`skyline`, 2048, 384, (g) => {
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
  return tex(`cloudAtlas`, 2048, 1024, (g) => {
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
export function DuskClouds({ layer, time }: Props) {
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
        void main(){ float c = mod(floor(vCell + 0.5), 4.0), col /* rounded: on some lines 2 arrived as 1.9999 and another cloud showed through in stripes */ = mod(c, 2.0), row = floor(c / 2.0);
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
    return group;
  }, [layer, time]);
  useEffect(() => () => disposeGroup(built), [built]);
  return <primitive object={built} />;
}

/* ------------------------------------------------------------------ *
 * The title card
 * ------------------------------------------------------------------ */
function titleTexture(): THREE.CanvasTexture {
  const W = 1536, H = 640, r = rng(7);
  return tex(`title`, W, H, (g) => {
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
    // quiet warm wash behind the u07 title art
    g.fillStyle = "rgba(110, 58, 36, 0.34)"; g.beginPath(); g.ellipse(1130, 330, 470, 290, 0.08, 0, 7); g.fill();
    g.fillStyle = "rgba(52, 26, 18, 0.5)"; g.beginPath(); g.ellipse(1330, 470, 240, 150, -0.1, 0, 7); g.fill();
    // thin cream inner rule and thick ink edge
    g.strokeStyle = "#fff0d0"; g.lineWidth = 4; g.globalAlpha = 0.55; g.beginPath(); rr(g, 36, 36, W - 72, H - 72, 28); g.stroke(); g.globalAlpha = 1;
    g.strokeStyle = INK; g.lineWidth = 26; g.beginPath(); rr(g, 10, 10, W - 20, H - 20, 48); g.stroke();
    // The lettering, Huey silhouette and grass line are the owner's u07 art, overlaid on this card in BoondocksTitle.
    // small LÉLU plaque, quiet in the lower left below the title art
    p(g, "#fff0d0", null, 0, () => rr(g, 90, 470, 176, 52, 12));
    p(g, "#1b0e0c", null, 0, () => { g.font = "800 30px \"Arial Black\", Arial, sans-serif"; g.fillText("L É L U", 108, 507); });
    p(g, "#f2c27a", null, 0, () => { g.globalAlpha = 0.7; g.font = "700 20px Arial, sans-serif"; g.fillText("WOODCREST  ·  DUSK", 290, 504); g.globalAlpha = 1; });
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
    // Round 8: the title lettering, Huey silhouette and grass line are the owner's u07 art, crisp on the card.
    const art = new THREE.TextureLoader().load(titleArtUrl, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; t.needsUpdate = true; });
    const artMesh = new THREE.Mesh(new THREE.PlaneGeometry(22.4, 7.23), new THREE.MeshBasicMaterial({ map: art, transparent: true, depthWrite: false, toneMapped: false }));
    artMesh.position.set(-2.4, 1.45, 0.03); artMesh.renderOrder = 5;
    const aura = new THREE.Mesh(new THREE.PlaneGeometry(38, 18), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vUv; void main(){ vec2 q = (vUv - 0.5) * vec2(1.0, 1.9); float d = length(q); float a = pow(max(0.0, 1.0 - d * 2.0), 2.2); gl_FragColor = vec4(1.0, 0.72, 0.4, a * 0.3); }`,
    }));
    aura.renderOrder = 3;
    g.add(aura, card, artMesh);
    g.position.y = 5.6;
    return g;
  }, []);
  useEffect(() => () => disposeGroup(built), [built]);
  useFrame(() => { if (ref.current) { ref.current.position.y = 5.6 + Math.sin(time.value * 0.5) * 0.18; ref.current.rotation.z = Math.sin(time.value * 0.33) * 0.008; } });
  void layer;
  return <group ref={ref}><primitive object={built} /></group>;
}

/** Round 8: the road surface: aggregate grain, cracks, patched seams, worn markings, gutter, drains and a wet sunset reflection. */
function roadTexture(): THREE.CanvasTexture {
  const W = 1024, H = 2048, r = rng(404);
  return tex(`road`, W, H, (g) => {
    // asphalt base: warm value shift toward the crest (top of the canvas is the far end of the road)
    const base = g.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, "#4a4356"); base.addColorStop(0.45, "#3d3a4b"); base.addColorStop(1, "#33303f");
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    // soft mottling: large dark and light patches of worn tarmac
    for (let i = 0; i < 26; i++) {
      const x = r() * W, y = r() * H, rx = 120 + r() * 260, ry = 160 + r() * 320, rad = Math.max(rx, ry);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, rad);
      const light = r() > 0.5;
      gr.addColorStop(0, light ? "rgba(124,114,142,0.16)" : "rgba(18,16,26,0.24)"); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.save(); g.translate(x, y); g.scale(rx / rad, ry / rad); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rad, 0, 7); g.fill(); g.restore();
    }
    // aggregate grain: thousands of small stones, some catching the sunset
    const tones = ["#14121b", "#575369", "#6f6a82", "#2a2835", "#4b465b", "#837a7a"];
    for (let i = 0; i < 24000; i++) {
      const x = r() * W, y = r() * H, s = 0.7 + r() * 2.2;
      g.globalAlpha = 0.1 + r() * 0.24; g.fillStyle = tones[Math.floor(r() * tones.length)];
      g.fillRect(x, y, s, s * (1 + r() * 0.8));
    }
    g.globalAlpha = 1;
    // Round 9: the road is ONE continuous surface — no rectangles, no tiles, no grid, no checker pattern.
    // long wear bands down the wheel paths (soft, stretched, edge-free)
    for (const lx of [W * 0.27, W * 0.73]) {
      const gr = g.createLinearGradient(lx - 130, 0, lx + 130, 0);
      gr.addColorStop(0, "rgba(20,18,26,0)"); gr.addColorStop(0.5, "rgba(20,18,26,0.15)"); gr.addColorStop(1, "rgba(20,18,26,0)");
      g.fillStyle = gr; g.fillRect(lx - 130, 0, 260, H);
    }
    // patched seams: soft resurfaced strips (radial tone change, no outline) and thin wavy tar-sealed cuts
    for (let i = 0; i < 7; i++) {
      const px = W * (0.16 + r() * 0.68), py = 160 + r() * (H - 320), rx = 74 + r() * 120, ry = 230 + r() * 360;
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      gr.addColorStop(0, "rgba(112,104,122,0.13)"); gr.addColorStop(0.7, "rgba(98,92,108,0.06)"); gr.addColorStop(1, "rgba(98,92,108,0)");
      g.save(); g.translate(px, py); g.scale(rx, ry); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
    }
    const tarSeam = (pts: Array<[number, number]>, lw: number) => {
      const trace = () => {
        g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length - 1; i++) { const xc = (pts[i][0] + pts[i + 1][0]) / 2, yc = (pts[i][1] + pts[i + 1][1]) / 2; g.quadraticCurveTo(pts[i][0], pts[i][1], xc, yc); }
        g.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
      };
      g.lineCap = "round"; g.lineJoin = "round";
      g.strokeStyle = "rgba(92,86,102,0.34)"; g.lineWidth = lw + 5; trace(); g.stroke();
      g.strokeStyle = "rgba(13,12,18,0.76)"; g.lineWidth = lw; trace(); g.stroke();
    };
    for (let k = 0; k < 9; k++) {
      let x = W * (0.12 + r() * 0.76), y = 120 + r() * (H - 240);
      const long = k < 5, dir = long ? (r() - 0.5) * 0.26 : (r() > 0.5 ? 1 : -1) * (0.8 + r() * 0.5);
      const len = long ? 300 + r() * 560 : 140 + r() * 220, pts: Array<[number, number]> = [];
      for (let d = 0; d <= len; d += 34) {
        pts.push([x, y]);
        const a = dir + (long ? (r() - 0.5) * 0.2 : 0);
        x += Math.sin(a) * 34 + (r() - 0.5) * 6; y += Math.cos(a) * 34;
        if (x < 26 || x > W - 26 || y < 26 || y > H - 26) break;
      }
      if (pts.length > 2) tarSeam(pts, 2.4 + r() * 2.4);
    }
    // hairline cracks: fine dark lines with thin branches (never heavy, never boxed)
    const crack = (x: number, y: number, len: number, ang: number, lw: number, depth = 0) => {
      g.strokeStyle = `rgba(11,10,16,${0.44 + lw * 0.11})`; g.lineWidth = lw; g.lineCap = "round"; g.beginPath(); g.moveTo(x, y);
      let a = ang, px = x, py = y;
      for (let s = 0; s < len; s += 16) {
        a += (r() - 0.5) * 0.8; px += Math.cos(a) * 16; py += Math.sin(a) * 16; g.lineTo(px, py);
        if (depth < 1 && s > 28 && r() > 0.72) { const bx = px, by = py, ba = a + (r() > 0.5 ? 1 : -1) * (0.5 + r() * 0.5); crack(bx, by, 26 + r() * 60, ba, Math.max(0.6, lw * 0.62), depth + 1); g.beginPath(); g.moveTo(px, py); }
      }
      g.stroke();
    };
    for (let i = 0; i < 34; i++) crack(r() * W, r() * H, 90 + r() * 380, r() * 6.283, 0.9 + r() * 0.9);
    for (let i = 0; i < 46; i++) { const x = r() * W, y = r() * H; crack(x, y, 30 + r() * 80, r() * 6.283, 0.6 + r() * 0.5); }
    // oil stains: soft dark pools along the lanes with a faint iridescent rim
    for (let i = 0; i < 16; i++) {
      const ox = W * (0.2 + r() * 0.6), oy = 180 + r() * (H - 360), rx = 16 + r() * 46, ry = 42 + r() * 110;
      g.save(); g.translate(ox, oy); g.scale(rx / ry, 1);
      const og = g.createRadialGradient(0, 0, 0, 0, 0, ry);
      og.addColorStop(0, "rgba(9,8,13,0.52)"); og.addColorStop(0.5, "rgba(10,9,14,0.32)"); og.addColorStop(0.82, "rgba(60,48,78,0.14)"); og.addColorStop(1, "rgba(10,9,14,0)");
      g.fillStyle = og; g.beginPath(); g.arc(0, 0, ry, 0, 7); g.fill(); g.restore();
      if (i % 3 === 0) { g.strokeStyle = "rgba(150,116,178,0.16)"; g.lineWidth = 1.6; g.beginPath(); g.ellipse(ox + rx * 0.25, oy, rx * 0.55, ry * 0.62, 0.2, 0.4, 2.6); g.stroke(); }
    }
    // faded double centre line (dashed) and worn edge lines
    const dash = (x0: number, y0: number, y1: number, col: string, a: number, lw: number, on: number, off: number) => {
      g.strokeStyle = col; g.lineWidth = lw; g.lineCap = "butt"; g.globalAlpha = a;
      for (let y = y0; y < y1; y += on + off) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x0, Math.min(y1, y + on)); g.stroke(); }
      g.globalAlpha = 1;
    };
    dash(W * 0.5 - 24, 60, H - 60, "#e0b45f", 0.44, 12, 210, 170);
    dash(W * 0.5 + 24, 60, H - 60, "#e0b45f", 0.44, 12, 210, 170);
    dash(W * 0.07, 40, H - 40, "#d8d1c0", 0.24, 10, 420, 180);
    dash(W * 0.93, 40, H - 40, "#d8d1c0", 0.24, 10, 420, 180);
    // markings are worn: paint chips and tar speckle back over them
    for (let i = 0; i < 3200; i++) { g.globalAlpha = 0.25 + r() * 0.4; g.fillStyle = r() > 0.5 ? "#3a3647" : "#2c2a38"; g.fillRect(r() * W, r() * H, 2 + r() * 9, 1 + r() * 4); }
    g.globalAlpha = 1;
    // crosswalk near the viewer (z around 6)
    for (let i = 0; i < 9; i++) {
      const x = 70 + i * 102 + (r() - 0.5) * 6;
      g.save(); g.globalAlpha = 0.3 + r() * 0.08; g.fillStyle = "#e6dfcd"; g.translate(x, H - 300 + (r() - 0.5) * 8); g.rotate(0.03 * (r() - 0.5)); g.fillRect(0, 0, 58, 168); g.restore();
    }
    for (let i = 0; i < 500; i++) { g.globalAlpha = 0.35; g.fillStyle = "#3d3a4b"; g.fillRect(r() * W, H - 300 + r() * 170, 3 + r() * 12, 2 + r() * 5); }
    g.globalAlpha = 1;
    // wet sunset reflection running down the road from the crest
    const wet = g.createLinearGradient(0, 0, 0, H);
    wet.addColorStop(0, "rgba(255,196,120,0.5)"); wet.addColorStop(0.35, "rgba(255,170,110,0.24)"); wet.addColorStop(0.75, "rgba(255,150,100,0.1)"); wet.addColorStop(1, "rgba(255,160,110,0.16)");
    g.save(); g.beginPath(); g.moveTo(W * 0.42, 0); g.lineTo(W * 0.58, 0); g.lineTo(W * 0.7, H); g.lineTo(W * 0.32, H); g.closePath(); g.fillStyle = wet; g.fill();
    for (let i = 0; i < 90; i++) {
      const y = r() * H, t = y / H, cx = W * (0.5 + (t - 0.5) * 0.16 + (r() - 0.5) * (0.12 + t * 0.2)), ww = 20 + r() * 110 * (0.4 + t);
      g.globalAlpha = 0.12 + r() * 0.22; g.fillStyle = r() > 0.35 ? "#ffe0ae" : "#ffb478"; g.beginPath(); g.ellipse(cx, y, ww / 2, 1.5 + r() * 2.5, 0, 0, 7); g.fill();
    }
    g.restore(); g.globalAlpha = 1;
    // gutters: dark grime strips and a few fallen leaves
    for (const gx of [0, W - 52]) {
      const gg = g.createLinearGradient(gx, 0, gx + 52, 0), inner = gx === 0 ? 1 : 0;
      gg.addColorStop(inner ? 0 : 1, "rgba(14,12,19,0.72)"); gg.addColorStop(inner ? 1 : 0, "rgba(14,12,19,0)");
      g.fillStyle = gg; g.fillRect(gx, 0, 52, H);
    }
    for (let i = 0; i < 70; i++) {
      const left = r() > 0.5, x = left ? 12 + r() * 44 : W - 56 + r() * 44, y = r() * H;
      g.save(); g.translate(x, y); g.rotate(r() * 6.283); g.fillStyle = ["#b8622c", "#d08a3a", "#7a4a2a"][i % 3]; g.beginPath(); g.ellipse(0, 0, 5 + r() * 5, 2 + r() * 3, 0, 0, 7); g.fill(); g.restore();
    }
    // drains: iron grates set into the gutter at both kerbs
    for (const dx of [22, W - 118]) for (const dy of [340, 820, 1310, 1780]) {
      g.fillStyle = "#54505f"; g.fillRect(dx, dy, 96, 58);
      g.fillStyle = "#12101a"; g.fillRect(dx + 6, dy + 6, 84, 46);
      for (let k = 0; k < 6; k++) { g.fillStyle = "#3d3a47"; g.fillRect(dx + 12 + k * 13, dy + 12, 6, 34); }
      g.fillStyle = "#1b1822"; g.fillRect(dx, dy, 96, 4); g.fillRect(dx, dy + 54, 96, 4); g.fillRect(dx, dy, 4, 58); g.fillRect(dx + 92, dy, 4, 58);
    }
    // warm light pooling across the wet tarmac near the viewer
    const pool = g.createRadialGradient(W * 0.5, H * 0.82, 20, W * 0.5, H * 0.82, W * 0.55);
    pool.addColorStop(0, "rgba(255,196,128,0.18)"); pool.addColorStop(1, "rgba(255,196,128,0)");
    g.fillStyle = pool; g.fillRect(0, H * 0.5, W, H * 0.5);
  }, 16);
}

/** Round 9 graded dusk lawn, round 10 sunset palette: blade grain, mowing bands along the street, olive shade and
 *  warm ochre lit patches, kerb shade and a dark patch at every tree base (positions are painted into the grass so
 *  nothing clips the slope). The warm sunlight itself is laid on top from the sun side by sunWashTexture. */
function lawnTexture(shadows: Array<[number, number, number]>): THREE.CanvasTexture {
  const W = 2048, H = 2048, r = rng(909);
  return tex(`lawn`, W, H, (g) => {
    // Round 11: graded dusk lawn: contour-following mowing bands, grass tufts, clover and dry patches, kerb dirt,
    // blade grain, dark ground at every tree base and kerb shade.
    // sunset olive base across the lawn: deep olive shade at the kerb (x=0), warm olive-ochre mid tones toward the gardens, shaded again far out
    const base = g.createLinearGradient(0, 0, W, 0);
    base.addColorStop(0, "#242b1b"); base.addColorStop(0.07, "#2f351e"); base.addColorStop(0.22, "#414424"); base.addColorStop(0.55, "#58532b"); base.addColorStop(0.85, "#6a5f30"); base.addColorStop(1, "#4a4727");
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    // soft value clouds: warm ochre sunlit patches and darker olive shade patches
    for (let i = 0; i < 74; i++) {
      const x = r() * W, y = r() * H, rx = 80 + r() * 230, ry = 150 + r() * 460, rad = Math.max(rx, ry), light = r() > 0.48;
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, rad);
      gr.addColorStop(0, light ? "rgba(214,166,84,0.26)" : "rgba(28,36,20,0.34)"); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.save(); g.translate(x, y); g.scale(rx / rad, ry / rad); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rad, 0, 7); g.fill(); g.restore();
    }
    // Round 12: a green olive glaze over the base keeps the lawn grass-green instead of straw-yellow, and the
    // straight mow lanes are gone; only soft contour-following cuts stay, wider and quieter.
    g.fillStyle = "rgba(56, 88, 40, 0.42)"; g.fillRect(0, 0, W, H);
    // contour-following mowing bands: wide organic curves that follow the hill contour across the lawn width,
    // alternating a faint warm cut and a deeper shaded cut, each with a soft mown edge
    const contour = (x: number, k: number) => (k / 11) * H + Math.sin((x / W) * Math.PI * 2.1 + k * 1.53) * (36 + (k % 3) * 14) + Math.sin((x / W) * Math.PI * 4.6 + k * 2.17) * 14;
    for (let k = 0; k < 11; k++) {
      g.beginPath();
      for (let x = 0; x <= W; x += 32) g.lineTo(x, contour(x, k));
      for (let x = W; x >= 0; x -= 32) g.lineTo(x, contour(x, k + 1));
      g.closePath();
      g.fillStyle = k % 2 === 0 ? (k % 3 === 0 ? "rgba(224,178,96,0.07)" : "rgba(196,158,86,0.05)") : (k % 3 === 0 ? "rgba(20,26,14,0.11)" : "rgba(22,28,16,0.09)");
      g.fill();
      g.beginPath();
      for (let x = 0; x <= W; x += 32) { const y = contour(x, k); if (x === 0) g.moveTo(x, y); else g.lineTo(x, y); }
      g.strokeStyle = "rgba(22,28,16,0.10)"; g.lineWidth = 3; g.stroke();
    }
    // irregular patches: dry straw-brown sun-bleached patches and deep clover-green patches, soft-edged
    for (let i = 0; i < 30; i++) {
      const cx = r() * W, cy = r() * H, rad = 55 + r() * 170, dry = r() > 0.7;
      g.save(); g.translate(cx, cy); g.scale(1, 0.62 + r() * 0.34); g.rotate(r() * 3.14);
      const pr = g.createRadialGradient(0, 0, rad * 0.15, 0, 0, rad);
      pr.addColorStop(0, dry ? "rgba(164,144,82,0.24)" : "rgba(30,62,28,0.5)"); pr.addColorStop(0.65, dry ? "rgba(148,130,76,0.12)" : "rgba(28,54,26,0.24)"); pr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = pr; g.beginPath();
      for (let j = 0; j <= 16; j++) { const th = (j / 16) * Math.PI * 2, rr = rad * (0.74 + 0.26 * Math.sin(th * 3 + i * 1.7)); g.lineTo(Math.cos(th) * rr, Math.sin(th) * rr); }
      g.closePath(); g.fill(); g.restore();
    }
    // blade grain: dense short strokes in olive and grass greens, longer and stronger toward the near edge
    const blades = ["#5c7a3a", "#6f8a42", "#82974a", "#94a252", "#4a6432", "#3d5228", "#7d9146", "#667f3c", "#a3ac5a"];
    for (let i = 0; i < 110000; i++) {
      const x = r() * W, y = r() * H, k = 0.75 + 1.15 * (y / H), len = (3 + r() * 9) * k, ang = -0.35 + r() * 0.7;
      g.strokeStyle = blades[Math.floor(r() * blades.length)]; g.globalAlpha = 0.22 + r() * 0.38; g.lineWidth = 1 + r() * 1.8;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(ang) * len, y - Math.cos(ang) * len); g.stroke();
    }
    g.globalAlpha = 1;
    // grass tufts: fans of curved blades, larger toward the near edge, dark green with sunlit tips
    for (let i = 0; i < 520; i++) {
      const x = r() * W, y = r() * H, sc = 0.55 + 1.6 * (y / H), n = 4 + Math.floor(r() * 5);
      for (let k = 0; k < n; k++) {
        const an = -0.6 + (k / Math.max(1, n - 1)) * 1.2 + (r() - 0.5) * 0.24, len = (9 + r() * 17) * sc;
        const bright = r();
        g.strokeStyle = bright > 0.72 ? "#a9b65c" : bright > 0.45 ? "#728943" : "#344a24";
        g.globalAlpha = 0.42 + r() * 0.32; g.lineWidth = 1.2 + r() * 1.7; g.lineCap = "round";
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.sin(an) * len * 0.5, y - len * 0.62, x + Math.sin(an) * len, y - Math.cos(an) * len); g.stroke();
      }
    }
    g.globalAlpha = 1; g.lineCap = "round";
    // dry tufts, small weeds and bare earth flecks
    for (let i = 0; i < 1400; i++) { const x = r() * W, y = r() * H; g.fillStyle = r() > 0.62 ? "rgba(150,140,84,0.30)" : "rgba(42,58,32,0.42)"; g.fillRect(x, y, 1.6 + r() * 2.8, 1 + r() * 2.2); }
    // small clover and wildflower specks toward the near edge
    for (let i = 0; i < 80; i++) {
      const x = r() * W, y = H * (0.5 + r() * 0.5);
      g.fillStyle = i % 3 === 0 ? "rgba(242,232,186,0.8)" : i % 3 === 1 ? "rgba(232,220,150,0.7)" : "rgba(196,170,210,0.55)";
      g.beginPath(); g.arc(x, y, 1.6 + r() * 2.2, 0, 7); g.fill();
    }
    // worn dirt and gravel where the grass meets the kerb (left edge of the texture)
    const dirt = g.createLinearGradient(0, 0, 46, 0);
    dirt.addColorStop(0, "rgba(64,48,32,0.72)"); dirt.addColorStop(0.5, "rgba(72,56,36,0.34)"); dirt.addColorStop(1, "rgba(72,56,36,0)");
    g.fillStyle = dirt; g.fillRect(0, 0, 46, H);
    for (let i = 0; i < 420; i++) { const x = r() * 54, y = r() * H; g.fillStyle = r() > 0.5 ? "rgba(176,156,124,0.5)" : "rgba(34,26,18,0.5)"; g.fillRect(x, y, 1.4 + r() * 2.4, 1 + r() * 2); }
    // dark ground at every tree base (world positions mapped onto the grass texture): deep olive shade
    for (const [ax, z, rad] of shadows) {
      if (ax > 19.6 || z > 15.5 || z < -45.5) continue;
      const u = Math.max(0, Math.min(1, (ax - 6.35) / 13.65)), v = (16 - z) / 62;
      const x = u * W, y = (1 - v) * H, rx = (rad / 13.65) * W, ry = (rad * 1.4 / 62) * H;
      g.save(); g.translate(x, y); g.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
      const rr = Math.max(rx, ry), sh = g.createRadialGradient(0, 0, 0, 0, 0, rr);
      sh.addColorStop(0, "rgba(10,15,9,0.78)"); sh.addColorStop(0.5, "rgba(12,18,10,0.48)"); sh.addColorStop(1, "rgba(12,18,10,0)");
      g.fillStyle = sh; g.beginPath(); g.arc(0, 0, rr, 0, 7); g.fill(); g.restore();
    }
    // falloff into shade along the kerb
    const kerbShade = g.createLinearGradient(0, 0, 100, 0);
    kerbShade.addColorStop(0, "rgba(8,12,8,0.78)"); kerbShade.addColorStop(0.45, "rgba(10,15,9,0.38)"); kerbShade.addColorStop(1, "rgba(10,15,9,0)");
    g.fillStyle = kerbShade; g.fillRect(0, 0, 100, H);
    // shade at the far end and beyond the gardens, then a gentle warm sunset top light
    const farShade = g.createLinearGradient(0, 0, 0, H);
    farShade.addColorStop(0, "rgba(10,14,9,0.48)"); farShade.addColorStop(0.2, "rgba(10,14,9,0)"); farShade.addColorStop(0.86, "rgba(10,14,9,0)"); farShade.addColorStop(1, "rgba(10,14,9,0.34)");
    g.fillStyle = farShade; g.fillRect(0, 0, W, H);
    const sun = g.createLinearGradient(0, 0, W, 0);
    sun.addColorStop(0, "rgba(255,196,120,0)"); sun.addColorStop(0.7, "rgba(255,190,110,0.05)"); sun.addColorStop(1, "rgba(255,186,104,0.09)");
    g.fillStyle = sun; g.fillRect(0, 0, W, H);
  }, 16);
}

/** Round 10: warm ochre sunlight wash laid over each lawn, coming from the side where the low sun sits in the sky
 *  (the sun is at world +x and high ahead, so the right lawn's outer edge and the left lawn's kerb edge face it).
 *  Additive light so the olive shade stays olive and only the lit grass warms to ochre. */
function sunWashTexture(side: number): THREE.CanvasTexture {
  const W = 256, H = 256;
  return tex(`sunWash${side}`, W, H, (g) => {
    const sunX = side > 0 ? W : 0;
    const gr = g.createRadialGradient(sunX, 0, 10, sunX, 0, W * 1.55);
    gr.addColorStop(0, "rgba(255,196,110,0.16)");
    gr.addColorStop(0.35, "rgba(255,176,88,0.08)");
    gr.addColorStop(0.7, "rgba(255,170,88,0.025)");
    gr.addColorStop(1, "rgba(255,180,104,0)");
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // broad warm light bars slanting in from the sun corner across the grass
    g.globalAlpha = 0.025; g.fillStyle = "#ffd79c";
    for (let i = 0; i < 5; i++) { g.save(); g.translate(sunX, 0); g.rotate((side > 0 ? Math.PI * 0.62 : Math.PI * 0.38) + (i - 2) * 0.13); g.fillRect(0, -9 - i * 3, 330, 16 + i * 4); g.restore(); }
    g.globalAlpha = 1;
    // warm rim from the sunset sky along the far end (top of the texture)
    const top = g.createLinearGradient(0, 0, 0, 110); top.addColorStop(0, "rgba(255,196,120,0.12)"); top.addColorStop(1, "rgba(255,196,120,0)");
    g.fillStyle = top; g.fillRect(0, 0, W, 110);
  }, 4);
}

/** Round 8: painted leaf-clump texture for the trees: bumpy silhouette, ink edge, leaf dabs, sunlit side. */
function leafClumpTexture(variant: number): THREE.CanvasTexture {
  const S = 512, r = rng(700 + variant * 37);
  const pal = [
    { ink: "#122218", deep: "#16331f", dark: "#1f4a2a", mid: "#306b36", light: "#559345", hi: "#9cc75a" },
    { ink: "#14201a", deep: "#18371f", dark: "#234e2c", mid: "#36733a", light: "#639f4c", hi: "#abcf62" },
    { ink: "#101f1c", deep: "#123024", dark: "#1b4630", mid: "#296842", light: "#479757", hi: "#8ecb70" },
    { ink: "#1c2216", deep: "#26391e", dark: "#335528", mid: "#487432", light: "#719f43", hi: "#bdd06a" },
  ][variant % 4];
  // Round 14: a clump is made of LEAVES, not of round dabs: pointed blades in overlapping sprays, each spray dark below
  // and lit on the sun side (upper right), with a ragged leafy outline instead of a smooth ball.
  return tex(`leafClump${variant}`, S, S, (g) => {
    const leaf = (x: number, y: number, len: number, a: number, fill: string, ink = 0) => {
      g.save(); g.translate(x, y); g.rotate(a);
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.34, -len * 0.42, 0, -len); g.quadraticCurveTo(-len * 0.34, -len * 0.42, 0, 0);
      if (ink) { g.strokeStyle = pal.ink; g.lineWidth = ink; g.stroke(); }
      g.fillStyle = fill; g.fill(); g.restore();
    };
    const cx = S / 2, cy = S / 2 + 14;
    // sprays: one in the middle, a ring round it, back to front (top first, so lower ones overlap like shingles)
    const sprays: Array<[number, number, number]> = [[cx, cy, 108]];
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + variant * 0.4; sprays.push([cx + Math.cos(a) * 118 + (r() - 0.5) * 20, cy + Math.sin(a) * 96 + (r() - 0.5) * 20, 64 + r() * 24]); }
    sprays.sort((p1, p2) => p1[1] - p2[1]);
    // the ink silhouette: outward leaves with a thick line, then a closed dark body
    for (const [x, y, rad] of sprays) for (let i = 0; i < 15; i++) { const a = (i / 15) * 6.283 + r() * 0.3; leaf(x + Math.cos(a) * rad * 0.62, y + Math.sin(a) * rad * 0.62, 44 + r() * 20, a + Math.PI / 2, pal.deep, 9); }
    g.fillStyle = pal.deep; for (const [x, y, rad] of sprays) { g.beginPath(); g.arc(x, y, rad * 0.9, 0, 7); g.fill(); }
    for (const [x, y, rad] of sprays) {
      const shade = Math.max(0, Math.min(1, 0.5 + (x - cx) / 460 - (y - cy) / 330)); // how much sun this spray gets
      for (const [tone, count, k] of [[pal.dark, 20, 0.95], [pal.mid, 17, 0.72], [pal.light, 6 + Math.round(shade * 11), 0.55], [pal.hi, Math.round(shade * 10), 0.42]] as const) for (let i = 0; i < count; i++) {
        const a = (i / count) * 6.283 + r() * 0.8, q = rad * k * (0.35 + 0.65 * r()), lift = (1 - k) * rad * 0.55;
        leaf(x + Math.cos(a) * q * 0.8 + lift * 0.45, y + Math.sin(a) * q * 0.72 - lift, 30 + r() * 18, a + Math.PI / 2 + (r() - 0.5) * 0.9, tone, tone === pal.dark ? 2.5 : 0);
      }
    }
    // the whole clump sinks into shade to the lower left and takes the low sun along its upper right edge
    g.globalCompositeOperation = "source-atop";
    const shade = g.createLinearGradient(S * 0.22, S * 0.86, S * 0.7, S * 0.2); shade.addColorStop(0, "rgba(10,20,30,0.62)"); shade.addColorStop(0.5, "rgba(10,20,26,0.12)"); shade.addColorStop(0.78, "rgba(255,190,90,0)"); shade.addColorStop(1, "rgba(255,186,86,0.34)");
    g.fillStyle = shade; g.fillRect(0, 0, S, S); g.globalCompositeOperation = "source-over";
  }, 8);
}

/* ------------------------------------------------------------------ *
 * The street: a hill suburb in several depths
 * ------------------------------------------------------------------ */
export function SuburbanStreet({ layer, scale, time }: Props) {
  const rich = scale > 0.45; // the only thing quality changes here: another tier does not build the whole street again
  const built = useMemo(() => {
    const group = new THREE.Group(), parts: Part[] = [], r = rng(41);
    const add = (geo: THREE.BufferGeometry, colour: string, ink = 0) => parts.push({ geo, colour, ink });

    /* ---- hill ground: kerbs, jointed pavements, mown lawns (the asphalt itself is a textured mesh below) ---- */
    for (const s of [-1, 1]) {
      add(stripGeo(s * 4.3, s * 4.62, 16, -54, 0.07, 28), "#eadfc8");
      add(stripGeo(s * 4.62, s * 4.76, 16, -54, 0.085, 28), INK);
      add(stripGeo(s * 4.62, s * 6.35, 16, -54, 0.06, 28), "#c8b79c");
      add(stripGeo(s * 6.14, s * 6.35, 16, -54, 0.07, 28), "#e6d7bd");
      for (let z = 13; z > -46; z -= 2.6) add(stripGeo(s * 4.64, s * 6.36, z, z - 0.075, 0.078, 1), "#8a7a6a");
      // Round 9: the lawn is one graded grass surface with mowing bands and kerb shade (textured meshes added below);
      // only a narrow shaded verge strip stays here at the kerb edge.
      add(stripGeo(s * 6.35, s * 6.9, 16, -46, 0.032, 28), "#333a22");
      // round 11 kerb detail: joint ticks on the kerb stone course
      for (let z = 13.5; z > -46; z -= 1.6) add(stripGeo(s * 4.3, s * 4.62, z, z - 0.06, 0.078, 1), "#b6a58c");
    }
    // garden paths to the near houses
    const nearLo = [-9.2, -19.6, -30.0], nearRo = [-11.8, -22.2, -32.6];
    for (const s of [-1, 1]) for (const gz of s < 0 ? nearLo : nearRo) {
      add(stripGeo(s * 6.35, s * 9.2, gz + 0.72, gz - 0.72, 0.055, 2), "#d8c8ae");
      add(stripGeo(s * 6.35, s * 9.2, gz + 0.72, gz + 0.66, 0.06, 2), "#8a7a6a");
      add(stripGeo(s * 6.35, s * 9.2, gz - 0.66, gz - 0.72, 0.06, 2), "#8a7a6a");
      for (let j = 0; j < 4; j++) { const xa = s * (6.62 + j * 0.72), xb = s * (6.62 + j * 0.72 + 0.07); add(stripGeo(Math.min(xa, xb), Math.max(xa, xb), gz + 0.66, gz - 0.66, 0.062, 2), "#8a7a6a"); }
      add(stripGeo(s * 6.35, s * 9.2, gz + 0.07, gz - 0.07, 0.063, 2), "#8a7a6a");
    }
    // round 11: foreground flagstone walkways from the kerb into each lawn (jointed slabs, sunlit and shaded edges)
    // round 12: a quiet garden path of fewer, muted stepping stones set in earth with staggered rows, not a white ladder
    for (const [s, wz] of [[-1, 5.4], [1, 1.4]] as const) {
      add(stripGeo(s * 6.36, s * 14.1, wz + 0.88, wz - 0.88, 0.045, 3), "#4a4a2c");
      for (let j = 0; j < 6; j++) {
        const xa = s * (6.5 + j * 1.26), xb = s * (6.5 + j * 1.26 + 1.06), x0 = Math.min(xa, xb), x1 = Math.max(xa, xb);
        const zc = wz + (j % 2 ? 0.11 : -0.1) + (j % 3 === 0 ? 0.04 : -0.03), hw = 0.7 + (j % 3) * 0.05;
        add(stripGeo(x0, x1, zc + hw, zc - hw, 0.055, 3), j % 3 === 0 ? "#6f6a50" : j % 3 === 1 ? "#67624a" : "#777156");
        add(stripGeo(x0, x1, zc + hw, zc + hw - 0.09, 0.062, 3), "#8b8463");
        add(stripGeo(x0, x1, zc - hw + 0.09, zc - hw, 0.062, 3), "#4c4835");
      }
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

    /* ---- trees: layered leaf clumps (textured planes at several depths), darker below, warm rim on the sun side ---- */
    const clumpQuads: Array<{ x: number; y: number; z: number; w: number; h: number; rot: number; v: number; lit: number }> = [];
    const treeShadows: Array<[number, number, number]> = [];
    const addClump = (x: number, y: number, z: number, w: number, h: number, rot: number, v: number, lit = 0.86) => clumpQuads.push({ x, y, z, w, h, rot, v, lit });
    const addTree = (x: number, z: number, s: number, warm = 0) => {
      const base = hill(z), trunk = warm ? "#4a2f20" : "#573824";
      treeShadows.push([Math.abs(x), z, 2.5 * s]);
      add(place(CY(0.24 * s, 0.42 * s, 3.4 * s, 8), x, base + 1.7 * s, z), trunk, 0.085 * s);
      add(place(CY(0.1 * s, 0.16 * s, 1.8 * s, 6), x - 0.42 * s, base + 2.7 * s, z, 0, 0, 0.55), trunk, 0.05 * s);
      add(place(CY(0.1 * s, 0.16 * s, 1.8 * s, 6), x + 0.42 * s, base + 2.7 * s, z, 0, 0, -0.55), trunk, 0.05 * s);
      const clumps: Array<[number, number, number, number, number, number, number]> = [
        [-1.3, 3.5, -0.45, 2.3, 2.0, 0.14, 0], [-0.1, 3.25, -0.7, 2.6, 2.1, -0.08, 1], [1.15, 3.55, -0.5, 2.3, 2.0, 0.18, 0],
        [-0.85, 4.65, 0.15, 2.4, 2.0, -0.18, 1], [0.62, 4.75, 0.2, 2.4, 1.9, 0.1, 2], [0.0, 5.55, 0.35, 2.1, 1.7, 0.05, 3],
        [-1.85, 4.1, -0.2, 1.7, 1.4, 0.3, 2], [1.85, 4.15, -0.15, 1.6, 1.35, -0.25, 1], [-0.6, 5.45, 0.4, 1.8, 1.45, 0.2, 3], [0.75, 5.5, 0.38, 1.65, 1.35, -0.1, 2],
      ];
      for (const [dx, dy, dz, w, h, rot, v] of clumps) addClump(x + dx * s, base + dy * s, z + dz * s, w * s, h * s, rot + Math.sin(x * 1.7 + z) * 0.12, (v + (warm ? 1 : 0)) % 4, 0.5 + 0.5 * smooth(3.2, 5.5, dy) * (0.84 + 0.16 * smooth(-1.6, 1.6, dx))); // low and back clumps stand in the crown's own shade
    };
    for (const [x, z, s, w] of [
      [-6.9, -14.2, 0.8, 0], [6.9, -6.6, 0.8, 0], [-6.9, -24.7, 0.78, 0], [6.9, -17.0, 0.8, 0],
      [-7.0, -35.0, 0.74, 0], [6.9, -27.4, 0.78, 0], [7.0, -37.8, 0.74, 0], [-6.9, -4.0, 0.82, 0],
      [-15.5, -8.5, 1.35, 0], [15.2, -10.5, 1.35, 0], [-16.2, -22.5, 1.3, 0], [16.5, -25.5, 1.3, 0],
      [-15.0, -38.5, 1.25, 0], [15.0, -40.5, 1.2, 0], [-19.5, -48.5, 1.3, 0], [19.5, -49, 1.3, 0], [0.4, -50.5, 1.25, 0],
      // Round 10: the two near warm trees that stood beside the lens without a visible canopy are gone (bare Y trunks).
      // far rows at several depths, closing the block behind the crest
      [-24.5, -34.0, 1.15, 0], [24.5, -36.5, 1.1, 0], [-11.8, -44.5, 1.05, 0], [11.5, -45.5, 1.05, 0],
      [-26.0, -18.0, 1.25, 0], [27.0, -22.0, 1.25, 0], [-4.8, -39.5, 0.95, 0], [5.6, -40.5, 0.95, 0],
    ] as const) addTree(x, z, s, w);
    // near foreground layer at the frame edges: large leaf clumps beside the lens
    {
      const bz = 0.7, by = hill(bz);
      for (const side of [-1, 1]) {
        addClump(side * 7.0, by + 2.6, 0.55, 5.6, 4.8, side * 0.16, side < 0 ? 0 : 2);
        addClump(side * 8.0, by + 4.4, 0.95, 4.8, 4.0, side * -0.14, side < 0 ? 1 : 3);
        addClump(side * 5.9, by + 1.1, 0.35, 3.8, 3.2, side * 0.2, 2);
      }
    }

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
    // foreground picket fence corners close to the lens (near layer at the frame edges)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const pz = 1.9 - i * 0.42, py = hill(pz) + 0.02;
        add(place(B(0.34, 2.3, 0.14), side * 5.55, py + 1.15, pz), "#f7efe0", 0.05);
        add(place(new THREE.ConeGeometry(0.27, 0.42, 4), side * 5.55, py + 2.5, pz, 0, Math.PI / 4, 0), "#f7efe0", 0.045);
      }
      add(place(B(0.13, 0.22, 1.9), side * 5.55, hill(1.0) + 0.92, 1.06), "#f7efe0", 0.04);
    }
    for (const [hx, hz0, hz1, s] of [[-7.9, -10.6, -14.2, 1], [7.9, -8.2, -10.8, 1], [-7.9, -21.2, -24.2, 0.9], [7.9, -25.8, -29.2, 0.95], [-7.9, -35.5, -38.5, 0.9]] as const) {
      for (let z = hz0; z > hz1; z -= 0.85) {
        add(place(SP(1, 0.72 * s, 0.62 * s, 0.7 * s, 10, 8), hx, hill(z) + 0.62 * s, z), (Math.round(z * 3) % 2 ? "#2f5c33" : "#3b6e3c"), 0.085 * s);
        if (rich) add(place(SP(1, 0.4 * s, 0.24 * s, 0.4 * s, 8, 6), hx - 0.1, hill(z) + 1.05 * s, z - 0.2), "#5f9a4a", 0);
      }
    }

    /* ---- street lamps with real light cones and pools ---- */
    const lampLights: Array<[number, number, number]> = [];
    for (const side of [-1, 1]) for (const z of [2, -6, -18, -30, -42]) {
      const by = hill(z), lx = z === 2 ? 6.4 : z === -6 ? 8.2 : 5.1; // the nearest lamps sit at the frame edges, never across the figures (round 14: the second pair hung its globes before two faces)
      add(place(CY(0.11, 0.17, 6.2, 9), side * lx, by + 3.1, z), "#2a2530", 0.075);
      add(place(B(0.62, 0.22, 0.62), side * lx, by + 0.11, z), "#23202a", 0.05);
      add(place(B(1.0, 0.13, 0.13), side * (lx - 0.5), by + 6.14, z), "#2a2530", 0.055);
      add(place(B(0.72, 0.18, 0.46), side * (lx - 0.9), by + 6.03, z), "#2a2530", 0.055);
      add(place(SP(1, 0.32, 0.2, 0.28, 12, 8), side * (lx - 0.9), by + 5.86, z), "#ffe9a8", 0.04);
      lampLights.push([side * (lx - 0.9), by + 5.86, z]);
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
      // grained pole rings and a transformer can on the mid poles
      for (const gy of [1.2, 2.6, 4.0, 5.4, 6.8]) add(place(CY(0.165, 0.2, 0.14, 8), side * 6.2, by + gy, z), "#3f2f24", 0.02);
      if (z === -26 || z === -6) {
        add(place(CY(0.32, 0.32, 0.86, 12), side * 5.86, by + 6.55, z), "#7d818c", 0.06);
        add(place(CY(0.36, 0.36, 0.08, 12), side * 5.86, by + 7.02, z), "#5a5e68", 0.03);
        add(place(CY(0.36, 0.36, 0.08, 12), side * 5.86, by + 6.08, z), "#5a5e68", 0.03);
        for (const ox of [-0.16, 0.16]) add(place(CY(0.05, 0.07, 0.34, 6), side * 5.86 + ox, by + 7.22, z), "#3a2c22", 0.025);
        add(place(B(0.5, 0.08, 0.08), side * 6.04, by + 6.7, z), "#3a2c22", 0.03);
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
    const cel = celMeshes(parts);
    group.add(cel.ink, ...cel.fills);

    /* ---- road: ONE textured asphalt surface — grain, hairline cracks, tar seams, faded markings, oil stains, gutters, drains and wet sunset light ---- */
    const road = new THREE.Mesh(stripGeo(-4.3, 4.3, 16, -54, 0.004, 40), new THREE.MeshBasicMaterial({ map: roadTexture(), side: THREE.DoubleSide, toneMapped: false }));
    road.renderOrder = -2; group.add(road);

    /* ---- lawns: graded dusk grass (olive shade, warm ochre light, mowing bands, blade grain, tree-base shade) with a
       warm sunlight wash from the sun side of the sky ---- */
    const lawnMat = new THREE.MeshBasicMaterial({ map: lawnTexture(treeShadows), side: THREE.DoubleSide, toneMapped: false });
    for (const s of [-1, 1]) {
      const lawn = new THREE.Mesh(stripGeo(s * 6.35, s * 20, 16, -46, 0.02, 44), lawnMat);
      lawn.renderOrder = -2; group.add(lawn);
      const wash = new THREE.Mesh(stripGeo(s * 6.35, s * 20, 16, -46, 0.028, 44), new THREE.MeshBasicMaterial({ map: sunWashTexture(s), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }));
      wash.renderOrder = -1; group.add(wash);
    }

    /* ---- tree canopies: painted leaf clumps merged per texture variant ---- */
    const byClump = new Map<number, THREE.BufferGeometry[]>();
    for (const q of clumpQuads) {
      const pg = new THREE.PlaneGeometry(q.w, q.h);
      place(pg, q.x, q.y, q.z, 0, 0, q.rot);
      pg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(pg.attributes.position.count * 3).map((_, i) => q.lit * (i % 3 === 2 ? 0.94 + 0.12 * (1 - q.lit) : 1)), 3));
      const a = byClump.get(q.v) ?? []; a.push(pg); byClump.set(q.v, a);
    }
    byClump.forEach((gs, v) => {
      const geo = mergeGeometries(gs)!; gs.forEach((g) => g.dispose());
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: leafClumpTexture(v), vertexColors: true, transparent: true, depthWrite: false, alphaTest: 0.04, toneMapped: false }));
      m.renderOrder = -1; m.frustumCulled = false; group.add(m);
    });

    /* ---- drifting dusk dust motes between the camera and the street ---- */
    const dn = 140, dpos = new Float32Array(dn * 3), dseed = new Float32Array(dn);
    for (let i = 0; i < dn; i++) { dpos.set([(r() - 0.5) * 34, r() * 15 - 1, -34 + r() * 38], i * 3); dseed[i] = r(); }
    const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute("position", new THREE.BufferAttribute(dpos, 3)); dgeo.setAttribute("aSeed", new THREE.BufferAttribute(dseed, 1));
    const dust = new THREE.Points(dgeo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: time, uColor: { value: new THREE.Color("#ffe0a6") } },
      vertexShader: `attribute float aSeed; uniform float uTime; varying float vA;
        void main(){ vec3 p = position; p.x += sin(uTime * 0.22 + aSeed * 19.0) * 1.8; p.y += sin(uTime * 0.3 + aSeed * 13.0) * 0.8 + mod(uTime * 0.12 * (0.4 + aSeed), 2.0); p.z += cos(uTime * 0.18 + aSeed * 7.0) * 1.2;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); vA = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * 1.3 + aSeed * 31.0));
          gl_PointSize = (26.0 + aSeed * 30.0) / max(4.0, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(uColor, a * a * vA * 0.55);${OUT} }`,
    }));
    dust.frustumCulled = false; dust.renderOrder = 3; group.add(dust);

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
      fragmentShader: `uniform float uTime; varying vec2 vUv; void main(){ float a = pow(vUv.y, 1.6) * (0.55 + 0.2 * sin(vUv.y * 9.0 + uTime * 0.8 + vUv.x * 6.28)) * 0.30; gl_FragColor = vec4(1.0, 0.8, 0.48, a); }`,
    }));
    cones.renderOrder = 3; cones.frustumCulled = false; group.add(cones);
    coneGeos.forEach((g) => g.dispose());

    const haloMat = (size: number, alpha: number, color: string) => new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uSize: { value: size }, uAlpha: { value: alpha }, uColor: { value: new THREE.Color(color) } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uSize, uAlpha; uniform vec3 uColor; varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 2.2) * uAlpha; gl_FragColor = vec4(uColor, a);${OUT} }`,
    });
    const hg = new THREE.PlaneGeometry(1, 1), halo = new THREE.InstancedMesh(hg, haloMat(1, 0.78, "#ffd98a"), lampLights.length);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), qd = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    lampLights.forEach(([lx, ly, lz], i) => { M.compose(new THREE.Vector3(lx, ly + 0.05, lz + 0.3), q, new THREE.Vector3(6.8, 6.8, 1)); halo.setMatrixAt(i, M); });
    halo.frustumCulled = false; halo.renderOrder = 3; group.add(halo);
    const pool = new THREE.InstancedMesh(hg, haloMat(1, 0.44, "#ffcf7a"), lampLights.length);
    lampLights.forEach(([lx, , lz], i) => { M.compose(new THREE.Vector3(lx, hill(lz) + 0.085, lz), qd, new THREE.Vector3(6.4, 5.2, 1)); pool.setMatrixAt(i, M); });
    pool.frustumCulled = false; pool.renderOrder = 1; group.add(pool);
    void one;

    /* ---- soft cool shadows on the ground under the parked cars (tree-base shade lives in the lawn texture) ---- */
    const shGeos: THREE.BufferGeometry[] = [];
    for (const [sx, sz, sr] of [[3.0, -19.5, 2.4], [-3.0, -26.5, 2.4], [3.05, -33.5, 2.4]] as const) {
      const cg = new THREE.CircleGeometry(1, 18); place(cg, sx, hill(sz) + 0.045, sz, -Math.PI / 2, 0, 0); cg.scale(sr, sr * 0.52, 1); shGeos.push(cg);
    }
    const sh = new THREE.Mesh(mergeGeometries(shGeos)!, new THREE.MeshBasicMaterial({ color: "#181a24", transparent: true, opacity: 0.3, depthWrite: false }));
    shGeos.forEach((g) => g.dispose()); sh.renderOrder = 0; group.add(sh);
    void layer;
    return group;
  }, [layer, rich, time]);
  useEffect(() => () => disposeGroup(built), [built]);
  return <primitive object={built} />;
}

/* ------------------------------------------------------------------ *
 * The characters: Huey, Riley and Granddad cut out of the owner's reference art (u08), held in
 * the near layer as textured planes with a cel ink outline, warm sunset rim light, cool shade,
 * contact shadows on the street and their own parallax sway.
 * ------------------------------------------------------------------ */
type CastKey = "huey" | "riley" | "granddad";
const CAST: Record<CastKey, { url: string; aspect: number; height: number; x: number; z: number; order: number; phase: number; sun: number; frac: number; foot: number }> = {
  // Round 10 placement: whole figures (native-resolution full-body cut-outs, 1024 x 1624) standing on the ground:
  // height is the visible figure height (afro/hair to shoe soles), frac is the art height as a fraction of the
  // texture, foot is the transparent gap below the shoe soles. Huey and Granddad stand at the road shoulder near
  // the crest (z -8.6), Riley a little higher on the crest above the road (z -10.8); the round 9 guard still reads
  // height 6.0-6.6, |x| <= 4.2 and spacing >= 3.6 from these lines.
  granddad: { url: granddadUrl, aspect: 1024 / 1624, height: 6.2, x: 4.2, z: -9.2, order: 8, phase: 0.7, sun: 0.85, frac: 0.9692, foot: 0.0185 },
  riley: { url: rileyUrl, aspect: 1024 / 1624, height: 6.05, x: 0.2, z: -11.2, order: 12, phase: 1.9, sun: 0.9, frac: 0.9649, foot: 0.0234 },
  huey: { url: hueyUrl, aspect: 1024 / 1624, height: 6.05, x: -4.0, z: -9.2, order: 16, phase: 0.0, sun: 1.0, frac: 0.9489, foot: 0.0197 },
};
const CAST_ORDER: CastKey[] = ["granddad", "riley", "huey"];
const CUT_PAD = 1.09;

/**
 * Round 14: the figures have a body. From the cut-out itself a relief is measured: the further a point lies from the
 * outline, the further it comes forward, so a head is a round head, an arm a thin arm. It bends the plane toward the
 * viewer (they turn and it shows), gives every point a direction the evening light can fall on, and is kept in one small
 * picture together with the ink outline: two reads a pixel where the flat cut-out needed fourteen.
 * rg = surface direction, b = how far forward, a = ink outline and body.
 */
const RELIEF_W = 128, RELIEF_H = 203;
const GRID_W = 56, GRID_H = 88;
const THICK = 0.62;
/**
 * Round 15: each figure is a real 3D volume built from its reference photo, not a bent picture.
 *
 * The photo still draws the outline and every colour ("the photo wins"): the front shell samples the photo and cuts
 * its silhouette from the photo's own alpha. What is new is the body behind it: the grid of the front shell is pushed
 * out from a height field measured on the photo (distance from the outline: a head is a round head, an arm a thin
 * arm), the same grid sits again at the back as an ink-dark shell, and the outline between them is closed with an ink
 * skirt, so the figure has thickness and real normals. From any angle the evening light falls on true faces, the
 * near side occludes the far one, and turning the camera shows the figure's side.
 */
function measureRelief(img: CanvasImageSource): { bump: Float32Array; inside: Uint8Array; W: number; H: number } {
  const W = RELIEF_W, H = RELIEF_H, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d", { willReadFrequently: true })!, iw = W / CUT_PAD, ih = H / CUT_PAD;
  g.drawImage(img, (W - iw) / 2, (H - ih) / 2, iw, ih);
  const px = g.getImageData(0, 0, W, H).data, n = W * H, inside = new Uint8Array(n), dist = new Float32Array(n);
  for (let i = 0; i < n; i++) { const on = px[i * 4 + 3] > 96; inside[i] = on ? 1 : 0; dist[i] = on ? 1e3 : 0; }
  const sweep = (f: Float32Array) => {
    for (let y = 1; y < H; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; f[i] = Math.min(f[i], f[i - 1] + 1, f[i - W] + 1, f[i - W - 1] + 1.414, f[i - W + 1] + 1.414); }
    for (let y = H - 2; y >= 0; y--) for (let x = W - 2; x > 0; x--) { const i = y * W + x; f[i] = Math.min(f[i], f[i + 1] + 1, f[i + W] + 1, f[i + W + 1] + 1.414, f[i + W - 1] + 1.414); }
  };
  sweep(dist);
  let high = dist.map((d) => Math.sqrt(Math.min(d, 40) / 40)), spare = new Float32Array(n);
  for (let k = 0; k < 5; k++) { for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; spare[i] = (high[i] * 2 + high[i - 1] + high[i + 1] + high[i - W] + high[i + W]) / 6; } [high, spare] = [spare, high]; }
  return { bump: high, inside, W, H };
}
/** Bilinear read of the photo's height and body mask at a padded-plane uv. */
function sampleBody(body: { bump: Float32Array; inside: Uint8Array; W: number; H: number }, u: number, v: number): { h: number; on: number } {
  const { bump, inside, W, H } = body;
  const fu = Math.max(0, Math.min(W - 1.001, ((u - 0.5) * CUT_PAD + 0.5) * W));
  const fv = Math.max(0, Math.min(H - 1.001, (1 - ((v - 0.5) * CUT_PAD + 0.5)) * H));
  const x0 = Math.floor(fu), y0 = Math.floor(fv), tx = fu - x0, ty = fv - y0, k = y0 * W + x0;
  const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
  return {
    h: bump[k] * w00 + bump[k + 1] * w10 + bump[k + W] * w01 + bump[k + W + 1] * w11,
    on: inside[k] * w00 + inside[k + 1] * w10 + inside[k + W] * w01 + inside[k + W + 1] * w11,
  };
}
/** The elevated front and back shells: every grid vertex takes its height from the photo, in the padded frame the photo is drawn in. */
function shapeShells(front: THREE.PlaneGeometry, back: THREE.PlaneGeometry, body: { bump: Float32Array; inside: Uint8Array; W: number; H: number }): void {
  for (const [geo, sign] of [[front, 1], [back, -1]] as const) {
    const pos = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const s = sampleBody(body, uv.getX(i), uv.getY(i)), f = s.on > 0.2 ? s.h : 0;
      pos.setZ(i, sign * 0.02 + f * THICK * 0.92 * (sign > 0 ? 1 : 0.55));
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    if (sign < 0) { // the back faces away: flip its normals so light and shading are right
      const n = geo.attributes.normal as THREE.BufferAttribute;
      for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
      n.needsUpdate = true;
    }
  }
}
/** The ink side of the figure: a wall of quads between the front edge and the back edge wherever the photo's silhouette runs. */
function buildSkirt(body: { bump: Float32Array; inside: Uint8Array; W: number; H: number }, w: number, h: number): THREE.BufferGeometry {
  const GW = GRID_W, GH = GRID_H, { inside, W, H } = body;
  const cell = (c: number, r: number) => {
    if (c < 0 || r < 0 || c >= GW || r >= GH) return false;
    const u = (c + 0.5) / GW, v = (r + 0.5) / GH;
    const x = Math.floor(((u - 0.5) * CUT_PAD + 0.5) * W), y = Math.floor((1 - ((v - 0.5) * CUT_PAD + 0.5)) * H);
    return x >= 0 && x < W && y >= 0 && y < H && inside[y * W + x] === 1;
  };
  const height = (u: number, v: number) => sampleBody(body, u, v).h * THICK * 0.92;
  const pos: number[] = [], idx: number[] = [];
  const quad = (u0: number, v0: number, u1: number, v1: number, outX: number, outY: number) => {
    const x0 = (u0 - 0.5) * w + outX * 0.04, x1 = (u1 - 0.5) * w + outX * 0.04, y0 = (v0 - 0.5) * h + outY * 0.04, y1 = (v1 - 0.5) * h + outY * 0.04;
    // the grid's y runs upward (uv.y 0 is the bottom of the plane): the mask's height was read in the same orientation
    const z0 = 0.02 + height(u0, v0), z1 = 0.02 + height(u1, v1), zb = -0.02 - THICK * 0.55, base = pos.length / 3;
    pos.push(x0, y0, z0, x1, y1, z1, x1, y1, zb, x0, y0, zb);
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  for (let r = 0; r < GH; r++) for (let c = 0; c < GW; c++) {
    if (!cell(c, r)) continue;
    const uL = c / GW, uR = (c + 1) / GW, vB = r / GH, vT = (r + 1) / GH;
    if (!cell(c - 1, r)) quad(uL, vB, uL, vT, -1, 0);
    if (!cell(c + 1, r)) quad(uR, vB, uR, vT, 1, 0);
    if (!cell(c, r - 1)) quad(uL, vB, uR, vB, 0, -1);
    if (!cell(c, r + 1)) quad(uL, vT, uR, vT, 0, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The front: the reference photo on a true 3D surface with real normals; the photo's colours stay, the light only models them. */
function bodyMaterial(url: string, sun: number, onBody: (map: THREE.Texture, body: ReturnType<typeof measureRelief>) => void, front: THREE.PlaneGeometry, back: THREE.PlaneGeometry): { body: THREE.ShaderMaterial; ink: THREE.ShaderMaterial; map: THREE.Texture } {
  const map = new THREE.TextureLoader().load(url, (t) => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
    const im = t.image as HTMLImageElement | ImageBitmap;
    if ((im as HTMLImageElement).naturalWidth || (im as ImageBitmap).width) {
      const body = measureRelief(im);
      shapeShells(front, back, body);
      onBody(t, body);
    }
  });
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  const body = new THREE.ShaderMaterial({
    transparent: true, depthWrite: true, toneMapped: false, side: THREE.FrontSide,
    uniforms: { uMap: { value: map }, uInk: { value: new THREE.Color(INK) }, uRim: { value: new THREE.Color("#ff9a45") }, uSun: { value: sun }, uBreath: { value: 0 }, uRelief: { value: 1 } },
    vertexShader: `uniform float uBreath, uRelief; varying vec2 vUv; varying vec3 vN, vV;
      void main(){ vUv = uv; vec3 p = vec3(position.xy, position.z * uRelief) + normal * (uBreath * 0.045) * smoothstep(0.25, 0.75, uv.y) * smoothstep(0.3, 0.6, uv.x);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vV = mv.xyz; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uInk, uRim; uniform float uSun; varying vec2 vUv; varying vec3 vN, vV;
      void main(){
        vec2 uv = (vUv - 0.5) * ${CUT_PAD.toFixed(2)} + 0.5;
        if (uv.x < 0.006 || uv.x > 0.994 || uv.y < 0.006 || uv.y > 0.994) discard;
        vec4 art = texture2D(uMap, uv); if (art.a < 0.35) discard;
        vec3 N = normalize(vN), V = normalize(-vV);
        // The low sun is behind them to the right; the sky's violet fills the left. True faces take the light.
        float key = max(0.0, dot(N, normalize(vec3(0.62, 0.42, 0.66)))) * 0.62 + 0.38;
        float cool = max(0.0, dot(N, normalize(vec3(-0.7, -0.2, 0.4))));
        vec3 c = art.rgb * mix(vec3(0.62, 0.58, 0.72), vec3(1.12, 1.04, 0.93), key * (0.7 + 0.3 * uSun));
        c = mix(c, c * vec3(0.66, 0.68, 0.98), cool * 0.45);
        float rim = pow(1.0 - max(0.0, dot(N, V)), 2.6);
        c += uRim * rim * (0.16 + 0.3 * max(0.0, dot(N, normalize(vec3(0.5, 0.4, 0.6))))) * uSun;
        c = mix(uInk, c, smoothstep(0.35, 0.72, art.a));
        gl_FragColor = vec4(c, smoothstep(0.32, 0.6, art.a));${OUT}
      }`,
  });
  // Back and side: the cut-out's ink-dark body; the photo's alpha keeps the same outline from behind.
  const ink = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    uniforms: { uMap: { value: map }, uInk: { value: new THREE.Color("#251612") }, uRim: { value: new THREE.Color("#ff9a45") }, uSun: { value: sun } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uInk, uRim; uniform float uSun; varying vec2 vUv; varying vec3 vN;
      void main(){
        vec2 uv = (vUv - 0.5) * ${CUT_PAD.toFixed(2)} + 0.5;
        if (uv.x < 0.006 || uv.x > 0.994 || uv.y < 0.006 || uv.y > 0.994) discard;
        vec4 art = texture2D(uMap, uv); if (art.a < 0.4) discard;
        vec3 N = normalize(vN);
        float key = max(0.0, dot(N, normalize(vec3(0.55, 0.45, 0.7))));
        vec3 own = uInk + art.rgb * 0.14;
        vec3 c = own * (0.55 + 0.9 * key) + uRim * pow(key, 4.0) * 0.28 * uSun;
        gl_FragColor = vec4(c, smoothstep(0.36, 0.64, art.a));${OUT}
      }`,
  });
  return { body, ink, map };
}

/** Just the dark skin of the skirt (no photo: it is the side of the cut-out). */
function skirtMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    uniforms: { uInk: { value: new THREE.Color("#22130f") }, uRim: { value: new THREE.Color("#ff9a45") }, uSun: { value: 0.9 } },
    vertexShader: `varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uInk, uRim; uniform float uSun; varying vec3 vN;
      void main(){ vec3 N = normalize(vN); float key = max(0.0, dot(N, normalize(vec3(0.55, 0.5, 0.65))));
        vec3 c = uInk * (0.5 + 1.0 * key) + uRim * pow(key, 3.0) * 0.3 * uSun;
        gl_FragColor = vec4(c, 1.0);${OUT} }`,
  });
}

/** The figure's shadow on the road: the same silhouette as the photo, stretched toward the viewer by the low sun. */
function castShadowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40,
    uniforms: {},
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vUv; void main(){ vec2 q = (vUv - vec2(0.5, 0.18)) / vec2(0.34, 0.3);
      float a = smoothstep(1.0, 0.05, length(q)); gl_FragColor = vec4(0.055, 0.035, 0.11, a * mix(0.55, 0.10, smoothstep(0.2, 1.0, vUv.y)));${OUT} }`,
  });
}

/* Round 11: no star-sign chip may cover a Boondocks figure. The zodiac and core labels are drei <Html> nodes in the
 * document; in the street world they are not part of the scene. Every 240 ms this hides each sign chip and the LÉLU
 * chip outright while Boondocks is mounted, and hides any other labelled chip (constellation name, body glyph, angle)
 * that would overlap a figure's box on the phone or desktop layout. Visibility is restored on unmount. */
type ChipRect = { x0: number; y0: number; x1: number; y1: number };
const hidChips = new WeakSet<HTMLElement>();
function figureRects(camera: THREE.Camera): ChipRect[] {
  const v = new THREE.Vector3(), out: ChipRect[] = [], w = window.innerWidth, h = window.innerHeight;
  for (const key of CAST_ORDER) {
    const c = CAST[key], base = hill(c.z) + 0.012, hw = c.height * 0.27;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const sx of [-1, 1]) for (const yy of [base + c.height * 0.04, base + c.height * 1.0]) for (const dz of [-0.2, 0.2]) {
      v.set(c.x + sx * hw, yy, c.z + dz).project(camera);
      const px = (v.x * 0.5 + 0.5) * w, py = (1 - (v.y * 0.5 + 0.5)) * h;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    out.push({ x0: x0 - 8, y0: y0 - 8, x1: x1 + 8, y1: y1 + 8 });
  }
  return out;
}
function guardChips(rects: ChipRect[]) {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>("[data-cosmos-chip]"))) {
    const r = el.getBoundingClientRect();
    const chipKind = el.dataset.cosmosChip;
    const overlaps = r.width > 1 && r.height > 1 && rects.some((q) => r.right > q.x0 && r.left < q.x1 && r.bottom > q.y0 && r.top < q.y1);
    const hide = chipKind === "zodiac-sign" || chipKind === "lelu" || overlaps;
    if (hide) { if (!hidChips.has(el)) { el.style.setProperty("visibility", "hidden", "important"); hidChips.add(el); } }
    else if (hidChips.has(el)) { el.style.removeProperty("visibility"); hidChips.delete(el); }
  }
}
function restoreChips() {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>("[data-cosmos-chip]"))) if (hidChips.has(el)) { el.style.removeProperty("visibility"); hidChips.delete(el); }
}

export function BoondocksCharacters({ layer, time }: Props) {
  const camera = useThree((s) => s.camera);
  const built = useMemo(() => {
    const all = new THREE.Group();
    type Person = { root: THREE.Group; baseY: number; phase: number; lean: number; body: THREE.ShaderMaterial };
    const people: Person[] = [];
    for (const key of CAST_ORDER) {
      const c = CAST[key];
      // Round 10: height is the visible figure height. Scale the whole figure so the art (frac of the texture) is
      // that tall, then drop it so the shoe soles (foot fraction above the texture bottom) land on root.y.
      const visH = c.height / c.frac, h = visH * CUT_PAD, w = visH * (1024 / 1624) * CUT_PAD;
      const front = new THREE.PlaneGeometry(w, h, GRID_W, GRID_H);
      const back = new THREE.PlaneGeometry(w, h, GRID_W, GRID_H);
      const group = new THREE.Group();
      const skirt = skirtMaterial();
      const mats = bodyMaterial(c.url, c.sun, (_t, body) => { const m = new THREE.Mesh(buildSkirt(body, w, h), skirt); m.renderOrder = c.order - 2; group.add(m); }, front, back);
      const frontMesh = new THREE.Mesh(front, mats.body), backMesh = new THREE.Mesh(back, mats.ink);
      frontMesh.renderOrder = c.order; backMesh.renderOrder = c.order - 1;
      group.add(frontMesh, backMesh);
      const padSide = h * ((CUT_PAD - 1) / (2 * CUT_PAD));
      const footOff = padSide + h * (c.foot / CUT_PAD);
      group.position.y = h * 0.5 - footOff;
      const root = new THREE.Group();
      root.position.set(c.x, hill(c.z) + 0.012, c.z);
      root.rotation.y = c.x < 0 ? 0.05 : c.x > 0 ? -0.05 : 0;
      root.add(group); all.add(root);
      people.push({ root, baseY: root.position.y, phase: c.phase, lean: root.rotation.y, body: mats.body });
      // the cast shadow lies on the falling street in front of the feet
      const cast = new THREE.PlaneGeometry(1, 1, 1, 24), at = cast.attributes.position as THREE.BufferAttribute, long = 11.5; // a low sun: the first third lies behind the crest from where we look
      for (let i = 0; i < at.count; i++) { const v = at.getY(i) + 0.5, z = c.z + 0.1 + v * long; at.setXYZ(i, c.x + at.getX(i) * w * (1 + 0.22 * v) - v * 2.4, hill(z) + 0.14, z); }
      const thrown = new THREE.Mesh(cast, castShadowMaterial()); thrown.renderOrder = 5; all.add(thrown);
    }
    // Round 10: three soft layered contact shadows on the ground directly under each pair of feet
    const shadowGeos: THREE.BufferGeometry[][] = [[], [], []];
    for (const key of CAST_ORDER) {
      const c = CAST[key], y = hill(c.z) + 0.036, fw = c.height * c.aspect;
      for (const [rxk, rzk, layerIdx] of [[0.32, 0.66, 0], [0.24, 0.50, 1], [0.14, 0.32, 2]] as const) {
        const g = new THREE.CircleGeometry(1, 24);
        g.rotateX(-Math.PI / 2); g.scale(fw * rxk, 1, fw * rzk);
        g.translate(c.x, y, c.z + 0.04); shadowGeos[layerIdx].push(g);
      }
    }
    for (let i = 0; i < shadowGeos.length; i++) {
      const m = new THREE.Mesh(mergeGeometries(shadowGeos[i])!, new THREE.MeshBasicMaterial({ color: "#150e24", transparent: true, opacity: [0.20, 0.24, 0.28][i], depthWrite: false }));
      shadowGeos[i].forEach((g) => g.dispose()); m.renderOrder = 6; all.add(m);
    }
    return { all, people };
  }, [layer]);
  useEffect(() => () => disposeGroup(built.all), [built]);
  useEffect(() => {
    const run = () => guardChips(figureRects(camera));
    const t0 = window.setTimeout(run, 400), iv = window.setInterval(run, 240);
    run();
    return () => { window.clearTimeout(t0); window.clearInterval(iv); restoreChips(); };
  }, [camera]);
  useFrame(() => {
    const t = time.value;
    for (const p of built.people) {
      // They stand, they do not float: the feet stay down, the weight goes from leg to leg, the chest fills, and now and
      // then each looks round to somewhere else and stays with it for a while.
      const look = Math.sin(t * 0.23 + p.phase * 3.1) + 0.6 * Math.sin(t * 0.37 + p.phase * 5.3), turn = p.lean + 0.34 * Math.tanh(look * 1.6);
      p.root.rotation.y = turn; p.root.rotation.z = Math.sin(t * 0.42 + p.phase * 1.3) * 0.010;
      p.body.uniforms.uBreath.value = Math.sin(t * 1.25 + p.phase * 2.0);
    }
  });
  return <primitive object={built.all} />;
}
