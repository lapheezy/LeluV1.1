/**
 * The one clock of everything alive (Mission 47.1, round 13). Two slots, as everywhere: cosmos and browsers.
 * It reads which theme is shown and which switches are on from the engines and the one interface config, and LÉLU's
 * activity from whoever reports it; it keeps each world's life (aliveTheme.ts) and saves it, so a world goes on from
 * where it was. Whoever draws first in a frame moves the clock; the others see the same moment. No React, no DOM.
 */
import InterfaceOrchestrator from "../interface/InterfaceOrchestrator";
import { AlterState, FormLife, LIFE, livingPalette } from "./aliveTheme";
import BrowserThemeEngine from "./BrowserThemeEngine";
import EnvironmentEngine from "./EnvironmentEngine";
import type { EnvironmentDefinition, EnvironmentPalette } from "./EnvironmentSchema";
import type { Form } from "./forms";
import type { ShowSlot } from "./themeShow";

export const LIFE_KEY = "lelu.alive.v1";
/** How much each of her activities stirs the worlds. */
export const STIR: Record<string, number> = { IDLE: 0, BACKGROUND: 0.15, COMPLETED: 0.35, OFFERING: 0.45, LISTENING: 0.4, WAITING: 0.45, THINKING: 0.7, SEARCHING: 0.7, BROWSING: 0.6, WORKING: 0.75, BUILDING: 0.85, RENDERING: 0.85, EXPLORING: 0.7, PRESENTING: 0.8, SPEAKING: 1, ERROR: 0.5 };
type Store = Pick<Storage, "getItem" | "setItem">;

export default class AliveEngine {
  private static instance: AliveEngine | null = null;
  static getInstance(): AliveEngine { return (AliveEngine.instance ??= new AliveEngine()); }
  static resetForTests(): void { AliveEngine.instance = null; }

  random: () => number = Math.random;
  /** Reduced motion: nothing grows or warps; Invert is simply on or off. */
  still = false;
  /** 0..1, eased: what LÉLU is doing now. */
  energy = 0;
  private stir = 0;
  readonly alter: Record<ShowSlot, AlterState> = { cosmos: new AlterState(() => this.random()), browsers: new AlterState(() => this.random()) };
  private lives = new Map<string, FormLife>();
  private last: number | null = null;
  private stored: Record<string, unknown> | null = null;
  private listeners = new Set<() => void>();
  private savedAt = 0;

  constructor(private store: Store | null = typeof localStorage === "undefined" ? null : localStorage) {}
  subscribe(fn: () => void): () => void { this.listeners.add(fn); return () => void this.listeners.delete(fn); }
  private emit(): void { this.listeners.forEach((l) => l()); }
  /** The activity LÉLU is in now, for the screens to show. */
  activity(): number { return this.stir; }

  shown(slot: ShowSlot): EnvironmentDefinition | null { return slot === "cosmos" ? EnvironmentEngine.getInstance().getView().shown : BrowserThemeEngine.getInstance().getView().shown; }
  /** The slot whose theme a browser window wears: its own, or the cosmos it follows. */
  browserSlot(): ShowSlot { return this.shown("browsers") ? "browsers" : "cosmos"; }
  life(slot: ShowSlot, form: Form): FormLife {
    const key = `${slot}:${form}`, have = this.lives.get(key);
    if (have) return have;
    if (!this.stored) try { this.stored = (JSON.parse(this.store?.getItem(LIFE_KEY) ?? "{}") as Record<string, unknown>) ?? {}; } catch { this.stored = {}; }
    const made = new FormLife(form, () => this.random(), this.stored[key]);
    this.lives.set(key, made);
    return made;
  }
  setActivity(activity: string): void { this.stir = STIR[activity] ?? 0.3; }

  /** Moves everything on to `now` (ms). A long absence is not lived through in one step. */
  advance(now: number): void {
    const dt = this.last === null ? 0 : (now - this.last) / 1000;
    if (this.last !== null && dt < 0.004) return;
    this.last = now;
    if (dt <= 0) return;
    this.step(Math.min(dt, 4));
    if (now - this.savedAt > 8000) { this.savedAt = now; this.save(); }
    this.emit();
  }
  private step(dt: number): void {
    const show = InterfaceOrchestrator.getInstance().view().effective.show;
    this.energy += (this.stir - this.energy) * (1 - Math.exp(-dt / 1.6));
    for (const slot of ["cosmos", "browsers"] as const) {
      const d = this.shown(slot);
      if (!d) continue;
      const form = d.geometry.form, on = { distort: show[`${slot}Distort`], invert: show[`${slot}Invert`] }, seconds = show.transitionSeconds ?? d.transition.durationMs / 1000;
      if (this.still) { this.alter[slot].warp = [0, 0, 0, 0]; this.alter[slot].invert = on.invert ? 1 : 0; continue; }
      // Small steps: a light device draws seldom, its world must live the same life.
      for (let left = dt; left > 0; left -= 0.25) this.life(slot, form).step(Math.min(left, 0.25), this.energy);
      this.alter[slot].step(dt, form, on, seconds, this.energy);
    }
  }
  /** The colours the interface wears now; `p` is the theme's palette, or the blend of a running change. */
  palette(slot: ShowSlot, p: EnvironmentPalette): EnvironmentPalette {
    const form = this.shown(slot)?.geometry.form;
    return form ? livingPalette(p, form, this.still ? 0 : this.life(slot, form).hue, this.alter[slot].invert) : p;
  }
  /** For her and for the checks: what is alive, in numbers that can be compared later. */
  report(slot: ShowSlot) {
    const d = this.shown(slot);
    if (!d) return null;
    const l = this.life(slot, d.geometry.form), a = this.alter[slot], n = (v: number) => Math.round(v * 1000) / 1000, mean = (f: (b: FormLife["beings"][number]) => number) => n(l.beings.reduce((s, b) => s + f(b), 0) / Math.max(1, l.beings.length));
    return { world: d.id, form: l.form, does: LIFE[l.form].says, age: n(l.age), growth: n(l.growth), era: l.era, alive: l.beings.length, born: l.born, died: l.died, generation: Math.max(0, ...l.beings.map((b) => b.generation)), meanHue: mean((b) => b.hue), meanShape: mean((b) => b.shape), season: [n(l.hue), n(l.light)], energy: n(this.energy), warp: a.warp.map(n), invert: n(a.invert) };
  }
  save(): void {
    if (!this.store || !this.lives.size) return;
    const all = { ...(this.stored ?? {}) };
    for (const [k, l] of this.lives) all[k] = l.save();
    this.stored = all;
    try { this.store.setItem(LIFE_KEY, JSON.stringify(all)); } catch { /* full or refused: it lives on in memory */ }
  }
}
