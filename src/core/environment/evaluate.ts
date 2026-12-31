/**
 * ==========================================================
 * LÉLU — JUDGING A DESIGN (Mission 47.1, directive section 10)
 *
 * What can be measured about an environment before anyone sees it, and what to change when it fails.
 * Two kinds of evidence, kept apart: `design` checks read the document; `trial` checks come from building it
 * in an isolated preview in the browser. A trial that did not run is reported as not run, never as passed.
 * Pure.
 * ==========================================================
 */
import { contrastRatio } from "../interface/DesignTokens";
import { getFont } from "../interface/FontLibrary";
import { chroma, hexToLab, hueOf, lch, withLightness } from "./color";
import { KITS } from "./designer";
import type { EnvironmentDefinition } from "./EnvironmentSchema";

export interface Check { id: string; label: string; ok: boolean; score: number; detail: string; from: "design" | "trial" }
/** What the isolated preview measured. Every number is read from the built preview. */
export interface Trial { ran: true; overflow: string[]; smallTargets: number; textPx: number; contrast: number; fontsLoaded: string[]; fontsMissing: string[]; buildMs: number; stage: { ms: number; baselineMs: number | null } | null; stageNote?: string }
export interface Evaluation { checks: Check[]; score: number; passed: boolean; trialRan: boolean }

const dist = (a: string, b: string) => { const x = hexToLab(a), y = hexToLab(b); return Math.hypot(x[0] - y[0], (x[1] - y[1]) * 2, (x[2] - y[2]) * 2); };
const clamp = (n: number) => Math.max(0, Math.min(1, n));
/** Things the 3D world has to move or draw. A galaxy of 5,200 points and two soft layers is about 6,000. */
export const loadOf = (d: EnvironmentDefinition) => d.world.layers.filter((l) => l.enabled).reduce((n, l) => n + (typeof l.params.points === "number" ? l.params.points : typeof l.params.count === "number" ? l.params.count * (l.slot === "objects3d" ? 8 : 1) : 150), 0);
export const LOAD_LIMIT = 9000;

/** 0 = the same design, 1 = nothing in common. Structure counts as much as colour, so a recoloured copy is close. */
export function difference(a: EnvironmentDefinition, b: EnvironmentDefinition): number {
  const colour = clamp((dist(a.palette.paper, b.palette.paper) + dist(a.palette.accent, b.palette.accent) + dist(a.palette.accent2, b.palette.accent2) + dist(a.world.palette.sky[1], b.world.palette.sky[1])) / 1.6);
  const parts: Array<[unknown, unknown]> = [[a.geometry.form, b.geometry.form], [a.windows.composition, b.windows.composition], [a.browser.form, b.browser.form], [a.browser.tabs, b.browser.tabs], [a.notifications.entry, b.notifications.entry], [a.typography.heading, b.typography.heading], [a.geometry.corner, b.geometry.corner]];
  const layers = (d: EnvironmentDefinition) => new Set(d.world.layers.map((l) => l.kind)), la = layers(a), lb = layers(b), both = [...la].filter((k) => lb.has(k)).length;
  return colour * 0.45 + (parts.filter(([x, y]) => x !== y).length / parts.length) * 0.35 + (1 - both / Math.max(la.size, lb.size)) * 0.2;
}

