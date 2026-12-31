/**
 * ==========================================================
 * LÉLU — FROM WHAT WAS SEEN TO A DESIGN (Mission 47.1, directive sections 4 and 10)
 *
 * Turns a picture's measurements, or a concept in words, into a full environment definition. Every choice
 * says which measurement caused it, so a person can disagree with a reason rather than with a mood.
 * Deterministic; the same input gives the same environment. Pure.
 * ==========================================================
 */
import { hexToLab, hueOf, lch, mixHex, withLightness } from "./color";
import { validateEnvironment, type Corner, type EnvComposition, type EnvironmentDefinition, type EnvironmentPalette, type BrowserForm, type Interaction, type NoteEntry, type TabForm } from "./EnvironmentSchema";
import type { Form } from "./forms";
import { swatchOf, type ImageFeatures, type Swatch } from "./imageAnalysis";
import { worldOf } from "./worlds";

interface Kit { composition: EnvComposition; corner: Corner; tabs: TabForm; browser: BrowserForm; entry: NoteEntry; interaction: Interaction; fonts: [heading: string, body: string, mono: string]; fontWhy: string; layers: (p: EnvironmentPalette) => Parameters<typeof worldOf>[5] }
const L = (slot: string, kind: string, params: Record<string, string | number | boolean> = {}, more: object = {}) => ({ slot, kind, params, ...more }) as Parameters<typeof worldOf>[5][number];

