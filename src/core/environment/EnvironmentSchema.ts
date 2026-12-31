/**
 * ==========================================================
 * LÉLU — THE ENVIRONMENT DEFINITION (Mission 47.1)
 *
 * One versioned document describes a whole visual environment: colour, type, geometry, materials, light, the
 * 3D world behind everything, how windows are built, how the browser and the notifications behave, how it
 * moves, and what it looks like while it turns into another one. Everything on screen is DERIVED from it
 * (tokens, window language, world, browser, notifications), so two surfaces cannot disagree.
 *
 * The document itself lives in one place: InterfaceOrchestrator's live config. Nothing here stores anything.
 * Pure: no React, no DOM, no three.js.
 * ==========================================================
 */
import { contrastRatio, DEFAULT_TOKENS, isHexColor, mergeTokens, type DeepPartial, type DesignTokens } from "../interface/DesignTokens";
import type { LanguagePalette } from "../interface/CosmosLanguages";
import { validateWorld, type WorldConfig } from "../worlds/WorldSchema";
import { mixHex, readableOn } from "./color";
import { FORMS, type Form } from "./forms";

export const ENVIRONMENT_SCHEMA = 1;

export const ENV_COMPOSITIONS = ["current", "canopy", "bloom", "facet", "trace", "sketch", "caldera", "stream", "mural", "fan", "mirror", "block", "corridor"] as const;
export type EnvComposition = (typeof ENV_COMPOSITIONS)[number];
export const CORNERS = ["wave", "leaf", "petal", "cut", "square", "wobble", "round", "chipped", "notch", "torn", "scallop", "bevel", "inked", "miter"] as const;
export type Corner = (typeof CORNERS)[number];
export const BROWSER_FORMS = ["conventional", "spatial", "floating", "immersive", "research", "split", "canvas", "documents", "galaxy", "wall", "feathers", "mirror", "street", "corridor"] as const;
export type BrowserForm = (typeof BROWSER_FORMS)[number];
export const TAB_FORMS = ["strip", "bubbles", "branches", "petals", "shards", "nodes", "notes", "vents", "lines", "stickers", "eyes", "seams", "windows", "frames"] as const;
export type TabForm = (typeof TAB_FORMS)[number];
export const NOTE_ENTRIES = ["surface", "unfold", "bloom", "assemble", "trace", "draw", "rise", "decode", "spray", "unfurl", "refract", "caption", "echo"] as const;
export type NoteEntry = (typeof NOTE_ENTRIES)[number];
export const INTERACTIONS = ["ripple", "grow", "bloom", "fracture", "pulse", "wiggle", "press", "flare", "decode", "spray", "shimmer", "reflect", "ink", "glide"] as const;
export type Interaction = (typeof INTERACTIONS)[number];

export interface EnvironmentPalette extends LanguagePalette {
  success: string;
  warning: string;
}

export interface EnvironmentDefinition {
  format: "lelu-environment";
  schema: number;
  id: string;
  name: string;
  /** Rises with every saved revision of the same id. */
  version: number;
  origin: "builtin" | "image" | "lelu" | "user";
  /** What it was made from: another environment id, or an image key. */
  parent?: string;
  concept: string;
  rationale: string;
  tone: "light" | "dark";
  palette: EnvironmentPalette;
  typography: { body: string; heading: string; mono: string; size: number; ratio: number; weight: number; headWeight: number; headCase: "none" | "uppercase" | "lowercase"; headTrack: number; tracking: number; lineHeight: number; axes?: Record<string, number>; rationale: string };
  geometry: { form: Form; corner: Corner; radius: number; rule: number; density: number };
  materials: { opacity: number; blur: number; shadow: number; glow: number; refraction: number; textureOpacity: number };
  lighting: { ambient: number; key: number; keyColor: string; from: [number, number]; fog: number };
  world: WorldConfig;
  windows: { composition: EnvComposition };
  browser: { form: BrowserForm; tabs: TabForm; toolbar: "full" | "quiet" };
  notifications: { entry: NoteEntry; place: "top" | "bottom" };
  motion: { profile: "still" | "calm" | "fluid" | "lively"; durationMs: number; easing: "standard" | "gentle" | "spring" | "linear"; float: number };
  transition: { durationMs: number };
  interaction: Interaction;
  icons: { weight: number; join: "round" | "miter" | "bevel" };
  responsive: { mobileScale: number };
  accessibility: { minContrast: number };
  /** Keys in the local asset library ("img:…") or project files ("/…"). */
  assets: Partial<Record<"source" | "texture" | "ornament" | "relief", string>>;
  /** Traced outlines from the source image: closed paths in a 0..100 box, used by ornaments and the world. */
  motifs: string[];
}

