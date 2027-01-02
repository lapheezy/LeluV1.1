/**
 * LÉLU — THE ASSET FACTORY: WORDS TO EDITABLE 3D (3D World Expansion)
 *
 *   understand(text)   what is asked for: the things, how many, their colours and materials, how they stand to each
 *                      other, and the place around them; and, openly, the words it has no way to build
 *   makeFromText(text) the best native way to build each thing: an engineering builder (gearbox, V8, cabin, molecule,
 *                      furniture, garment …), a recipe, or plain solids
 *
 * No model, no network, no cost. For something it has no recipe for it says so and returns nothing for that thing: the
 * chat model can then give the parts itself (world3d.create takes `parts`), which go through the same critic.
 */
import * as THREE from "three";
import { PRESETS, terrainHeight, type Scene3DProgram } from "../creative/kit/Scene3D";
import { describeRequest, findBuilder } from "../creative/kit/build";
import { seedFrom } from "../creative/kit/Rng";
import { chroma, hexToLab, hueOf, lch } from "../environment/color";
import { EditableWorld, frameBox, measure, type NewObject, type Vec3 } from "./WorldDocument";
import { RECIPES, type Look, type Recipe } from "./Recipes";

const COLORS: Record<string, string> = { red: "#d9363e", crimson: "#b3123a", scarlet: "#e0301e", orange: "#f2802b", amber: "#f5a623", yellow: "#f7cf3d", lime: "#a3d93b", green: "#3a9d5d", emerald: "#10a56f", teal: "#1f9e97", turquoise: "#33c7c0", cyan: "#28c6e6", blue: "#2f6fe4", navy: "#1f3468", azure: "#3b9df2", indigo: "#4b45c6", purple: "#7d4bd6", violet: "#8f5bf0", lavender: "#b9a5ee", magenta: "#d63bb0", pink: "#f27fae", rose: "#e8648c", white: "#f5f5f2", ivory: "#f4ecd8", cream: "#f5e8c9", black: "#1d1e23", grey: "#8b9098", gray: "#8b9098", brown: "#7c5030", tan: "#cfa878", beige: "#dcc9a5" };
const SURFACES: Array<{ words: RegExp; color?: string; set: NewObject }> = [
  { words: /\b(gold|golden)\b/, color: "#e3b341", set: { metalness: 1, roughness: 0.22, texture: undefined } }, { words: /\b(silver|silvery)\b/, color: "#cfd5dd", set: { metalness: 1, roughness: 0.2, texture: undefined } }, { words: /\b(copper)\b/, color: "#c8703f", set: { metalness: 1, roughness: 0.3, texture: undefined } }, { words: /\b(bronze|brass)\b/, color: "#b58a45", set: { metalness: 1, roughness: 0.35, texture: undefined } },
  { words: /\b(chrome|mirrored)\b/, color: "#e4e8ee", set: { metalness: 1, roughness: 0.05, texture: undefined } }, { words: /\b(metal|metallic|steel|iron)\b/, color: "#9aa3b0", set: { metalness: 0.95, roughness: 0.35, texture: undefined } },
  { words: /\b(glass|crystal|transparent)\b/, color: "#cfeaf5", set: { transmission: 0.85, roughness: 0.04, opacity: 0.5, clearcoat: 1, metalness: 0, texture: undefined } }, { words: /\b(ice|icy|frozen)\b/, color: "#bfe6fb", set: { transmission: 0.5, roughness: 0.15, opacity: 0.75, clearcoat: 1, metalness: 0, texture: undefined } },
  { words: /\b(wood|wooden|oak|walnut|timber)\b/, color: "#a8713f", set: { texture: { kind: "wood", scale: 1, bump: 0.7 }, roughness: 0.75, metalness: 0 } }, { words: /\b(marble)\b/, color: "#eeeae4", set: { texture: { kind: "marble", scale: 1, bump: 0.1 }, roughness: 0.2, clearcoat: 0.5, metalness: 0 } }, { words: /\b(brick)\b/, color: "#a8503a", set: { texture: { kind: "brick", scale: 1, bump: 1 }, roughness: 0.95, metalness: 0 } },
  { words: /\b(stone|rocky|concrete|clay)\b/, color: "#98948c", set: { texture: { kind: "noise", scale: 2, bump: 1.2 }, roughness: 0.95, metalness: 0 } }, { words: /\b(fabric|cloth|woven|knitted)\b/, set: { texture: { kind: "fabric", scale: 2, bump: 1 }, roughness: 1, sheen: 0.6, metalness: 0 } }, { words: /\b(velvet|fuzzy|furry|fluffy)\b/, set: { texture: { kind: "noise", scale: 4, bump: 1.5 }, roughness: 1, sheen: 1, metalness: 0 } },
  { words: /\b(neon|glowing|luminous|shining)\b/, set: { emissiveIntensity: 1.6 } }, { words: /\b(shiny|glossy|polished|ceramic|porcelain|plastic)\b/, set: { roughness: 0.15, clearcoat: 0.9 } }, { words: /\b(matte|dull|rubber)\b/, set: { roughness: 1, clearcoat: 0, metalness: 0 } }, { words: /\b(checkered|checked)\b/, set: { texture: { kind: "checker", scale: 2, bump: 0 } } }, { words: /\b(striped)\b/, set: { texture: { kind: "stripes", scale: 1, bump: 0 } } },
];
const SIZES: Array<[RegExp, number]> = [[/\b(tiny|miniature)\b/, 0.35], [/\b(small|little|short)\b/, 0.6], [/\b(big|large|tall)\b/, 1.6], [/\b(huge|giant|massive|enormous|gigantic)\b/, 2.6]];
const COUNTS: Record<string, number> = { a: 1, an: 1, one: 1, the: 1, two: 2, pair: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, several: 4, many: 7, some: 3, few: 3 };
type Solid = { words: RegExp; label: string; make: (c: string, s: NewObject) => NewObject };
const solid = (words: RegExp, label: string, shape: NewObject["shape"], size: Record<string, number>, y: number, more: NewObject = {}): Solid => ({ words, label, make: (color, s) => ({ id: label, name: label.replace(/^\w/, (c) => c.toUpperCase()), shape, size, position: [0, y, 0], color, roughness: 0.45, metalness: 0.05, ...more, ...s }) });
const SOLIDS: Solid[] = [
  solid(/\b(cubes?|box(?:es)?|blocks?|crates?)\b/, "cube", "box", { width: 1, height: 1, depth: 1 }, 0.5), solid(/\b(spheres?|balls?|orbs?|globes?)\b/, "sphere", "sphere", { radius: 0.5, segments: 48 }, 0.5), solid(/\b(pillars?|columns?|cylinders?)\b/, "cylinder", "cylinder", { radius: 0.35, height: 1.6 }, 0.8), solid(/\b(pyramids?)\b/, "pyramid", "cone", { radius: 0.8, height: 1.1, segments: 4 }, 0.55, { flat: true, rotation: [0, 45, 0] }), solid(/\b(cones?)\b/, "cone", "cone", { radius: 0.5, height: 1.1 }, 0.55),
  solid(/\b(torus(?:es)?|donuts?|doughnuts?|hoops?|rings?)\b/, "torus", "torus", { radius: 0.5, tube: 0.18 }, 0.68), solid(/\b(knots?)\b/, "knot", "torusKnot", { radius: 0.45, tube: 0.13 }, 0.72), solid(/\b(pills?|capsules?)\b/, "capsule", "capsule", { radius: 0.3, height: 0.8 }, 0.7), solid(/\b(gems?|diamonds?|octahedrons?)\b/, "gem", "octahedron", { radius: 0.6 }, 0.6, { flat: true, roughness: 0.08, clearcoat: 1 }), solid(/\b(crystals? shards?|shards?)\b/, "shard", "octahedron", { radius: 0.35 }, 0.9, { flat: true, scale: [1, 2.5, 1] }), solid(/\b(rocks?|boulders?|stones?)\b/, "rock", "icosahedron", { radius: 0.5, detail: 3 }, 0.4, { modifiers: [{ type: "noise", amount: 0.28 }], flat: true }),
  solid(/\b(plates?|discs?|disks?|platforms?|pedestals?|tables?)\b/, "platform", "cylinder", { radius: 1, height: 0.2 }, 0.1), solid(/\b(walls?|slabs?|panels?)\b/, "slab", "box", { width: 2, height: 1.4, depth: 0.16 }, 0.7), solid(/\b(arch(?:es)?)\b/, "arch", "extrude", { depth: 0.4, bevel: 0.03 }, 0, { points: [[-0.8, 0], [0.8, 0], [0.8, 1.7], [-0.8, 1.7]], holes: [[[-0.45, 0.01], [0.45, 0.01], [0.45, 0.85], [0.32, 1.18], [0, 1.32], [-0.32, 1.18], [-0.45, 0.85]]] }), solid(/\b(stars?)\b/, "star", "extrude", { depth: 0.22, bevel: 0.05 }, 0.6, { points: Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.25 : 0.6; return [Math.cos(a) * r, Math.sin(a) * r]; }) }), solid(/\b(hearts?)\b/, "heart", "extrude", { depth: 0.3, bevel: 0.09 }, 0.62, { points: Array.from({ length: 36 }, (_, i) => { const t = (i / 36) * Math.PI * 2; return [(16 * Math.sin(t) ** 3) / 28, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 28]; }) }), solid(/\b(springs?|coils?|spirals?|helix)\b/, "spring", "tube", { radius: 0.06, segments: 12 }, 0.06, { points: Array.from({ length: 50 }, (_, i) => { const t = (i / 49) * Math.PI * 10; return [Math.cos(t) * 0.35, i * 0.026, Math.sin(t) * 0.35]; }) }), solid(/\b(gears?|cogs?|cogwheels?)\b/, "gear", "extrude", { depth: 0.22, bevel: 0.02 }, 0.62, { metalness: 0.9, roughness: 0.35, points: Array.from({ length: 64 }, (_, i) => { const a = (i / 64) * Math.PI * 2, r = i % 4 < 2 ? 0.62 : 0.5; return [Math.cos(a) * r, Math.sin(a) * r]; }), holes: [Array.from({ length: 24 }, (_, i) => { const a = (-i / 24) * Math.PI * 2; return [Math.cos(a) * 0.16, Math.sin(a) * 0.16]; })] }),
];
const PLACES: Array<[RegExp, string]> = [[/\b(forest|woods|jungle)\b/, "forest"], [/\b(city|town|downtown|streets?)\b/, "city"], [/\b(desert|dunes?)\b/, "desert"], [/\b(ocean|sea|beach|island)\b/, "ocean"], [/\b(outer space|space|galaxy|cosmos)\b/, "space"], [/\b(cave|cavern|grotto)\b/, "crystal-cave"], [/\b(runway|catwalk|stage)\b/, "runway"]];
type Relation = "beside" | "on" | "above" | "behind" | "front" | "left" | "right" | "under" | "around";
const RELATIONS: Array<[RegExp, Relation]> = [[/\b(on top of|sitting on|standing on|resting on|placed on|upon|on)\b/, "on"], [/\b(above|over|floating above|hovering over)\b/, "above"], [/\b(behind)\b/, "behind"], [/\b(in front of)\b/, "front"], [/\b(to the left of|left of)\b/, "left"], [/\b(to the right of|right of)\b/, "right"], [/\b(under|below|beneath)\b/, "under"], [/\b(surrounded by|circled by)\b/, "around"], [/\b(next to|beside|near|by|and|with|,)/, "beside"]];

