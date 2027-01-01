/**
 * EVERY THEME IS ALIVE (Mission 47.1, round 13). Pure: time, chance and LÉLU's state are passed in; nothing is drawn.
 *
 *   FormLife     one world's life. A small population is born, grows, drifts, has young that are LIKE their parent but not
 *                equal to it, and dies. The season wanders to a new place each time, and those who suit it live longer
 *                and have more young: so what a world is made of changes for good. Nothing here replays.
 *   AlterState   the two switches beside Fixed / Cycle / Random: Distort (ripple, bend, stretch, shear, a new mix every
 *                few seconds) and Invert (colours and light turn over, stay, and turn back).
 *
 * Each form has its own character in LIFE, and its own shapes and colours for the two switches in ALTER.
 */
import { readableOn, hexToLab, labToHex, mixHex } from "./color";
import { PALETTE_KEYS, type EnvironmentPalette } from "./EnvironmentSchema";
import type { Form } from "./forms";

type Two = readonly [number, number];
export interface LifeTraits {
  /** What a person sees it do. */
  says: string;
  /** How long one of its beings lives, in seconds. */
  span: Two;
  size: Two;
  /** Where they appear: height 0 (ground) to 1 (top). */
  height: Two;
  /** The way they drift, in screen widths / heights a minute. */
  flow: Two;
  /** How much they wander from it. */
  roam: number;
  /** Turns a minute. */
  spin: number;
  /** Young per being per minute, when it suits the season. */
  fertile: number;
  /** How many a full-grown world holds. */
  cap: number;
  /** Seconds of one breath, and how deep it is. */
  breath: Two;
  /** How far its season may go: degrees of hue, share of light. */
  season: Two;
  /** The world's own pieces (plants, crystals, chips, drops): how long one lives, and how small it becomes before the next. */
  piece: Two;
  /** What her activity does to it: pace of life, and how much brighter it gets. */
  reacts: Two;
}
const life = (says: string, t: Omit<LifeTraits, "says">): LifeTraits => ({ says, ...t });
export const LIFE: Record<Form, LifeTraits> = {
  fluid: life("plankton bells rise and multiply, kelp grows back, the water changes its temperature", { span: [34, 70], size: [0.5, 1.5], height: [0.02, 0.75], flow: [0.04, 0.5], roam: 0.5, spin: 0.3, fertile: 1.5, cap: 40, breath: [9, 0.05], season: [26, 0.1], piece: [95, 0.35], reacts: [0.8, 0.1] }),
  branching: life("sprigs sprout from the ground and put out leaves, trees fill and thin, green turns to amber and back", { span: [50, 95], size: [0.8, 2.2], height: [0, 0.3], flow: [0.01, 0.03], roam: 0.08, spin: 0.02, fertile: 1.1, cap: 34, breath: [13, 0.03], season: [34, 0.1], piece: [120, 0.4], reacts: [0.6, 0.08] }),
  petal: life("blossoms open beside the one they came from, each a little different, and drop", { span: [38, 75], size: [0.6, 1.8], height: [0, 0.42], flow: [0.02, 0.05], roam: 0.12, spin: 0.15, fertile: 1.4, cap: 38, breath: [8, 0.05], season: [30, 0.06], piece: [85, 0.25], reacts: [0.9, 0.06] }),
  crystalline: life("ice stars grow arm by arm, shards rise and sink back, the cold light moves", { span: [55, 110], size: [0.5, 1.9], height: [0.1, 1], flow: [-0.05, -0.16], roam: 0.1, spin: 0.25, fertile: 1, cap: 36, breath: [15, 0.025], season: [30, 0.09], piece: [140, 0.45], reacts: [0.5, 0.12] }),
  circuit: life("traces extend from pad to pad, chips power up and are replaced", { span: [22, 48], size: [0.7, 1.9], height: [0, 0.8], flow: [0, 0], roam: 0, spin: 0, fertile: 2, cap: 38, breath: [5, 0.03], season: [24, 0.08], piece: [60, 0.3], reacts: [1.4, 0.16] }),
  handdrawn: life("a pen keeps adding drawings that copy each other badly, and rubs old ones out", { span: [26, 54], size: [0.8, 2], height: [0.05, 0.95], flow: [0.01, 0.01], roam: 0.05, spin: 0.05, fertile: 1.6, cap: 26, breath: [6, 0.04], season: [30, 0.03], piece: [55, 0.15], reacts: [1, 0.03] }),
  neutral: life("stars are born and fade", { span: [50, 100], size: [0.3, 0.9], height: [0, 1], flow: [0.03, 0.02], roam: 0.1, spin: 0.1, fertile: 1, cap: 30, breath: [12, 0.03], season: [18, 0.06], piece: [120, 0.5], reacts: [0.5, 0.1] }),
  molten: life("embers break off, split and cool, basalt pushes up and crumbles, the heat comes and goes", { span: [14, 34], size: [0.3, 1.1], height: [0, 0.35], flow: [0.06, 1.1], roam: 0.6, spin: 0.5, fertile: 2.8, cap: 44, breath: [7, 0.04], season: [16, 0.14], piece: [110, 0.5], reacts: [1.2, 0.2] }),
  code: life("glyphs copy themselves with errors and spread, columns lengthen and run out", { span: [12, 30], size: [0.5, 1.4], height: [0.05, 1], flow: [0, -0.35], roam: 0.02, spin: 0, fertile: 3, cap: 48, breath: [4, 0.02], season: [26, 0.1], piece: [45, 0.35], reacts: [1.8, 0.16] }),
  sprayed: life("fresh paint lands beside old paint, runs down the wall and dries", { span: [30, 64], size: [0.7, 2.1], height: [0.1, 0.95], flow: [0, -0.03], roam: 0, spin: 0, fertile: 1.5, cap: 34, breath: [6, 0.02], season: [40, 0.06], piece: [75, 0.4], reacts: [1.1, 0.08] }),
  plumed: life("feathers moult and grow again, loose eyes hatch and follow the season's colour", { span: [34, 72], size: [0.6, 1.7], height: [0.1, 0.95], flow: [0.05, 0.08], roam: 0.3, spin: 0.25, fertile: 1.3, cap: 32, breath: [10, 0.05], season: [44, 0.06], piece: [90, 0.55], reacts: [0.8, 0.1] }),
  chromed: life("drops bead, swell, divide and run together, the metal breathes and changes its temper", { span: [24, 52], size: [0.35, 1.3], height: [0.02, 0.95], flow: [0, -0.1], roam: 0.25, spin: 0, fertile: 1.8, cap: 34, breath: [8, 0.035], season: [36, 0.1], piece: [65, 0.3], reacts: [0.9, 0.12] }),
  inked: life("leaves let go and fall across the street, the evening moves from gold to violet, the people breathe", { span: [20, 40], size: [0.3, 0.8], height: [0.55, 1], flow: [-0.35, -0.75], roam: 0.5, spin: 2, fertile: 1.6, cap: 30, breath: [4.5, 0.012], season: [14, 0.08], piece: [100, 0.6], reacts: [0.7, 0.06] }),
  mirrored: life("panes split off the corridor, show it again smaller, and close", { span: [30, 66], size: [0.6, 1.9], height: [0.05, 0.95], flow: [0.02, 0.06], roam: 0.15, spin: 0.35, fertile: 1.3, cap: 30, breath: [11, 0.03], season: [40, 0.08], piece: [80, 0.3], reacts: [0.8, 0.12] }),
};

