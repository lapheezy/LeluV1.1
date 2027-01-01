/**
 * WHICH THEME WHERE, AND WHEN IT CHANGES (Mission 47.1, round 2). Two slots, each with its own theme and mode:
 *
 *   cosmos     the world, the shell and every window        browsers   the browser windows ("follow" = as the cosmos)
 *
 *   fixed      stays     cycle   every theme in turn     random   any theme, never the same one twice in a row
 *
 * These are settings of the one interface config (InterfaceOrchestrator); nothing here stores or draws. Pure.
 */
import type { EnvironmentDefinition } from "./EnvironmentSchema";

export const SHOW_SLOTS = ["cosmos", "browsers"] as const;
export type ShowSlot = (typeof SHOW_SLOTS)[number];
export const SHOW_MODES = ["fixed", "cycle", "random"] as const;
export type ShowMode = (typeof SHOW_MODES)[number];
/** Round 13: two switches beside the three modes. Each theme has its own Distort and Invert behaviour. */
export const SHOW_SWITCHES = ["distort", "invert"] as const;
export type ShowSwitch = (typeof SHOW_SWITCHES)[number];

export interface ThemeShow {
  cosmos: ShowMode;
  browsers: ShowMode;
  /** Distort: the theme warps its shapes over time. Works in Fixed, Cycle and Random. */
  cosmosDistort: boolean;
  browsersDistort: boolean;
  /** Invert: the theme turns its colours and light over. Works in Fixed, Cycle and Random. */
  cosmosInvert: boolean;
  browsersInvert: boolean;
  /** How long a theme stays before the next change begins. */
  everySeconds: number;
  /** How long a change takes, for both slots; null = the length each world was designed with. */
  transitionSeconds: number | null;
}
export const DEFAULT_SHOW: ThemeShow = { cosmos: "fixed", browsers: "fixed", cosmosDistort: false, browsersDistort: false, cosmosInvert: false, browsersInvert: false, everySeconds: 30, transitionSeconds: null };

/** The named steps of the transition time, fast to slow. */
export const TRANSITION_STEPS = [
  { id: "flash", label: "Flash", seconds: 0.6 },
  { id: "quick", label: "Quick", seconds: 1.2 },
  { id: "natural", label: "Natural", seconds: 2.4 },
  { id: "slow", label: "Slow", seconds: 5 },
  { id: "dream", label: "Dream", seconds: 10 },
] as const;
export const TRANSITION_RANGE = [0.4, 20] as const;
export const EVERY_STEPS = [10, 30, 60, 300] as const;
export const EVERY_RANGE = [5, 3600] as const;

const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.max(lo, Math.min(hi, v));
const mode = (v: unknown, was: ShowMode): ShowMode => (SHOW_MODES.includes(v as ShowMode) ? (v as ShowMode) : was);

/** Any input to usable settings; what is missing or wrong keeps the value before. */
export function patchShow(was: ThemeShow, patch: unknown): ThemeShow {
  const p = (patch && typeof patch === "object" ? patch : {}) as Partial<Record<keyof ThemeShow, unknown>>;
  const n = (v: unknown, range: readonly [number, number], d: number) => (typeof v === "number" && Number.isFinite(v) ? clamp(v, range) : d);
  const flag = (v: unknown, was: boolean) => (typeof v === "boolean" ? v : was);
  return {
    cosmos: mode(p.cosmos, was.cosmos), browsers: mode(p.browsers, was.browsers),
    cosmosDistort: flag(p.cosmosDistort, was.cosmosDistort), browsersDistort: flag(p.browsersDistort, was.browsersDistort),
    cosmosInvert: flag(p.cosmosInvert, was.cosmosInvert), browsersInvert: flag(p.browsersInvert, was.browsersInvert),
    everySeconds: n(p.everySeconds, EVERY_RANGE, was.everySeconds),
    transitionSeconds: p.transitionSeconds === null ? null : typeof p.transitionSeconds === "number" && Number.isFinite(p.transitionSeconds) ? clamp(p.transitionSeconds, TRANSITION_RANGE) : was.transitionSeconds,
  };
}

export const secondsLabel = (s: number): string => (s >= 60 && s % 60 === 0 ? `${s / 60} min` : `${s} s`);
export function transitionLabel(s: number | null): string {
  if (s === null) return "each world's own time";
  const step = TRANSITION_STEPS.find((x) => x.seconds === s);
  return `${step ? `${step.label}, ` : ""}${s} s`;
}

/** Plain lines for the approval bar. */
export function describeShow(a: ThemeShow, b: ThemeShow): string[] {
  const out: string[] = [], who = { cosmos: "cosmos", browsers: "browser windows" };
  for (const s of SHOW_SLOTS) if (a[s] !== b[s]) out.push(b[s] === "fixed" ? `${who[s]}: stop changing, keep the theme that is on` : `${who[s]}: ${b[s] === "cycle" ? "go through every theme in turn" : "a random theme each time"}, every ${secondsLabel(b.everySeconds)}`);
  for (const slot of SHOW_SLOTS) for (const s of ["Distort", "Invert"] as const) {
    const key = `${slot}${s}` as "cosmosDistort" | "browsersDistort" | "cosmosInvert" | "browsersInvert";
    if (a[key] !== b[key]) out.push(`${who[slot]}: ${b[key] ? `turn ${s.toLowerCase()} on` : `turn ${s.toLowerCase()} off`}`);
  }
  if (a.everySeconds !== b.everySeconds && !out.length) out.push(`a new theme every ${secondsLabel(b.everySeconds)}`);
  if (a.transitionSeconds !== b.transitionSeconds) out.push(`a change takes ${transitionLabel(b.transitionSeconds)}`);
  return out;
}

/** The theme after `current`. Cycle goes round the list; random never gives the one it is on. */
export function nextTheme(how: "cycle" | "random", all: readonly EnvironmentDefinition[], current: string | null, random: () => number = Math.random): EnvironmentDefinition | null {
  if (!all.length) return null;
  const at = all.findIndex((d) => d.id === current);
  if (how === "cycle") return all[(at + 1) % all.length];
  const others = all.filter((d) => d.id !== current);
  return others.length ? others[Math.min(others.length - 1, Math.floor(random() * others.length))] : null;
}