export interface Item { text: string; noun: string; count: number; scale: number; color?: string; second?: string; surfaces: NewObject; recipe?: Recipe; solid?: Solid; builder?: string; relation: Relation }
export interface Understanding { items: Item[]; place?: string; unknown: string[] }

const FILLER = new Set("create make build generate design model render draw me please can you i want would like a an the of in on at to and with for some my it its is that this 3d three dimensional object scene world environment original new beautiful detailed realistic cute cool nice simple complex low poly stylized pair it's very really big top next".split(" "));

export function understand(input: string): Understanding {
  let text = ` ${input.toLowerCase().replace(/[“”"'.!?;:()]/g, " ").replace(/\s+/g, " ")} `, place: string | undefined;
  for (const [re, id] of PLACES) { const m = text.match(new RegExp(`\\b(?:in|inside|on|at|across|through|under)\\s+(?:an?|the|my)?\\s*(?:\\w+\\s+){0,2}?${re.source.replace(/^\\b|\\b$/g, "")}\\b`)); if (m) { place = id; text = text.replace(m[0], " "); break; } }
  // A whole place alone ("a crystal cave").
  const parts: Array<{ text: string; relation: Relation }> = [];
  let rest = text, relation: Relation = "beside";
  while (rest.trim()) {
    let best: { i: number; n: number; r: Relation } | null = null;
    for (const [re, r] of RELATIONS) { const m = re.exec(rest); if (m && (best === null || m.index < best.i || (m.index === best.i && m[0].length > best.n))) best = { i: m.index, n: m[0].length, r }; }
    const head = best ? rest.slice(0, best.i) : rest;
    if (head.trim()) parts.push({ text: head.trim(), relation });
    if (!best) break;
    if (head.trim() || best.r !== "beside") relation = best.r;
    rest = rest.slice(best.i + best.n);
  }
  const items: Item[] = [], unknown: string[] = [];
  for (const part of parts) {
    const t = part.text, b = findBuilder(t), recipe = RECIPES.find((r) => r.words.test(t)), sol = SOLIDS.find((s) => s.words.test(t));
    const colors = [...t.matchAll(new RegExp(`\\b(${Object.keys(COLORS).join("|")})\\b`, "g"))].map((m) => COLORS[m[1]]);
    const found = SURFACES.filter((s) => s.words.test(t)), surfaces = Object.assign({}, ...found.map((s) => s.set)) as NewObject, own = found.find((s) => s.color)?.color;
    if (!b && !recipe && !sol) {
      if (!place && !items.length) { const p = PLACES.find(([re]) => re.test(t)); if (p) { place = p[1]; continue; } }
      // "… with a red roof": a colour or material said about the thing before it.
      const words = t.split(" ").filter((w) => w && !FILLER.has(w) && !COLORS[w] && !COUNTS[w] && !/^\d+$/.test(w) && !SURFACES.some((s) => s.words.test(w)) && !SIZES.some(([re]) => re.test(w)));
      const last = items.at(-1);
      if (last && colors[0]) last.second = colors[0];
      unknown.push(...words);
      continue;
    }
    const first = t.split(" ").map((w) => COUNTS[w] ?? (/^\d+$/.test(w) ? Number(w) : 0)).find((n) => n > 0) ?? 1;
    // An engineering builder wins only for what a recipe cannot do.
    const builder = b && !recipe && !(sol?.label === "gear" && !/\b(gears|gear ?box|gear ?train|transmission)\b/.test(t)) ? b.id : undefined;
    items.push({ text: t, noun: recipe?.id ?? builder ?? sol!.label, count: Math.min(12, first), scale: SIZES.find(([re]) => re.test(t))?.[1] ?? 1, color: colors[0] ?? own, second: colors[1], surfaces, recipe, builder, solid: recipe || builder ? undefined : sol, relation: part.relation });
  }
  return { items, place, unknown: [...new Set(unknown)] };
}

