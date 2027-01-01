/**
 * The Graffiti cosmos: a canyon of graffiti. The viewer stands inside a corridor of tall painted brick walls that
 * recede on both sides into aerosol haze, to a great wall at the end carrying the LÉLU COSMOS piece high in the
 * readable band of a phone screen. Every wall is a drawn canvas: bricks, layered throw-ups, tags, posters, stickers
 * and running paint. Paste-up boards and broken chips of painted brick hang at several depths over a wet strip of
 * asphalt that catches the colours of the walls. No picture is loaded; the letters are strokes drawn here, the way a
 * throw-up is built (halo, outline, block shadow, fill, shine). Same contract as ElementalLayers.
 */
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng } from "../../../core/worlds/noise";
import { col, OUT, useDispose, type Props } from "./ElementalLayers";
import { num } from "./ElementalLayers";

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

function bricks(g: Pen, x0: number, y0: number, w: number, h: number, r: () => number): void {
  g.fillStyle = "#231a2e"; g.fillRect(x0, y0, w, h);
  for (let y = 0, k = 0; y < h; y += 24, k++) for (let x = k % 2 ? -29 : 0; x < w; x += 58) { const v = r(); g.fillStyle = `hsl(${258 + v * 50} ${16 + v * 12}% ${20 + v * 9}%)`; g.fillRect(x0 + x + 1.5, y0 + y + 1.5, 55, 21); }
  g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip();
  for (let i = 0; i < 22; i++) { const x = x0 + r() * w, len = h * (0.1 + r() * 0.3), s = g.createLinearGradient(0, y0, 0, y0 + len); s.addColorStop(0, "#0a071066"); s.addColorStop(1, "#0a071000"); g.fillStyle = s; g.fillRect(x, y0, 10 + r() * 50, len); }
  g.restore();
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

/** A torn paste-up poster with a motif and a lettered strip, taped on over the brick. */
function poster(g: Pen, x: number, y: number, w: number, h: number, bg: string, ink: string, motif: "crown" | "star" | "eye" | "wave", word: string, r: () => number): void {
  g.save(); g.translate(x + w / 2, y + h / 2); g.rotate((r() - 0.5) * 0.1); g.translate(-w / 2, -h / 2);
  g.fillStyle = "#0c0712aa"; g.fillRect(-6, 7, w + 12, h + 10);
  g.fillStyle = bg; g.beginPath(); g.moveTo(0, 0);
  const n = 7; for (let i = 1; i <= n; i++) g.lineTo((w * i) / n, (r() - 0.5) * 6);
  for (let i = 1; i <= n; i++) g.lineTo(w + (r() - 0.5) * 8, (h * i) / n);
  for (let i = 1; i <= n; i++) g.lineTo(w - (w * i) / n, h + (r() - 0.5) * 6);
  for (let i = 1; i <= n; i++) g.lineTo((r() - 0.5) * 8, h - (h * i) / n);
  g.closePath(); g.fill();
  g.strokeStyle = ink; g.lineWidth = Math.max(2, w * 0.03); g.stroke();
  g.fillStyle = ink; g.strokeStyle = ink;
  const cx = w / 2, cy = h * 0.38, s = Math.min(w, h) * 0.22;
  if (motif === "crown") {
    g.beginPath(); g.moveTo(cx - s, cy + s * 0.6); g.lineTo(cx - s * 1.1, cy - s * 0.5); g.lineTo(cx - s * 0.4, cy + s * 0.05); g.lineTo(cx, cy - s * 0.75); g.lineTo(cx + s * 0.4, cy + s * 0.05); g.lineTo(cx + s * 1.1, cy - s * 0.5); g.lineTo(cx + s, cy + s * 0.6); g.closePath(); g.fill();
    g.fillRect(cx - s, cy + s * 0.72, s * 2, s * 0.2);
  } else if (motif === "star") {
    g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? s * 0.48 : s * 1.08; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.closePath(); g.fill();
  } else if (motif === "eye") {
    g.beginPath(); g.ellipse(cx, cy, s * 1.25, s * 0.78, 0, 0, 7); g.stroke(); g.lineWidth = Math.max(2, w * 0.045);
    g.beginPath(); g.arc(cx, cy, s * 0.5, 0, 7); g.fill(); g.fillStyle = bg; g.beginPath(); g.arc(cx, cy, s * 0.22, 0, 7); g.fill();
  } else {
    g.lineWidth = Math.max(3, w * 0.05); g.beginPath(); g.moveTo(cx - s * 1.2, cy);
    for (let i = 0; i <= 6; i++) g.lineTo(cx - s * 1.2 + (i * s * 2.4) / 6, cy + (i % 2 ? -s * 0.66 : s * 0.66)); g.stroke();
  }
  // Two lines of small writing bars under the motif.
  g.fillStyle = ink; const bw = w * 0.58; g.globalAlpha = 0.85;
  g.fillRect(cx - bw / 2, h * 0.64, bw, Math.max(4, h * 0.035)); g.fillRect(cx - bw * 0.38, h * 0.72, bw * 0.76, Math.max(3, h * 0.028)); g.globalAlpha = 1;
  // A pasted name strip in strokes.
  const sc = (h * 0.17) / 140; g.save(); g.translate(w * 0.07, h * 0.82); g.scale(sc, sc); g.lineWidth = 20; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = ink;
  for (const c of word) { g.stroke(new Path2D(STROKES[c] ?? STROKES.O)); g.translate(92, 0); } g.restore();
  // Tape at two corners.
  g.globalAlpha = 0.5; g.fillStyle = "#fff8e0"; g.fillRect(-w * 0.05, -h * 0.015, w * 0.28, h * 0.045); g.fillRect(w * 0.78, h * 0.965, w * 0.26, h * 0.045); g.globalAlpha = 1;
  g.restore();
}

/** A round or square name sticker slapped on the brick. */
function sticker(g: Pen, x: number, y: number, size: number, bg: string, ink: string, letter: string, round: boolean, r: () => number): void {
  g.save(); g.translate(x, y); g.rotate((r() - 0.5) * 0.55);
  const half = size / 2, shape = (dx: number, dy: number) => { g.beginPath(); if (round) g.arc(dx, dy, half, 0, 7); else g.roundRect(dx - half, dy - half, size, size, size * 0.24); };
  g.fillStyle = "#0c0712bb"; shape(3, 4); g.fill();
  g.fillStyle = bg; shape(0, 0); g.fill();
  g.strokeStyle = ink; g.lineWidth = Math.max(2, size * 0.07); g.beginPath(); if (round) g.arc(0, 0, half * 0.78, 0, 7); else g.roundRect(-half * 0.78, -half * 0.78, size * 0.78, size * 0.78, size * 0.16); g.stroke();
  g.save(); g.translate(0, size * 0.02); g.scale((size * 0.52) / 140, (size * 0.52) / 140); g.translate(-50, -70); g.lineWidth = 18; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = ink; g.stroke(new Path2D(STROKES[letter] ?? STROKES.O)); g.restore();
  g.restore();
}

const VIOLET = "#7a3cff", LIME = "#b9ff4a", ORANGE = "#ff8a2e", BLUE = "#2f7bff";
void BLUE;

/** The end wall: a tall sheet (1024 x 2048) with the big LÉLU COSMOS piece high in the readable band, then more pieces, posters, tags, stickers and paint below. */
function mainSheet(a: string, b: string, c: string): THREE.CanvasTexture {
  const W = 1024, H = 2048, cv = document.createElement("canvas"), r = rng(47);
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d")!;
  bricks(g, 0, 0, W, H, r);
  const clipped = (x: number, y: number, w: number, h: number, f: () => void) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); f(); g.restore(); };
  clipped(0, 0, W, 1060, () => {
    // A dark sprayed panel behind the big piece, so the letters stand out against the pale paint of the canyon.
    const dk = g.createLinearGradient(0, 0, 0, 1060); dk.addColorStop(0, "#0b0718ee"); dk.addColorStop(0.75, "#130a28dd"); dk.addColorStop(1, "#1a0d2eaa"); g.fillStyle = dk; g.fillRect(0, 0, W, 1060);
    // Round 12: the LÉLU COSMOS piece sits lower on the end wall so its letters always clear the phone's Eagle Eye panel.
    splash(g, 220, 400, 250, a, r); splash(g, 820, 400, 240, VIOLET, r); splash(g, 520, 770, 270, b, r); splash(g, 950, 800, 160, c, r); splash(g, 80, 790, 150, b, r); splash(g, 500, 990, 180, ORANGE, r);
    tag(g, "NOVA", 34, 2, 54, "#e9dcff", 0.35); tag(g, "ORBIT", 742, 8, 48, "#e9dcff", 0.4);
    runs(g, 70, 664, 880, b, 10, r);
    piece(g, "LÉLU", 42, 190, 940, 440, [c, a], "#4b1fa8", r);
    runs(g, 80, 680, 860, a, 8, r);
    piece(g, "COSMOS", 46, 716, 932, 196, ["#d8fbff", b], "#123f9e", r);
    runs(g, 90, 926, 850, b, 10, r);
    tag(g, "WILD", 54, 958, 44, c, 0.7); tag(g, "COSMOS", 430, 962, 38, "#e9dcff", 0.65); tag(g, "LÉLU", 790, 958, 42, a, 0.75);
    runs(g, 70, 1010, 880, b, 6, r); runs(g, 120, 1024, 780, a, 5, r);
  });
  clipped(0, 1060, W, H - 1060, () => {
    splash(g, 240, 1190, 240, b, r); splash(g, 820, 1180, 230, c, r); splash(g, 512, 1580, 260, a, r); splash(g, 150, 1780, 200, VIOLET, r); splash(g, 880, 1800, 210, b, r); splash(g, 520, 1980, 200, ORANGE, r);
    piece(g, "NOVA", 64, 1092, 880, 200, [LIME, "#29d17c"], "#0d5a4a", r);
    runs(g, 80, 1310, 860, "#29d17c", 10, r);
    piece(g, "ORBIT", 80, 1340, 850, 190, ["#8ff6ff", VIOLET], "#2a1270", r);
    runs(g, 90, 1545, 840, VIOLET, 10, r);
    poster(g, 62, 1592, 208, 268, "#f7e8c8", "#1b1030", "crown", "LÉLU", r);
    poster(g, 302, 1612, 188, 240, "#ff5fa8", "#1b0a24", "eye", "NOVA", r);
    poster(g, 522, 1588, 210, 272, "#ffe14a", "#20122a", "star", "STAR", r);
    poster(g, 762, 1608, 200, 250, "#2ee6ff", "#0c1a3a", "wave", "ORBIT", r);
    tag(g, "STAR", 80, 1888, 72, "#e9dcff", 0.62); tag(g, "ORBIT", 430, 1882, 78, c, 0.68); tag(g, "NOVA", 770, 1892, 74, a, 0.68);
    sticker(g, 110, 2002, 62, a, "#fff6ea", "L", true, r); sticker(g, 215, 2005, 56, b, "#06121e", "C", false, r); sticker(g, 315, 2000, 58, c, "#1b1020", "O", true, r);
    sticker(g, 430, 2004, 62, VIOLET, "#fff6ea", "S", false, r); sticker(g, 545, 2000, 56, LIME, "#10200e", "N", true, r); sticker(g, 660, 2004, 60, ORANGE, "#2a0e0c", "R", false, r);
    sticker(g, 775, 2002, 58, b, "#06121e", "T", true, r); sticker(g, 885, 2004, 62, a, "#fff6ea", "U", false, r);
    runs(g, 100, 1920, 800, b, 8, r);
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** The side walls: one 2048 x 1024 atlas of four tall skins (512 x 1024 each), each a different stack of pieces, posters, tags and stickers. */
function wallAtlas(a: string, b: string, c: string): THREE.CanvasTexture {
  const W = 2048, H = 1024, cv = document.createElement("canvas"), r = rng(59);
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#231a2e"; g.fillRect(0, 0, W, H);
  const CW = 512;
  const cell = (i: number, f: (ox: number) => void) => { g.save(); g.beginPath(); g.rect(i * CW, 0, CW, H); g.clip(); bricks(g, i * CW, 0, CW, H, r); f(i * CW); g.restore(); };
  // Skin 0: LÉLU over STAR, a paste-up, ORBIT low.
  cell(0, (ox) => {
    splash(g, ox + 150, 130, 190, a, r); splash(g, ox + 380, 130, 180, VIOLET, r); splash(g, ox + 260, 520, 180, b, r); splash(g, ox + 130, 840, 190, c, r);
    piece(g, "LÉLU", ox + 24, 28, 464, 150, [c, a], "#4b1fa8", r); runs(g, ox + 50, 190, 410, a, 7, r);
    piece(g, "STAR", ox + 30, 232, 448, 128, ["#e9ff6a", "#29d17c"], "#0d5a4a", r); runs(g, ox + 50, 372, 410, "#29d17c", 6, r);
    poster(g, ox + 300, 398, 170, 210, "#ffe14a", "#20122a", "star", "COSMOS", r);
    tag(g, "NOVA", ox + 30, 420, 62, "#e9dcff", 0.6); tag(g, "WILD", ox + 40, 610, 58, b, 0.65);
    piece(g, "ORBIT", ox + 26, 690, 456, 128, ["#8ff6ff", VIOLET], "#2a1270", r); runs(g, ox + 50, 832, 410, VIOLET, 8, r);
    sticker(g, ox + 100, 920, 60, a, "#fff6ea", "L", true, r); sticker(g, ox + 200, 936, 54, b, "#06121e", "C", false, r); sticker(g, ox + 300, 918, 58, c, "#1b1020", "O", true, r); sticker(g, ox + 402, 932, 56, VIOLET, "#fff6ea", "S", false, r);
    runs(g, ox + 60, 880, 380, b, 5, r);
  });
  // Skin 1: NOVA, a paste-up, LÉLU, STAR low.
  cell(1, (ox) => {
    splash(g, ox + 360, 140, 190, b, r); splash(g, ox + 120, 170, 180, c, r); splash(g, ox + 250, 560, 190, a, r); splash(g, ox + 390, 830, 170, ORANGE, r);
    piece(g, "NOVA", ox + 26, 34, 458, 156, [LIME, "#29d17c"], "#0d5a4a", r); runs(g, ox + 50, 202, 410, "#29d17c", 7, r);
    poster(g, ox + 40, 240, 178, 218, "#ff5fa8", "#1b0a24", "eye", "LÉLU", r); tag(g, "ORBIT", ox + 230, 290, 62, "#e9dcff", 0.62);
    piece(g, "LÉLU", ox + 26, 472, 458, 146, [c, "#ff6db3"], "#5b1476", r); runs(g, ox + 50, 626, 410, "#ff6db3", 7, r);
    tag(g, "SPRAY", ox + 40, 660, 56, b, 0.7);
    piece(g, "STAR", ox + 30, 742, 446, 132, ["#d8fbff", b], "#123f9e", r); runs(g, ox + 50, 884, 410, b, 7, r);
    sticker(g, ox + 110, 936, 58, VIOLET, "#fff6ea", "R", true, r); sticker(g, ox + 220, 924, 54, c, "#1b1020", "A", false, r); sticker(g, ox + 330, 938, 58, a, "#fff6ea", "N", true, r); sticker(g, ox + 430, 926, 52, LIME, "#10200e", "O", false, r);
  });
  // Skin 2: COSMOS head, ORBIT, paste-up pair, NOVA and LÉLU low.
  cell(2, (ox) => {
    splash(g, ox + 250, 130, 200, VIOLET, r); splash(g, ox + 120, 400, 180, b, r); splash(g, ox + 380, 660, 190, a, r); splash(g, ox + 160, 900, 170, c, r);
    piece(g, "COSMOS", ox + 16, 20, 480, 124, ["#d8fbff", b], "#123f9e", r); runs(g, ox + 40, 154, 430, b, 8, r);
    piece(g, "ORBIT", ox + 26, 196, 456, 140, ["#8ff6ff", VIOLET], "#2a1270", r); runs(g, ox + 50, 348, 410, VIOLET, 7, r);
    poster(g, ox + 36, 392, 180, 226, "#2ee6ff", "#0c1a3a", "wave", "NOVA", r);
    poster(g, ox + 288, 408, 176, 216, "#f7e8c8", "#1b1030", "crown", "LÉLU", r);
    tag(g, "STAR", ox + 40, 640, 60, c, 0.7);
    piece(g, "NOVA", ox + 26, 686, 456, 136, [c, ORANGE], "#8b1a4a", r); runs(g, ox + 50, 832, 410, ORANGE, 7, r);
    piece(g, "LÉLU", ox + 30, 850, 448, 114, [LIME, a], "#4b1fa8", r);
    sticker(g, ox + 120, 984, 50, b, "#06121e", "O", true, r); sticker(g, ox + 220, 984, 50, a, "#fff6ea", "R", false, r); sticker(g, ox + 320, 984, 50, c, "#1b1020", "B", true, r);
  });
  // Skin 3: STAR head, COSMOS, LÉLU mid, paste-up and ORBIT low.
  cell(3, (ox) => {
    splash(g, ox + 170, 150, 190, c, r); splash(g, ox + 380, 200, 180, a, r); splash(g, ox + 250, 520, 200, b, r); splash(g, ox + 390, 860, 180, VIOLET, r);
    piece(g, "STAR", ox + 26, 26, 456, 146, ["#e9ff6a", b], "#0d5a4a", r); runs(g, ox + 50, 180, 410, b, 7, r);
    piece(g, "COSMOS", ox + 16, 222, 480, 118, [c, a], "#4b1fa8", r); runs(g, ox + 40, 350, 430, a, 8, r);
    tag(g, "WILD", ox + 40, 380, 60, "#e9dcff", 0.7);
    piece(g, "LÉLU", ox + 26, 436, 458, 140, [c, "#ff6db3"], "#5b1476", r); runs(g, ox + 50, 584, 410, "#ff6db3", 7, r);
    poster(g, ox + 60, 628, 186, 232, "#f7e8c8", "#1b1030", "eye", "ORBIT", r);
    tag(g, "NOVA", ox + 290, 660, 64, b, 0.65); tag(g, "SPRAY", ox + 290, 760, 56, c, 0.65);
    piece(g, "ORBIT", ox + 30, 872, 450, 126, ["#8ff6ff", VIOLET], "#2a1270", r);
    sticker(g, ox + 100, 1000, 40, a, "#fff6ea", "L", true, r); sticker(g, ox + 210, 1000, 40, c, "#1b1020", "T", false, r); sticker(g, ox + 320, 1000, 40, b, "#06121e", "R", true, r);
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** A slab with a broken outline. `rect` is its part of the sheet: left, foot, width, height, 0 to 1. */
function slab(w: number, h: number, rect: [number, number, number, number], id: number, set: number, r: () => number, biteAmt = 0.06): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [], n = 9, bite = () => (r() ** 2) * Math.min(w, h) * biteAmt;
  for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(-w / 2 + (w * i) / n, -h / 2 + bite()));
  for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(w / 2 - bite(), -h / 2 + (h * i) / n));
  for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(w / 2 - (w * i) / n, h / 2 - bite()));
  for (let i = 0; i < n; i++) pts.push(new THREE.Vector2(-w / 2 + bite(), h / 2 - (h * i) / n));
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 1.0, bevelEnabled: false }), p = g.attributes.position, uv = g.attributes.uv, nor = g.attributes.normal;
  const ids = new Float32Array(p.count).fill(id), sets = new Float32Array(p.count).fill(set), front = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) { uv.setXY(i, rect[0] + (p.getX(i) / w + 0.5) * rect[2], rect[1] + (p.getY(i) / h + 0.5) * rect[3]); front[i] = Math.abs(nor.getZ(i)) > 0.6 ? 1 : 0; }
  g.setAttribute("aId", new THREE.BufferAttribute(ids, 1)); g.setAttribute("aSet", new THREE.BufferAttribute(sets, 1)); g.setAttribute("aFront", new THREE.BufferAttribute(front, 1));
  return g;
}
/** Walls stand still; chips of brick and pasted paper sway in the aerosol air. */
const BOB = "vec3 bob(vec3 p, float id){ float k = step(2.5, id) * (0.22 + 0.42 * step(4.5, id)); return p + vec3(sin(uTime * 0.31 + id * 2.1), sin(uTime * 0.43 + id * 1.7), 0.0) * k; }";

