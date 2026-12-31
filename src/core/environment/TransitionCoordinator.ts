/**
 * ==========================================================
 * LÉLU — THE TRANSITION COORDINATOR (Mission 47.1, directive section 9)
 *
 * One clock for the whole application. Every surface that changes during a transition reads this progress:
 * the 3D stage, the palette, window shapes, the veil that crosses open windows, notifications. The phases:
 *
 *   gather   the old world draws in: its form loosens, light and colour start to move
 *   morph    the old form's points travel to the new form's points
 *   grow     the new structure spreads from the front
 *
 * STRUCTURE (window composition, type, browser form) cannot be interpolated, so it is swapped once, at
 * SWAP_AT, while the front is crossing the windows. Cancelling runs the same clock backwards from where it
 * is, and swaps back on the way. It never touches what is stored: the engine does that.
 * Pure: time is passed in.
 * ==========================================================
 */
import type { EnvironmentDefinition } from "./EnvironmentSchema";

export type TransitionMode = "animated" | "immediate" | "reduced";
export type Phase = "gather" | "morph" | "grow" | "settled";
export const SWAP_AT = 0.45;
/** Reduced motion: a short fade, no travelling geometry. */
export const REDUCED_MS = 180;

export interface TransitionState {
  id: number;
  from: EnvironmentDefinition | null;
  to: EnvironmentDefinition | null;
  mode: TransitionMode;
  progress: number;
  direction: 1 | -1;
  phase: Phase;
  swapped: boolean;
  running: boolean;
}
export interface TransitionRecord { id: number; from: string; to: string; mode: TransitionMode; at: number; ms: number; outcome: "completed" | "cancelled" | "interrupted" }

const phaseOf = (p: number, running: boolean): Phase => (!running ? "settled" : p < 0.3 ? "gather" : p < 0.65 ? "morph" : "grow");
const nameOf = (d: EnvironmentDefinition | null) => (d ? `${d.name} v${d.version}` : "Original Cosmos");

export default class TransitionCoordinator {
  /** How long the running (or last) change is meant to take. */
  get durationMs(): number { return this.duration; }
  state: TransitionState = { id: 0, from: null, to: null, mode: "immediate", progress: 1, direction: 1, phase: "settled", swapped: true, running: false };
  history: TransitionRecord[] = [];
  private startedAt = 0;
  private last = 0;
  private duration = 0;
  constructor(private hooks: { onSwap: (shown: EnvironmentDefinition | null) => void; onEnd: (r: TransitionRecord) => void } = { onSwap: () => {}, onEnd: () => {} }) {}

  start(from: EnvironmentDefinition | null, to: EnvironmentDefinition | null, mode: TransitionMode, now: number, speed = 1, seconds: number | null = null): void {
    if (this.state.running) this.finish("interrupted", now);
    this.startedAt = this.last = now;
    // Leaving for the original Cosmos has no "to" document; the one being left sets the pace.
    // A time the person chose holds for every world; without one, each world keeps the pace it was designed with.
    this.duration = mode === "immediate" ? 0 : mode === "reduced" ? REDUCED_MS : seconds !== null ? seconds * 1000 : ((to ?? from)?.transition.durationMs ?? 1600) / Math.max(0.1, speed);
    this.state = { id: this.state.id + 1, from, to, mode, progress: 0, direction: 1, phase: "gather", swapped: false, running: true };
    if (this.duration === 0) this.tick(now);
  }

  tick(now: number): TransitionState {
    const s = this.state;
    if (!s.running) return s;
    // A frame that arrives late (tab in the background, a slow phone) must not skip the whole transition.
    // A quarter of a second: with less, a phone that draws slowly took many times the time the person chose.
    const dt = Math.min(Math.max(0, now - this.last), 250);
    this.last = now;
    const progress = this.duration === 0 ? 1 : Math.max(0, Math.min(1, s.progress + (s.direction * dt) / this.duration));
    const swapped = progress >= SWAP_AT;
    this.state = { ...s, progress, swapped, phase: phaseOf(progress, true) };
    if (swapped !== s.swapped) this.hooks.onSwap(swapped ? s.to : s.from);
    if (progress >= 1 && s.direction === 1) this.finish("completed", now);
    else if (progress <= 0 && s.direction === -1) this.finish("cancelled", now);
    return this.state;
  }

  /** Turns the running transition round; it plays back to where it came from. */
  cancel(): boolean {
    if (!this.state.running || this.state.direction === -1) return false;
    this.state = { ...this.state, direction: -1 };
    return true;
  }

  private finish(outcome: TransitionRecord["outcome"], now: number): void {
    const s = this.state;
    const record: TransitionRecord = { id: s.id, from: nameOf(s.from), to: nameOf(s.to), mode: s.mode, at: Date.now(), ms: Math.round(now - this.startedAt), outcome };
    this.history = [record, ...this.history].slice(0, 30);
    this.state = { ...s, running: false, phase: "settled", progress: outcome === "cancelled" ? 0 : 1 };
    this.hooks.onEnd(record);
  }
}
