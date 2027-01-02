/**
 * LÉLU — LOOKING AT HER OWN WORK (3D World Expansion)
 *
 *   critique   builds the world, renders it, and measures it: geometry, surfaces, light, placement, framing, missing or
 *              loose parts, textures, movement; and, with a reference picture, how alike they are
 *   refine     render → judge → correct → render again. A correction is kept only if the measured score rises; the loop
 *              ends when every required check passes, when nothing tried helps, or at its limit. It cannot run on forever.
 *
 * Deterministic and local. It judges what can be measured; it does not claim to know whether something is beautiful.
 */
import * as THREE from "three";
import { hexToLab, labToHex, rgbToLab, withLightness, type Lab } from "../environment/color";
import { dominantColours, type Pixels } from "../environment/imageAnalysis";
import { buildScene, disposeScene, exportScene, inspectGlb } from "../creative/kit/Scene3D";
import { pictureOf } from "../creative/kit/SceneGeometry";
import { subjectMask } from "./ImageTo3D";
import { makeItem, understand } from "./AssetFactory";
import { seen, softRender, type Picture } from "./SoftRender";
import { EditableWorld, frameBox, measure, round, type Check, type StudioObject, type Validation, type Vec3, type WorldOp } from "./WorldDocument";

export const PASS_SIMILARITY = 0.72, MIN_GAIN = 0.004, MAX_ROUNDS = 8;
const clamp = (n: number, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const dLab = (a: Lab, b: Lab) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * 1.6, (a[2] - b[2]) * 1.6);
export const isScenery = (o: StudioObject) => ["terrain", "water", "stars", "plane"].includes(o.shape) || !!o.repeat || o.id === "ground";

/* ---------- comparing with a reference ---------- */

export interface Comparison { similarity: number; outline: number; colour: number; palette: number; proportion: number }
interface Crop { on: Uint8Array; lab: Lab[]; aspect: number; box: [number, number, number, number]; labs: Lab[] }
const GRID = 48;
/** The subject alone, cut out and laid on a fixed grid: where it stands in the picture does not matter, its shape does. */
function crop(mask: ArrayLike<number>, lab: (i: number) => Lab, W: number, H: number): Crop | null {
  let x0 = W, x1 = -1, y0 = H, y1 = -1; const labs: Lab[] = [];
  for (let i = 0; i < W * H; i++) if (mask[i]) { const x = i % W, y = (i / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); if (i % 3 === 0) labs.push(lab(i)); }
  if (x1 < x0 || !labs.length) return null;
  const on = new Uint8Array(GRID * GRID), cells: Lab[] = [], w = x1 - x0 + 1, h = y1 - y0 + 1;
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) { const i = (y0 + Math.floor(((y + 0.5) / GRID) * h)) * W + x0 + Math.floor(((x + 0.5) / GRID) * w); on[y * GRID + x] = mask[i] ? 1 : 0; cells.push(lab(i)); }
  return { on, lab: cells, aspect: w / h, box: [x0, y0, x1, y1], labs };
}
export interface Reference { crop: Crop; palette: Array<{ lab: Lab; share: number }>; width: number; height: number }
export function readReference(px: Pixels): Reference {
  const s = subjectMask(px), c = crop(s.mask, (i) => s.labs[i], px.width, px.height);
  if (!c) throw new Error("no object could be told from the background of the reference picture");
  return { crop: c, palette: dominantColours(c.labs, 6), width: px.width, height: px.height };
}
function cropOf(p: Picture, subject: Set<string>): Crop | null { const m = new Uint8Array(p.ids.length); for (let i = 0; i < m.length; i++) m[i] = p.ids[i] && subject.has(p.names[p.ids[i] - 1]) ? 1 : 0; return crop(m, (i) => rgbToLab(p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]), p.width, p.height); }
function alike(a: Crop, ref: Reference): Comparison {
  let both = 0, any = 0, d = 0; for (let i = 0; i < GRID * GRID; i++) { const x = a.on[i], y = ref.crop.on[i]; if (x || y) any++; if (x && y) { both++; d += Math.min(0.5, dLab(a.lab[i], ref.crop.lab[i])); } }
  const mine = dominantColours(a.labs, 6), pal = ref.palette.reduce((s, c) => s + c.share * Math.min(0.5, Math.min(...mine.map((m) => dLab(m.lab, c.lab) + (m.share < c.share * 0.25 ? 0.06 : 0)))), 0) / ref.palette.reduce((s, c) => s + c.share, 0);
  const outline = any ? both / any : 0, colour = both ? 1 - d / both / 0.5 : 0, palette = 1 - pal / 0.5, proportion = Math.min(a.aspect, ref.crop.aspect) / Math.max(a.aspect, ref.crop.aspect);
  return { outline, colour, palette, proportion, similarity: outline * 0.4 + colour * 0.3 + palette * 0.15 + proportion * 0.15 };
}