export type DefinitionInput = DeepPartial<Omit<EnvironmentDefinition, "world" | "assets">> & { world?: unknown; assets?: Record<string, unknown> };

const num = (v: unknown, d: number, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const oneOf = <T extends string>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d);
const text = (v: unknown, d: string, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : d);

const BASE: EnvironmentPalette = { paper: "#0b1020", paper2: "#141b30", ink: "#eef2ff", ink2: "#a9b4d0", accent: "#7dd3fc", accent2: "#a78bfa", accent3: "#f0abfc", rule: "#33406a", frame: "#4b5c94", bar: "#111830", barInk: "#eef2ff", danger: "#fb7185", success: "#4ade80", warning: "#facc15" };
export const PALETTE_KEYS = Object.keys(BASE) as Array<keyof EnvironmentPalette>;

/** Text must be readable on every surface it is drawn on, whatever the palette was made from. */
export function repairPalette(p: EnvironmentPalette, min = 4.5): { palette: EnvironmentPalette; repaired: string[] } {
  const out = { ...p };
  const repaired: string[] = [];
  const fix = (key: keyof EnvironmentPalette, on: string[], at: number) => {
    const next = readableOn(out[key], on, at);
    if (next !== out[key]) repaired.push(key);
    out[key] = next;
  };
  // Two surfaces with opposite needs cannot share one ink: bring the inset surface toward the paper first.
  for (let i = 0; i < 6 && contrastRatio(readableOn(out.ink, [out.paper], min), out.paper2) < min; i++) { out.paper2 = mixHex(out.paper2, out.paper, 0.35); if (!repaired.includes("paper2")) repaired.push("paper2"); }
  fix("ink", [out.paper, out.paper2], min);
  fix("ink2", [out.paper, out.paper2], Math.min(min, 4.5));
  fix("barInk", [out.bar], min);
  fix("accent", [out.paper, out.paper2], 3);
  fix("danger", [out.paper, out.paper2], 3);
  return { palette: out, repaired };
}