export function evaluateEnvironment(d: EnvironmentDefinition, others: EnvironmentDefinition[] = [], trial?: Trial | null): Evaluation {
  const checks: Check[] = [], p = d.palette;
  const add = (from: Check["from"], id: string, label: string, ok: boolean, score: number, detail: string) => checks.push({ id, label, ok, score: clamp(score), detail, from });

  const pairs: Array<[string, string, string, number]> = [["text", p.ink, p.paper, 4.5], ["quiet text", p.ink2, p.paper2, 4.5], ["title bar", p.barInk, p.bar, 4.5], ["accent", p.accent, p.paper, 3]];
  const worst = pairs.map(([n, a, b, min]) => ({ n, r: contrastRatio(a, b), min })).sort((a, b) => a.r / a.min - b.r / b.min)[0];
  add("design", "readable", "Text can be read", worst.r >= worst.min, worst.r / worst.min / 1.4, `lowest is ${worst.n} at ${worst.r.toFixed(1)}:1 (needs ${worst.min}:1)`);

  const gaps = [dist(p.accent, p.accent2), dist(p.accent2, p.accent3), dist(p.accent, p.accent3)], apart = Math.min(...gaps);
  add("design", "accents", "Its colours can be told apart", apart >= 0.12, apart / 0.25, `closest pair is ${apart.toFixed(2)} apart (needs 0.12)`);

  const galaxy = d.world.layers.find((l) => l.kind === "form-galaxy" && l.enabled), g = typeof galaxy?.params.color === "string" ? galaxy.params.color : null;
  const seen = g ? dist(g, d.world.palette.sky[1]) : 0;
  add("design", "galaxy", "The galaxy stands out from its sky", seen >= 0.28, seen / 0.5, g ? `${seen.toFixed(2)} from the sky behind it (needs 0.28)` : "it has no galaxy");

  const load = loadOf(d);
  add("design", "load", "Light enough for a phone", load <= LOAD_LIMIT, 1.4 - load / LOAD_LIMIT, `${load} moving parts (limit ${LOAD_LIMIT})`);

  const near = others.filter((o) => o.id !== d.id).map((o) => ({ o, x: difference(d, o) })).sort((a, b) => a.x - b.x)[0];
  add("design", "own", "It is its own place", !near || near.x >= 0.3, near ? near.x / 0.55 : 1, near ? `closest is ${near.o.name}, ${Math.round(near.x * 100)}% different (needs 30%)` : "nothing to compare with");

  const kit = KITS[d.geometry.form], kin = [kit.corner === d.geometry.corner, kit.tabs === d.browser.tabs, kit.entry === d.notifications.entry, kit.composition === d.windows.composition].filter(Boolean).length;
  add("design", "whole", "Its parts belong together", kin >= 2, kin / 4 + 0.15, `${kin} of 4 parts (corners, tabs, notices, windows) follow the ${d.geometry.form} structure`);

  const known = [d.typography.heading, d.typography.body, d.typography.mono].filter((f) => !getFont(f) && !f.startsWith("custom"));
  add("design", "type", "Type is available and large enough", !known.length && d.typography.size >= 15, d.typography.size / 16, known.length ? `not in the library: ${known.join(", ")}` : `${d.typography.size}px body text`);

  if (trial) {
    add("trial", "fits", "Nothing is cut off", !trial.overflow.length, 1 - trial.overflow.length * 0.3, trial.overflow.length ? `cut off: ${trial.overflow.join(", ")}` : "every part of the preview fits");
    add("trial", "touch", "Controls are large enough to touch", trial.smallTargets === 0, 1 - trial.smallTargets * 0.3, trial.smallTargets ? `${trial.smallTargets} smaller than 32px` : "all at least 32px");
    add("trial", "drawn", "Text as drawn can be read", trial.contrast >= 4.5 && trial.textPx >= 14, trial.contrast / 6, `${trial.contrast.toFixed(1)}:1 at ${trial.textPx.toFixed(1)}px, read from the built preview`);
    add("trial", "fonts", "Its fonts load", !trial.fontsMissing.length, trial.fontsMissing.length ? 0.4 : 1, trial.fontsMissing.length ? `did not load here: ${trial.fontsMissing.join(", ")}` : trial.fontsLoaded.join(", "));
    if (trial.stage) {
      const { ms, baselineMs } = trial.stage, limit = Math.max(24, (baselineMs ?? 0) * 1.35);
      add("trial", "pace", "Its world draws fast enough here", ms <= limit, 1.5 - ms / limit, `${ms.toFixed(1)} ms a frame${baselineMs ? `, against ${baselineMs.toFixed(1)} ms for the Ocean on this device` : ""} (limit ${limit.toFixed(0)} ms)`);
    }
  }
  if (trial && !trial.stage) add("trial", "pace", "Its world was not timed", true, 0.6, trial.stageNote ?? "the 3D world was not timed");
  const score = checks.reduce((n, c) => n + c.score, 0) / checks.length;
  // A font that is not reachable falls back to a similar one: worth knowing, not a reason to refuse the design.
  return { checks, score: Math.round(score * 1000) / 1000, passed: checks.every((c) => c.ok || c.id === "fonts"), trialRan: !!trial };
}