/* ---------- judging ---------- */

const AREAS: Record<Check["area"], number> = { geometry: 1.4, material: 1, light: 1.2, placement: 1.2, composition: 1.2, structure: 1.6, animation: 0.6, texture: 0.8, export: 1, reference: 3 };
export interface Judgement extends Validation { comparison?: Comparison; picture: Picture }

/** Render from the world's own camera and measure everything. About 0.1 to 0.6 s. */
export function critique(e: EditableWorld, opts: { reference?: Reference; size?: number } = {}): Judgement {
  const w = e.world, checks: Check[] = [], size = opts.size ?? 168;
  const add = (area: Check["area"], id: string, label: string, ok: boolean, score: number, detail: string, objects?: string[], advice?: boolean) => checks.push({ area, id, label, ok, score: round(clamp(score)), detail, ...(objects?.length ? { objects } : {}), ...(advice ? { advice } : {}) });
  const program = e.program(), m = measure(program), shown = w.objects.filter((o) => !o.hidden), subjects = shown.filter((o) => !isScenery(o)), things = subjects.length ? subjects : shown, ids = new Set(things.map((o) => o.id)), nameOf = (id: string) => e.find(id)?.name ?? id, list = (l: string[]) => `${l.slice(0, 4).map(nameOf).join(", ")}${l.length > 4 ? ` and ${l.length - 4} more` : ""}`;
  const picture = softRender(m.scene, size, Math.round(size * (opts.reference ? clamp(opts.reference.height / opts.reference.width, 0.5, 2) : 1)));

  // Geometry, read from the built triangles.
  const broken: string[] = [], thin: string[] = [], noUv: string[] = [], lost: string[] = []; let tris = 0;
  m.scene.scene.traverse((n) => {
    const q = n as THREE.Mesh; if (!q.isMesh) return;
    let up: THREE.Object3D | null = n; while (up && !up.userData.objectId) up = up.parent; const id = String(up?.userData.objectId ?? ""), pos = q.geometry.getAttribute("position"), idx = q.geometry.index, count = idx ? idx.count : pos.count; tris += count / 3;
    let bad = false; for (let i = 0; i < pos.count * 3; i += 7) if (!Number.isFinite((pos.array as Float32Array)[i])) { bad = true; break; }
    if (bad || count < 3) broken.push(id);
    else { let zero = 0, tried = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), step = Math.max(1, Math.floor(count / 3 / 600)); for (let f = 0; f < count; f += 3 * step) { const at = (k: number) => (idx ? idx.getX(f + k) : f + k); a.fromBufferAttribute(pos, at(0)); b.fromBufferAttribute(pos, at(1)).sub(a); c.fromBufferAttribute(pos, at(2)).sub(a); tried++; if (b.cross(c).lengthSq() < 1e-16) zero++; } if (zero / tried > 0.35) thin.push(id); }
    const o = e.find(id); if (o?.texture) { const uv = q.geometry.getAttribute("uv"); if (!uv) noUv.push(id); else { let lo = Infinity, hi = -Infinity; for (let i = 0; i < uv.count; i++) { lo = Math.min(lo, uv.getX(i), uv.getY(i)); hi = Math.max(hi, uv.getX(i), uv.getY(i)); } if (!(hi - lo > 1e-4)) noUv.push(id); } if (o.texture.kind === "image" && !pictureOf(o.texture.image ?? "")) lost.push(id); }
  });
  add("geometry", "sound", "Its shapes are whole", !broken.length && !thin.length, 1 - (broken.length * 0.5 + thin.length * 0.2), broken.length || thin.length ? `damaged: ${list([...new Set([...broken, ...thin])])}` : `${Math.round(tris).toLocaleString("en")} triangles, all sound`, [...new Set([...broken, ...thin])]);
  add("geometry", "budget", "Light enough for a phone", tris <= 250_000, 1.2 - tris / 500_000, `${Math.round(tris).toLocaleString("en")} triangles (limit 250,000)`);
  const textured = shown.filter((o) => o.texture);
  if (textured.length) add("texture", "uv", "Its textures sit on its surfaces", !noUv.length && !lost.length, 1 - (noUv.length + lost.length) / textured.length, noUv.length || lost.length ? `no way to lay the texture on ${list([...new Set([...noUv, ...lost])])}` : `${textured.length} textured`, [...new Set([...noUv, ...lost])]);

  // Structure: what was asked for is there, and hangs together.
  const want = w.brief?.parts ?? [];
  if (want.length) { const have = new Set(shown.map((o) => o.name.toLowerCase())), miss = want.filter((n) => !have.has(n.toLowerCase())); add("structure", "complete", "Everything asked for is there", !miss.length, 1 - miss.length / want.length * 1.5, miss.length ? `missing: ${miss.join(", ")}` : `${want.length} expected parts found`, miss); }
  const loose: string[] = [], reach = (b: THREE.Box3, s: number) => b.clone().expandByScalar(s);
  for (const g of w.groups) {
    const parts = things.filter((o) => o.groupId === g.id && m.box.has(o.id)); if (parts.length < 2) continue;
    const whole = new THREE.Box3(); for (const o of parts) whole.union(m.box.get(o.id)!); const s = whole.getSize(new THREE.Vector3()).length() * 0.035, left = new Set(parts.map((o) => o.id)), big = parts.reduce((a, b) => (m.box.get(a.id)!.getSize(new THREE.Vector3()).lengthSq() > m.box.get(b.id)!.getSize(new THREE.Vector3()).lengthSq() ? a : b)).id, q = [big]; left.delete(big);
    while (q.length) { const b = reach(m.box.get(q.pop()!)!, s); for (const id of [...left]) if (b.intersectsBox(m.box.get(id)!)) { left.delete(id); q.push(id); } }
    // A minority that touches nothing has come loose; an exploded build is meant to be apart.
    if (left.size && left.size <= parts.length * 0.3) loose.push(...left);
  }
  if (w.groups.length) add("structure", "joined", "Its parts hold together", !loose.length, 1 - loose.length * 0.25, loose.length ? `loose: ${list(loose)}` : "every part touches its neighbours", loose);

  // Placement.
  const land = shown.find((o) => o.shape === "terrain"), water = shown.find((o) => o.shape === "water"), flat = shown.find((o) => o.id === "ground" || (o.shape === "plane" && Math.abs(Math.abs(o.rotation[0]) - 90) < 2));
  if ((flat || land || water) && subjects.length) {
    const floor = flat ? m.box.get(flat.id)?.max.y ?? 0 : null, units = new Map<string, THREE.Box3>();
    for (const o of subjects) { const k = o.groupId ?? o.id, b = m.box.get(o.id); if (!b) continue; const u = units.get(k); if (u) u.union(b); else units.set(k, b.clone()); }
    const aloft: string[] = [], sunk: string[] = [], meant = new Set(w.brief?.aloft ?? []), ray = new THREE.Raycaster(), ground = [land, water].filter((o): o is StudioObject => !!o).map((o) => m.scene.scene.getObjectByName(o.id)).filter((n): n is THREE.Object3D => !!n);
    for (const [k, b] of units) {
      const h = Math.max(0.05, b.max.y - b.min.y), c = b.getCenter(new THREE.Vector3()); let y = floor;
      if (y === null) { ray.set(new THREE.Vector3(c.x, 500, c.z), new THREE.Vector3(0, -1, 0)); y = ray.intersectObjects(ground, true)[0]?.point.y ?? null; }
      if (y === null) continue;
      const resting = [...units].some(([j, q]) => j !== k && reach(q, 0.04 * h + 0.01).intersectsBox(b) && q.min.y < b.min.y), moving = subjects.some((o) => (o.groupId ?? o.id) === k && !o.parentId && (o.animate?.type === "orbit" || o.animate?.type === "bob" || o.animate?.type === "keys"));
      if (b.min.y > y + 0.05 * h + 0.04 && !resting && !moving && !meant.has(k)) aloft.push(k);
      if (b.max.y < y + h * 0.35) sunk.push(k);
    }
    const label = (l: string[]) => l.map((k) => w.groups.find((g) => g.id === k)?.name ?? nameOf(k)).slice(0, 4).join(", ");
    add("placement", "grounded", "Nothing floats by mistake", !aloft.length, 1 - aloft.length / units.size, aloft.length ? `hanging in the air: ${label(aloft)}` : `${units.size} thing${units.size === 1 ? " stands" : "s stand"} on something`, aloft);
    add("placement", "above", "Nothing is buried", !sunk.length, 1 - sunk.length / units.size, sunk.length ? `under the ground: ${label(sunk)}` : "all above the ground", sunk);
  }

  // The picture itself.
  const see = seen(picture), n = picture.ids.length, mine = [...see].filter(([k]) => ids.has(k)), pixels = mine.reduce((s, [, v]) => s + v.pixels, 0), cover = pixels / n;
  const cut = mine.filter(([, v]) => v.edge).map(([k]) => k), cx = mine.reduce((s, [, v]) => s + v.x * v.pixels, 0) / Math.max(1, pixels), cy = mine.reduce((s, [, v]) => s + v.y * v.pixels, 0) / Math.max(1, pixels);
  const wide = m.total.getSize(new THREE.Vector3()).length() > 60 && !subjects.length;
  if (!wide) {
    // How far it reaches across the picture: a sword is thin and still fills its frame.
    let bx0 = picture.width, bx1 = -1, by0 = picture.height, by1 = -1;
    for (let i = 0; i < n; i++) { const id = picture.ids[i]; if (!id || !ids.has(picture.names[id - 1])) continue; const x = i % picture.width, y = (i / picture.width) | 0; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
    const span = bx1 < 0 ? 0 : Math.max((bx1 - bx0 + 1) / picture.width, (by1 - by0 + 1) / picture.height), small = span < 0.3;
    add("composition", "framed", "It is all in the picture", !small && !cut.length, small ? span * 2 : 1 - cut.length / Math.max(1, mine.length), small ? `it reaches across only ${Math.round(span * 100)}% of the picture` : cut.length ? `cut off at the edge: ${list(cut)}` : `it fills ${Math.round(cover * 100)}% of the picture`, cut);
    const off = Math.hypot(cx - 0.5, cy - 0.5); if (pixels) add("composition", "centred", "It is the centre of the picture", off < 0.16, 1.25 - off * 3, `its middle is ${Math.round(off * 100)}% from the centre`);
  }
  if (pixels) {
    const L: number[] = [], rim: number[] = []; let black = 0, white = 0;
    for (let i = 0; i < n; i++) { const id = picture.ids[i]; if (!id || !ids.has(picture.names[id - 1])) continue; const l = rgbToLab(picture.data[i * 4], picture.data[i * 4 + 1], picture.data[i * 4 + 2]); L.push(l[0]); if (l[0] < 0.14) black++; if (l[0] > 0.985) white++;
      const x = i % picture.width; for (const j of [x > 1 ? i - 2 : -1, x < picture.width - 2 ? i + 2 : -1, i - picture.width * 2, i + picture.width * 2]) { if (j < 0 || j >= n || (picture.ids[j] && ids.has(picture.names[picture.ids[j] - 1]))) continue; rim.push(dLab(l, rgbToLab(picture.data[j * 4], picture.data[j * 4 + 1], picture.data[j * 4 + 2]))); } }
    const mean = L.reduce((s, v) => s + v, 0) / L.length, dev = Math.sqrt(L.reduce((s, v) => s + (v - mean) ** 2, 0) / L.length), clip = white / L.length, dark = black / L.length, sorted = rim.sort((a, b) => a - b), apart = sorted[Math.floor(sorted.length / 2)] ?? 1;
    add("light", "exposed", "It is lit well", mean > 0.34 && mean < 0.93 && clip < 0.2 && dark < 0.5, mean < 0.5 ? mean * 2 : 1 - clip * 2, `average brightness ${Math.round(mean * 100)}%, ${Math.round(clip * 100)}% burnt out, ${Math.round(dark * 100)}% black`);
    add("light", "shaped", "Light shows its form", dev > 0.045, dev / 0.1, `light varies by ${(dev * 100).toFixed(1)}% over it (needs 4.5%)`);
    add("material", "apart", "It stands out from what is behind it", apart > 0.07, apart / 0.2, `${apart.toFixed(2)} apart at its edge (needs 0.07)`);
  }
  if (things.length > 3) { const kinds = new Set(things.map((o) => `${o.color}|${o.roughness > 0.5}|${o.metalness > 0.5}|${o.texture?.kind ?? ""}`)).size; add("material", "varied", "Its surfaces differ", kinds > 1, Math.min(1, kinds / 3), `${kinds} different surface${kinds === 1 ? "" : "s"}`, undefined, true); }
  // Seen from round about: parts nobody can ever see are dead weight.
  if (things.length > 1 && things.length <= 120) {
    const ever = new Set(mine.map(([k]) => k)), box = new THREE.Box3(); for (const o of things) { const b = m.box.get(o.id); if (b) box.union(b); }
    for (const d of [[-1, 0.5, -0.8], [0.1, -0.15, 1], [1, 0.9, -0.3]] as Vec3[]) { const f = frameBox(box, d, 40, 1), cam = new THREE.PerspectiveCamera(f.fov, 1, 0.05, 3000); cam.position.set(...f.position); cam.lookAt(...f.target); cam.updateMatrixWorld(); const p = softRender(m.scene, 110, 110, cam); for (const k of seen(p).keys()) ever.add(k); }
    const tiny = box.getSize(new THREE.Vector3()).length() * 0.06, never = things.filter((o) => !ever.has(o.id) && (m.box.get(o.id)?.getSize(new THREE.Vector3()).length() ?? 0) > tiny).map((o) => o.id); add("placement", "visible", "Every part can be seen from somewhere", !never.length, 1 - never.length / things.length, never.length ? `never seen from four sides: ${list(never)}` : "all parts seen", never, true);
  }
  const moving = shown.filter((o) => o.animate);
  if (moving.length) { const clip = m.scene.clips[0], ok = !!clip && clip.tracks.length >= 1 && clip.tracks.every((t) => t.values.every(Number.isFinite)); add("animation", "moves", "Its movement plays", ok, ok ? 1 : 0, ok ? `${moving.length} moving part${moving.length === 1 ? "" : "s"}, ${clip.tracks.length} tracks over ${clip.duration} s` : "the movement could not be built", moving.map((o) => o.id)); }

  let comparison: Comparison | undefined;
  if (opts.reference) { const c = cropOf(picture, ids); comparison = c ? alike(c, opts.reference) : { similarity: 0, outline: 0, colour: 0, palette: 0, proportion: 0 }; const pct = (x: number) => `${Math.round(x * 100)}%`; add("reference", "alike", "It looks like the reference", comparison.similarity >= PASS_SIMILARITY, comparison.similarity, `${pct(comparison.similarity)} alike: outline ${pct(comparison.outline)}, colours in place ${pct(comparison.colour)}, palette ${pct(comparison.palette)}, proportions ${pct(comparison.proportion)} (needs ${pct(PASS_SIMILARITY)})`); }
  m.free();
  const sum = checks.reduce((s, c) => s + AREAS[c.area] * (c.advice ? 0.3 : 1), 0), score = checks.reduce((s, c) => s + c.score * AREAS[c.area] * (c.advice ? 0.3 : 1), 0) / Math.max(1, sum);
  return { passed: !!things.length && checks.every((c) => c.ok || c.advice), score: round(score, 1e4), at: Date.now(), checks, ...(comparison ? { comparison, similarity: round(comparison.similarity) } : {}), picture };
}