/** What each structure implies for everything built on it. The picture chooses the structure; colour, light, weight and pace stay its own. */
export const KITS: Record<Form, Kit> = {
  fluid: { composition: "current", corner: "wave", tabs: "bubbles", browser: "floating", entry: "surface", interaction: "ripple", fonts: ["comfortaa", "nunito", "space-mono"], fontWhy: "round, open letters for curved, level edges", layers: (p) => [L("atmosphere", "bubbles", { count: 260, color: p.accent3 }), L("objects3d", "kelp", { color: p.accent2, tip: p.accent, count: 50 })] },
  branching: { composition: "canopy", corner: "leaf", tabs: "branches", browser: "research", entry: "unfold", interaction: "grow", fonts: ["fraunces", "lora", "ibm-plex-mono"], fontWhy: "a brushed serif for upright, grained shapes", layers: (p) => [L("objects3d", "branches", { color: mixHex(p.frame, "#2a1c10", 0.5), leaf: p.accent }), L("atmosphere", "leaves", { count: 120, color: p.accent2 })] },
  petal: { composition: "bloom", corner: "petal", tabs: "petals", browser: "conventional", entry: "bloom", interaction: "bloom", fonts: ["cormorant", "quicksand", "ibm-plex-mono"], fontWhy: "tapering strokes for shapes that curve round a centre", layers: (p) => [L("objects3d", "flora", { count: 90, color: p.accent, color2: p.accent2, leaf: mixHex(p.accent3, "#4f8a4a", 0.6) }), L("atmosphere", "petals", { count: 160, color: p.accent })] },
  crystalline: { composition: "facet", corner: "cut", tabs: "shards", browser: "spatial", entry: "assemble", interaction: "fracture", fonts: ["syne", "inter", "jetbrains-mono"], fontWhy: "sharp, wide capitals for straight slanted edges", layers: (p) => [L("objects3d", "crystal-cluster", { count: 28, color: p.accent, color2: p.accent2 }), L("atmosphere", "glints", { count: 200, color: p.accent3 })] },
  circuit: { composition: "trace", corner: "square", tabs: "nodes", browser: "split", entry: "trace", interaction: "pulse", fonts: ["space-mono", "space-grotesk", "jetbrains-mono"], fontWhy: "fixed-width letters for a level, upright grid", layers: (p) => [L("objects3d", "circuit-net", { color: p.accent, color2: p.accent2, traces: 70 }), L("atmosphere", "glints", { count: 120, color: p.accent2 })] },
  handdrawn: { composition: "sketch", corner: "wobble", tabs: "notes", browser: "canvas", entry: "draw", interaction: "wiggle", fonts: ["caveat", "nunito", "space-mono"], fontWhy: "handwriting for titles, because the picture is drawn; plain type for reading", layers: () => [L("objects3d", "sketch-forms", { count: 12 })] },
  molten: { composition: "caldera", corner: "chipped", tabs: "vents", browser: "documents", entry: "rise", interaction: "flare", fonts: ["unbounded", "exo-2", "ibm-plex-mono"], fontWhy: "wide, heavy headings for rock and heat", layers: (p) => [L("objects3d", "basalt", { count: 90, color: mixHex(p.paper2, "#5a4038", 0.4), lava: p.accent, haze: p.paper2 }), L("atmosphere", "embers", { count: 320, color: p.accent2 })] },
  code: { composition: "stream", corner: "notch", tabs: "lines", browser: "galaxy", entry: "decode", interaction: "decode", fonts: ["jetbrains-mono", "ibm-plex-mono", "jetbrains-mono"], fontWhy: "letters of one width, because everything here is written in columns", layers: (p) => [L("objects3d", "code-columns", { count: 130, color: p.accent, head: p.accent3 }), L("objects3d", "code-lines", { count: 20, color: p.accent, color2: p.accent2 })] },
  sprayed: { composition: "mural", corner: "torn", tabs: "stickers", browser: "wall", entry: "spray", interaction: "spray", fonts: ["sedgwick", "rubik", "space-mono"], fontWhy: "a marker hand for titles, plain square letters for reading", layers: (p) => [L("objects3d", "graffiti-wall", { color: p.accent, color2: p.accent2, color3: p.accent3 }), L("atmosphere", "aerosol", { count: 260, color: p.accent, color2: p.accent2, color3: p.accent3 })] },
  plumed: { composition: "fan", corner: "scallop", tabs: "eyes", browser: "feathers", entry: "unfurl", interaction: "shimmer", fonts: ["playfair", "manrope", "space-mono"], fontWhy: "a high-contrast serif for the spread of a fan, a calm sans for reading", layers: (p) => [L("objects3d", "peacock-fan", { color: p.accent, color2: p.accent2, color3: p.accent3 }), L("objects3d", "plume-eyes", { count: 24, color: p.accent, color2: p.accent3, color3: p.accent2 }), L("atmosphere", "glints", { count: 140, color: p.accent3 })] },
  mirrored: { composition: "corridor", corner: "miter", tabs: "frames", browser: "corridor", entry: "echo", interaction: "glide", fonts: ["cinzel", "space-grotesk", "jetbrains-mono"], fontWhy: "engraved Roman capitals for a hall of mirrors, a clear grotesk for reading", layers: (p) => [L("objects3d", "mirror-corridor", { color: p.accent, color2: p.accent2, color3: p.accent3, warm: p.accent2, cool: p.accent }), L("objects3d", "mirror-shards", { count: 14, color: p.accent, color2: p.accent2, color3: p.accent3 }), L("atmosphere", "motes", { count: 220, warm: p.accent2, cool: p.accent })] },
  chromed: { composition: "mirror", corner: "bevel", tabs: "seams", browser: "mirror", entry: "refract", interaction: "reflect", fonts: ["orbitron", "sora", "jetbrains-mono"], fontWhy: "spaced geometric capitals for polished metal, a clear round sans for reading", layers: (p) => [L("objects3d", "liquid-chrome", { cool: p.accent2, warm: p.accent3 }), L("objects3d", "chrome-drops", { count: 24, cool: p.accent2, warm: p.accent3 }), L("atmosphere", "glints", { count: 110, color: p.accent2 })] },
  inked: { composition: "block", corner: "inked", tabs: "windows", browser: "street", entry: "caption", interaction: "ink", fonts: ["lilita-one", "outfit", "space-mono"], fontWhy: "round, heavy cartoon letters for titles, a clean friendly sans for reading", layers: (p) => [L("objects3d", "suburban-street", { glow: p.accent2 }), L("objects3d", "dusk-clouds", { count: 7 }), L("atmosphere", "fireflies", { count: 110, color: p.accent2 })] },
  neutral: { composition: "current", corner: "round", tabs: "strip", browser: "conventional", entry: "rise", interaction: "press", fonts: ["manrope", "manrope", "ibm-plex-mono"], fontWhy: "no strong structure was found, so the type stays quiet", layers: (p) => [L("foundation", "stars", { count: 1200 }), L("atmosphere", "glints", { count: 140, color: p.accent })] },
};