const GROUND_Y = -5.2, WALL_TOP = 29.5, HALF_W = 8.2, END_Z = -36.0;

/** The canyon of painted walls, the paste-up boards and paint chips at depth, and the wet strip of floor below. */
export function GraffitiWall({ layer, scale, time }: Props) {
  const group = useMemo(() => {
    const r = rng(12), a = hex(layer, "color", "#ff4fa3"), b = hex(layer, "color2", "#2ee6ff"), c = hex(layer, "color3", "#ffe14a"), violet = hex(layer, "violet", VIOLET), lime = hex(layer, "lime", LIME), haze = new THREE.Color("#171030");
    const all = new THREE.Group();
    const parts: THREE.BufferGeometry[] = [];
    const put = (g: THREE.BufferGeometry, x: number, y: number, z: number, ry: number, rz = 0) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz)), new THREE.Vector3(1, 1, 1))); parts.push(g); };
    const wallH = WALL_TOP - GROUND_Y, wallMid = (WALL_TOP + GROUND_Y) / 2;

    // ---- The great end wall: LÉLU COSMOS high on a tall painted brick face, more pieces and pasted paper beneath.
    put(slab(HALF_W * 2 + 0.4, wallH, [0, 0, 1, 1], 2, 1, r, 0.012), 0, wallMid, END_Z, 0);

    // ---- Two towering rows of painted walls receding down the corridor, each segment a different painted skin and height.
    const skinsL = [0, 1, 2, 3, 1, 0], skinsR = [2, 3, 0, 1, 3, 2];
    const topsL = [31.0, 32.4, 30.2, 33.0, 31.6, 30.6], topsR = [32.2, 30.4, 33.0, 31.2, 32.6, 30.8];
    const jogL = [8.2, 8.5, 8.15, 8.6, 8.25, 8.45], jogR = [8.2, 8.45, 8.15, 8.55, 8.25, 8.4];
    const SEG = 11;
    for (let i = 0; i < 6; i++) {
      const zc = 24.5 - i * SEG, topL = topsL[i], topR = topsR[i], hL = topL - GROUND_Y, hR = topR - GROUND_Y;
      const lx = jogL[i], rx = jogR[i], skL = skinsL[i], skR = skinsR[i];
      put(slab(SEG, hL, [skL * 0.25, 0, 0.25, 1], 0, 0, r, 0.012), -lx, (topL + GROUND_Y) / 2, zc, Math.PI / 2);
      put(slab(SEG, hR, [skR * 0.25, 0, 0.25, 1], 0, 0, r, 0.012), rx, (topR + GROUND_Y) / 2, zc, -Math.PI / 2);
    }

    // ---- Paste-up boards and torn panels that stand out from the walls at middle depths, so the graffiti has layers in front of layers.
    const boards: Array<{ x: number; y: number; z: number; w: number; h: number; ry: number; skin: number }> = [
      { x: -6.9, y: 13.5, z: -9.5, w: 3.6, h: 7.4, ry: 0.34, skin: 2 },
      { x: 6.9, y: 19.5, z: -14.5, w: 3.4, h: 6.6, ry: -0.34, skin: 0 },
      { x: -6.9, y: 20.5, z: -22.5, w: 3.5, h: 6.8, ry: 0.32, skin: 3 },
      { x: 6.9, y: 11.5, z: -27.0, w: 3.4, h: 7.0, ry: -0.3, skin: 1 },
      { x: -6.6, y: 26.0, z: -4.0, w: 3.0, h: 4.6, ry: 0.42, skin: 1 },
      { x: 6.6, y: 27.0, z: -6.0, w: 3.0, h: 4.4, ry: -0.42, skin: 3 },
    ];
    boards.forEach((bd, i) => put(slab(bd.w, bd.h, [bd.skin * 0.25, 0.04, 0.25, 0.92], 3 + i, 0, r, 0.04), bd.x, bd.y, bd.z, bd.ry, (i % 2 ? 1 : -1) * 0.03));

    // ---- Chips of painted brick and torn poster that broke off and hang in the corridor air, near the lens and far away.
    for (let i = 0; i < 18; i++) {
      const s = 0.55 + r() ** 2 * 2.1, side = i % 2 ? 1 : -1, near = i % 3 === 0, sk = i % 4, tall = r() > 0.55;
      const w = tall ? s * 0.8 : s * (1 + r()), h = tall ? s * 1.5 : s;
      put(slab(w, h, [sk * 0.25 + 0.02 + r() * 0.06, 0.05 + r() * 0.6, 0.16, 0.2 + r() * 0.12], 4 + i, 0, r, 0.05),
        near ? side * (2.6 + r() * 3.4) : side * (3.4 + r() * 3.2),
        near ? 3 + r() * 18 : 8 + r() * 18,
        near ? 8 + r() * 20 : -33 + r() * 26, (r() - 0.5) * 1.5, (r() - 0.5) * 1.3);
    }

    const paint = new THREE.Mesh(mergeGeometries(parts)!, new THREE.ShaderMaterial({
      uniforms: { uTime: time, uAtlas: { value: wallAtlas(a, b, c) }, uMain: { value: mainSheet(a, b, c) }, uLamp: col(layer, "lamp", "#ffd9a0"), uNeon: { value: new THREE.Color(a) }, uCyan: { value: new THREE.Color(b) }, uGold: { value: new THREE.Color(c) }, uHaze: { value: haze } },
      vertexShader: `attribute float aId, aSet, aFront; uniform float uTime; varying vec2 vUv; varying vec3 vN, vP; varying float vSet, vFront; ${BOB}
        void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec3 p = bob(position, aId); vP = p; vSet = aSet; vFront = aFront; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform sampler2D uAtlas, uMain; uniform float uTime; uniform vec3 uLamp, uNeon, uCyan, uGold, uHaze; varying vec2 vUv; varying vec3 vN, vP; varying float vSet, vFront;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        void main(){ vec3 N = normalize(vN); float dist = length(cameraPosition - vP);
          // An elevated train goes by: its light runs along the canyon and the wet paint answers.
          float run = mod(uTime * 11.0, 170.0) - 70.0, lamp = exp(-pow((vP.x - run) * 0.1, 2.0));
          vec3 c;
          if (vFront > 0.5) {
            vec3 t = vSet > 0.5 ? texture2D(uMain, vUv).rgb : texture2D(uAtlas, vUv).rgb;
            float lum = dot(t, vec3(0.3, 0.6, 0.1));
            // A touch of contrast so the night keeps its shadows under all that colour.
            c = t * (0.9 + 0.16 * t);
            c += uLamp * lamp * (0.05 + lum * 0.5);
            // Neon washes in from both sides: pink and violet on the left wall, cyan and lime on the right, gold on the end wall's heart.
            if (vSet > 0.5) {
              float heart = exp(-pow(vP.x * 0.14, 2.0)) * smoothstep(4.0, 14.0, vP.y);
              c += mix(uNeon, uCyan, smoothstep(7.0, -7.0, vP.x)) * 0.07 * smoothstep(2.0, 16.0, vP.y);
              c += uGold * heart * (0.1 + 0.07 * sin(uTime * 1.3 + vP.y * 0.4));
            } else {
              vec3 wash = mix(uNeon, uCyan, smoothstep(0.0, 1.0, vP.x));
              c += wash * 0.09 * (0.75 + 0.25 * sin(vP.y * 0.6 + vP.z * 0.4 + uTime * 1.4));
              c += wash * 0.045 * (1.0 - smoothstep(0.0, 26.0, vP.y));
            }
            c *= 0.92 + 0.08 * h(floor(vP.xy * 5.0) + floor(vP.z * 5.0));
            c *= 0.82 + 0.18 * smoothstep(-4.0, 6.0, vP.y);
          } else {
            float grit = h(floor(vP.xy * 7.0) + floor(vP.z * 7.0));
            c = mix(vec3(0.05, 0.035, 0.075), vec3(0.17, 0.12, 0.2), grit) * (0.7 + 0.8 * max(0.0, N.y));
            c += uNeon * 0.16 * max(0.0, -N.x) + uCyan * 0.18 * max(0.0, N.x) + uLamp * lamp * 0.12 + uCyan * 0.08 * max(0.0, -N.z);
          }
          c = mix(c, uHaze, smoothstep(54.0, 130.0, dist) * 0.46);
          gl_FragColor = vec4(c, 1.0);${OUT}}`,
    }));
    paint.frustumCulled = false;
    all.add(paint);

    // ---- The wet strip of asphalt between the walls, holding the colours of the paint above it.
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.ShaderMaterial({
        uniforms: { uTime: time, uPink: { value: new THREE.Color(a) }, uCyan: { value: new THREE.Color(b) }, uGold: { value: new THREE.Color(c) }, uViolet: { value: new THREE.Color(violet) }, uLime: { value: new THREE.Color(lime) }, uWarm: col(layer, "lamp", "#ffd9a0"), uHaze: { value: haze } },
        vertexShader: `varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
        fragmentShader: `uniform float uTime; uniform vec3 uPink, uCyan, uGold, uViolet, uLime, uWarm, uHaze; varying vec3 vP;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
          float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
          void main(){
            float wet = 0.36 + 0.64 * smoothstep(0.3, 0.78, n(vP.xz * 0.1) * 0.55 + n(vP.xz * 0.42) * 0.45);
            vec3 base = mix(vec3(0.022, 0.02, 0.045), vec3(0.065, 0.055, 0.1), n(vP.xz * 0.6));
            base += vec3(0.14, 0.16, 0.26) * (n(vP.xz * 7.0) - 0.5) * 0.12;
            float wob = sin(vP.z * 0.5 + uTime * 1.1 + sin(vP.x * 0.8) * 1.5) * 0.5 + sin(vP.z * 1.27 - uTime * 1.8) * 0.16;
            // Paint from the left wall (pink, violet) and the right wall (cyan, lime) runs in streaks across the wet ground.
            vec3 refl = vec3(0.0);
            refl += uPink * exp(-pow((vP.x + 5.4 + wob * 0.9) * 0.52, 2.0)) * 0.6;
            refl += uViolet * exp(-pow((vP.x + 6.9 + wob * 0.6) * 0.7, 2.0)) * 0.32;
            refl += uCyan * exp(-pow((vP.x - 5.4 - wob * 0.9) * 0.52, 2.0)) * 0.58;
            refl += uLime * exp(-pow((vP.x - 6.9 - wob * 0.5) * 0.7, 2.0)) * 0.2;
            refl += uGold * exp(-pow((vP.x + wob * 1.2) * 0.75, 2.0)) * 0.2;
            // The bright end wall pools its gold and pink at the corridor's far foot.
            refl += mix(uGold, uPink, smoothstep(-3.0, 3.0, vP.x)) * exp(-pow((vP.z + 34.0 - wob * 0.8) * 0.1, 2.0)) * 0.62 * smoothstep(8.5, 3.0, abs(vP.x));
            refl += uWarm * (exp(-pow((vP.x - 4.6) * 0.5, 2.0)) + exp(-pow((vP.x + 4.6) * 0.5, 2.0))) * 0.18;
            float reach = smoothstep(-48.0, -34.0, vP.z) * smoothstep(22.0, 6.0, vP.z);
            vec3 c = base + refl * (0.3 + 0.46 * wet) * reach;
            c += vec3(0.55, 0.62, 0.85) * step(0.99, h(floor(vP.xz * 2.4) + floor(uTime * 0.9))) * wet * 0.5;
            c = mix(c, uHaze, smoothstep(44.0, 100.0, length(cameraPosition - vP)) * 0.85);
            gl_FragColor = vec4(c, 1.0);${OUT}
          }`,
      }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, GROUND_Y, -6);
    all.add(ground);

    // ---- Paint that is still running: a bead goes down, leaves its line, and starts again. On the end wall, both side walls and the paste-up boards.
    const n = Math.round(46 * Math.max(0.6, scale)), geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, -0.5, 0);
    const own = new Float32Array(n * 4), tint = new Float32Array(n * 3), wet = [a, b, c, violet, lime].map((x) => new THREE.Color(x));
    const drips = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      uniforms: { uTime: time }, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 aOwn; attribute vec3 aTint; uniform float uTime; varying vec2 vUv; varying vec4 vO; varying vec3 vC; void main(){ vUv = uv; vO = aOwn; vC = aTint; gl_Position = projectionMatrix * modelViewMatrix * vec4((instanceMatrix * vec4(position, 1.0)).xyz, 1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec4 vO; varying vec3 vC; void main(){ float life = fract(uTime * vO.z + vO.y), head = 1.0 - pow(1.0 - min(1.0, life * 1.5), 2.2), y = (1.0 - vUv.y) * vO.w, d = head * (vO.w - 1.2) + 0.6, x = (vUv.x - 0.5) * 2.0;
        float bead = length(vec2(x, (y - d) * 1.1)), line = step(y, d) * step(abs(x), 0.42 - 0.16 * smoothstep(0.0, vO.w, y)); if (bead > 0.8 && line < 0.5) discard;
        float shine = smoothstep(0.35, 0.0, length(vec2(x + 0.28, (y - d) * 1.1 + 0.25))) + line * 0.25 * smoothstep(0.2, 0.0, abs(x + 0.18));
        gl_FragColor = vec4(vC * 0.95 + shine * 0.7, smoothstep(1.0, 0.86, life));${OUT}}`,
    }), n);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), qL = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)), qR = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0));
    for (let i = 0; i < n; i++) {
      const w = 0.14 + r() * 0.13, len = 1.9 + r() * 4.2, ci = i % 5, kind = i % 4;
      let x: number, y: number, z: number, rot = q;
      if (kind === 0 || i % 6 === 0) { // end wall
        x = (r() - 0.5) * 13.6; y = 9.6 + r() * 18.6; z = END_Z + 1.02; rot = q;
      } else if (i % 2) { // left wall front face at x = -7.2 (or boards)
        x = -(HALF_W - 1.05) + (r() - 0.5) * 0.2; y = 6 + r() * 20; z = -2 - r() * 31; rot = qL;
      } else { // right wall
        x = (HALF_W - 1.05) + (r() - 0.5) * 0.2; y = 6 + r() * 20; z = -2 - r() * 31; rot = qR;
      }
      M.compose(new THREE.Vector3(x, y, z), rot, new THREE.Vector3(w, len, 1));
      drips.setMatrixAt(i, M); own.set([r(), r(), 0.03 + r() * 0.055, len / w], i * 4);
      const t = wet[Math.abs(ci - 1) % wet.length]; tint.set([t.r, t.g, t.b], i * 3);
    }
    geo.setAttribute("aOwn", new THREE.InstancedBufferAttribute(own, 4)); geo.setAttribute("aTint", new THREE.InstancedBufferAttribute(tint, 3));
    paint.frustumCulled = ground.frustumCulled = drips.frustumCulled = false; drips.renderOrder = 1;
    all.add(drips);
    return { all, paint, drips, disposables: [ground] };
  }, [layer, scale, time]);
  useEffect(() => () => {
    group.paint.geometry.dispose();
    const mat = group.paint.material as THREE.ShaderMaterial;
    (mat.uniforms.uAtlas.value as THREE.Texture).dispose(); (mat.uniforms.uMain.value as THREE.Texture).dispose(); mat.dispose();
    group.disposables.forEach((m) => { m.geometry.dispose(); (m.material as THREE.Material).dispose(); });
  }, [group]);
  useDispose(group.drips);
  return <primitive object={group.all} />;
}