/** The last gate: written as a GLB, read back, and every mesh still there. */
export async function checkExport(e: EditableWorld): Promise<{ check: Check; bytes: Uint8Array | null }> {
  try {
    const p = e.program(), out = await exportScene(p, "glb"), seenBack = inspectGlb(out.bytes), ok = seenBack.ok && (seenBack.meshes ?? 0) > 0 && (!p.objects.some((o) => o.animate) || (seenBack.animations ?? 0) > 0);
    return { bytes: out.bytes, check: { id: "export", area: "export", label: "It can be written and read back", ok, score: ok ? 1 : 0, detail: ok ? `GLB, ${(out.bytes.byteLength / 1024).toFixed(0)} KB, ${seenBack.meshes} meshes, ${seenBack.animations} animation` : seenBack.reason ?? "something was lost on the way" } };
  } catch (error) { return { bytes: null, check: { id: "export", area: "export", label: "It can be written and read back", ok: false, score: 0, detail: error instanceof Error ? error.message : String(error) } }; }
}

/* ---------- correcting ---------- */

interface Fix { why: string; do: (e: EditableWorld) => { ok: boolean } }
const ops = (...list: WorldOp[]) => (e: EditableWorld) => e.apply(list, undefined, "lelu");

function fixesFor(e: EditableWorld, j: Judgement, ref?: Reference): Fix[] {
  const w = e.world, out: Fix[] = [], bad = new Map(j.checks.filter((c) => !c.ok).map((c) => [c.id, c])), subject = w.objects.filter((o) => !isScenery(o) && !o.hidden).map((o) => o.id);
  const push = (why: string, f: Fix["do"]) => out.push({ why, do: f });
  const missing = bad.get("complete");
  if (missing?.objects?.length) push(`put back what was missing (${missing.objects.join(", ")})`, (x) => restoreParts(x, missing.objects!));
  const sound = bad.get("sound"); if (sound?.objects?.length) push("undid the reshaping that damaged a part", ops({ op: "unmodify", ids: sound.objects }));
  const uv = bad.get("uv"); if (uv?.objects?.length) push("gave parts a plain colour where the texture could not be laid", ops({ op: "material", ids: uv.objects, set: { texture: null } }));
  const loose = bad.get("joined"); if (loose?.objects?.length) push("brought loose parts back to the body", (x) => attach(x, loose.objects!));
  const aloft = bad.get("grounded"); if (aloft?.objects?.length) push("set floating things on the ground", ops({ op: "ground", ids: aloft.objects }));
  const sunk = bad.get("above"); if (sunk?.objects?.length) push("raised buried things to the ground", ops({ op: "ground", ids: sunk.objects }));
  if (bad.has("budget")) push("thinned the finest shapes", (x) => x.apply([{ op: "size", ids: x.world.objects.filter((o) => ["sphere", "lathe", "torus", "tube", "torusKnot"].includes(o.shape)).map((o) => o.id), size: { segments: 16 } }], undefined, "lelu"));
  const exposed = bad.get("exposed");
  const light = (k: number) => (x: EditableWorld) => x.apply(x.world.lights.map((l, index) => ({ op: "light" as const, index, set: { intensity: round(l.intensity * k) } })), undefined, "lelu");
  if (exposed) { const m = /brightness (\d+)%/.exec(exposed.detail), b = m ? Number(m[1]) / 100 : 0.3; if (b < 0.5) { for (const k of [clamp((0.55 / Math.max(0.08, b)) ** 2.2, 1.3, 6), 1.6]) push(`turned the lights up ${k.toFixed(1)} times`, light(k)); push("added a soft front light", ops({ op: "light", set: { type: "directional", color: "#fff4e4", intensity: 2.2, position: w.camera.position } })); } else for (const k of [0.6, 0.8]) push(`turned the lights down to ${Math.round(k * 100)}%`, light(k)); }
  if (bad.has("shaped")) { push("added a side light so the form shows", ops({ op: "light", set: { type: "directional", color: "#fff1dc", intensity: 2.6, position: [w.camera.position[0] + 6, w.camera.position[1] + 6, w.camera.position[2] * 0.3] } })); push("lowered the fill light so the form shows", (x) => x.apply(x.world.lights.map((l, index) => ({ l, index })).filter(({ l }) => l.type === "ambient" || l.type === "hemisphere").map(({ l, index }) => ({ op: "light" as const, index, set: { intensity: round(l.intensity * 0.5) } })), undefined, "lelu")); }
  if (bad.has("apart")) { const l = hexToLab(w.background)[0], ground = w.objects.find((o) => o.id === "ground"); for (const L of [l > 0.5 ? 0.24 : 0.88, l > 0.5 ? 0.14 : 0.72, 0.5]) push(`made the backdrop ${L > l ? "lighter" : "darker"}`, ops({ op: "environment", background: withLightness(w.background, L) }, ...(ground ? [{ op: "material" as const, ids: ["ground"], set: { color: withLightness(ground.color, clamp(L + 0.08)) } }] : []))); }
  if (bad.has("framed") || bad.has("centred")) push("moved the camera so all of it is in the picture", (x) => x.apply([{ op: "camera", set: x.frame(subject) }], undefined, "lelu"));
  if (ref && !(j.checks.find((c) => c.id === "alike")?.ok && j.comparison && j.comparison.similarity > 0.93)) {
    push("looked at it from where the reference was seen", (x) => matchView(x, ref, subject));
    const c = j.comparison; if (c && c.proportion < 0.96) push("matched the proportions of the reference", (x) => { const mine = cropOf(critiquePicture(x, ref), new Set(subject)); if (!mine) return { ok: false }; const k = clamp(ref.crop.aspect / mine.aspect, 0.5, 2); return x.apply([{ op: "transform", ids: subject, scaleBy: [Math.sqrt(k) * Math.sqrt(k), 1, Math.sqrt(k)] }, ], undefined, "lelu"); });
    push("took the colours of the reference, part by part", (x) => recolour(x, ref, subject, 1));
    push("moved the colours half way to the reference", (x) => recolour(x, ref, subject, 0.5));
  }
  return out;
}