export interface AlterTraits {
  /** How it distorts, in words. */
  distorts: string;
  /** How much of ripple, bend, stretch and shear this form takes. */
  warp: readonly [number, number, number, number];
  /** Pace of the waves. */
  pace: number;
  /** Seconds one mix is kept. */
  keep: Two;
  /** How it inverts, in words. */
  inverts: string;
  /** Hue of the turned colours (degrees; 180 is a photographic negative) and how strong they are. */
  hue: number;
  chroma: number;
  /** Seconds it stays turned, and stays itself, between two turns. */
  hold: Two;
}
export const ALTER: Record<Form, AlterTraits> = {
  fluid: { distorts: "two swells cross and the whole sea leans", warp: [1, 0.5, 0.35, 0.3], pace: 1, keep: [7, 14], inverts: "the deep turns into a bright shallow", hue: 0, chroma: 1.1, hold: [18, 12] },
  branching: { distorts: "wind bends everything from the ground up", warp: [0.6, 1, 0.25, 0.4], pace: 0.7, keep: [8, 16], inverts: "night forest to a pale morning in rose", hue: 150, chroma: 1, hold: [22, 14] },
  petal: { distorts: "it folds in five like a flower closing", warp: [1, 0.3, 0.5, 0.15], pace: 0.6, keep: [7, 13], inverts: "a light garden to a night garden", hue: 20, chroma: 1.25, hold: [20, 14] },
  crystalline: { distorts: "facets slip against each other", warp: [1, 0.15, 0.4, 0.6], pace: 0.35, keep: [9, 17], inverts: "ice to dark glass with a warm core", hue: 180, chroma: 1, hold: [24, 14] },
  circuit: { distorts: "rows of the board jump sideways in steps", warp: [1, 0, 0.35, 0.7], pace: 0.9, keep: [4, 9], inverts: "a white board with the traces burnt in", hue: 180, chroma: 1.1, hold: [14, 10] },
  handdrawn: { distorts: "the drawing wobbles as if each frame were drawn anew", warp: [1, 0.4, 0.6, 0.5], pace: 1, keep: [5, 10], inverts: "paper to blackboard, ink to chalk", hue: 0, chroma: 1.2, hold: [18, 12] },
  neutral: { distorts: "space turns round its centre", warp: [0.8, 0.5, 0.3, 0.3], pace: 0.5, keep: [8, 16], inverts: "stars to ink on light", hue: 180, chroma: 1, hold: [20, 14] },
  molten: { distorts: "hot air shakes above the ground and the rock sags", warp: [1, 0.4, 0.6, 0.15], pace: 1.5, keep: [5, 11], inverts: "fire to cold blue ash light", hue: 180, chroma: 1, hold: [16, 12] },
  code: { distorts: "columns slide against each other", warp: [1, 0, 0.5, 0.35], pace: 1.1, keep: [3.5, 8], inverts: "a printed page of code, dark on light", hue: 0, chroma: 1, hold: [14, 10] },
  sprayed: { distorts: "wet paint runs and the wall tilts", warp: [1, 0.35, 0.7, 0.6], pace: 0.6, keep: [6, 12], inverts: "every colour jumps to its opposite", hue: 180, chroma: 1.2, hold: [16, 11] },
  plumed: { distorts: "the picture opens and closes like a fan", warp: [1, 0.5, 0.5, 0.2], pace: 0.55, keep: [7, 14], inverts: "jewel colours to mother-of-pearl", hue: 90, chroma: 0.9, hold: [20, 13] },
  chromed: { distorts: "a wandering lens swells under the surface", warp: [1, 0.5, 0.45, 0.2], pace: 0.7, keep: [6, 13], inverts: "silver to black steel, cold to warm", hue: 180, chroma: 1.5, hold: [18, 12] },
  inked: { distorts: "cartoon squash and stretch", warp: [0.45, 0.5, 1, 0.5], pace: 1.3, keep: [3.5, 8], inverts: "sunset to a moonlit negative", hue: 180, chroma: 0.95, hold: [16, 14] },
  mirrored: { distorts: "strips of the mirror disagree about where you are", warp: [1, 0.3, 0.5, 0.5], pace: 0.45, keep: [6, 12], inverts: "the corridor seen from the other side of the glass", hue: 120, chroma: 1.1, hold: [18, 12] },
};

