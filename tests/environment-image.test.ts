/** Picture → measurements → design → assets (Mission 47.1). Synthetic pictures whose structure is known. */
import assert from "node:assert/strict";
import test from "node:test";
import { contrastRatio } from "../src/core/interface/DesignTokens";
import { ornamentSvg, textureTile, traceMotifs } from "../src/core/environment/assetForge";
import { hexToLab, hueOf } from "../src/core/environment/color";
import { designFromColours, designFromImage } from "../src/core/environment/designer";
import { validateEnvironment } from "../src/core/environment/EnvironmentSchema";
import { analyseImage, describeFeatures, type Pixels } from "../src/core/environment/imageAnalysis";

function picture(f: (x: number, y: number) => [number, number, number], n = 160): Pixels {
  const data = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) data.set([...f(x / n, y / n), 255], (y * n + x) * 4);
  return { data, width: n, height: n };
}
const noise = (x: number, y: number) => { const s = Math.sin(x * 12989 + y * 78233) * 43758.5; return s - Math.floor(s); };
const PICTURES: Record<string, Pixels> = {
  circuit: picture((x, y) => (x * 9) % 1 < 0.16 || (y * 9) % 1 < 0.16 ? [70, 240, 150] : [6, 24, 18]),
  crystalline: picture((x, y) => { const a = Math.floor((x + y) * 5), b = Math.floor((x - y + 1) * 4), k = ((a * 7 + b * 13) % 5) / 5; return [70 + k * 150, 90 + k * 160, 150 + k * 100]; }),
  petal: picture((x, y) => { const X = x - 0.5, Y = y - 0.5, r = Math.hypot(X, Y), a = Math.atan2(Y, X); return r < 0.07 ? [250, 200, 60] : r < 0.24 + 0.17 * Math.cos(a * 6) ? [220 - r * 160, 50 + r * 120, 110] : [250, 235, 235]; }),
  fluid: picture((x, y) => { const k = Math.sin(y * 34 + Math.sin(x * 6.3) * 2.6) * 0.5 + 0.5; return [10 + k * 40, 60 + k * 110, 110 + k * 120]; }),
  handdrawn: picture((x, y) => { const l = Math.abs(Math.hypot(x - 0.35, y - 0.4) - 0.2) < 0.012 || Math.abs(y - 0.8 - Math.sin(x * 20) * 0.03) < 0.012 || Math.abs(x - 0.75 - y * 0.1) < 0.012; return l ? [30, 28, 40] : [254, 252, 244]; }),
  branching: picture((x, y) => { const t = Math.abs(((x * 11 + Math.sin(y * 5) * 0.2) % 1) - 0.5) < 0.12, k = noise(Math.floor(x * 80), Math.floor(y * 60)); return t ? [60 + k * 40, 44, 26] : [40 + k * 50, 80 + k * 80, 40]; }),
};

test("a picture's structure is read from its pixels, not guessed from its colours", () => {
  for (const [form, px] of Object.entries(PICTURES)) assert.equal(analyseImage(px).forms[0].form, form, `${form}: ${JSON.stringify(analyseImage(px).forms.slice(0, 4))}`);
});

test("the same shapes in other colours keep their structure; the same colours in other shapes change it", () => {
  const recolour = picture((x, y) => ((x * 9) % 1 < 0.16 || (y * 9) % 1 < 0.16 ? [250, 120, 160] : [60, 20, 40]));
  assert.equal(analyseImage(recolour).forms[0].form, "circuit");
  const stripes = picture((x, y) => ((x * 6 + y * 6) % 1 < 0.3 ? [70, 240, 150] : [6, 24, 18]));
  assert.notEqual(analyseImage(stripes).forms[0].form, "circuit");
});

test("light direction, palette and tone follow the picture", () => {
  const lit = analyseImage(picture((x) => [40 + (1 - x) * 200, 30 + (1 - x) * 120, 20]));
  assert.ok(lit.light.from[0] < -0.8, "lit from the left");
  assert.ok(lit.warmth > 0.3);
  assert.ok(describeFeatures(lit).join(" ").includes("left"));
  const two = analyseImage(picture((x) => (x < 0.7 ? [20, 40, 160] : [240, 130, 20])));
  assert.equal(two.relation, "complementary");
  assert.ok(Math.abs(two.palette[0].share - 0.7) < 0.03);
});

test("every picture becomes a complete, readable environment that says why it looks as it does", () => {
  const seen = new Set<string>();
  for (const [form, px] of Object.entries(PICTURES)) {
    const f = analyseImage(px), { definition: d, decisions } = designFromImage(f, { id: `t-${form}`, name: form, origin: "image" });
    const p = d.palette;
    for (const [a, b] of [[p.ink, p.paper], [p.ink, p.paper2], [p.ink2, p.paper], [p.barInk, p.bar]]) assert.ok(contrastRatio(a, b) >= 4.5, `${form}: ${a} on ${b}`);
    assert.ok(validateEnvironment(d).definition);
    assert.ok(decisions.length >= 7);
    assert.ok(d.world.layers.some((l) => l.kind === "form-galaxy" && l.params.form === form));
    seen.add([d.geometry.corner, d.windows.composition, d.browser.tabs, d.notifications.entry].join());
  }
  assert.equal(seen.size, 6);
  const a = designFromImage(analyseImage(PICTURES.petal), { id: "a", name: "a", origin: "image" }), b = designFromImage(analyseImage(PICTURES.petal), { id: "a", name: "a", origin: "image" });
  assert.deepEqual(a, b, "deterministic");
});

test("accents come from the picture", () => {
  const d = designFromImage(analyseImage(PICTURES.petal), { id: "p", name: "p", origin: "image" }).definition;
  const h = hueOf(hexToLab(d.palette.accent)), want = hueOf(hexToLab("#c8456e"));
  assert.ok(Math.min(Math.abs(h - want), 360 - Math.abs(h - want)) < 30, `${h} vs ${want}`);
});

test("assets: the grain tile repeats without a seam, outlines are closed and small, the ornament is valid", () => {
  const t = textureTile(PICTURES.branching, 64), v = (x: number, y: number) => { const i = (y * 64 + x) * 4; return (t.data[i] ? 1 : -1) * t.data[i + 3]; };
  let seam = 0, inside = 0;
  for (let y = 0; y < 64; y++) { seam += Math.abs(v(63, y) - v(0, y)); inside += Math.abs(v(31, y) - v(32, y)); }
  assert.ok(seam < inside * 1.8 + 200, `seam ${seam} inside ${inside}`);
  const m = traceMotifs(PICTURES.petal, "#faebeb");
  assert.ok(m.length >= 1);
  assert.match(m[0], /^M[\d. L-]+Z$/);
  assert.ok(m[0].length < 1400 && m[0].split("L").length > 14, "six petals need more than a box");
  assert.match(ornamentSvg(m)!, /^<svg[\s\S]*<\/svg>$/);
  assert.equal(ornamentSvg([]), null);
});

test("a picture that cannot be read fails with a reason, and colours alone still give a working environment", () => {
  assert.throws(() => analyseImage({ data: new Uint8ClampedArray(16), width: 2, height: 2 }), /too small/);
  assert.throws(() => analyseImage({ data: new Uint8ClampedArray(160 * 160 * 4), width: 160, height: 160 }), /empty/);
  assert.ok(designFromColours(["#101820", "#e8a33d", "#3f7f8c"], { id: "c", name: "C", origin: "lelu", form: "crystalline" }).definition.palette.accent);
});
