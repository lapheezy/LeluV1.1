/**
 * An environment compiled to what the interface reads: a window language (structure) and CSS custom
 * properties (look). Every colour is written as a reference to one `--env-*` variable, so while two
 * environments morph only those few variables move and everything on screen follows them together.
 * Pure.
 */
import { tokensToCssVariables } from "../interface/DesignTokens";
import type { CosmosLanguage } from "../interface/CosmosLanguages";
import { fontStack, isKnownFont } from "../interface/FontLibrary";
import { mixHex } from "./color";
import { environmentTokens, languageIdOf, PALETTE_KEYS, type Corner, type EnvironmentDefinition, type EnvironmentPalette } from "./EnvironmentSchema";

const kebab = (k: string) => k.replace(/([A-Z])/g, "-$1").replace(/(\d)/, "-$1").toLowerCase();
export const envVar = (k: keyof EnvironmentPalette) => `--env-${kebab(k)}`;
const v = (k: keyof EnvironmentPalette) => `var(${envVar(k)})`;
const fade = (k: keyof EnvironmentPalette, pct: number) => `color-mix(in srgb, ${v(k)} ${Math.round(pct)}%, transparent)`;

/** Only the colours: the part that is interpolated frame by frame during a morph. */
export function paletteVariables(p: EnvironmentPalette): Record<string, string> {
  return Object.fromEntries(PALETTE_KEYS.map((k) => [envVar(k), p[k]]));
}
export function mixPalette(a: EnvironmentPalette, b: EnvironmentPalette, t: number): EnvironmentPalette {
  return Object.fromEntries(PALETTE_KEYS.map((k) => [k, mixHex(a[k], b[k], t)])) as unknown as EnvironmentPalette;
}

export function cornerRadius(corner: Corner, r: number): string {
  const n = (k: number) => `${Math.round(r * k)}px`;
  switch (corner) {
    case "wave": return `${n(1.5)} ${n(2.4)} ${n(1.6)} ${n(2.8)} / ${n(2.2)} ${n(1.4)} ${n(2.5)} ${n(1.6)}`;
    case "leaf": return `${n(2.2)} ${n(0.3)} ${n(2.2)} ${n(0.3)}`;
    case "bevel": return `${n(0.35)} ${n(0.7)}`;
    case "miter": return "0px";
    case "inked": return `${n(0.4)} ${n(0.4)} ${n(0.12)} ${n(0.12)}`;
    case "scallop": return `${n(1.2)} ${n(1.2)} ${n(1.2)} ${n(1.2)} / ${n(1.9)} ${n(1.9)} ${n(0.35)} ${n(0.35)}`;
    case "petal": return `${n(2.4)} ${n(2.4)} ${n(2.4)} ${n(0.4)}`;
    case "cut": return "2px";
    case "square": case "notch": case "chipped": case "torn": return `${Math.min(r, 3)}px`;
    case "wobble": return `${n(9)} ${n(0.8)} ${n(8)} ${n(0.8)} / ${n(0.8)} ${n(8)} ${n(0.8)} ${n(9)}`;
    default: return `${r}px`;
  }
}
/** Corners taken off with a clip, for the forms that are not round. */
export function cornerClip(corner: Corner, size: number): string {
  const s = size, k = (n: number) => `${Math.round(s * n)}px`, far = (n: number) => `calc(100% - ${k(n)})`;
  // Rock broken off at four uneven places; a card with its lower corner cut like a punched one.
  if (corner === "chipped") return `polygon(${k(1)} 0, 62% 0, 64% ${k(0.25)}, ${far(0.6)} ${k(0.25)}, 100% ${k(0.9)}, 100% ${far(0.5)}, ${far(1.3)} 100%, 30% 100%, 28% ${far(0.25)}, ${k(0.5)} ${far(0.25)}, 0 ${far(1)}, 0 ${k(0.6)})`;
  // A poster torn off a wall: the tear runs along the top and the foot.
  if (corner === "torn") return `polygon(0 ${k(0.35)}, 9% ${k(0.1)}, 21% ${k(0.5)}, 34% 0, 47% ${k(0.3)}, 63% ${k(0.05)}, 78% ${k(0.45)}, 91% ${k(0.1)}, 100% ${k(0.4)}, 100% ${far(0.3)}, 88% 100%, 72% ${far(0.45)}, 57% ${far(0.05)}, 41% ${far(0.4)}, 26% 100%, 12% ${far(0.35)}, 0 ${far(0.05)})`;
  if (corner === "notch") return `polygon(0 0, 100% 0, 100% ${far(1.2)}, ${far(1.2)} 100%, 0 100%)`;
  // Mirror frame: every corner cut at 45 degrees like a mitered frame.
  if (corner === "miter") return `polygon(${k(0.6)} 0, ${far(0.6)} 0, 100% ${k(0.6)}, 100% ${far(0.6)}, ${far(0.6)} 100%, ${k(0.6)} 100%, 0 ${far(0.6)}, 0 ${k(0.6)})`;
  return corner === "cut" ? `polygon(${size}px 0, 100% 0, 100% calc(100% - ${size}px), calc(100% - ${size}px) 100%, 0 100%, 0 ${size}px)` : "none";
}