export interface Being {
  id: number;
  /** −1..1 across, 0..1 up, 0 near .. 1 far. */
  x: number; y: number; z: number;
  vx: number; vy: number;
  age: number; span: number; size: number; angle: number;
  /** What it passes on to its young, with small errors: colour −1..1, shape 0..1. */
  hue: number; shape: number;
  generation: number;
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (t: number) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
/** How grown it is 0..1, and how much of it is there. */
export const stageOf = (b: Being): number => smooth(b.age / (b.span * 0.35));
export const presenceOf = (b: Being): number => smooth(b.age / (b.span * 0.12)) * (1 - smooth((b.age - b.span * 0.8) / (b.span * 0.2)));

export interface SavedLife { age: number; growth: number; rising: boolean; era: number; hue: number; light: number; born: number; beings: number[][] }
const FEWEST = 6;

export class FormLife {
  /** Seconds this world has lived, over all visits. */
  age = 0;
  /** How grown it is, 0..1. At the top it thins out again and starts another era in another season. */
  growth = 0.3; rising = true; era = 0;
  /** Where the season is now (−1..1 of its range) and where it is going. */
  hue = 0; light = 0;
  born = 0; died = 0;
  beings: Being[] = [];
  private aim = { hue: 0, light: 0, left: 0 };
  private phase = 0;
  readonly traits: LifeTraits;

