/**
 * ==========================================================
 * LÉLU — THE SIX WORLDS (Mission 47.1, directive section 5)
 *
 * Ocean, Forest, Flower, Crystal, Circuit and Doodle as full environment definitions. They are data: the
 * same document an image or LÉLU herself produces, so nothing here has a privilege a generated world lacks.
 * Pure.
 * ==========================================================
 */
import type { LayerSlot, ParamValue } from "../worlds/WorldSchema";
import { validateEnvironment, type DefinitionInput, type EnvironmentDefinition, type EnvironmentPalette } from "./EnvironmentSchema";

type Layer = { slot: LayerSlot; kind: string; id?: string; opacity?: number; params?: Record<string, ParamValue>; transform?: { x?: number; y?: number; z?: number; scale?: number; rotation?: number } };

/** A world config with the panel and motion layers every environment needs, from its own palette. */
export function worldOf(id: string, name: string, p: EnvironmentPalette, sky: [string, string, string], glow: string, layers: Layer[], o: { wind?: number; height?: number; distance?: number; motion?: number } = {}) {
  return {
    id: `env-${id}`, name, families: [`env-${id}`],
    palette: { sky, accent: p.accent, glow, ink: p.ink },
    layers: [...layers.map((l) => (l.kind === "sky" ? { ...l, params: { srgb: 1, ...l.params } } : l)), { slot: "spatialUI", kind: "panel-frame", params: { tint: p.paper, edge: p.rule, glow: p.accent, blur: 14 } }, { slot: "motion", kind: "motion", params: { wind: o.wind ?? 0.4, parallax: 0.5 } }].map((l, i) => ({ depth: i, ...l, id: (l as Layer).id ?? `${id}-${l.kind}-${i}`, label: l.kind })),
    camera: { auto: true, distance: o.distance ?? 30, height: o.height ?? 6 },
    motion: o.motion ?? 1, density: 1, quality: "auto", mode: "combined",
  };
}
const L = (slot: LayerSlot, kind: string, params: Record<string, ParamValue> = {}, more: Partial<Layer> = {}): Layer => ({ slot, kind, params, ...more });

/**
 * Round 7: five depth layers every world carries — a hazy far silhouette, mid-depth props, near foreground
 * pieces at the lens, drifting haze bands and additive light shafts. The style picks the world's own shapes.
 */
export function depthLayers(style: string, c: { far: string; haze: string; glow: string; mid: string; mid2: string; fg: string; fg2: string; haze2: string; shaft: string; shaft2: string }, mode = "top"): Layer[] {
  return [
    // Round 15: solid 3D objects of the world's own shape at every depth, so turning or moving the camera shows real volume and parallax.
    L("objects3d", "depth-3d", { style, color: c.mid2, color2: c.glow, glow: c.glow, far: c.far, colour: c.haze }),
    L("objects3d", "parallax-far", { style, color: c.far, haze: c.haze, glow: c.glow }),
    L("objects3d", "parallax-mid", { style, count: 14, color: c.mid, color2: c.mid2, glow: c.glow }),
    L("objects3d", "parallax-fg", { style, color: c.fg, color2: c.fg2, glow: c.glow }),
    L("atmosphere", "haze-bands", { style, color: c.haze, color2: c.haze2 }),
    L("atmosphere", "light-shafts", { style, mode, count: 7, color: c.shaft, color2: c.shaft2 }),
  ];
}

const DEFS: DefinitionInput[] = [];
const add = (d: DefinitionInput) => DEFS.push({ origin: "builtin", version: 1, ...d });