export function environmentLanguage(d: EnvironmentDefinition, families: Record<string, string> = {}): CosmosLanguage {
  const font = (id: string) => (families[id] ? `"${families[id]}", ${fontStack("system-sans")}` : fontStack(id));
  return {
    id: languageIdOf(d) as `env:${string}`, name: d.name, territory: d.concept, blurb: d.rationale || d.concept,
    composition: d.windows.composition, tone: d.tone, palette: d.palette,
    fonts: { body: font(d.typography.body), heading: font(d.typography.heading), mono: font(d.typography.mono) },
    shape: { rule: d.geometry.rule, radius: d.geometry.radius, headCase: d.typography.headCase, headTrack: `${d.typography.headTrack}em`, headWeight: d.typography.headWeight },
    shadow: windowShadow(d),
  };
}

function windowShadow(d: EnvironmentDefinition): string {
  const s = d.materials.shadow, y = Math.round(6 + s * 26);
  const glow = d.materials.glow > 0.05 ? `, 0 0 ${Math.round(18 + d.materials.glow * 50)}px ${fade("accent", d.materials.glow * 55)}` : "";
  // A drawn page has a drawn shadow: flat, offset, no blur.
  if (d.geometry.form === "handdrawn") return `${Math.round(3 + s * 5)}px ${Math.round(4 + s * 6)}px 0 ${fade("frame", 34)}`;
  const light = `inset ${d.lighting.from[0] < 0 ? 1 : -1}px 1px 0 ${fade("accent3", 26 + d.materials.refraction * 40)}`;
  return `0 ${y}px ${y * 2}px rgba(2,6,23,${(0.16 + s * 0.4).toFixed(2)}), ${light}${glow}`;
}

const EASE = { standard: "cubic-bezier(.2,0,0,1)", gentle: "cubic-bezier(.4,0,.2,1)", spring: "cubic-bezier(.34,1.56,.64,1)", linear: "steps(6)" };

export interface EnvironmentStyle {
  /** Set once, when the structure changes. */
  structure: Record<string, string>;
  /** Moves during a morph. */
  colours: Record<string, string>;
  attributes: Record<string, string>;
  /** Library fonts to load. */
  fonts: string[];
}

