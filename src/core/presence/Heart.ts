/**
 * ==========================================================
 * LÉLU — HER HEART
 *
 * How what really happens moves her, and what it leaves behind.
 *
 * Nothing here is scripted by the clock or drawn at random: a feeling exists
 * only because something changed (an agent finished, a project got stuck, the
 * owner said no, the person came back or wrote something), and it keeps the id
 * of that thing. Ask why, and there is an answer.
 *
 * What she builds herself, from her own history:
 *   bonds    what she has come to expect of each agent, project and of the
 *            work itself. The same event moves her differently later: a success
 *            she had stopped expecting is relief, one she relies on is quiet.
 *   temper   a slow average of what she has lived through; her resting mood.
 *   blends   two feelings that keep arriving together become one of her own.
 *   landed   which gestures the person warmed to, and which they did not.
 *
 * It stores ids, counts and numbers, never words: labels are read from their
 * records when she speaks, so forgetting a project forgets it here too. It is
 * not a memory of events, and it changes no trait: her identity still changes
 * only with the owner's review (LeluIdentity).
 *
 * This is a working state that shapes how she acts. It is not a claim about
 * inner experience, and she does not make one.
 * ==========================================================
 */

import { appraise, isActionable, type EmotionId } from "../identity/voice/EmotionAppraisal";
import type { Pulse, PulseState } from "./Whole";

const MIN = 60_000;

export type FeelingName =
  | "joy" | "pride" | "relief" | "warmth" | "trust" | "play"
  | "curiosity" | "anticipation" | "surprise"
  | "concern" | "frustration" | "disappointment" | "tenderness";

interface Nature { word: string; valence: number; energy: number; half: number; gestures: string[] }
/** How each feeling sits in the body, how long it lasts, and how it can show. */
export const NATURE: Record<FeelingName, Nature> = {
  joy: { word: "happy", valence: 0.8, energy: 0.6, half: 8 * MIN, gestures: ["agree", "cheer", "happy_jump"] },
  pride: { word: "proud", valence: 0.7, energy: 0.4, half: 15 * MIN, gestures: ["agree", "cheer"] },
  relief: { word: "relieved", valence: 0.6, energy: -0.2, half: 8 * MIN, gestures: ["agree", "heart"] },
  warmth: { word: "glad you're here", valence: 0.6, energy: 0.2, half: 12 * MIN, gestures: ["wave", "heart"] },
  trust: { word: "trusted", valence: 0.6, energy: 0.2, half: 15 * MIN, gestures: ["bow", "heart"] },
  play: { word: "playful", valence: 0.7, energy: 0.7, half: 5 * MIN, gestures: ["cheer", "agree", "dance_cherish"] },
  curiosity: { word: "curious", valence: 0.3, energy: 0.3, half: 8 * MIN, gestures: ["idle_look_around"] },
  anticipation: { word: "waiting to see", valence: 0.1, energy: 0.3, half: 8 * MIN, gestures: [] },
  surprise: { word: "surprised", valence: 0, energy: 0.7, half: 1.5 * MIN, gestures: ["idle_look_around", "shrug"] },
  concern: { word: "concerned", valence: -0.5, energy: 0.1, half: 15 * MIN, gestures: ["idle_look_around"] },
  frustration: { word: "frustrated", valence: -0.6, energy: 0.5, half: 10 * MIN, gestures: ["shrug"] },
  disappointment: { word: "disappointed", valence: -0.5, energy: -0.4, half: 10 * MIN, gestures: ["shrug"] },
  tenderness: { word: "gentle", valence: 0.1, energy: -0.4, half: 20 * MIN, gestures: [] },
};
/** Large gestures are for large moments. */
const LARGE = new Set(["cheer", "happy_jump", "dance_cherish"]);

export interface Cause { id: string; state: PulseState | "said" | "returned"; topic: string; /** Failures in a row before this. */ before: number }
export interface Feeling { name: FeelingName; intensity: number; at: number; cause: Cause }
export interface Bond { n: number; good: number; /** >0 successes in a row, <0 failures. */ streak: number; at: number }
export interface Reaction { id: string; feeling: FeelingName; gesture: string | null; at: number }