{
  const p: EnvironmentPalette = { paper: "#052436", paper2: "#0a3a50", ink: "#e6fbff", ink2: "#9fd3e0", accent: "#4ff2dc", accent2: "#5b9bff", accent3: "#b78cff", rule: "#1c6a80", frame: "#2f93a3", bar: "#062c40", barInk: "#e6fbff", danger: "#ff8f8f", success: "#6ef7b0", warning: "#ffd98a" };
  add({
    id: "ocean", name: "Ocean Galaxy", concept: "A galaxy seen from under water: its arms are currents, its stars are plankton that light when touched.",
    rationale: "Everything flows: surfaces carry a waterline, tabs float like bubbles, notices rise through the surface.",
    palette: p, typography: { body: "nunito", heading: "comfortaa", mono: "space-mono", size: 15.5, ratio: 1.22, weight: 400, headWeight: 600, headTrack: 0.01, lineHeight: 1.62, rationale: "Round, open letters read like something worn smooth by water." },
    geometry: { form: "fluid", corner: "wave", radius: 22, rule: 1, density: 1.05 }, materials: { opacity: 0.82, blur: 16, shadow: 0.45, glow: 0.5, refraction: 0.5, textureOpacity: 0.4 },
    lighting: { ambient: 0.7, key: 1.1, keyColor: "#a8fff0", from: [-0.3, 1], fog: 0.022 },
    world: worldOf("ocean", "Ocean Galaxy", p, ["#0e7e96", "#053d5c", "#011526"], "#7dfbe6", [
      L("foundation", "sky", { rays: 1, tex: 1 }), L("foundation", "seabed", { color: "#1c6d72", peak: "#7cc6a4", height: 4 }), L("objects3d", "form-galaxy", { form: "fluid", color: "#4ff2dc", color2: "#5b9bff", points: 5200, radius: 11 }, { transform: { y: 19, z: -20 } }),
      L("objects3d", "kelp", { color: "#1fae8e", tip: "#b8ff9a", count: 90 }), L("objects3d", "coral", { count: 26 }), L("objects3d", "jellyfish", { count: 6, color: "#b78cff" }), L("atmosphere", "bubbles", { count: 420, color: "#c9fff6" }), L("atmosphere", "fireflies", { count: 500, color: "#6affea" }), L("atmosphere", "fog", { color: "#0a4f6e", density: 0.013 }),
      ...depthLayers("ocean", { far: "#02131f", haze: "#0a5872", glow: "#5fe8e0", mid: "#0a3540", mid2: "#19a89a", fg: "#031a24", fg2: "#0b7d70", haze2: "#052a40", shaft: "#c6fff4", shaft2: "#3bc6d6" }, "top"),
    ], { wind: 0.3, height: 6 }),
    windows: { composition: "current" }, browser: { form: "floating", tabs: "bubbles", toolbar: "full" }, notifications: { entry: "surface", place: "top" },
    motion: { profile: "fluid", durationMs: 460, easing: "gentle", float: 4 }, transition: { durationMs: 2400 }, interaction: "ripple", icons: { weight: 1.7, join: "round" },
  });
}
{
  const p: EnvironmentPalette = { paper: "#142117", paper2: "#1f3122", ink: "#f1f3df", ink2: "#b9c7a2", accent: "#b7e36a", accent2: "#d79a4d", accent3: "#f3e3a8", rule: "#4d6a3c", frame: "#7a5b36", bar: "#1a2a1b", barInk: "#f1f3df", danger: "#f08a6c", success: "#9be27d", warning: "#eec15c" };
  add({
    id: "forest", name: "Forest Galaxy", concept: "A galaxy that grew: one trunk of light that keeps splitting, with leaves where the stars were.",
    rationale: "Paths branch instead of listing: tabs hang from a trunk, windows are cut like leaves, notices unfold.",
    palette: p, typography: { body: "lora", heading: "fraunces", mono: "ibm-plex-mono", size: 15.5, ratio: 1.25, weight: 400, headWeight: 500, headTrack: 0, lineHeight: 1.65, rationale: "A brushed serif has the irregular edge of bark and is comfortable to read for long." },
    geometry: { form: "branching", corner: "leaf", radius: 16, rule: 1.5, density: 1.05 }, materials: { opacity: 0.94, blur: 4, shadow: 0.6, glow: 0.12, refraction: 0.05, textureOpacity: 0.5 },
    lighting: { ambient: 0.55, key: 1.5, keyColor: "#ffe9b0", from: [0.6, 0.9], fog: 0.03 },
    world: worldOf("forest", "Forest Galaxy", p, ["#102e28", "#4a7458", "#f2d9a0"], "#ffe9a8", [
      L("foundation", "sky", { sun: 0.6, tex: 2 }), L("foundation", "stars", { count: 900 }), L("foundation", "terrain", { color: "#2c5230", peak: "#7a8c4a", river: "#9fd0b8", height: 5 }), L("objects3d", "form-galaxy", { form: "branching", color: "#d9f08a", color2: "#d79a4d", points: 5200, radius: 11 }, { transform: { y: 20, z: -22 } }),
      L("objects3d", "branches", { color: "#4a3522", leaf: "#8fc24a" }), L("objects3d", "trees", { count: 90, color: "#24452a" }), L("atmosphere", "leaves", { count: 160, color: "#d9b45a" }), L("atmosphere", "fireflies", { count: 240, color: "#ffe9a8" }), L("atmosphere", "fog", { color: "#2c4a34", density: 0.014 }),
      ...depthLayers("forest", { far: "#07160f", haze: "#7c9a6a", glow: "#ffe9a0", mid: "#0f2a1c", mid2: "#7ab04e", fg: "#08140f", fg2: "#3f7038", haze2: "#1d3a2a", shaft: "#fff0b8", shaft2: "#ffd27a" }, "diagL"),
    ], { wind: 0.5, height: 5 }),
    windows: { composition: "canopy" }, browser: { form: "research", tabs: "branches", toolbar: "full" }, notifications: { entry: "unfold", place: "top" },
    motion: { profile: "calm", durationMs: 520, easing: "gentle", float: 1 }, transition: { durationMs: 2600 }, interaction: "grow", icons: { weight: 1.8, join: "round" },
  });
}
{
  const p: EnvironmentPalette = { paper: "#fff3f4", paper2: "#fde1e8", ink: "#4a1733", ink2: "#7c4763", accent: "#c8326f", accent2: "#f08a5d", accent3: "#8d5bc4", rule: "#efb3c6", frame: "#e28aa8", bar: "#fbd3df", barInk: "#4a1733", danger: "#b3202c", success: "#2f7d4a", warning: "#9a6400" };
  add({
    id: "flower", name: "Flower Galaxy", concept: "A galaxy as an opening flower: rings of petals around a golden heart, seen in morning light.",
    rationale: "A light world. Things open from their centre: panels are petal-cut, tabs sit around the page's foot, notices bloom.",
    palette: p, typography: { body: "quicksand", heading: "cormorant", mono: "ibm-plex-mono", size: 16, ratio: 1.28, weight: 500, headWeight: 600, headTrack: 0.01, lineHeight: 1.6, rationale: "Fine tapering strokes for the headings, a soft round face for reading." },
    geometry: { form: "petal", corner: "petal", radius: 18, rule: 1, density: 1.08 }, materials: { opacity: 0.93, blur: 8, shadow: 0.25, glow: 0.18, refraction: 0.15, textureOpacity: 0.35 },
    lighting: { ambient: 1, key: 1.4, keyColor: "#fff1d6", from: [0.4, 1], fog: 0.012 },
    world: worldOf("flower", "Flower Galaxy", p, ["#a83e72", "#ee96b0", "#ffe3bd"], "#ffd98a", [
      L("foundation", "sky", { sun: 0.28, clouds: 0.62, tex: 3 }), L("foundation", "terrain", { color: "#8fb36a", height: 3.5 }), L("objects3d", "form-galaxy", { form: "petal", color: "#d63a78", color2: "#ffb35c", points: 5600, radius: 10, solid: true }, { transform: { y: 20, z: -20 } }),
      L("objects3d", "flora", { count: 130, color: "#e8538a", color2: "#ffb35c", leaf: "#5f9150" }), L("atmosphere", "petals", { count: 220, color: "#f27ba2" }), L("atmosphere", "fog", { color: "#fbd3dc", density: 0.01 }),
      ...depthLayers("flower", { far: "#5e2444", haze: "#f4b3c1", glow: "#ffd27a", mid: "#8a2a55", mid2: "#ff9a52", fg: "#8f2a55", fg2: "#ff9fb6", haze2: "#b85680", shaft: "#fff0c8", shaft2: "#ff9f6a" }, "diagR"),
    ], { wind: 0.45, height: 6 }),
    windows: { composition: "bloom" }, browser: { form: "conventional", tabs: "petals", toolbar: "quiet" }, notifications: { entry: "bloom", place: "top" },
    motion: { profile: "fluid", durationMs: 480, easing: "spring", float: 2 }, transition: { durationMs: 2400 }, interaction: "bloom", icons: { weight: 1.5, join: "round" },
  });
}
{
  const p: EnvironmentPalette = { paper: "#141230", paper2: "#221f4a", ink: "#f5f4ff", ink2: "#b9b6e6", accent: "#9be8ff", accent2: "#d59bff", accent3: "#ffffff", rule: "#5a56a8", frame: "#a5b8ff", bar: "#1b1840", barInk: "#f5f4ff", danger: "#ff8fb0", success: "#8ff0c8", warning: "#ffe08f" };
  add({
    id: "crystal", name: "Crystal Galaxy", concept: "A galaxy frozen mid-turn: light enters one face, splits, and leaves by another.",
    rationale: "Edges are cut, never rounded. Light comes from one side and every bevel answers it.",
    palette: p, typography: { body: "inter", heading: "syne", mono: "jetbrains-mono", size: 15, ratio: 1.2, weight: 400, headWeight: 600, headCase: "uppercase", headTrack: 0.08, lineHeight: 1.55, rationale: "Wide, sharply terminated capitals against a quiet, exact text face." },
    geometry: { form: "crystalline", corner: "cut", radius: 4, rule: 1, density: 0.98 }, materials: { opacity: 0.72, blur: 22, shadow: 0.4, glow: 0.45, refraction: 1, textureOpacity: 0.25 },
    lighting: { ambient: 0.6, key: 2, keyColor: "#ffffff", from: [-0.8, 0.7], fog: 0.008 },
    world: worldOf("crystal", "Crystal Galaxy", p, ["#0d0a30", "#241c78", "#5a46c8"], "#dff6ff", [
      L("foundation", "sky", { sun: 0.35, tex: 4 }), L("foundation", "stars", { count: 1500 }), L("objects3d", "form-galaxy", { form: "crystalline", color: "#c9f3ff", color2: "#d59bff", points: 5200, radius: 11 }, { transform: { y: 19, z: -20 } }),
      L("objects3d", "crystal-cluster", { count: 34, color: "#9be8ff", color2: "#d59bff" }), L("atmosphere", "glints", { count: 260, color: "#ffffff" }), L("atmosphere", "aurora", { colorA: "#9be8ff", colorB: "#d59bff" }, { opacity: 0.45 }),
      ...depthLayers("crystal", { far: "#0a0722", haze: "#3d2f8f", glow: "#cfe9ff", mid: "#1e1858", mid2: "#8f7bff", fg: "#0c092a", fg2: "#4b3bb0", haze2: "#140e3e", shaft: "#eff7ff", shaft2: "#b48cff" }, "diagL"),
    ], { wind: 0.1, height: 6 }),
    windows: { composition: "facet" }, browser: { form: "spatial", tabs: "shards", toolbar: "full" }, notifications: { entry: "assemble", place: "top" },
    motion: { profile: "calm", durationMs: 320, easing: "standard", float: 1.5 }, transition: { durationMs: 2200 }, interaction: "fracture", icons: { weight: 1.3, join: "miter" },
  });
}
{
  const p: EnvironmentPalette = { paper: "#07140f", paper2: "#0d2219", ink: "#e9fff4", ink2: "#93c9ae", accent: "#3dffa2", accent2: "#ffb454", accent3: "#46d5ff", rule: "#1f6b49", frame: "#c98f3c", bar: "#0a1c14", barInk: "#e9fff4", danger: "#ff7a6b", success: "#3dffa2", warning: "#ffd166" };
  add({
    id: "circuit", name: "Circuit Galaxy", concept: "A galaxy laid out as a board: a core, a bus, and pulses that carry every event to where it belongs.",
    rationale: "Nothing floats free. Every tab is a node on a bus and every notice arrives along a trace.",
    palette: p, typography: { body: "space-grotesk", heading: "space-mono", mono: "jetbrains-mono", size: 15, ratio: 1.18, weight: 400, headWeight: 700, headCase: "uppercase", headTrack: 0.06, lineHeight: 1.5, rationale: "Fixed-width headings line up like silkscreen labels." },
    geometry: { form: "circuit", corner: "square", radius: 3, rule: 1, density: 0.92 }, materials: { opacity: 0.95, blur: 2, shadow: 0.35, glow: 0.4, refraction: 0, textureOpacity: 0.4 },
    lighting: { ambient: 0.6, key: 0.9, keyColor: "#a8ffd8", from: [0, 1], fog: 0.02 },
    world: worldOf("circuit", "Circuit Galaxy", p, ["#010806", "#041c14", "#0c4430"], "#7dffc4", [
      L("foundation", "sky", { grid: 0.8, tex: 5 }), L("objects3d", "form-galaxy", { form: "circuit", color: "#3dffa2", color2: "#ffb454", points: 5200, radius: 12 }, { transform: { y: 19, z: -20 } }),
      L("objects3d", "circuit-net", { color: "#3dffa2", color2: "#ffb454", traces: 90 }), L("atmosphere", "glints", { count: 160, color: "#ffcf7a" }), L("atmosphere", "fog", { color: "#062018", density: 0.012 }),
      ...depthLayers("circuit", { far: "#010704", haze: "#0a4a33", glow: "#7dffc4", mid: "#032018", mid2: "#1fbf7f", fg: "#02130e", fg2: "#0f7a55", haze2: "#02110c", shaft: "#b8ffe0", shaft2: "#2fe89a" }, "v"),
    ], { wind: 0, height: 7 }),
    windows: { composition: "trace" }, browser: { form: "split", tabs: "nodes", toolbar: "full" }, notifications: { entry: "trace", place: "bottom" },
    motion: { profile: "lively", durationMs: 220, easing: "standard", float: 0 }, transition: { durationMs: 2000 }, interaction: "pulse", icons: { weight: 1.5, join: "miter" },
  });
}
{
  const p: EnvironmentPalette = { paper: "#fffdf4", paper2: "#fff3c4", ink: "#1f1d2b", ink2: "#565269", accent: "#d6336c", accent2: "#2f7de1", accent3: "#f2a900", rule: "#1f1d2b", frame: "#1f1d2b", bar: "#cdeaff", barInk: "#1f1d2b", danger: "#c92a2a", success: "#1f7a3f", warning: "#8a5a00" };
  add({
    id: "doodle", name: "Doodle Universe", concept: "A universe in the margin of a notebook: planets, stars and loops drawn with the same three felt pens.",
    rationale: "A light, playful world. Lines wobble, shadows are drawn, notices are sketched in front of you.",
    palette: p, typography: { body: "nunito", heading: "caveat", mono: "space-mono", size: 16, ratio: 1.3, weight: 500, headWeight: 600, headTrack: 0, lineHeight: 1.55, rationale: "Handwriting for titles only; the reading text stays a plain round sans." },
    geometry: { form: "handdrawn", corner: "wobble", radius: 18, rule: 2, density: 1 }, materials: { opacity: 1, blur: 0, shadow: 0.35, glow: 0, refraction: 0, textureOpacity: 0.6 },
    lighting: { ambient: 1.2, key: 0.4, keyColor: "#ffffff", from: [-0.5, 1], fog: 0 },
    world: worldOf("doodle", "Doodle Universe", p, ["#fff7e8", "#fff1dc", "#ffe8c2"], "#f2a900", [
      L("foundation", "sky", { paper: 1, tex: 6 }), L("objects3d", "form-galaxy", { form: "handdrawn", color: "#1f1d2b", color2: "#d6336c", points: 5600, radius: 9, solid: true }, { transform: { y: 20, z: -20 } }),
      L("objects3d", "sketch-forms", { count: 16 }),
      ...depthLayers("doodle", { far: "#2a2a5c", haze: "#fff1d6", glow: "#f2a900", mid: "#1f1d2b", mid2: "#d6336c", fg: "#1f1d2b", fg2: "#f2a900", haze2: "#ffe2b8", shaft: "#fff2c0", shaft2: "#ffc45e" }, "diagL"),
    ], { wind: 0.2, height: 6 }),
    windows: { composition: "sketch" }, browser: { form: "canvas", tabs: "notes", toolbar: "full" }, notifications: { entry: "draw", place: "top" },
    motion: { profile: "lively", durationMs: 300, easing: "linear", float: 0 }, transition: { durationMs: 2200 }, interaction: "wiggle", icons: { weight: 2.2, join: "round" },
  });
}

export const WORLD_ORDER = ["ocean", "forest", "flower", "crystal", "circuit", "doodle"] as const;
export const BUILTIN_ENVIRONMENTS: EnvironmentDefinition[] = DEFS.map((d) => {
  const { definition, issues } = validateEnvironment({ format: "lelu-environment", schema: 1, ...d });
  if (!definition) throw new Error(`built-in environment ${String(d.id)}: ${issues.join("; ")}`);
  return definition;
});
