/**
 * WHAT THE BEINGS OF A WORLD LOOK LIKE (round 14). Each form has one painter that models its being once, lit from the
 * upper left like the worlds are, into a small picture. AliveLayer then only places these pictures, so a being can have
 * shading, edges and volume and still cost one drawImage.
 *   HUES    how far a being's own colour may stray from its world's accent. An ember is never green, a leaf never teal.
 *   STANDS  the beings that stand on the ground: they get their place from their distance, and a shadow where they touch it.
 */
import type { Form } from "../../../../core/environment/forms";

export const SPRITE = 160, MID = SPRITE / 2, R = 44; // canvas, its middle, and the radius that counts as "size"
export type Pen = CanvasRenderingContext2D;
/** [own hue or null for the world's accent, spread in degrees, saturation %, light %] */
export const HUES: Record<Form, [number | null, number, number, number]> = {
  fluid: [null, 24, 62, 70], branching: [96, 24, 46, 42], petal: [null, 26, 70, 68], crystalline: [null, 22, 70, 80], circuit: [null, 14, 70, 52],
  handdrawn: [null, 150, 66, 46], neutral: [null, 20, 50, 80], molten: [22, 14, 98, 56], code: [null, 12, 90, 62], sprayed: [null, 150, 86, 56],
  plumed: [168, 34, 72, 40], chromed: [212, 10, 14, 66], inked: [32, 17, 74, 50], mirrored: [null, 30, 26, 76],
};
export const STANDS: ReadonlySet<Form> = new Set<Form>(["branching", "petal", "circuit"]);
/** Light that adds to what is behind it. */
export const GLOWS: ReadonlySet<Form> = new Set<Form>(["molten", "code", "crystalline", "neutral"]);

const hsl = (h: number, s: number, l: number, a = 1) => `hsla(${((h % 360) + 360) % 360}, ${s}%, ${Math.max(0, Math.min(100, l))}%, ${a})`;
const path = (g: Pen, fn: () => void) => { g.beginPath(); fn(); };
/** A leaf or petal from (0,0) up to (0,-len), lit on its left half. */
function blade(g: Pen, len: number, wide: number, h: number, s: number, l: number, ink = 0): void {
  const outline = () => { g.moveTo(0, 0); g.bezierCurveTo(wide, -len * 0.25, wide * 0.8, -len * 0.8, 0, -len); g.bezierCurveTo(-wide * 0.8, -len * 0.8, -wide, -len * 0.25, 0, 0); };
  const body = g.createLinearGradient(-wide, -len * 0.7, wide, 0);
  body.addColorStop(0, hsl(h + 8, s, l + 18)); body.addColorStop(0.5, hsl(h, s, l)); body.addColorStop(0.52, hsl(h - 6, s, l - 9)); body.addColorStop(1, hsl(h - 10, s, l - 18));
  g.fillStyle = body; path(g, outline); g.fill();
  if (ink) { g.strokeStyle = "#1a0f0c"; g.lineWidth = ink; g.stroke(); }
  g.strokeStyle = hsl(h - 8, s * 0.8, l - 20, 0.75); g.lineWidth = Math.max(1, wide * 0.1); path(g, () => { g.moveTo(0, 0); g.lineTo(0, -len * 0.92); }); g.stroke();
  g.lineWidth = Math.max(0.7, wide * 0.05);
  for (let i = 1; i < 5; i++) { const y = -len * (0.14 + i * 0.15), w = wide * 0.55 * Math.sin(Math.PI * (0.2 + i * 0.15)); path(g, () => { g.moveTo(0, y); g.lineTo(w, y - len * 0.1); g.moveTo(0, y); g.lineTo(-w, y - len * 0.1); }); g.stroke(); }
}