export function environmentStyle(d: EnvironmentDefinition, o: { mobile?: boolean; reducedMotion?: boolean; families?: Record<string, string>; urls?: Partial<Record<keyof EnvironmentDefinition["assets"], string>> } = {}): EnvironmentStyle {
  const families = o.families ?? {};
  const compiled = tokensToCssVariables(environmentTokens(d, Object.keys(families)), families, { mobile: o.mobile, reducedMotion: o.reducedMotion }).variables;
  const lang = environmentLanguage(d, families), g = d.geometry, m = d.materials;
  const radius = cornerRadius(g.corner, o.mobile ? Math.min(g.radius, 20) : g.radius);
  const still = o.reducedMotion || d.motion.profile === "still";
  const texture = o.urls?.texture ? `url("${o.urls.texture}")` : "none";
  // On a phone a see-through, blurred window costs frames and readability: it is drawn nearly solid.
  const alpha = o.mobile ? Math.max(m.opacity, 0.94) : m.opacity;
  const glass = `linear-gradient(${d.lighting.from[0] < 0 ? 150 : 210}deg, ${fade("paper2", alpha * 100)}, ${fade("paper", alpha * 100)} 55%)`;
  const structure: Record<string, string> = {
    ...compiled,
    "--lelu-font-body": lang.fonts.body, "--lelu-font-heading": lang.fonts.heading, "--lelu-font-mono": lang.fonts.mono, "--lelu-font-ui": lang.fonts.body,
    "--lelu-color-bg": v("paper"), "--lelu-color-surface": fade("paper", alpha * 100), "--lelu-color-surface-alt": fade("paper2", alpha * 100),
    "--lelu-color-text": v("ink"), "--lelu-color-text-muted": v("ink2"), "--lelu-color-accent": v("accent"), "--lelu-color-accent-soft": fade("accent2", 35), "--lelu-color-glow": v("accent"),
    "--lelu-color-success": v("success"), "--lelu-color-warning": v("warning"), "--lelu-color-danger": v("danger"),
    "--lelu-surface-bg": glass, "--lelu-chrome-bg": fade("bar", 94), "--lelu-shadow": windowShadow(d),
    "--lelu-border": `${g.rule}px solid ${v("frame")}`, "--lelu-border-soft": `${g.rule}px solid ${fade("rule", 80)}`, "--lelu-border-accent": `${Math.max(1, g.rule)}px solid ${v("accent")}`,
    "--lelu-window-radius": radius, "--lelu-backdrop": o.mobile || m.blur < 1 ? "none" : `blur(${m.blur}px) saturate(1.2)`,
    "--lelu-window-bg": fade("paper", 97), "--lelu-window-bar": v("bar"), "--lelu-window-surface": v("paper2"), "--lelu-window-accent": v("accent"), "--lelu-window-accent-2": v("accent2"), "--lelu-window-edge": fade("rule", 80),
    "--lelu-window-idle": `radial-gradient(80% 60% at 50% 30%, ${fade("accent", 18)}, transparent)`,
    "--lelu-window-bg-image": `radial-gradient(70% 45% at ${50 + d.lighting.from[0] * 40}% 0%, ${fade("accent2", 22)}, transparent 70%), linear-gradient(${v("paper")}, ${v("paper")})`,
    "--cl-paper": v("paper"), "--cl-paper-2": v("paper2"), "--cl-ink": v("ink"), "--cl-ink-2": v("ink2"), "--cl-accent": v("accent"), "--cl-accent-2": v("accent2"), "--cl-accent-3": v("accent3"),
    "--cl-rule": v("rule"), "--cl-frame": v("frame"), "--cl-bar": v("bar"), "--cl-bar-ink": v("barInk"), "--cl-danger": v("danger"),
    "--cl-rule-w": `${g.rule}px`, "--cl-radius": cornerRadius(g.corner, Math.min(12, g.radius * 0.5)), "--cl-font": lang.fonts.body, "--cl-font-head": lang.fonts.heading, "--cl-font-mono": lang.fonts.mono,
    "--cl-head-case": d.typography.headCase, "--cl-head-track": `${d.typography.headTrack}em`, "--cl-head-weight": String(d.typography.headWeight), "--cl-shadow": windowShadow(d), "--cl-pattern": texture,
    // The world's own variables (thread panels, the dial) come from the same document.
    "--w-tint": v("paper"), "--w-edge": v("rule"), "--w-glow": v("accent"), "--w-ink": v("ink"),
    "--env-radius": radius, "--env-radius-s": cornerRadius(g.corner, Math.max(3, Math.min(10, g.radius * 0.42))), "--env-clip": cornerClip(g.corner, 12), "--env-clip-s": cornerClip(g.corner, 7),
    "--env-rule-w": `${g.rule}px`, "--env-shadow": windowShadow(d), "--env-texture": texture, "--env-texture-opacity": String(m.textureOpacity),
    "--env-ornament": o.urls?.ornament ? `url("${o.urls.ornament}")` : "none",
    "--env-dur": still ? "0ms" : `${d.motion.durationMs}ms`, "--env-ease": EASE[d.motion.easing], "--env-density": String(g.density), "--env-icon-w": String(d.icons.weight),
    "--env-axes": Object.entries(d.typography.axes ?? {}).map(([k, n]) => `"${k}" ${n}`).join(", ") || "normal",
  };
  return {
    structure, colours: paletteVariables(d.palette),
    attributes: {
      "data-lelu-environment": d.id, "data-env-form": g.form, "data-env-corner": g.corner, "data-env-interaction": still ? "press" : d.interaction, "data-env-motion": still ? "still" : d.motion.profile, "data-env-tone": d.tone, "data-env-notes": d.notifications.entry,
      "data-lelu-theme": "custom", "data-lelu-motion": still ? "still" : d.motion.profile,
    },
    fonts: [...new Set([d.typography.body, d.typography.heading, d.typography.mono])].filter(isKnownFont),
  };
}