  constructor(readonly form: Form, private random: () => number = Math.random, saved?: unknown) {
    this.traits = LIFE[form];
    if (!this.restore(saved)) for (let i = 0; i < 14; i++) { const b = this.arrive(); b.age = b.span * this.random() * 0.7; }
  }
  private between([a, b]: Two): number { return a + (b - a) * this.random(); }
  private arrive(parent?: Being): Being {
    const t = this.traits, r = () => this.random() - 0.5;
    const b: Being = {
      id: ++this.born,
      x: parent ? clamp(parent.x + r() * 0.34, -1.05, 1.05) : r() * 2.1,
      y: parent ? clamp(parent.y + r() * 0.16, t.height[0], 1.05) : this.between(t.height),
      z: parent ? clamp(parent.z + r() * 0.2, 0, 1) : this.random(),
      vx: 0, vy: 0, age: 0, span: this.between(t.span), angle: r() * (t.spin ? 6.28 : 0.2),
      size: parent ? clamp(parent.size * (1 + r() * 0.5), t.size[0], t.size[1]) : this.between(t.size),
      hue: parent ? clamp(parent.hue + r() * 0.5, -1, 1) : r() * 2,
      shape: parent ? clamp(parent.shape + r() * 0.3, 0, 1) : this.random(),
      generation: parent ? parent.generation + 1 : 0,
    };
    this.beings.push(b);
    return b;
  }
  /** How well it suits the season, 0..1. */
  suits(b: Being): number { return 1 - Math.abs(b.hue - this.hue) / 2; }
  get cap(): number { return Math.round(FEWEST + (this.traits.cap - FEWEST) * this.growth); }
  /** −1..1, eased: how full the breath is. */
  get breath(): number { return Math.sin(this.phase); }