const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

/** Semantic colours from measured ones: surfaces from what covers the picture, accents from what stands out in it. */
export function paletteFrom(swatches: Swatch[], light: boolean): EnvironmentPalette {
  const area = [...swatches].sort((a, b) => b.share - a.share);
  const ground = area.find((s) => (light ? s.L > 0.6 : s.L < 0.55)) ?? area[0];
  const strong = [...swatches].filter((s) => s.C > 0.03).sort((a, b) => b.C * (0.4 + Math.sqrt(b.share)) - a.C * (0.4 + Math.sqrt(a.share)));
  const accents: Swatch[] = [];
  for (const s of strong) if (accents.every((a) => hueGap(a.h, s.h) > 28)) accents.push(s);
  // A picture with one hue still needs parts that can be told apart: neighbours of the hue it has.
  const first = accents[0] ?? ground, base = first.C > 0.02 ? first.h : 255;
  while (accents.length < 3) accents.push(swatchOf(lch(light ? 0.55 : 0.78, Math.max(0.05, first.C * 0.8), base + (accents.length === 1 ? 40 : -55))));
  const C = Math.min(0.045, ground.C * 0.6 + 0.006), h = ground.C > 0.012 ? ground.h : base;
  const tone = (l: number, c = C) => lch(l, c, h);
  const pop = (s: Swatch) => withLightness(s.hex, light ? Math.min(0.56, Math.max(0.42, s.L)) : Math.max(0.74, Math.min(0.9, s.L)));
  const status = (hue: number) => lch(light ? 0.46 : 0.8, 0.13, hue);
  return light
    ? { paper: tone(0.975, C * 0.5), paper2: tone(0.935), ink: tone(0.24), ink2: tone(0.43), accent: pop(accents[0]), accent2: pop(accents[1]), accent3: pop(accents[2]), rule: tone(0.83, C * 1.4), frame: tone(0.7, C * 1.8), bar: tone(0.91, C * 1.2), barInk: tone(0.24), danger: status(27), success: status(150), warning: status(75) }
    : { paper: tone(0.19), paper2: tone(0.26), ink: tone(0.965, C * 0.3), ink2: tone(0.8, C * 0.6), accent: pop(accents[0]), accent2: pop(accents[1]), accent3: pop(accents[2]), rule: tone(0.44, C * 1.5), frame: tone(0.58, C * 1.7), bar: tone(0.225, C * 1.2), barInk: tone(0.965, C * 0.3), danger: status(18), success: status(152), warning: status(88) };
}

export interface DesignBrief { name: string; id: string; origin: "image" | "lelu" | "user"; form?: Form; parent?: string; concept?: string; assets?: EnvironmentDefinition["assets"]; motifs?: string[] }
export interface Designed { definition: EnvironmentDefinition; decisions: string[] }