type Painter = (g: Pen, h: number, s: number, l: number, shape: number) => void;
const PAINT: Record<Form, Painter> = {
  // a jellyfish: a glassy bell with ribs, a bright rim and trailing arms
  fluid: (g, h, s, l) => {
    g.translate(0, -16); g.lineCap = "round";
    for (let i = -4; i <= 4; i++) { const x = i * 7.5, thin = i % 2 === 0; const fade = g.createLinearGradient(0, 4, 0, 78); fade.addColorStop(0, hsl(h, s, l + 6, 0.75)); fade.addColorStop(1, hsl(h, s, l, 0)); g.strokeStyle = fade; g.lineWidth = thin ? 1.6 : 3.6; path(g, () => { g.moveTo(x, 4); g.bezierCurveTo(x + 9, 24, x - 10, 42, x * 0.8 + (i % 3) * 3, thin ? 78 : 54); }); g.stroke(); }
    const bell = g.createRadialGradient(-12, -24, 3, 0, -4, 46); bell.addColorStop(0, hsl(h + 10, s, l + 26, 0.95)); bell.addColorStop(0.45, hsl(h, s, l, 0.55)); bell.addColorStop(0.85, hsl(h - 14, s, l - 24, 0.6)); bell.addColorStop(1, hsl(h, s, l + 16, 0.9));
    g.fillStyle = bell; path(g, () => { g.moveTo(-42, 4); g.bezierCurveTo(-44, -52, 44, -52, 42, 4); for (let i = 5; i >= 0; i--) g.quadraticCurveTo(-42 + i * 14 + 7, 12, -42 + i * 14, 4); }); g.fill();
    g.strokeStyle = hsl(h, s, l + 24, 0.5); g.lineWidth = 1.4; for (const k of [-26, -11, 11, 26]) { path(g, () => { g.moveTo(k * 0.25, -36); g.quadraticCurveTo(k * 1.15, -24, k, 4); }); g.stroke(); }
    g.fillStyle = hsl(h + 40, s, l + 12, 0.5); path(g, () => g.ellipse(0, -12, 13, 9, 0, 0, 7)); g.fill();
    g.fillStyle = "rgba(255,255,255,0.75)"; path(g, () => g.ellipse(-17, -25, 8, 3.4, -0.7, 0, 7)); g.fill();
  },
  // a fern-like shoot: a curved stem, pairs of leaves that get smaller, rooted at the bottom edge of the picture
  branching: (g, h, s, l, shape) => {
    g.translate(0, 66); g.strokeStyle = hsl(h - 46, 34, 27); g.lineCap = "round";
    const at = (t: number): [number, number] => [Math.sin(t * 1.9) * 15 * (shape - 0.3), -128 * t];
    for (let i = 0; i < 12; i++) { const a = at(i / 12), b = at((i + 1) / 12); g.lineWidth = 5.4 * (1 - i / 14); path(g, () => { g.moveTo(...a); g.lineTo(...b); }); g.stroke(); }
    for (let i = 1; i < 8; i++) for (const side of [-1, 1]) { const t = 0.14 + i * 0.105, [x, y] = at(t), k = 1 - i * 0.085; g.save(); g.translate(x, y); g.rotate(side * (1.15 - i * 0.06)); blade(g, 46 * k, 10.5 * k, h + i * 3, s, l + (side < 0 ? 7 : -5) + i * 1.6); g.restore(); }
    const [x, y] = at(0.97); g.translate(x, y); blade(g, 24, 7, h + 20, s, l + 16);
  },
  // a flower on its stem: two leaves, petals seen a little from above (the back ones shorter and darker), a domed middle
  petal: (g, h, s, l, shape) => {
    g.translate(0, 66); const green = 104, n = 5 + Math.round(shape * 3);
    g.strokeStyle = hsl(green, 36, 34); g.lineWidth = 5; g.lineCap = "round"; path(g, () => { g.moveTo(0, 0); g.quadraticCurveTo(-9, -40, 0, -84); }); g.stroke();
    for (const side of [-1, 1]) { g.save(); g.translate(-3, side < 0 ? -18 : -32); g.rotate(side * 1.0); blade(g, 34, 8, green, 38, 40); g.restore(); }
    g.translate(0, -88); g.scale(1, 0.68);
    const petals = Array.from({ length: n }, (_, i) => (i / n) * 6.283 + 0.3).sort((a, b) => Math.sin(a) - Math.sin(b));
    for (const a of petals) { g.save(); g.rotate(a + Math.PI / 2); blade(g, 48, 17, h, s, l + 8 * Math.sin(a) - 4); g.restore(); }
    const eye = g.createRadialGradient(-4, -6, 1, 0, 0, 14); eye.addColorStop(0, "#fff1a8"); eye.addColorStop(0.55, "#eeb13c"); eye.addColorStop(1, "#9a5a18"); g.fillStyle = eye; path(g, () => g.ellipse(0, -3, 13, 13, 0, 0, 7)); g.fill();
  },
  // a six-armed ice star with a cold heart
  crystalline: (g, h, s, l, shape) => {
    const halo = g.createRadialGradient(0, 0, 0, 0, 0, 56); halo.addColorStop(0, hsl(h, s, l + 12, 0.5)); halo.addColorStop(1, hsl(h, s, l, 0)); g.fillStyle = halo; g.fillRect(-60, -60, 120, 120);
    g.lineCap = "round";
    for (let i = 0; i < 6; i++) { g.save(); g.rotate((i * Math.PI) / 3); for (const [lw, c] of [[4.4, hsl(h + 12, s, l - 22, 0.8)], [1.9, hsl(h, 40, 97)]] as const) { g.lineWidth = lw; g.strokeStyle = c; path(g, () => { g.moveTo(0, 0); g.lineTo(0, -46); for (const [y, b] of [[-16, 8 + shape * 6], [-28, 7 + shape * 9], [-38, 5]] as const) { g.moveTo(-b, y - b * 0.7); g.lineTo(0, y); g.lineTo(b, y - b * 0.7); } }); g.stroke(); } g.restore(); }
  },
  // a chip standing on the board: top, two sides, pins, a lit window
  circuit: (g, h, s, l, shape) => {
    g.translate(0, 34); const w = 40 + shape * 10, d = 17, up = 13 + shape * 9;
    g.fillStyle = hsl(46, 46, 62); for (let i = 0; i < 6; i++) { const t = (i + 0.5) / 6; g.fillRect(-w + w * t - 1.8, d * t - 2, 3.6, 10); g.fillRect(w * t - 1.8, d * (1 - t) - 2, 3.6, 10); }
    const quad = (c: string | CanvasGradient, ...q: number[]) => { g.fillStyle = c; path(g, () => { g.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) g.lineTo(q[i], q[i + 1]); g.closePath(); }); g.fill(); };
    quad(hsl(h, 36, 17), -w, -up, 0, d - up, 0, d, -w, 0); quad(hsl(h, 40, 10), 0, d - up, w, -up, w, 0, 0, d);
    const top = g.createLinearGradient(-w, -d, w, d); top.addColorStop(0, hsl(h, 32, 40)); top.addColorStop(1, hsl(h, 38, 20)); quad(top, -w, -up, 0, -d - up, w, -up, 0, d - up);
    quad(hsl(h, s, l + 14), -w * 0.42, -up, 0, -d * 0.42 - up, w * 0.42, -up, 0, d * 0.42 - up);
    g.strokeStyle = hsl(h, s, l + 8, 0.9); g.lineWidth = 1.6; path(g, () => { g.moveTo(-w, -up); g.lineTo(0, d - up); g.lineTo(w, -up); }); g.stroke();
    const glow = g.createRadialGradient(0, -up, 0, 0, -up, 34); glow.addColorStop(0, hsl(h, s, l + 20, 0.55)); glow.addColorStop(1, hsl(h, s, l, 0)); g.fillStyle = glow; g.fillRect(-40, -up - 34, 80, 68);
  },
  // one drawing by a child: star, heart, paper plane or fish; coloured outside its lines, with a pencil shadow
  handdrawn: (g, h, s, l, shape) => {
    const k = Math.min(3, Math.floor(shape * 4)), shapes: Array<Array<[number, number]>> = [
      Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? 18 : 42; return [Math.cos(a) * q, Math.sin(a) * q]; }),
      Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * 6.283; return [2.5 * 16 * Math.sin(a) ** 3, -2.5 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]; }),
      [[-42, 4], [44, -30], [8, 36], [-4, 12], [44, -30], [-4, 12], [-16, 30], [-14, 10]],
      [[-22, 0], [-2, -22], [26, -16], [42, 0], [26, 16], [-2, 22], [-22, 0], [-42, -18], [-40, 18]],
    ];
    const draw = (dx: number, dy: number, wob: number) => path(g, () => { shapes[k].forEach(([x, y], i) => { const X = x + dx + Math.sin(i * 7.1 + wob) * 1.8, Y = y + dy + Math.cos(i * 5.3 + wob) * 1.8; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }); g.closePath(); });
    g.lineJoin = g.lineCap = "round"; g.strokeStyle = "rgba(60,54,74,0.26)"; g.lineWidth = 1.6; g.save(); draw(7, 8, 0); g.clip(); for (let i = -90; i < 90; i += 5) { path(g, () => { g.moveTo(i, 60); g.lineTo(i + 50, -60); }); g.stroke(); } g.restore();
    g.save(); draw(0, 0, 0); g.fillStyle = hsl(h, s, l + 34, 0.55); g.fill(); g.clip(); g.strokeStyle = hsl(h, s, l + 8, 0.75); g.lineWidth = 3.2; for (let i = -90; i < 90; i += 6.5) { path(g, () => { g.moveTo(i, 62); g.lineTo(i + 62, -62); }); g.stroke(); } g.restore();
    g.strokeStyle = hsl(h, s * 0.7, 20, 0.9); g.lineWidth = 2.8; draw(0, 0, 0); g.stroke(); g.lineWidth = 1.5; draw(1, 1, 2.4); g.stroke();
    if (k === 3) { g.fillStyle = "#1c1826"; path(g, () => g.arc(27, -4, 3, 0, 7)); g.fill(); }
  },
  neutral: (g, h, s, l) => { const a = g.createRadialGradient(0, 0, 0, 0, 0, 40); a.addColorStop(0, "#fff"); a.addColorStop(0.15, hsl(h, s, l, 0.8)); a.addColorStop(1, hsl(h, s, l, 0)); g.fillStyle = a; g.fillRect(-44, -44, 88, 88); },
  // a piece of glowing rock: a hot core seen through a broken crust
  molten: (g, h, s, l, shape) => {
    const heat = g.createRadialGradient(0, 0, 4, 0, 0, 62); heat.addColorStop(0, hsl(h + 12, s, l + 14, 0.75)); heat.addColorStop(0.35, hsl(h, s, l, 0.34)); heat.addColorStop(1, hsl(h - 8, s, l, 0)); g.fillStyle = heat; g.fillRect(-66, -66, 132, 132);
    const rock = (k: number) => path(g, () => { for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, q = k * (17 + 7 * Math.sin(i * 2.7 + shape * 9)); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); });
    const core = g.createRadialGradient(-5, -6, 1, 0, 0, 25); core.addColorStop(0, "#fff6cf"); core.addColorStop(0.4, hsl(h + 18, 100, 62)); core.addColorStop(1, hsl(h - 8, 96, 40)); g.fillStyle = core; rock(1); g.fill();
    g.fillStyle = "rgba(52,14,6,0.7)"; for (let i = 0; i < 4; i++) { const a = i * 1.7 + shape * 5; path(g, () => { g.moveTo(Math.cos(a) * 21, Math.sin(a) * 21); g.lineTo(Math.cos(a + 0.8) * 20, Math.sin(a + 0.8) * 20); g.lineTo(Math.cos(a + 0.5) * 9, Math.sin(a + 0.4) * 8); g.closePath(); }); g.fill(); }
  },
  // a glyph with the two before it still fading above
  code: (g, h, s, l, shape) => {
    const glyphs = "01{}<>/=+*#λ", pick = Math.floor(shape * 97); g.textAlign = "center"; g.textBaseline = "middle"; g.font = "700 46px ui-monospace, monospace";
    for (const [i, a] of [[2, 0.14], [1, 0.34]] as const) { g.fillStyle = hsl(h, s, l - 14, a); g.fillText(glyphs[(pick + i * 5) % glyphs.length], 0, 26 - i * 36); }
    g.shadowColor = hsl(h, s, l); g.shadowBlur = 14; g.fillStyle = hsl(h, 60, 90); g.fillText(glyphs[pick % glyphs.length], 0, 26);
  },
  // paint that has just hit the wall: a thick wet body with a lit upper edge, flecks, and runs with a drop at the end
  sprayed: (g, h, s, l, shape) => {
    const blot = (k: number, dx = 0, dy = 0) => path(g, () => { for (let i = 0; i <= 26; i++) { const a = (i / 26) * 6.283, q = k * (25 + 7 * Math.sin(i * 1.9 + shape * 8) + 4 * Math.sin(i * 3.7)); g.lineTo(dx + Math.cos(a) * q, dy - 10 + Math.sin(a) * q * 0.9); } g.closePath(); });
    const mist = g.createRadialGradient(0, -10, 10, 0, -10, 58); mist.addColorStop(0, hsl(h, s, l, 0.5)); mist.addColorStop(1, hsl(h, s, l, 0)); g.fillStyle = mist; g.fillRect(-60, -70, 120, 120);
    const runs = (c: string, dx: number, dy: number, lw: number) => { g.strokeStyle = g.fillStyle = c; g.lineCap = "round"; for (const [x, len] of [[-13, 30 + shape * 16], [2, 52], [15, 22 + shape * 20]] as const) { g.lineWidth = lw; path(g, () => { g.moveTo(x + dx, 0); g.lineTo(x + dx, len * 0.9 + dy); }); g.stroke(); path(g, () => g.ellipse(x + dx, len * 0.9 + dy, lw * 0.78, lw, 0, 0, 7)); g.fill(); } };
    g.fillStyle = "rgba(10,5,18,0.45)"; blot(1, 4, 5); g.fill(); runs("rgba(10,5,18,0.45)", 3, 4, 6);
    runs(hsl(h, s, l - 8), 0, 0, 6);
    const wet = g.createLinearGradient(-20, -40, 16, 20); wet.addColorStop(0, hsl(h + 10, s, l + 16)); wet.addColorStop(0.5, hsl(h, s, l)); wet.addColorStop(1, hsl(h - 10, s, l - 18)); g.fillStyle = wet; blot(1); g.fill();
    for (let i = 0; i < 12; i++) { const a = i * 2.4, q = 40 + ((i * 7) % 5) * 4; path(g, () => g.arc(Math.cos(a) * q, -10 + Math.sin(a) * q * 0.9, 1.4 + (i % 3) * 1.3, 0, 7)); g.fill(); }
    g.strokeStyle = "rgba(255,255,255,0.62)"; g.lineWidth = 3; path(g, () => g.arc(0, -10, 18, -2.7, -1.5)); g.stroke();
  },
  // a moulted feather: curved shaft, loose barbs, down at its foot, one eye
  plumed: (g, h, s, l, shape) => {
    g.lineCap = "round"; const at = (t: number): [number, number] => [Math.sin(t * 2.2) * (12 + shape * 8) - 8, 62 - 118 * t];
    for (let i = 0; i < 64; i++) for (const side of [-1, 1]) { const t = 0.08 + (i / 64) * 0.9, [x, y] = at(t), w = 26 * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.06)) ** 0.7 * (0.82 + 0.18 * Math.sin(i * 2.9)); g.strokeStyle = t < 0.2 ? hsl(h, 20, 78, 0.6) : hsl(h + side * 8 + t * 26, s, l + (side < 0 ? 12 : -7) + (i % 3) * 3, 0.95); g.lineWidth = 1.7; path(g, () => { g.moveTo(x, y); g.quadraticCurveTo(x + side * w * 0.6, y - 5, x + side * w, y - 17); }); g.stroke(); }
    const [ex, ey] = at(0.76); for (const [q, c] of [[17, hsl(74, 62, 42)], [14, hsl(28, 74, 42)], [10.5, hsl(178, 84, 44)], [7, hsl(232, 78, 32)], [3.6, "#070718"]] as const) { g.fillStyle = c; path(g, () => g.ellipse(ex, ey, q * 0.84, q, 0.2, 0, 7)); g.fill(); }
    g.fillStyle = "rgba(255,255,255,0.6)"; path(g, () => g.ellipse(ex - 5, ey - 7, 3, 1.8, -0.6, 0, 7)); g.fill();
    g.strokeStyle = hsl(46, 52, 78); g.lineWidth = 2.2; path(g, () => { g.moveTo(...at(0)); for (let i = 1; i <= 10; i++) g.lineTo(...at((i / 10) * 0.66)); }); g.stroke();
  },
  // a drop of liquid metal: sky above, dark horizon, light from the floor
  chromed: (g, h, s, l) => {
    const ball = g.createLinearGradient(0, -40, 0, 40); ball.addColorStop(0, hsl(h, s, 97)); ball.addColorStop(0.3, hsl(h, s, l)); ball.addColorStop(0.48, hsl(h, s + 6, 34)); ball.addColorStop(0.54, hsl(h, s + 12, 9)); ball.addColorStop(0.7, hsl(h, s + 6, 36)); ball.addColorStop(1, hsl(h, s, 86));
    g.fillStyle = ball; path(g, () => g.arc(0, 0, 40, 0, 7)); g.fill();
    const edge = g.createRadialGradient(0, 0, 27, 0, 0, 41); edge.addColorStop(0, "rgba(8,12,20,0)"); edge.addColorStop(0.9, "rgba(8,12,20,0.55)"); edge.addColorStop(1, "rgba(220,232,246,0.7)"); g.fillStyle = edge; path(g, () => g.arc(0, 0, 40, 0, 7)); g.fill();
    g.fillStyle = "rgba(255,255,255,0.95)"; path(g, () => g.ellipse(-15, -21, 10, 5, -0.6, 0, 7)); g.fill(); path(g, () => g.arc(17, 19, 2.6, 0, 7)); g.fill();
  },
  // an autumn leaf in the show's own manner: flat light and dark side, thick ink line
  inked: (g, h, s, l, shape) => { g.translate(0, 44); g.strokeStyle = "#1a0f0c"; g.lineWidth = 5; g.lineCap = "round"; path(g, () => { g.moveTo(0, 0); g.quadraticCurveTo(4, 12, 11, 20); }); g.stroke(); if (shape > 0.5) { for (const a of [-0.95, 0.95]) { g.save(); g.translate(0, -12); g.rotate(a); blade(g, 46, 15, h - 4, s, l - 4, 4); g.restore(); } } blade(g, 88, shape > 0.5 ? 20 : 29, h, s, l, 4.5); },
  // a pane of glass with thickness, a bevel, and a strip of the corridor in it
  mirrored: (g, h, s, l, shape) => {
    const w = 30, t = 44, k = 9, pane = (dx: number, dy: number) => path(g, () => { g.moveTo(-w + dx, -t + k + dy); g.lineTo(w + dx, -t - k + dy); g.lineTo(w + dx, t - k + dy); g.lineTo(-w + dx, t + k + dy); g.closePath(); });
    g.fillStyle = hsl(h, s + 16, 30, 0.95); pane(6, 3); g.fill();
    const glass = g.createLinearGradient(-w, -t, w, t); glass.addColorStop(0, hsl(h, s, 94, 0.95)); glass.addColorStop(0.32, hsl(h, s + 12, l - 14, 0.85)); glass.addColorStop(0.5, hsl(h + 24, s + 18, 34, 0.85)); glass.addColorStop(0.66, hsl(h, s, l + 8, 0.9)); glass.addColorStop(1, hsl(h - 20, s + 8, 46, 0.9)); g.fillStyle = glass; pane(0, 0); g.fill();
    g.save(); pane(0, 0); g.clip(); g.fillStyle = "rgba(255,255,255,0.34)"; for (const [x, b] of [[-26 + shape * 20, 9], [-6 + shape * 20, 3]] as const) { path(g, () => { g.moveTo(x, 60); g.lineTo(x + 46, -60); g.lineTo(x + 46 + b, -60); g.lineTo(x + b, 60); g.closePath(); }); g.fill(); } g.restore();
    g.strokeStyle = "rgba(246,250,255,0.95)"; g.lineWidth = 1.8; pane(0, 0); g.stroke();
  },
};