/** What she would try, in the order she would try it, without doing any of it. */
export const suggestions = (e: EditableWorld, j: Judgement, reference?: Reference): string[] => (j.passed && !reference ? [] : [...new Set(fixesFor(e, j, reference).map((f) => f.why))].slice(0, 6));

function critiquePicture(e: EditableWorld, ref?: Reference, size = 120): Picture { const b = buildScene(e.program(), THREE), p = softRender(b, size, Math.round(size * (ref ? clamp(ref.height / ref.width, 0.5, 2) : 1))); disposeScene(b.scene); return p; }

/** Look from round about and keep the view whose outline is most like the reference's. */
function matchView(e: EditableWorld, ref: Reference, ids: string[]): { ok: boolean } {
  const b = buildScene(e.program(), THREE), m = measure(e.program()), box = new THREE.Box3(), set = new Set(ids), aspect = ref.width / ref.height; for (const id of ids) { const q = m.box.get(id); if (q) box.union(q); } m.free();
  let best: { s: number; cam: EditableWorld["world"]["camera"] } | null = null;
  const look = (yaw: number, pitch: number) => { const a = (yaw * Math.PI) / 180, p = (pitch * Math.PI) / 180, f = frameBox(box, [Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p)], 30, aspect), cam = new THREE.PerspectiveCamera(f.fov, aspect, 0.05, 3000); cam.position.set(...f.position); cam.lookAt(...f.target); cam.updateMatrixWorld(); const c = cropOf(softRender(b, 84, Math.round(84 / aspect), cam), set), s = c ? alike(c, ref).similarity : 0; if (!best || s > best.s) best = { s, cam: f }; };
  for (const yaw of [0, 30, -30, 60, -60, 90, -90, 180]) for (const pitch of [3, 25]) look(yaw, pitch);
  disposeScene(b.scene);
  const won = best as { s: number; cam: EditableWorld["world"]["camera"] } | null;
  return won ? e.apply([{ op: "camera", set: won.cam }], undefined, "lelu") : { ok: false };
}