export function validateEnvironment(input: unknown): { definition: EnvironmentDefinition | null; issues: string[] } {
  const issues: string[] = [];
  const d = input as (DefinitionInput & { format?: string }) | null;
  if (!d || typeof d !== "object" || Array.isArray(d)) return { definition: null, issues: ["an environment must be an object"] };
  if (d.format !== undefined && d.format !== "lelu-environment") return { definition: null, issues: [`"${String(d.format)}" is not an environment`] };
  if (typeof d.schema === "number" && d.schema > ENVIRONMENT_SCHEMA) return { definition: null, issues: [`made by a newer version (schema ${d.schema}); this app reads up to ${ENVIRONMENT_SCHEMA}`] };
  if (typeof d.name !== "string" || !d.name.trim()) return { definition: null, issues: ["an environment needs a name"] };
  if (!d.world || typeof d.world !== "object") return { definition: null, issues: ["an environment needs a world: without one it is only a colour theme"] };
  const { world, issues: worldIssues } = validateWorld(d.world);
  issues.push(...worldIssues);
  if (!world || !world.layers.length) return { definition: null, issues: [...issues, "the world has no usable layer"] };

  const pal = { ...BASE };
  for (const k of PALETTE_KEYS) {
    const v = d.palette?.[k];
    if (v === undefined) issues.push(`palette.${k} missing: default used`);
    else if (isHexColor(v)) pal[k] = v.length === 4 ? `#${[...v.slice(1)].map((c) => c + c).join("")}`.toLowerCase() : v.toLowerCase();
    else issues.push(`palette.${k}: not a #rrggbb colour`);
  }
  const minContrast = num(d.accessibility?.minContrast, 4.5, 4.5, 12);
  const { palette, repaired } = repairPalette(pal, minContrast);
  if (repaired.length) issues.push(`contrast repaired: ${repaired.join(", ")}`);

  const t = d.typography ?? {}, g = d.geometry ?? {}, m = d.materials ?? {}, l = d.lighting ?? {}, mo = d.motion ?? {};
  const id = text(d.id, d.name, 60).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || "environment";
  const assets: EnvironmentDefinition["assets"] = {};
  for (const k of ["source", "texture", "ornament", "relief"] as const) {
    const v = d.assets?.[k];
    if (v === undefined) continue;
    // Local library keys and the app's own files only: a definition can never make the app call out.
    if (typeof v === "string" && /^(img:[\w-]{4,80}|\/[\w./-]{1,200})$/.test(v) && !v.includes("..") && !v.startsWith("//")) assets[k] = v;
    else issues.push(`assets.${k}: only local assets are allowed`);
  }
  const definition: EnvironmentDefinition = {
    format: "lelu-environment",
    schema: ENVIRONMENT_SCHEMA,
    id,
    name: text(d.name, "Untitled", 60),
    version: Math.round(num(d.version, 1, 1, 1e6)),
    origin: oneOf(d.origin, ["builtin", "image", "lelu", "user"], "user"),
    ...(typeof d.parent === "string" ? { parent: d.parent.slice(0, 80) } : {}),
    concept: text(d.concept, "", 400),
    rationale: text(d.rationale, "", 600),
    tone: contrastRatio(palette.paper, "#000000") > 6 ? "light" : "dark",
    palette,
    typography: {
      body: text(t.body, "system-sans", 80), heading: text(t.heading, "system-sans", 80), mono: text(t.mono, "system-mono", 80),
      size: num(t.size, 15, 13, 20), ratio: num(t.ratio, 1.22, 1.05, 1.5), weight: num(t.weight, 400, 100, 900), headWeight: num(t.headWeight, 600, 100, 900),
      headCase: oneOf(t.headCase, ["none", "uppercase", "lowercase"], "none"), headTrack: num(t.headTrack, 0, -0.05, 0.3), tracking: num(t.tracking, 0, -0.02, 0.1), lineHeight: num(t.lineHeight, 1.55, 1.25, 2),
      ...(t.axes ? { axes: Object.fromEntries(Object.entries(t.axes).filter(([k, v]) => /^[A-Za-z0-9]{4}$/.test(k) && Number.isFinite(v)).slice(0, 8)) as Record<string, number> } : {}),
      rationale: text(t.rationale, "", 400),
    },
    geometry: { form: oneOf(g.form, FORMS, "neutral"), corner: oneOf(g.corner, CORNERS, "round"), radius: num(g.radius, 18, 0, 48), rule: num(g.rule, 1, 0, 4), density: num(g.density, 1, 0.8, 1.25) },
    materials: { opacity: num(m.opacity, 0.9, 0.55, 1), blur: num(m.blur, 14, 0, 40), shadow: num(m.shadow, 0.5, 0, 1), glow: num(m.glow, 0.3, 0, 1), refraction: num(m.refraction, 0, 0, 1), textureOpacity: num(m.textureOpacity, 0.35, 0, 1) },
    lighting: { ambient: num(l.ambient, 0.6, 0, 2), key: num(l.key, 1, 0, 3), keyColor: isHexColor(l.keyColor) ? l.keyColor : "#ffffff", from: [num(l.from?.[0], -0.4, -1, 1), num(l.from?.[1], 0.8, -1, 1)], fog: num(l.fog, 0.02, 0, 0.12) },
    world,
    windows: { composition: oneOf(d.windows?.composition, ENV_COMPOSITIONS, "current") },
    browser: { form: oneOf(d.browser?.form, BROWSER_FORMS, "conventional"), tabs: oneOf(d.browser?.tabs, TAB_FORMS, "strip"), toolbar: oneOf(d.browser?.toolbar, ["full", "quiet"], "full") },
    notifications: { entry: oneOf(d.notifications?.entry, NOTE_ENTRIES, "rise"), place: oneOf(d.notifications?.place, ["top", "bottom"], "top") },
    motion: { profile: oneOf(mo.profile, ["still", "calm", "fluid", "lively"], "calm"), durationMs: num(mo.durationMs, 280, 0, 900), easing: oneOf(mo.easing, ["standard", "gentle", "spring", "linear"], "standard"), float: num(mo.float, 0, 0, 10) },
    transition: { durationMs: num(d.transition?.durationMs, 2200, 400, 6000) },
    interaction: oneOf(d.interaction, INTERACTIONS, "press"),
    icons: { weight: num(d.icons?.weight, 1.6, 0.8, 3), join: oneOf(d.icons?.join, ["round", "miter", "bevel"], "round") },
    responsive: { mobileScale: num(d.responsive?.mobileScale, 0.96, 0.85, 1.15) },
    accessibility: { minContrast },
    assets,
    motifs: (Array.isArray(d.motifs) ? d.motifs : []).filter((p): p is string => typeof p === "string" && p.length < 1400 && /^M[\d\s.,MLCZz-]+$/.test(p)).slice(0, 8),
  };
  return { definition, issues };
}

