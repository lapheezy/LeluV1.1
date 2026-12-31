/**
 * HOW MUCH TO DRAW (Mission 47.1, directive section 11). The stage used to measure its first 2.5 seconds and keep
 * that answer for good; a phone that warms up, or a window opened beside it, changed nothing. This keeps
 * watching: two slow windows in a row step down, five easy ones step up, and a level that proved too slow is not
 * tried again for a while, so quality never flickers. Pure: frame times are passed in.
 */
export type Tier = "low" | "medium" | "high";
const ORDER: Tier[] = ["low", "medium", "high"];
export const WINDOW_MS = 2000, SLOW_MS = 30, EASY_MS = 18.5, RETRY_MS = 60000;

export default class Pace {
  /** Average frame time of the last full window, for the record. */
  ms: number | null = null;
  /** The worst single frame in it: what a person feels as a stutter. */
  worst = 0;
  private t = 0; private n = 0; private peak = 0; private skip = 20; private slow = 0; private easy = 0; private at = 0; private barred = new Map<Tier, number>();
  constructor(public tier: Tier = "medium") {}
  /** Returns the new tier when it changes. */
  frame(ms: number): Tier | null {
    this.at += ms;
    if (this.skip > 0) { this.skip--; return null; } // shaders compiling, geometry arriving
    // A tab that was away is not a slow phone.
    if (ms > 1500) return null;
    this.t += ms; this.n++; this.peak = Math.max(this.peak, ms);
    if (this.t < WINDOW_MS || this.n < 5) return null;
    this.ms = this.t / this.n; this.worst = this.peak;
    this.t = this.n = this.peak = 0;
    this.slow = this.ms > SLOW_MS ? this.slow + 1 : 0;
    this.easy = this.ms < EASY_MS ? this.easy + 1 : 0;
    const i = ORDER.indexOf(this.tier);
    if ((this.slow >= 2 || this.ms > SLOW_MS * 2) && i > 0) { this.barred.set(this.tier, this.at + RETRY_MS); return this.to(ORDER[i - 1]); }
    if (this.easy >= 5 && i < 2 && (this.barred.get(ORDER[i + 1]) ?? 0) <= this.at) return this.to(ORDER[i + 1]);
    return null;
  }
  private to(t: Tier): Tier { this.tier = t; this.slow = this.easy = 0; this.skip = 12; return t; }
}