/** Each part's own colour moves by the measured difference between what the render shows there and what the reference shows. */
function recolour(e: EditableWorld, ref: Reference, ids: string[], share: number): { ok: boolean } {
  const p = critiquePicture(e, ref, 140), set = new Set(ids), c = cropOf(p, set); if (!c) return { ok: false };
  const [x0, y0, x1, y1] = c.box, sum = new Map<string, { a: Lab; b: Lab; n: number }>();
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) { const g = y * GRID + x; if (!c.on[g] || !ref.crop.on[g]) continue; const i = (y0 + Math.floor(((y + 0.5) / GRID) * (y1 - y0 + 1))) * p.width + x0 + Math.floor(((x + 0.5) / GRID) * (x1 - x0 + 1)), id = p.names[p.ids[i] - 1]; const s = sum.get(id) ?? { a: [0, 0, 0], b: [0, 0, 0], n: 0 }; for (let k = 0; k < 3; k++) { s.a[k] += c.lab[g][k]; s.b[k] += ref.crop.lab[g][k]; } s.n++; sum.set(id, s); }
  const list: WorldOp[] = [];
  for (const [id, s] of sum) { const o = e.find(id); if (!o || s.n < 4 || o.texture?.kind === "image") continue; const l = hexToLab(o.color), next = labToHex([clamp(l[0] + ((s.b[0] - s.a[0]) / s.n) * share, 0.05, 1), l[1] + ((s.b[1] - s.a[1]) / s.n) * share, l[2] + ((s.b[2] - s.a[2]) / s.n) * share]); if (next !== o.color) list.push({ op: "material", ids: [id], set: { color: next, ...(o.emissive ? { emissive: next } : {}) } }); }
  return list.length ? e.apply(list, undefined, "lelu") : { ok: false };
}

