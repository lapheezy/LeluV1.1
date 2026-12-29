/**
 * ==========================================================
 * LÉLU — ONE BODY, THREE LOOKS (CORE / EARTH / MERGED)
 *
 * There is ONE body in the Genesis world: the LÉLU core
 * mesh. It carries both looks on the same surface and
 * morphs between them with an "Earth mix" value:
 *
 *   core   → 0    the transforming LÉLU core as it always was
 *   merged → 0.58 the Earth surface with the core's living
 *                 glow and plasma reading through it
 *   earth  → 1    the same body as the Earth (continents,
 *                 oceans, day/night, atmosphere rim)
 *
 * Pure functions only (no three, no DOM) so the mode switch,
 * the command phrases and the morph curve can be tested
 * without a browser and used by both the scene store and the
 * LÉLU tool executor.
 * ==========================================================
 */

export type BodyMode = "core" | "earth" | "merged";

export const BODY_MODES: readonly BodyMode[] = ["core", "earth", "merged"] as const;

/** Earth mix each mode settles at. Merged sits closer to Earth so both read. */
export const BODY_MODE_EARTH_MIX: Record<BodyMode, number> = {
  core: 0,
  earth: 1,
  merged: 0.58,
};

/** The label the panel and the caption show. */
export const BODY_MODE_LABEL: Record<BodyMode, string> = {
  core: "CORE",
  earth: "EARTH",
  merged: "MERGED",
};

/** Long label for the mode buttons. */
export const BODY_MODE_BUTTON: Record<BodyMode, string> = {
  core: "Core",
  earth: "Earth",
  merged: "Merge",
};

/** Nominal morph duration (s) from any state to any other. */
export const BODY_MORPH_SECONDS = 1.2;

export function isBodyMode(value: unknown): value is BodyMode {
  return value === "core" || value === "earth" || value === "merged";
}

export function bodyModeTarget(mode: BodyMode): number {
  return BODY_MODE_EARTH_MIX[mode];
}

/** Normalised text: lower case, no accents, no leading "LÉLU," / "please", no trailing punctuation. */
export function normaliseBodyCommand(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/^(?:lelu[,\s]+|please\s+|can you\s+|could you\s+|hey lelu[,\s]+|ok[,\s]+)+/, "")
    .replace(/[.!?]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const MERGE_PHRASES: RegExp[] = [
  /^(?:merge|merge them|merge it|merge both|merge the two|combine|combine them|combine both|blend|blend them|fuse|fuse them|unite|unite them|join them|unify)(?: (?:them|it|both|the two|together|into one))?$/,
  /^(?:show me|show|give me|make|put|have|let me see)\s+(?:them\s+)?(?:both|merged|combined|together|merged together|one body|one earth|one)$/,
  /^(?:merged|merge|combined|together|both together|both at once|both|all together|one earth|one body|earth and core|core and earth)$/,
  /\bearth\b.*\b(?:core|lelu)\b.*\b(?:together|merge[ds]?|combin(?:e|ed)|one|both|at once|as one)\b/,
  /\b(?:core|lelu)\b.*\bearth\b.*\b(?:together|merge[ds]?|combin(?:e|ed)|one|both|at once|as one)\b/,
  /\b(?:merge|combine|blend|fuse|join|unite)\b.*\b(?:earth|core)\b.*\b(?:core|earth)\b/,
  /\b(?:merge|combine|blend|fuse|join|unite)\b.*\b(?:earth|core)\b/,
];

const CORE_PHRASES: RegExp[] = [
  /^(?:back to|return to|go back to|go to|take me back to|take me to|bring me back to|switch to|switch back to|change to|change back to|turn (?:in)?to|be|become|just|only|show me|show|give me)?\s*(?:just\s+)?(?:the\s+|your\s+|my\s+)?(?:lelu\s+)?core(?:\s+(?:mode|state|view|look|only|again))?$/,
  /^(?:back to the core|back to core|return to the core|show me the core|show the core|core mode|core state|core view|core look|core only|core again|just the core|be the core|become the core|back to yourself|just be you)$/,
];

const EARTH_PHRASES: RegExp[] = [
  /^(?:show me|show|give me|open|switch to|switch|change to|turn (?:in)?to|be|become|enter|go to|take me to|see|display)\s+(?:the\s+|your\s+|my\s+)?earth(?:\s+(?:mode|state|view|look|again))?$/,
  /^(?:earth mode|earth state|earth view|earth look|earth only|earth again|the earth|earth|as earth|as the earth|show me earth|show earth)$/,
  /^(?:show me|show|be|become|be like)\s+(?:the\s+)?earth\s+and\s+(?:the\s+)?core$/,
];

/**
 * Read a body-mode command from a phrase. Returns null when the sentence is
 * not clearly about switching the ONE body, so it never swallows other chat.
 * Merge is checked first: "earth and core together" is a merge, not "earth".
 */
export function parseBodyModeCommand(text: string): BodyMode | null {
  const t = normaliseBodyCommand(text);
  if (!t) return null;
  for (const re of MERGE_PHRASES) if (re.test(t)) return "merged";
  for (const re of CORE_PHRASES) if (re.test(t)) return "core";
  for (const re of EARTH_PHRASES) if (re.test(t)) return "earth";
  return null;
}

/**
 * One morph step toward `target` on the Earth-mix value. Exponential ease
 * (fast start, gentle landing), never overshoots, and snaps to the target
 * when within 0.001 so a settled state is exact (0 or 1 or 0.58) and the
 * frame loop can stop publishing.
 */
export function stepBodyMorph(current: number, target: number, dt: number, seconds = BODY_MORPH_SECONDS): number {
  const safeDt = Math.max(0, Math.min(0.1, dt));
  if (safeDt <= 0) return current;
  const tau = Math.max(0.05, seconds) * 0.3;
  const next = current + (target - current) * (1 - Math.exp(-safeDt / tau));
  return Math.abs(target - next) < 0.001 ? target : next;
}

/** 0..1 strength of the "both at once" glow band; peaks at earthMix 0.5 and is 0 at core and earth. */
export function mergeBandFor(earthMix: number): number {
  const m = Math.max(0, Math.min(1, earthMix));
  return Math.max(0, Math.min(1, 4 * m * (1 - m)));
}