/** The identity a surface compares to know whether anything changed. */
export const keyOf = (d: EnvironmentDefinition | null): string => (d ? `${d.id}@${d.version}` : "none");
export const languageIdOf = (d: EnvironmentDefinition): string => `env:${keyOf(d)}`;

/* ---------------- derived: design tokens (what InterfaceOrchestrator stores and LÉLU's tools read) ---------------- */

export function environmentTokens(d: EnvironmentDefinition, customFontIds: string[] = []): DesignTokens {
  const p = d.palette, t = d.typography, m = d.materials;
  return mergeTokens(DEFAULT_TOKENS, {
    palette: { background: p.paper, surface: p.paper, surfaceAlt: p.paper2, text: p.ink, textMuted: p.ink2, accent: p.accent, accentSoft: p.accent2, border: p.rule, glow: p.accent, success: p.success, warning: p.warning, danger: p.danger },
    typography: { bodyFont: t.body, headingFont: t.heading, monoFont: t.mono, baseSize: t.size, scaleRatio: t.ratio, bodyWeight: t.weight, headingWeight: t.headWeight, letterSpacing: t.tracking, headingLetterSpacing: t.headTrack, lineHeight: t.lineHeight, textAlign: "left", headingCase: t.headCase, mobileScale: d.responsive.mobileScale, rationale: t.rationale },
    materials: { surfaceOpacity: m.opacity, blur: m.blur, borderWidth: d.geometry.rule, borderOpacity: 1, radius: d.geometry.radius, windowShape: d.geometry.corner === "square" || d.geometry.corner === "cut" ? "rect" : d.geometry.corner === "round" ? "rounded" : "organic", shadowDepth: m.shadow, glowStrength: m.glow, density: d.geometry.density },
    lighting: { ambient: d.lighting.ambient, keyIntensity: d.lighting.key, keyColor: d.lighting.keyColor, rimColor: p.accent, fogColor: d.world.palette.sky[2], fogDensity: d.lighting.fog },
    motion: { profile: d.motion.profile, durationMs: d.motion.durationMs, easing: d.motion.easing, floatAmplitude: d.motion.float },
    environment: { gradientStops: d.world.palette.sky, nebulaColors: [p.accent, p.accent2, p.accent3], particleColor: d.world.palette.glow },
  }, customFontIds).tokens;
}