/** Parts a recipe has and the world lost, put back where its other parts say they belong. */
function restoreParts(e: EditableWorld, names: string[]): { ok: boolean } {
  const want = new Set(names.map((n) => n.toLowerCase())); let did = false;
  for (const it of understand(e.world.brief?.text ?? "").items) {
    const made = makeItem(it, e.world.seed).parts, gone = made.filter((p) => want.has((p.name ?? "").toLowerCase())); if (!gone.length) continue;
    const mate = made.find((p) => !p.parentId && e.world.objects.some((o) => o.name === p.name)), here = mate && e.world.objects.find((o) => o.name === mate.name), d = (here && mate?.position ? here.position.map((n, i) => n - mate.position![i]) : [0, 0, 0]) as Vec3, group = here?.groupId;
    const r = e.insertStep(gone.map((p) => (p.parentId ? { ...p, parentId: e.world.objects.find((o) => o.name.toLowerCase() === made.find((q) => q.id === p.parentId)?.name?.toLowerCase())?.id ?? p.parentId } : { ...p, position: p.position!.map((n, i) => n + d[i]) as Vec3 })), "refine", "put back missing parts", "lelu");
    if (r.ok) { did = true; if (group) e.world.objects = e.world.objects.map((o) => (r.ids.includes(o.id) ? { ...o, groupId: group } : o)); for (const g of gone) want.delete((g.name ?? "").toLowerCase()); }
  }
  return { ok: did };
}