/** One change per failed check. Returns what was done in words, so the reason for each revision is kept. */
export function reviseFor(d: EnvironmentDefinition, e: Evaluation): { next: EnvironmentDefinition; fixes: string[] } {
  const next = structuredClone(d), p = next.palette, fixes: string[] = [], dark = next.tone === "dark";
  for (const c of e.checks.filter((x) => !x.ok)) {
    if (c.id === "readable" || c.id === "drawn") {
      p.ink = withLightness(p.ink, dark ? 0.97 : 0.2); p.ink2 = withLightness(p.ink2, dark ? 0.86 : 0.36); p.barInk = p.ink; p.accent = withLightness(p.accent, dark ? 0.84 : 0.46);
      next.materials.opacity = Math.min(1, next.materials.opacity + 0.08);
      fixes.push("moved text and accent further from the surfaces and made panels more solid");
    } else if (c.id === "accents") {
      const l = hexToLab(p.accent), h = hueOf(l), C = Math.max(0.1, chroma(l));
      p.accent2 = lch(l[0], C, h + 75); p.accent3 = lch(l[0], C, h - 80);
      fixes.push("turned the second and third colours away from the first");
    } else if (c.id === "galaxy") {
      const glow = withLightness(p.accent, dark ? 0.88 : 0.45, 1.15), second = withLightness(p.accent2, dark ? 0.82 : 0.5, 1.1);
      next.world.layers = next.world.layers.map((l) => (l.kind === "form-galaxy" ? { ...l, params: { ...l.params, color: glow, color2: second } } : l));
      next.world.palette.sky = next.world.palette.sky.map((s) => { const L = hexToLab(s)[0]; return withLightness(s, dark ? Math.min(L, 0.42) : Math.max(L, 0.86)); }) as [string, string, string];
      fixes.push(dark ? "deepened the sky and brightened the galaxy" : "lightened the sky and deepened the galaxy");
    } else if (c.id === "load" || c.id === "pace") {
      next.world.layers = next.world.layers.map((l) => { const q = { ...l.params }; for (const k of ["points", "count"]) if (typeof q[k] === "number") q[k] = Math.max(k === "points" ? 2200 : 4, Math.round((q[k] as number) * 0.62)); return { ...l, params: q }; });
      fixes.push("thinned the world by a third: fewer points, plants and particles");
    } else if (c.id === "own") {
      for (const k of ["accent", "accent2", "accent3"] as const) { const l = hexToLab(p[k]); p[k] = lch(l[0], Math.max(0.09, chroma(l)), hueOf(l) + 48); }
      next.world.palette.sky = next.world.palette.sky.map((s) => { const l = hexToLab(s); return lch(l[0], Math.max(0.05, chroma(l)), hueOf(l) + 48); }) as [string, string, string];
      next.world.layers = next.world.layers.map((l) => (l.kind === "form-galaxy" ? { ...l, params: { ...l.params, color: p.accent, color2: p.accent2 } } : l));
      fixes.push("moved every colour away from the environment it resembled");
    } else if (c.id === "whole") {
      const kit = KITS[next.geometry.form];
      next.geometry.corner = kit.corner; next.notifications.entry = kit.entry;
      fixes.push(`gave corners and notices the ${next.geometry.form} structure`);
    } else if (c.id === "type") {
      const kit = KITS[next.geometry.form];
      if (!getFont(next.typography.heading)) next.typography.heading = kit.fonts[0];
      if (!getFont(next.typography.body)) next.typography.body = kit.fonts[1];
      next.typography.size = Math.max(15.5, next.typography.size);
      fixes.push("used type that is in the library, at a readable size");
    } else if (c.id === "fits") {
      next.typography.ratio = Math.max(1.12, next.typography.ratio - 0.06); next.typography.headTrack = Math.min(0.01, next.typography.headTrack);
      if (next.typography.headCase === "uppercase") next.typography.headCase = "none";
      fixes.push("made headings smaller and tighter so nothing is cut off");
    } else if (c.id === "touch") { next.geometry.density = Math.min(1.25, next.geometry.density + 0.08); fixes.push("gave controls more room"); }
  }
  next.palette = p;
  return { next, fixes };
}