/** A token patch made while an environment is on becomes a new revision of that environment, not a second theme beside it. */
export function foldTokens(d: EnvironmentDefinition, patch: DeepPartial<DesignTokens>): EnvironmentDefinition {
  const p = patch.palette ?? {}, t = patch.typography ?? {}, m = patch.materials ?? {}, mo = patch.motion ?? {}, l = patch.lighting ?? {};
  const paper = p.surface ?? p.background;
  const set = <T,>(v: T | undefined, old: T) => v ?? old;
  const next: DefinitionInput = {
    ...d, version: d.version + 1, origin: d.origin === "builtin" ? "user" : d.origin,
    palette: { ...d.palette, ...(paper ? { paper, bar: paper } : {}), ...(p.surfaceAlt ? { paper2: p.surfaceAlt } : {}), ...(p.text ? { ink: p.text, barInk: p.text } : {}), ...(p.textMuted ? { ink2: p.textMuted } : {}), ...(p.accent ? { accent: p.accent } : {}), ...(p.accentSoft ? { accent2: p.accentSoft } : {}), ...(p.border ? { rule: p.border } : {}), ...(p.danger ? { danger: p.danger } : {}), ...(p.success ? { success: p.success } : {}), ...(p.warning ? { warning: p.warning } : {}) },
    typography: { ...d.typography, body: set(t.bodyFont, d.typography.body), heading: set(t.headingFont, d.typography.heading), mono: set(t.monoFont, d.typography.mono), size: set(t.baseSize, d.typography.size), ratio: set(t.scaleRatio, d.typography.ratio), weight: set(t.bodyWeight, d.typography.weight), headWeight: set(t.headingWeight, d.typography.headWeight), lineHeight: set(t.lineHeight, d.typography.lineHeight), tracking: set(t.letterSpacing, d.typography.tracking), headTrack: set(t.headingLetterSpacing, d.typography.headTrack) },
    geometry: { ...d.geometry, radius: set(m.radius, d.geometry.radius), rule: set(m.borderWidth, d.geometry.rule), density: set(m.density, d.geometry.density) },
    materials: { ...d.materials, opacity: set(m.surfaceOpacity, d.materials.opacity), blur: set(m.blur, d.materials.blur), shadow: set(m.shadowDepth, d.materials.shadow), glow: set(m.glowStrength, d.materials.glow) },
    lighting: { ...d.lighting, ambient: set(l.ambient, d.lighting.ambient), key: set(l.keyIntensity, d.lighting.key), keyColor: set(l.keyColor, d.lighting.keyColor), fog: set(l.fogDensity, d.lighting.fog) },
    motion: { ...d.motion, profile: set(mo.profile, d.motion.profile), durationMs: set(mo.durationMs, d.motion.durationMs), easing: set(mo.easing, d.motion.easing), float: set(mo.floatAmplitude, d.motion.float) },
  };
  return validateEnvironment(next).definition ?? d;
}

/** Plain-language differences between two environments, for the approval bar. */
export function describeChange(a: EnvironmentDefinition | null, b: EnvironmentDefinition | null): string[] {
  if (!b) return a ? [`leave ${a.name} and return to the original Cosmos`] : [];
  if (!a) return [`turn the whole app into ${b.name}: ${b.geometry.form} structure, ${b.windows.composition} windows, ${b.browser.form} browser with ${b.browser.tabs} tabs`, `notifications ${b.notifications.entry}; ${b.world.layers.length} world layers`];
  const out: string[] = [];
  if (a.id !== b.id) out.push(`morph from ${a.name} to ${b.name}`);
  const changed = PALETTE_KEYS.filter((k) => a.palette[k] !== b.palette[k]);
  if (changed.length) out.push(`colours: ${changed.slice(0, 6).join(", ")}${changed.length > 6 ? ` and ${changed.length - 6} more` : ""}`);
  const say = (label: string, x: unknown, y: unknown) => { if (JSON.stringify(x) !== JSON.stringify(y)) out.push(`${label}: ${typeof y === "string" ? `${String(x)} → ${y}` : "changed"}`); };
  say("structure", a.geometry.form, b.geometry.form);
  say("corners", a.geometry.corner, b.geometry.corner);
  say("windows", a.windows.composition, b.windows.composition);
  say("browser", a.browser.form, b.browser.form);
  say("tabs", a.browser.tabs, b.browser.tabs);
  say("notifications", a.notifications.entry, b.notifications.entry);
  say("heading font", a.typography.heading, b.typography.heading);
  say("body font", a.typography.body, b.typography.body);
  say("materials", a.materials, b.materials);
  say("lighting", a.lighting, b.lighting);
  say("motion", a.motion, b.motion);
  say("geometry", { ...a.geometry, form: 0, corner: 0 }, { ...b.geometry, form: 0, corner: 0 });
  say("type scale", { ...a.typography, heading: 0, body: 0 }, { ...b.typography, heading: 0, body: 0 });
  say("world", { ...a.world, updatedAt: 0 }, { ...b.world, updatedAt: 0 });
  return out.length ? out : a.version !== b.version ? [`${b.name} version ${b.version}`] : [];
}