export interface Made { name: string; parts: NewObject[]; method: string; expects: string[]; kind?: "character" }
/** One thing, standing at the origin with its feet on the ground. */
export function makeItem(it: Item, seed = 1): Made {
  const shift = (hex: string, turn: number, light: number) => { const l = hexToLab(hex); return lch(Math.max(0.2, Math.min(0.93, l[0] + light)), Math.max(0.03, chroma(l)), hueOf(l) + turn); };
  let parts: NewObject[], expects: string[] = [], method: string, name = it.noun;
  const glowing = it.surfaces.emissiveIntensity ? { emissive: it.color ?? "#7df9ff" } : {};
  if (it.recipe) {
    const [m, s, a] = it.recipe.colors, look: Look = { main: it.color ?? m, second: it.second ?? (it.color ? shift(it.color, 12, hexToLab(it.color)[0] > 0.5 ? -0.22 : 0.24) : s), accent: it.color && !it.second ? shift(it.color, 165, 0.1) : a, surface: { ...it.surfaces, ...glowing }, asked: !!it.color, seed };
    // A recipe's own second colour stays when only the main colour was asked for, unless it is a figure's clothes.
    if (it.color && !it.second && it.recipe.kind !== "character") { look.second = s; look.accent = a; }
    parts = it.recipe.make(look); expects = it.recipe.needs; method = "recipe"; name = it.recipe.label.replace(/^an? /, "");
  } else if (it.builder) {
    const b = findBuilder(it.text)!, out = b.build(describeRequest(b, it.text));
    if (!out.ok || !out.program) throw new Error(out.reason ?? `the ${b.label} builder could not make that`);
    parts = out.program.scene.objects.map((o) => ({ ...o, name: out.program!.parts.find((q) => q.id === o.id)?.name ?? undefined }) as NewObject).map((o) => (o.name ? o : { ...o, name: undefined })); method = `${b.label} builder`; name = b.label;
  } else { parts = [it.solid!.make(it.color ?? "#b98cff", { ...it.surfaces, ...glowing })]; method = "solid"; expects = [parts[0].name!]; }
  // Every part says what it belongs to, and the whole stands on the ground at the asked size.
  const e = EditableWorld.create("measure");
  e.insert(parts, "text", name);
  const m = measure(e.program()), box = m.total.clone(); m.free();
  const k = it.scale, c = box.getCenter(new THREE.Vector3()), ids = e.world.objects.map((o) => o.id);
  const r = e.apply([...(k !== 1 ? [{ op: "transform" as const, ids, scaleBy: k }] : []), { op: "transform", ids, move: [0, 0, 0] }]);
  if (!r.ok) throw new Error(r.reason);
  const m2 = measure(e.program()), b2 = m2.total.clone(), c2 = b2.getCenter(new THREE.Vector3()); m2.free(); void c;
  const centre: Vec3 = it.builder || it.solid ? [-c2.x, -b2.min.y, -c2.z] : [0, -b2.min.y, 0];
  e.apply([{ op: "transform", ids, move: centre }]);
  return { name, parts: e.world.objects.map(({ groupId: _g, source: _s, ...o }) => o), method, expects, kind: it.recipe?.kind };
}