export interface HeartState {
  feelings: Feeling[];
  bonds: Record<string, Bond>;
  temper: { valence: number; energy: number };
  blends: Record<string, number>;
  landed: Record<string, number>;
  /** Last known state of each thing, so nothing moves her twice. */
  seen: Record<string, PulseState>;
  /** When this heart began: what is older is history, not news. */
  since: number;
  /** The autonomy the owner last gave her. */
  level: number | null;
}
export const newHeart = (now = Date.now()): HeartState => ({ feelings: [], bonds: {}, temper: { valence: 0.1, energy: 0 }, blends: {}, landed: {}, seen: {}, since: now, level: null });

const MAX_BONDS = 80;
const MAX_SEEN = 400;
const FAINT = 0.08;
/** Lived through together this often, two feelings become one of hers. */
const OWN_AFTER = 3;

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const felt = (f: Feeling, now: number) => f.intensity * 0.5 ** (Math.max(0, now - f.at) / NATURE[f.name].half);

/** How likely she thinks this goes well, from what she has seen of it. */
export const expects = (b: Bond | undefined) => ((b?.good ?? 0) + 1) / ((b?.n ?? 0) + 2);

type Stirred = { name: FeelingName; intensity: number };

/** One change, weighed against what she expected of it. */
export function weigh(p: Pulse, bond: Bond | undefined): Stirred[] {
  const hope = expects(bond);
  const failures = Math.max(0, -(bond?.streak ?? 0));
  const known = bond?.n ?? 0;
  const mine = p.asked ? 0.1 : 0;
  switch (p.state) {
    case "ok":
      if (failures > 0) return [{ name: "relief", intensity: clamp(0.45 + 0.12 * failures) }, ...(failures >= 2 ? [{ name: "pride" as const, intensity: 0.45 }] : [])];
      // What always works is no longer news.
      return [{ name: p.asked ? "pride" : "joy", intensity: clamp(0.25 + 0.6 * (1 - hope) + mine) }];
    case "bad":
      if (failures >= 1) return [{ name: "frustration", intensity: clamp(0.4 + 0.1 * failures + mine) }];
      return known >= 4 && hope > 0.7
        ? [{ name: "surprise", intensity: 0.55 }, { name: "concern", intensity: clamp(0.45 + mine) }]
        : [{ name: "concern", intensity: clamp(0.35 + mine) }];
    case "stuck": return [{ name: "concern", intensity: 0.5 }];
    case "started": return known === 0 ? [{ name: "curiosity", intensity: 0.42 }] : [{ name: "anticipation", intensity: failures > 0 ? 0.45 : 0.25 }];
    case "asking": return [{ name: "anticipation", intensity: 0.35 }];
    case "granted": return [{ name: "trust", intensity: 0.55 }];
    case "refused": return [{ name: "disappointment", intensity: 0.4 }];
    case "changed": return [{ name: "curiosity", intensity: 0.45 }];
    case "unwell": return [{ name: "concern", intensity: 0.7 }];
    case "well": return [{ name: "relief", intensity: 0.45 }];
  }
}