function attach(e: EditableWorld, ids: string[]): { ok: boolean } {
  const m = measure(e.program()), list: WorldOp[] = [];
  for (const id of ids) { const o = e.find(id), b = m.box.get(id); if (!o || !b) continue; const c = b.getCenter(new THREE.Vector3()); let best: THREE.Vector3 | null = null; for (const q of e.world.objects) { if (q.groupId !== o.groupId || ids.includes(q.id)) continue; const t = m.box.get(q.id); if (!t) continue; const d = t.clampPoint(c, new THREE.Vector3()).sub(c), h = b.getSize(new THREE.Vector3()).multiplyScalar(0.4), L = d.length(), move = d.multiplyScalar(Math.max(0, L - Math.min(h.x, h.y, h.z)) / Math.max(L, 1e-6)); if (!best || move.lengthSq() < best.lengthSq()) best = move; } if (best) list.push({ op: "transform", ids: [id], move: [best.x, best.y, best.z] }); }
  m.free();
  return list.length ? e.apply(list, undefined, "lelu") : { ok: false };
}

/* ---------- the loop ---------- */

export interface Round { round: number; tried: string; kept: boolean; before: number; after: number; similarity?: number; picture?: Picture }
export interface Refinement { first: Judgement; last: Judgement; rounds: Round[]; stopped: "accepted" | "no-gain" | "limit" | "stopped"; kept: number }

