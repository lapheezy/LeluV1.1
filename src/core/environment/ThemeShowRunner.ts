/**
 * Moves the theme show on (Mission 47.1, round 2): one timer for both slots. It reads the show's settings from the one
 * config and writes the next look back to it (InterfaceOrchestrator.rotate); it draws nothing and keeps no theme.
 *
 * It waits while a change is running, while the app is not being looked at, and while LÉLU is asking for a decision:
 * the look a person is asked to judge must not move under the question.
 */
import InterfaceOrchestrator from "../interface/InterfaceOrchestrator";
import BrowserThemeEngine from "./BrowserThemeEngine";
import EnvironmentEngine from "./EnvironmentEngine";
import EnvironmentRegistry from "./EnvironmentRegistry";
import { nextTheme, SHOW_SLOTS, type ShowSlot } from "./themeShow";
import type { EnvironmentDefinition } from "./EnvironmentSchema";

export default class ThemeShowRunner {
  private static instance: ThemeShowRunner | null = null;
  static getInstance(): ThemeShowRunner { return (ThemeShowRunner.instance ??= new ThemeShowRunner()); }
  static resetForTests(): void { ThemeShowRunner.instance?.stop(); ThemeShowRunner.instance = null; }

  random: () => number = Math.random;
  /** False while nobody can see the app. */
  awake: () => boolean = () => typeof document === "undefined" || !document.hidden;
  setTimer: (fn: () => void, ms: number) => unknown = (fn, ms) => setTimeout(fn, ms);
  clearTimer: (t: unknown) => void = (t) => clearTimeout(t as ReturnType<typeof setTimeout>);

  private timer: unknown = null;
  private key = "";
  private offered: Partial<Record<ShowSlot, { id: string; version: number }>> = {};
  private off: Array<() => void> = [];

  start(): () => void {
    if (!this.off.length) {
      this.off = [InterfaceOrchestrator.getInstance().subscribe(() => this.arm()), EnvironmentEngine.getInstance().subscribe(() => this.arm()), BrowserThemeEngine.getInstance().subscribe(() => this.arm())];
      this.arm();
    }
    return () => this.stop();
  }
  stop(): void { this.off.forEach((f) => f()); this.off = []; this.disarm(); this.key = ""; }
  private disarm(): void { if (this.timer !== null) this.clearTimer(this.timer); this.timer = null; }
  private busy(): boolean {
    return EnvironmentEngine.getInstance().coordinator.state.running || BrowserThemeEngine.getInstance().coordinator.state.running || InterfaceOrchestrator.getInstance().view().pending.length > 0;
  }

  /** The time starts again when the settings, the look, or the reason to wait changes; nothing else moves it. */
  arm = (): void => {
    const live = InterfaceOrchestrator.getInstance().getLive(), on = SHOW_SLOTS.some((s) => live.show[s] !== "fixed");
    const key = !on || this.busy() ? "" : [live.show.cosmos, live.show.browsers, live.show.everySeconds, live.environment?.id, live.browserEnvironment?.id, live.version].join("|");
    if (key === this.key) return;
    this.key = key;
    this.disarm();
    if (key) this.timer = this.setTimer(this.due, live.show.everySeconds * 1000);
  };
  private due = (): void => {
    this.timer = null;
    if (!this.awake()) { this.timer = this.setTimer(this.due, 2000); return; }
    this.next();
  };

  /** One step now, for every slot that is moving. */
  next(): void {
    const o = InterfaceOrchestrator.getInstance(), live = o.getLive(), all = EnvironmentRegistry.list();
    const step: { environment?: EnvironmentDefinition; browserEnvironment?: EnvironmentDefinition } = {};
    for (const slot of SHOW_SLOTS) {
      const how = live.show[slot];
      if (how === "fixed") continue;
      // Browsers that still follow the cosmos start from what they look like now.
      const on = (slot === "cosmos" ? live.environment : live.browserEnvironment ?? live.environment)?.id ?? null, last = this.offered[slot];
      // A step the person cancelled is passed over, not offered again.
      const from = how === "cycle" && last && last.version === live.version && last.id !== on ? last.id : on;
      const d = nextTheme(how, all, from, this.random);
      if (!d) continue;
      this.offered[slot] = { id: d.id, version: live.version };
      step[slot === "cosmos" ? "environment" : "browserEnvironment"] = d;
    }
    if (step.environment || step.browserEnvironment) o.rotate(step);
  }
}