  /** `energy` 0..1 is how busy LÉLU is. */
  step(dt: number, energy = 0): void {
    if (!(dt > 0)) return;
    const t = this.traits, pace = 1 + energy * t.reacts[0], d = dt * pace;
    this.age += d;
    this.phase = (this.phase + (d * 6.2832) / (t.breath[0] * (1 + 0.25 * this.hue))) % 6.2832;
    this.growth = clamp(this.growth + (this.rising ? 1 : -1.6) * (d / 260), 0.25, 1);
    if (this.rising && this.growth >= 1) this.rising = false;
    else if (!this.rising && this.growth <= 0.45) { this.rising = true; this.era++; this.aim.left = 0; }
    // The season goes somewhere new, at its own speed, never round in a circle.
    if ((this.aim.left -= d) <= 0) this.aim = { hue: this.random() * 2 - 1, light: this.random() * 2 - 1, left: 45 + this.random() * 80 };
    const k = 1 - Math.exp(-d / 22);
    this.hue += (this.aim.hue - this.hue) * k; this.light += (this.aim.light - this.light) * k;
    const minute = d / 60, settle = Math.exp(-d / 6);
    for (const b of this.beings) {
      b.age += d * (1.35 - 0.7 * this.suits(b));
      b.vx = b.vx * settle + (this.random() - 0.5) * t.roam * Math.sqrt(d) * 0.9;
      b.vy = b.vy * settle + (this.random() - 0.5) * t.roam * Math.sqrt(d) * 0.6;
      b.x += (t.flow[0] + b.vx) * minute; b.y += (t.flow[1] * (0.6 + 0.8 * b.shape) + b.vy) * minute;
      b.angle += t.spin * (b.shape - 0.5) * 2 * minute * 6.2832;
    }
    const before = this.beings.length;
    this.beings = this.beings.filter((b) => b.age < b.span && Math.abs(b.x) < 1.4 && b.y > -0.3 && b.y < 1.35);
    this.died += before - this.beings.length;
    const room = this.cap, parents = this.beings.slice();
    for (const b of parents) {
      if (this.beings.length >= room) break;
      const ripe = b.age > b.span * 0.3 && b.age < b.span * 0.8;
      if (ripe && this.random() < t.fertile * minute * (0.35 + 1.3 * this.suits(b))) this.arrive(b);
    }
    // A stranger from outside, so a world never dies out and never becomes one family.
    if (this.beings.length < FEWEST || (this.beings.length < room && this.random() < minute * 1.5)) this.arrive();
  }

  save(): SavedLife {
    const n = (v: number) => Math.round(v * 1000) / 1000;
    return { age: n(this.age), growth: n(this.growth), rising: this.rising, era: this.era, hue: n(this.hue), light: n(this.light), born: this.born, beings: this.beings.map((b) => [b.id, b.x, b.y, b.z, b.age, b.span, b.size, b.angle, b.hue, b.shape, b.generation].map(n)) };
  }
  private restore(s: unknown): boolean {
    const v = s as SavedLife | undefined, good = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
    if (!v || typeof v !== "object" || ![v.age, v.growth, v.era, v.hue, v.light, v.born].every(good) || !Array.isArray(v.beings)) return false;
    this.age = Math.max(0, v.age); this.growth = clamp(v.growth, 0.25, 1); this.rising = v.rising !== false; this.era = v.era; this.hue = clamp(v.hue, -1, 1); this.light = clamp(v.light, -1, 1); this.born = v.born;
    for (const b of v.beings.slice(0, 80)) if (Array.isArray(b) && b.length === 11 && b.every(good)) { const [id, x, y, z, age, span, size, angle, hue, shape, generation] = b; this.beings.push({ id, x, y, z, vx: 0, vy: 0, age, span: Math.max(1, span), size, angle, hue, shape, generation }); }
    return this.beings.length > 0;
  }
}

/** The two switches for one slot, as they are at this moment. */
export class AlterState {
  /** Ripple, bend, stretch, shear: −1..1 each, already scaled by how far Distort is switched in. */
  warp: [number, number, number, number] = [0, 0, 0, 0];
  /** Runs the waves; only moves while it distorts. */
  time = 0;
  /** 0 = its own colours, 1 = turned over. */
  invert = 0;
  private level = 0;
  private mix = [0, 0, 0, 0]; private aim = [0, 0, 0, 0]; private left = 0;
  private turned = false; private stay = 0;
  constructor(private random: () => number = Math.random) {}
  get active(): boolean { return this.level > 0 || this.invert > 0; }