export async function refine(e: EditableWorld, opts: { reference?: Reference; rounds?: number; onRound?: (r: Round) => void; stop?: () => boolean; /** false leaves out the file check at the end. */ file?: boolean } = {}): Promise<Refinement> {
  const limit = Math.min(MAX_ROUNDS * 2, Math.max(1, opts.rounds ?? MAX_ROUNDS)), first = critique(e, { reference: opts.reference }), rounds: Round[] = [], tried = new Set<string>();
  let now = first, stopped: Refinement["stopped"] = "limit", kept = 0, n = 0;
  /** What the loop climbs: quality, and with a reference mostly the likeness. */
  const worth = (j: Judgement) => (opts.reference ? j.score * 0.35 + (j.similarity ?? 0) * 0.65 : j.score);
  const bad = (j: Judgement) => j.checks.filter((c) => !c.ok && !c.advice).length;
  while (n < limit) {
    if (opts.stop?.()) { stopped = "stopped"; break; }
    // With a reference there is more to gain after passing, until it is closely alike.
    if (now.passed && (!opts.reference || (now.comparison?.similarity ?? 0) > 0.93)) { stopped = "accepted"; break; }
    const next = fixesFor(e, now, opts.reference).find((f) => !tried.has(f.why));
    if (!next) { stopped = now.passed ? "accepted" : "no-gain"; break; }
    n++; tried.add(next.why);
    const ok = next.do(e).ok, after = ok ? critique(e, { reference: opts.reference }) : now;
    // Kept only if it measurably helps: one fault fewer, or a better score with no new fault.
    const better = ok && (bad(after) < bad(now) || (bad(after) === bad(now) && worth(after) > worth(now) + MIN_GAIN));
    if (ok && !better) e.undo();
    const r: Round = { round: n, tried: next.why, kept: better, before: round(worth(now), 1e4), after: round(worth(after), 1e4), ...(after.similarity !== undefined ? { similarity: after.similarity } : {}), picture: after.picture };
    rounds.push(r); opts.onRound?.(r);
    if (better) { now = after; kept++; tried.delete("took the colours of the reference, part by part"); if (!/colour|backdrop/.test(next.why)) tried.clear(); }
    await new Promise((ok2) => setTimeout(ok2, 0)); // let the screen breathe
  }
  // The last gate: it is not finished until it can be written as a file and read back.
  if (opts.file !== false && e.world.objects.length) { const { check } = await checkExport(e); now = { ...now, checks: [...now.checks, check], passed: now.passed && check.ok }; }
  const { picture: _p, comparison: _c, ...valid } = now;
  e.world.validation = valid;
  return { first, last: now, rounds, stopped, kept };
}