export function designFromImage(f: ImageFeatures, brief: DesignBrief): Designed {
  const form = brief.form ?? f.forms[0].form, kit = KITS[form], light = f.drawn > 0.6 || f.lightness > 0.66;
  const p = paletteFrom(f.palette, light), e = f.edges, busy = f.texture.energy;
  const soft = Math.max(0, e.curved - e.straight * 0.4), sharp = kit.corner === "square" || kit.corner === "cut";
  // The deepest contrast of hue in the picture becomes the height of the sky: a blue sky stays over red rock.
  const below = [...f.palette].sort((a, b) => b.share - a.share)[0];
  const above = f.palette.filter((s) => s.C > 0.035 && s.share > 0.02 && hueGap(s.h, below.h) > 50).sort((a, b) => b.C * Math.sqrt(b.share) - a.C * Math.sqrt(a.share))[0];
  const top = above ? withLightness(above.hex, Math.max(0.27, Math.min(0.42, above.L))) : mixHex(f.bands[0], p.paper, 0.15);
  const sky = (light ? [f.bands[0], mixHex(f.bands[0], f.bands[1], 0.5), mixHex(f.bands[1], "#ffffff", 0.4)] : [top, mixHex(top, withLightness(below.hex, 0.5), 0.55), withLightness(below.hex, 0.6)]) as [string, string, string];
  const glow = [...f.palette].sort((a, b) => b.L + b.C - a.L - a.C)[0].hex;
  // Curved and level can be water or it can be rock and sand; the colour says which.
  const dry = form === "fluid" && f.warmth > 0.12, type = dry ? { fonts: ["fraunces", "lora", "ibm-plex-mono"], why: "soft, worn letters for layered, curving edges in warm colours" } : { fonts: kit.fonts, why: kit.fontWhy };
  const calm = 1 - Math.min(1, e.density * 0.6 + busy * 0.5);
  const galaxy = L("objects3d", "form-galaxy", { form, color: p.accent, color2: p.accent2, points: 5200, radius: 11, ...(light ? { solid: true } : {}) }, { transform: { y: 19, z: -20 } });
  const layers = [L("foundation", "sky", { sun: Math.round(f.light.strength * 60) / 100, ...(f.drawn > 0.6 ? { paper: 1 } : {}) }), ...(brief.assets?.relief && f.drawn <= 0.6 ? [L("foundation", "relief", { src: brief.assets.relief, height: 3 + f.contrast * 7 })] : []), galaxy, ...(dry ? [L("atmosphere", "fireflies", { count: 260, color: glow }), L("atmosphere", "leaves", { count: 60, color: p.accent3 })] : kit.layers(p)), ...(brief.assets?.ornament ? [L("graphics2d", "motif", { src: brief.assets.ornament, color: p.accent }, { opacity: light ? 0.3 : 0.38 })] : [])];
  const world = worldOf(brief.id, brief.name, p, sky, glow, layers, { wind: 0.15 + (1 - calm) * 0.5, motion: 0.6 + (1 - calm) * 0.7 });
  const { definition, issues } = validateEnvironment({
    format: "lelu-environment", schema: 1, id: brief.id, name: brief.name, version: 1, origin: brief.origin, ...(brief.parent ? { parent: brief.parent } : {}),
    concept: brief.concept ?? `A place built from a picture: its ${form === "neutral" ? "colours and light" : `${form} structure`}, its own colours, its light and its grain.`,
    rationale: `${type.why}. ${light ? "The picture is light, so the surfaces are paper." : "The picture is deep, so the surfaces are dark and the accents carry the light."}`,
    palette: p, typography: { heading: type.fonts[0], body: type.fonts[1], mono: type.fonts[2], size: 15.5, ratio: 1.18 + f.contrast * 0.12, weight: light ? 500 : 400, headWeight: f.contrast > 0.7 ? 700 : 600, headCase: sharp ? "uppercase" : "none", headTrack: sharp ? 0.06 : 0, lineHeight: 1.5 + calm * 0.12, rationale: type.why },
    geometry: { form, corner: kit.corner, radius: sharp ? 4 : Math.round(12 + soft * 18), rule: f.drawn > 0.6 ? 2 : 1, density: 0.94 + calm * 0.14 },
    materials: { opacity: light ? 0.94 : 0.8 + busy * 0.16, blur: Math.round(20 * (1 - busy)), shadow: 0.2 + f.light.strength * 0.4 + f.contrast * 0.15, glow: light ? 0.05 : Math.min(0.55, f.saturation * 0.35 + f.highlights * 0.4), refraction: form === "crystalline" ? 1 : f.highlights * 0.6, textureOpacity: Math.min(0.75, 0.25 + busy * 0.7) },
    lighting: { ambient: 0.4 + f.lightness * 0.8, key: 0.6 + f.light.strength * 1.6, keyColor: glow, from: f.light.from, fog: 0.01 },
    world, windows: { composition: kit.composition }, browser: { form: kit.browser, tabs: kit.tabs, toolbar: calm > 0.75 ? "quiet" : "full" }, notifications: { entry: kit.entry, place: form === "circuit" ? "bottom" : "top" },
    motion: { profile: calm > 0.7 ? "calm" : calm > 0.4 ? "fluid" : "lively", durationMs: Math.round(240 + calm * 280), easing: sharp ? "standard" : "gentle", float: sharp ? 0 : Math.round(calm * 3) },
    transition: { durationMs: 2000 + Math.round(calm * 700) }, interaction: kit.interaction, icons: { weight: 1.3 + f.contrast * 0.7, join: sharp ? "miter" : "round" }, assets: brief.assets, motifs: brief.motifs,
  });
  if (!definition) throw new Error(`the design could not be assembled: ${issues.join("; ")}`);
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  return {
    definition,
    decisions: [
      `Structure: ${form}${brief.form ? " (chosen by you)" : `, because it explains the picture best (${f.forms.slice(0, 3).map((s) => `${s.form} ${pct(s.score)}`).join(", ")})`}`,
      `Surfaces: ${light ? "light" : "dark"}, tinted with the colour that covers most of the picture; accents ${p.accent}, ${p.accent2}, ${p.accent3}`,
      `Corners: ${kit.corner}${sharp ? "" : `, radius ${definition.geometry.radius}`} from ${pct(e.curved)} curved edges`,
      `Light: key from ${f.light.from.map((n) => n.toFixed(1)).join(", ")}, so shadows and bevels fall the way they do in the picture`,
      `Materials: ${pct(definition.materials.opacity)} solid, blur ${definition.materials.blur}, grain ${pct(definition.materials.textureOpacity)} from a surface that is ${pct(busy)} busy`,
      `Movement: ${definition.motion.profile}, because the picture is ${pct(calm)} calm`,
      `Type (a suggestion, a picture cannot name a font): ${type.why}`,
      ...issues.filter((i) => i.startsWith("contrast")).map((i) => `Readability: ${i}`),
    ],
  };
}