export interface TextBuild { ok: boolean; reason?: string; world: EditableWorld; understood: Understanding; methods: string[]; made: string[] }
/** Words → a whole, lit and framed world (or the things alone, to put in one that is already open: `into`). */
export function makeFromText(text: string, opts: { into?: EditableWorld; name?: string; ground?: boolean } = {}): TextBuild {
  const u = understand(text), seed = seedFrom(text) % 100_000, methods: string[] = [], made: string[] = [], name = opts.name ?? (text.trim().replace(/^(please )?(create|make|build|generate|design|model)( me)?\s+/i, "").replace(/^\w/, (c) => c.toUpperCase()).slice(0, 60) || "World");
  const place = u.place && !opts.into ? u.place : undefined;
  const world = opts.into ?? (place ? EditableWorld.fromPreset(place, name, seed) : EditableWorld.create(name, { seed }));
  if (!u.items.length && !place) return { ok: false, reason: `there is no recipe for ${u.unknown.length ? `“${u.unknown.join(" ")}”` : "that"}. Known things: ${RECIPES.map((r) => r.id).join(", ")}; solids: ${SOLIDS.map((s) => s.label).join(", ")}; builders: gearbox, v8 engine, cabin, molecule, circuit, cell, fabric, furniture, garment; places: ${Object.keys(PRESETS).join(", ")}. Anything else can be given as parts.`, world, understood: u, methods, made };
  const boxes: THREE.Box3[] = []; let right = 0;
  const open = opts.into && world.world.objects.length ? measure(world.program()) : null;
  if (open) { right = Number.isFinite(open.total.max.x) && open.total.max.x < 30 ? open.total.max.x + 0.4 : 0; open.free(); }
  // "a cat on a box": the second thing named is the support, so it is built first.
  const order = u.items.map((it, i) => ({ it, rel: u.items[i].relation, of: i - 1 }));
  const at: Vec3[] = [], tops: number[] = [], aloftIds: string[] = [];
  const sized = order.map(({ it }) => { const m = makeItem(it, seed), e = EditableWorld.create("m"); e.insert(m.parts, "text"); const q = measure(e.program()), b = q.total.clone(); q.free(); return { m, b, s: b.getSize(new THREE.Vector3()) }; });
  const lift = new Array(order.length).fill(0) as number[];
  // Relations read "first REL second": the second is placed at the origin of the pair, the first against it.
  order.forEach(({ rel, of }, i) => {
    const me = sized[i].s, its = of >= 0 ? sized[of].s : null, row = sized[i].m ? order[i].it.count : 1;
    if (!its) { at[i] = [right ? right + me.x / 2 : 0, 0, 0]; }
    else {
      const o = at[of], gap = 0.25 + Math.min(0.6, me.x * 0.15);
      if (rel === "on") { at[i] = [...o]; const up = sized[i].b.max.y; for (let k = of; k >= 0; k--) if (at[k][0] === o[0] && at[k][2] === o[2]) lift[k] += up; }
      else if (rel === "above") { at[i] = [...o]; lift[of] += me.y + 0.35; }
      else if (rel === "under") { at[i] = [...o]; lift[of] += me.y + 0.35; }
      else if (rel === "behind") at[i] = [o[0], 0, o[2] + (its.z + me.z) / 2 + gap];
      else if (rel === "front") at[i] = [o[0], 0, o[2] - (its.z + me.z) / 2 - gap];
      else if (rel === "left") at[i] = [o[0] + (its.x + me.x) / 2 + gap, 0, o[2]];
      else if (rel === "right") at[i] = [o[0] - (its.x + me.x) / 2 - gap, 0, o[2]];
      else if (rel === "around") at[i] = [...o];
      else { const edge = Math.max(...boxes.map((b) => b.max.x)); at[i] = [edge + gap + me.x / 2, 0, o[2]]; }
    }
    const spread = rel === "around" ? 0 : (row - 1) * (me.x + 0.25);
    boxes.push(new THREE.Box3(new THREE.Vector3(at[i][0] - me.x / 2, 0, at[i][2] - me.z / 2), new THREE.Vector3(at[i][0] + me.x / 2 + spread, me.y, at[i][2] + me.z / 2)));
    tops.push(me.y);
  });
  order.forEach(({ it, rel, of }, i) => {
    const { m, s } = sized[i];
    for (let n = 0; n < it.count; n++) {
      const ring = rel === "around" && of >= 0, R = ring ? Math.hypot(sized[of].s.x, sized[of].s.z) / 2 + s.x : 0, a = (n / it.count) * Math.PI * 2;
      const pos: Vec3 = ring ? [at[i][0] + Math.sin(a) * R, 0, at[i][2] + Math.cos(a) * R] : [at[i][0] + n * (s.x + 0.25), lift[i], at[i][2]];
      const r = world.insertStep(m.parts, it.builder ? "builder" : "text", `make ${m.name}`, "lelu", { group: it.count > 1 ? `${title(m.name)} ${n + 1}` : title(m.name), at: pos });
      if (!r.ok) throw new Error(r.reason);
      made.push(...r.ids);
      if (lift[i] > 0 && (order[i + 1]?.rel === "above" || order[i + 1]?.rel === "under") && r.groupId) aloftIds.push(r.groupId);
    }
    methods.push(`${m.name}: ${m.method}`);
  });
  const aloft = [...new Set(aloftIds)];
  const expects = [...new Set(sized.flatMap(({ m }) => m.expects))];
  if (!opts.into) {
    const m = made.length ? measure(world.program()) : null, b = new THREE.Box3();
    if (m) { for (const id of made) { const q = m.box.get(id); if (q) b.union(q); } m.free(); }
    if (!place && opts.ground !== false && !b.isEmpty()) { const s = b.getSize(new THREE.Vector3()), r = Math.max(2, Math.hypot(s.x, s.z) * 1.6), c = b.getCenter(new THREE.Vector3()); world.insert([{ id: "ground", name: "Ground", shape: "cylinder", size: { radius: r, height: 0.04, segments: 64 }, position: [c.x, -0.022, c.z], color: "#39415a", roughness: 0.95, metalness: 0 }], "text"); }
    if (place && !b.isEmpty()) {
      // Stand on the land, and keep trees and rocks out of the thing and out of the camera's way.
      if (place === "ocean" && u.items.some((it) => it.noun === "boat" || it.noun === "fish")) world.world.objects = world.world.objects.filter((o) => o.shape !== "terrain" && o.shape !== "tree");
      const land = world.world.objects.find((o) => o.shape === "terrain" && !o.repeat), y = land ? Math.max(...[[b.min.x, b.min.z], [b.max.x, b.min.z], [b.min.x, b.max.z], [b.max.x, b.max.z], [0, 0]].map(([x, z]) => terrainHeight(land, x, z))) : place === "ocean" ? 0.05 : place === "runway" ? 0.3 : 0;
      world.apply([{ op: "transform", ids: made, move: [0, y, 0] }]);
      b.translate(new THREE.Vector3(0, y, 0));
      const cam = frameBox(b, [0.62, 0.34, 1], 48, 1), clear = Math.hypot(cam.position[0], cam.position[2]) + 2, own = new Set(made), grow = b.clone().expandByScalar(0.3), m2 = measure(world.program());
      world.world.objects = world.world.objects.filter((o) => own.has(o.id) || o.repeat || ["terrain", "water", "plane", "stars"].includes(o.shape) || (place === "runway" && o.shape !== "garment") || !m2.box.get(o.id)?.intersectsBox(grow)).map((o) => (!own.has(o.id) && o.repeat && o.repeat.pattern !== "line" ? { ...o, repeat: { ...o.repeat, clear } } : o));
      m2.free();
    }
    if (!b.isEmpty()) world.world.camera = frameBox(b, place ? [0.62, 0.34, 1] : [0.62, 0.42, 1], place ? 48 : 38, 1);
    world.world.brief = { text, parts: expects, ...(aloft.length ? { aloft } : {}) };
  } else if (expects.length) world.world.brief = { text: [world.world.brief?.text, text].filter(Boolean).join("; "), parts: [...new Set([...(world.world.brief?.parts ?? []), ...expects])] };
  world.made = made;
  return { ok: true, world, understood: u, methods: [...(place ? [`${place}: environment`] : []), ...methods], made };
}
const title = (s: string) => s.replace(/^\w/, (c) => c.toUpperCase());
export type { Scene3DProgram };