  /** `seconds` is the transition time: how long switching in, a new mix and a turn of the colours take. */
  step(dt: number, form: Form, on: { distort: boolean; invert: boolean }, seconds: number, energy = 0): void {
    const t = ALTER[form], T = Math.max(0.2, seconds), toward = (v: number, to: number) => (v < to ? Math.min(to, v + dt / T) : Math.max(to, v - dt / T));
    this.level = toward(this.level, on.distort ? 1 : 0);
    if (this.level > 0) {
      this.time += dt * t.pace * (1 + energy * 0.6);
      if ((this.left -= dt) <= 0) {
        // One or two of the four lead; which, how far and which way is new every time.
        const lead = Math.floor(this.random() * 4), second = Math.floor(this.random() * 4);
        this.aim = t.warp.map((w, i) => w * (i === lead || i === second || w === 1 ? 0.6 + 0.4 * this.random() : 0.25 * this.random()) * (i && this.random() < 0.5 ? -1 : 1));
        this.left = T + t.keep[0] + (t.keep[1] - t.keep[0]) * this.random();
      }
      const k = 1 - Math.exp((-dt * 3) / T);
      for (let i = 0; i < 4; i++) this.mix[i] += (this.aim[i] - this.mix[i]) * k;
    } else { this.mix = [0, 0, 0, 0]; this.left = 0; }
    if (this.level <= 1e-6) { this.level = 0; this.mix = [0, 0, 0, 0]; this.warp = [0, 0, 0, 0]; }
    else {
      const e = smooth(this.level);
      this.warp = [this.mix[0] * e, this.mix[1] * e, this.mix[2] * e, this.mix[3] * e];
    }
    if (!on.invert) { this.turned = false; this.stay = 0; }
    else if ((this.stay -= dt) <= 0) { this.turned = !this.turned; this.stay = T + t.hold[this.turned ? 0 : 1] * (0.75 + 0.5 * this.random()); }
    this.invert = toward(this.invert, this.turned ? 1 : 0);
  }
}

const rotate = (hex: string, degrees: number, chroma = 1, light = (L: number) => L): string => {
  const [L, a, b] = hexToLab(hex), r = (degrees * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return labToHex([clamp(light(L), 0, 1), (a * c - b * s) * chroma, (a * s + b * c) * chroma]);
};
const SURFACES: ReadonlyArray<keyof EnvironmentPalette> = ["paper", "paper2", "bar"];
/** The colours of a theme turned over: dark to light, its hues moved the way its form does it. */
export function turnedPalette(p: EnvironmentPalette, form: Form): EnvironmentPalette {
  const t = ALTER[form], over = (L: number) => 1.06 - L * 0.9;
  return Object.fromEntries(PALETTE_KEYS.map((k) => [k, rotate(p[k], t.hue, SURFACES.includes(k) ? Math.min(1, t.chroma) : t.chroma, over)])) as unknown as EnvironmentPalette;
}
/**
 * What the interface wears right now: the theme's palette, its season in the accents, and how far it is turned over.
 * Every text colour is checked against the surface it lies on at every step, so the middle of a turn can be read too.
 */
export function livingPalette(p: EnvironmentPalette, form: Form, hue: number, invert: number): EnvironmentPalette {
  const degrees = hue * LIFE[form].season[0] * 0.5;
  if (Math.abs(degrees) < 0.5 && invert <= 0) return p;
  const out = { ...p };
  if (Math.abs(degrees) >= 0.5) for (const k of ["accent", "accent2", "accent3"] as const) out[k] = rotate(p[k], degrees);
  if (invert > 0) {
    const turned = turnedPalette(out, form);
    for (const k of PALETTE_KEYS) out[k] = mixHex(out[k], turned[k], invert);
  }
  const sheets = [out.paper, out.paper2];
  // In the middle of a turn the inset sheet may need the other ink: it then comes to the paper.
  if (sheets.some((s) => hexToLab(s)[0] > 0.5) && invert > 0 && invert < 1) out.paper2 = sheets[1] = mixHex(out.paper2, out.paper, 0.6);
  for (const k of ["ink", "ink2"] as const) out[k] = readableOn(out[k], sheets, 4.5);
  out.barInk = readableOn(out.barInk, [out.bar], 4.5);
  for (const k of ["accent", "danger", "success", "warning"] as const) out[k] = readableOn(out[k], sheets, 3);
  return out;
}