/** Any saved world theme as an environment, so switching to it can go through the same proposal and undo. */
export function designFromColours(colours: string[], brief: DesignBrief & { light?: boolean; energy?: number }): Designed {
  const swatches = colours.map((c, i) => swatchOf(c, 1 / (i + 1.5))), form = brief.form ?? "neutral", light = brief.light ?? swatches[0].L > 0.66, energy = brief.energy ?? 0.4;
  const pal = [...swatches], bands = [colours[0], colours[1] ?? colours[0], colours[2] ?? colours[0]] as [string, string, string];
  const f: ImageFeatures = {
    palette: pal, relation: "varied", lightness: light ? 0.8 : 0.3, contrast: 0.7, saturation: 0.6, warmth: 0, bands,
    edges: { density: energy * 0.6, straight: form === "circuit" || form === "crystalline" ? 0.8 : 0.35, curved: form === "fluid" || form === "petal" ? 0.7 : 0.25, axis: form === "circuit" ? 0.9 : 0.3, diagonal: form === "crystalline" ? 0.8 : 0.3, horizontal: 0.4, vertical: 0.3 },
    symmetry: { mirror: 0.5, radial: form === "petal" ? 0.8 : 0.2 }, texture: { energy, fine: energy }, light: { from: [-0.4, 0.9], strength: 0.4 }, highlights: 0.2, focus: [0.5, 0.5], drawn: form === "handdrawn" ? 0.9 : 0.1, forms: [{ form, score: 1 }],
  };
  return designFromImage(f, { ...brief, form });
}
export const hueName = (hex: string): string => { const l = hexToLab(hex); if (Math.hypot(l[1], l[2]) < 0.03) return l[0] > 0.8 ? "white" : l[0] < 0.3 ? "black" : "grey"; const h = hueOf(l); return h < 20 || h >= 345 ? "rose" : h < 45 ? "red" : h < 75 ? "orange" : h < 110 ? "yellow" : h < 165 ? "green" : h < 215 ? "teal" : h < 280 ? "blue" : "violet"; };