const made = new Map<string, HTMLCanvasElement>();
/** The picture of one being: a few colours and shapes per form, each painted once. */
export function spriteOf(form: Form, hue: number, shape: number): HTMLCanvasElement {
  const h = (Math.round(hue / 10) * 10 + 360) % 360, k = (Math.min(3, Math.floor(shape * 4)) + 0.5) / 4, key = `${form}|${h}|${k}`;
  let c = made.get(key);
  if (c) return c;
  if (made.size > 72) made.clear(); // the season has moved on
  c = document.createElement("canvas"); c.width = c.height = SPRITE;
  const g = c.getContext("2d", { willReadFrequently: true })!; g.translate(MID, MID);
  PAINT[form](g, h, HUES[form][2], HUES[form][3], k);
  made.set(key, c);
  return c;
}
let shade: HTMLCanvasElement | null = null;
/** One soft round shadow, stretched to fit whatever stands on it. */
export function shadowSprite(): HTMLCanvasElement {
  if (shade) return shade;
  shade = document.createElement("canvas"); shade.width = shade.height = 64;
  const g = shade.getContext("2d", { willReadFrequently: true })!, d = g.createRadialGradient(32, 32, 2, 32, 32, 32); d.addColorStop(0, "rgba(6,8,14,0.62)"); d.addColorStop(0.5, "rgba(6,8,14,0.3)"); d.addColorStop(1, "rgba(6,8,14,0)"); g.fillStyle = d; g.fillRect(0, 0, 64, 64);
  return shade;
}