const FROM_WORDS: Partial<Record<EmotionId, FeelingName>> = {
  sadness: "tenderness", stress: "tenderness", frustration: "concern", disappointment: "concern", seriousness: "tenderness",
  excitement: "joy", playfulness: "play", humor: "play", curiosity: "curiosity",
};
const THANKS = /\b(thank(s| you)|thx|well done|good (job|work)|i love (it|this|you)|you'?re (great|amazing|the best))\b/i;
const NOT_THANKS = /\b(no thanks|thanks for nothing)\b/i;

function stir(s: HeartState, stirred: Stirred[], cause: Cause, now: number): Feeling[] {
  const made: Feeling[] = [];
  for (const { name, intensity } of stirred) {
    const i = s.feelings.findIndex((f) => f.name === name && f.cause.topic === cause.topic);
    const left = i >= 0 ? felt(s.feelings[i], now) : 0;
    const f: Feeling = { name, intensity: Math.round(clamp(Math.max(left, intensity) + Math.min(left, intensity) * 0.2) * 100) / 100, at: now, cause };
    if (i >= 0) s.feelings.splice(i, 1);
    s.feelings.push(f);
    made.push(f);
    const n = NATURE[name];
    s.temper.valence = clamp(s.temper.valence * 0.98 + n.valence * intensity * 0.04, -0.35, 0.35);
    s.temper.energy = clamp(s.temper.energy * 0.98 + n.energy * intensity * 0.04, -0.35, 0.35);
  }
  s.feelings = s.feelings.filter((f) => felt(f, now) > FAINT).slice(-12);
  const [a, b] = ranked(s, now);
  if (made.length && a && b && felt(b, now) >= 0.3 && (made.includes(a) || made.includes(b))) {
    const key = pair(a.name, b.name);
    s.blends[key] = (s.blends[key] ?? 0) + 1;
  }
  return made;
}

const pair = (a: string, b: string) => [a, b].sort().join("+");
const ranked = (s: HeartState, now: number) => [...s.feelings].sort((a, b) => felt(b, now) - felt(a, now) || b.at - a.at);

function gestureFor(s: HeartState, f: Feeling, last: string | null): string | null {
  if (f.intensity < 0.4) return null;
  const options = NATURE[f.name].gestures.filter((g) => !LARGE.has(g) || f.intensity >= 0.65);
  const worth = (g: string, i: number) => (s.landed[`${f.name}:${g}`] ?? 1) * (g === last ? 0.6 : 1) - i * 0.05 + (LARGE.has(g) ? f.intensity - 0.55 : 0);
  const best = options.map((g, i) => ({ g, w: worth(g, i) })).sort((a, b) => b.w - a.w)[0];
  return best && best.w > 0.45 ? best.g : null;
}

export interface HeartView {
  name: FeelingName;
  /** The word for it; two together once they have become one of hers. */
  word: string;
  own: boolean;
  intensity: number;
  cause: Cause;
}

export default class Heart {
  private state: HeartState;
  private reaction: Reaction | null = null;
  private lastGesture: string | null = null;
  /** The gesture the person may now be answering. */
  private shown: { key: string; at: number } | null = null;

  constructor(saved: HeartState | null, private readonly save: (s: HeartState) => void) {
    this.state = { ...newHeart(), ...(saved ?? {}) };
  }

  get(): Readonly<HeartState> { return this.state; }

  /** Compare the world with how she last knew it; let what changed move her. */
  observe(pulses: Pulse[], level: number | null, now: number): void {
    const s = this.state;
    let changed = false;
    const made: Feeling[] = [];
    if (level !== null && level !== s.level) {
      // Being given more room is trust. Being given less is the owner's right, and no injury.
      if (s.level !== null && level > s.level) made.push(...stir(s, [{ name: "trust", intensity: 0.65 }], { id: "autonomy", state: "granted", topic: "government", before: 0 }, now));
      s.level = level;
      changed = true;
    }
    // Wondering about something that is no longer there has nothing left to be about.
    const here = new Set(pulses.map((p) => p.id));
    const kept = s.feelings.filter((f) => here.has(f.cause.id) || (f.cause.state !== "started" && f.cause.state !== "asking"));
    if (kept.length !== s.feelings.length) { s.feelings = kept; changed = true; }
    for (const p of pulses) {
      const was = s.seen[p.id];
      if (was === p.state) continue;
      changed = true;
      delete s.seen[p.id]; // re-insert as newest
      s.seen[p.id] = p.state;
      const topic = p.topics[0];
      if (p.at !== undefined && p.at < s.since) continue;
      // Being well, or a project simply being under way, is only news after it was not.
      if (p.state === "well" && was !== "unwell") continue;
      if (p.state === "started" && was === undefined && p.id.startsWith("project:")) continue;
      const bond = s.bonds[topic];
      const cause: Cause = { id: p.id, state: p.state, topic, before: Math.max(0, -(bond?.streak ?? 0)) };
      // What she was waiting or wondering about has its answer.
      if (was === "started" || was === "asking") s.feelings = s.feelings.filter((f) => !(f.cause.id === p.id && (f.name === "curiosity" || f.name === "anticipation")));
      if (p.state === "ok" || p.state === "granted" || p.state === "well" || (p.state === "started" && was === "stuck")) this.settle(p);
      made.push(...stir(s, weigh(p, bond), cause, now));
      if (p.state === "ok" || p.state === "bad") for (const t of p.topics) this.learn(t, p.state === "ok", now);
    }
    if (made.length) this.react(made, now);
    if (changed) this.persist();
  }

  /** The person wrote something. It is read, not kept. */
  hear(text: string, now: number): void {
    const reading = appraise(text);
    const thanks = THANKS.test(text) && !NOT_THANKS.test(text);
    if (this.shown && now - this.shown.at < 3 * MIN && (thanks || isActionable(reading)) && (thanks || Math.abs(reading.valence) > 0.3)) {
      const up = thanks || reading.valence > 0;
      this.state.landed[this.shown.key] = Math.round(clamp((this.state.landed[this.shown.key] ?? 1) + (up ? 0.15 : -0.15), 0.3, 1.7) * 100) / 100;
      this.shown = null;
    }
    const name = thanks ? "warmth" : isActionable(reading) ? FROM_WORDS[reading.primary] : undefined;
    if (name) {
      const intensity = thanks ? 0.55 : clamp(reading.intensity * reading.confidence + 0.1);
      this.react(stir(this.state, [{ name, intensity }], { id: `said:${now}`, state: "said", topic: "person", before: 0 }, now), now);
    }
    this.persist();
  }

  /** They are back. The longer it was, the gladder. */
  welcome(awayMs: number, now: number): void {
    this.react(stir(this.state, [{ name: "warmth", intensity: clamp(0.4 + Math.log2(1 + awayMs / (60 * MIN)) * 0.06, 0, 0.75) }], { id: `return:${now}`, state: "returned", topic: "person", before: 0 }, now), now);
    this.persist();
  }

  /** Her body really made the gesture: only then can the person be answering it. */
  performed(reactionId: string, now: number): void {
    const r = this.reaction;
    if (r?.id === reactionId && r.gesture) this.shown = { key: `${r.feeling}:${r.gesture}`, at: now };
  }

  view(now: number): HeartView | null {
    const all = ranked(this.state, now);
    // What she just reacted to comes first for a while, so her words and her body say the same.
    const r = this.reaction;
    const fresh = r && now - r.at < MIN ? all.find((f) => f.name === r.feeling && f.at === r.at) : undefined;
    const [a, b] = fresh ? [fresh, ...all.filter((f) => f !== fresh)] : all;
    if (!a || felt(a, now) < 0.15) return null;
    const own = Boolean(b && felt(b, now) >= 0.2 && a.name !== b.name && (this.state.blends[pair(a.name, b.name)] ?? 0) >= OWN_AFTER);
    const word = own ? `${NATURE[a.name].word} ${NATURE[a.name].valence * NATURE[b.name].valence < 0 ? "but" : "and"} ${NATURE[b.name].word}` : NATURE[a.name].word;
    return { name: a.name, word, own, intensity: felt(a, now), cause: a.cause };
  }

  /** Everything she carries now, over the temper she has grown. */
  mood(now: number): { valence: number; energy: number } {
    let { valence, energy } = this.state.temper;
    for (const f of this.state.feelings) {
      const i = felt(f, now);
      valence += NATURE[f.name].valence * i;
      energy += NATURE[f.name].energy * i;
    }
    // Many at once deepen a mood; they do not pin it to the end of the scale.
    return { valence: Math.tanh(valence), energy: Math.tanh(energy) };
  }

  latest(): Reaction | null { return this.reaction; }

  private react(made: Feeling[], now: number): void {
    const f = [...made].sort((a, b) => b.intensity - a.intensity)[0];
    if (!f) return;
    const gesture = gestureFor(this.state, f, this.lastGesture);
    if (gesture) this.lastGesture = gesture;
    this.reaction = { id: `${f.cause.id}:${f.cause.state}:${now}`, feeling: f.name, gesture, at: now };
  }

  /** It came good: the worry about it is over. */
  private settle(p: Pulse): void {
    this.state.feelings = this.state.feelings.filter((f) => !(p.topics.includes(f.cause.topic) && (f.name === "concern" || f.name === "frustration" || f.name === "anticipation")));
  }

  private learn(topic: string, good: boolean, now: number): void {
    const b = this.state.bonds[topic] ?? { n: 0, good: 0, streak: 0, at: now };
    // Old history fades, so she can change her mind about anyone.
    const k = b.n >= 20 ? 0.9 : 1;
    this.state.bonds[topic] = { n: b.n * k + 1, good: b.good * k + (good ? 1 : 0), streak: good ? Math.max(1, b.streak + 1) : Math.min(-1, b.streak - 1), at: now };
  }

  private persist(): void {
    const s = this.state;
    const bonds = Object.entries(s.bonds);
    if (bonds.length > MAX_BONDS) s.bonds = Object.fromEntries(bonds.sort((a, b) => b[1].at - a[1].at).slice(0, MAX_BONDS));
    const seen = Object.entries(s.seen);
    if (seen.length > MAX_SEEN) s.seen = Object.fromEntries(seen.slice(-MAX_SEEN));
    this.save(s);
  }
}