/** What hangs in the air after a can: soft clouds that swell and thin out at several depths in the canyon, and specks of paint that never landed. */
export function Aerosol({ layer, scale, time }: Props) {
  const mesh = useMemo(() => {
    const n = Math.max(60, Math.round(num(layer, "count", 260) * Math.max(0.5, scale))), clouds = 20, r = rng(77), geo = new THREE.PlaneGeometry(1, 1), at = new Float32Array(n * 4), own = new Float32Array(n * 4);
    const tints = [col(layer, "color", "#ff5cab").value, col(layer, "color2", "#2ee6ff").value, col(layer, "color3", "#ffe14a").value];
    for (let i = 0; i < n; i++) {
      const cloud = i < clouds, z = cloud ? -32 + r() * 27 : -34 + r() * 42, t = tints[i % 3];
      at.set([cloud ? (r() - 0.5) * 9.0 : (r() - 0.5) * 2 * Math.max(5, (30 - z) * 0.26), cloud ? 1.0 + r() * 19.0 : -2 + r() * 20, z, cloud ? 4.0 + r() * 4.4 : (z > 8 ? 0.24 + r() * 1.1 : 0.06 + r() ** 3 * 0.26)], i * 4);
      own.set([t.r, t.g, t.b, r()], i * 4);
    }
    geo.setAttribute("aAt", new THREE.InstancedBufferAttribute(at, 4)); geo.setAttribute("aOwn", new THREE.InstancedBufferAttribute(own, 4));
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: time, uOpacity: { value: layer.opacity } },
      vertexShader: `attribute vec4 aAt, aOwn; uniform float uTime; varying vec2 vP; varying vec4 vC; void main(){ float s = aOwn.w * 6.283, big = step(0.5, aAt.w), near = step(0.2, aAt.w) * big, t = uTime * (0.05 + aOwn.w * 0.04) + aOwn.w * 7.0, life = fract(t); vec3 p = aAt.xyz;
        p.x += mix(sin(uTime * 0.4 + s * 5.0) * 0.8, (life - 0.5) * 8.0, big); p.y += mix(mod(uTime * (0.12 + aOwn.w * 0.25) + s * 5.0, 6.5) - 3.2, life * 2.6, big);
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
