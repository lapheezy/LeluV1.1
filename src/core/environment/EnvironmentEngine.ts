/**
 * ==========================================================
 * LÉLU — THE ENVIRONMENT ENGINE (Mission 47.1)
 *
 * Joins the one authority (InterfaceOrchestrator's config) to everything that is drawn.
 *
 *   TARGET   what the orchestrator says should be on screen: the live environment, or the previewed one
 *   SHOWN    what surfaces are built from right now. It follows TARGET through the TransitionCoordinator,
 *            and flips once per transition, while the front crosses the screen.
 *
 * It stores no theme of its own. Cancel, restore and undo all go back through the orchestrator's versions,
 * so what is saved and what is on screen end up the same.
 *
 * No React and no DOM here; the clock is injected (requestAnimationFrame in the app).
 * ==========================================================
 */
import InterfaceOrchestrator from "../interface/InterfaceOrchestrator";
import { setRuntimeLanguage } from "../interface/CosmosLanguages";
import { editWorld } from "../worlds/WorldSchema";
import { setEnvironmentSlot } from "../worlds/WorldStore";
import BrowserThemeEngine from "./BrowserThemeEngine";
import EnvironmentRegistry from "./EnvironmentRegistry";
import { validateEnvironment, type EnvironmentDefinition, type EnvironmentPalette } from "./EnvironmentSchema";
import { environmentLanguage, mixPalette } from "./EnvironmentStyle";
import TransitionCoordinator, { type TransitionMode, type TransitionState } from "./TransitionCoordinator";

export interface EngineView {
  shown: EnvironmentDefinition | null;
  /** Rises whenever `shown` changes; part of the language id, so components re-read even an edited draft. */
  revision: number;
  previewing: boolean;
  running: boolean;
}
interface LookBefore { version: number; previewing: boolean; environment: EnvironmentDefinition | null; browsers: EnvironmentDefinition | null }
type Frame = (state: TransitionState, palette: EnvironmentPalette | null) => void;

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

export default class EnvironmentEngine {
  private static instance: EnvironmentEngine | null = null;
  static getInstance(): EnvironmentEngine { return (EnvironmentEngine.instance ??= new EnvironmentEngine()); }
  static resetForTests(): void { BrowserThemeEngine.resetForTests(); EnvironmentEngine.instance?.stop(); EnvironmentEngine.instance = null; }

  /** Replaced by the app: reduced motion, light mode, or a control that says "at once". */
  chooseMode: () => TransitionMode = () => "animated";
  now: () => number = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  /** Schedules the next frame. Tests replace it and drive `frame()` themselves. */
  schedule: (fn: () => void) => void = (fn) => { if (typeof requestAnimationFrame === "function") requestAnimationFrame(fn); else setTimeout(fn, 16); };

  private target: EnvironmentDefinition | null;
  private view: EngineView;
  private listeners = new Set<() => void>();
  private frames = new Set<Frame>();
  private unsubscribe: () => void;
  private nextMode: TransitionMode | null = null;
  private liveVersion: number;
  /** The look before the change that is running, in either slot: what Cancel goes back to. */
  private returnTo: LookBefore | null = null;
  private before: LookBefore;
  private startPalette: EnvironmentPalette | null = null;
  readonly coordinator = new TransitionCoordinator({
    onSwap: (shown) => this.show(shown),
    onEnd: () => { if (!BrowserThemeEngine.getInstance().coordinator.state.running) this.returnTo = null; this.view = { ...this.view, running: false }; this.emit(); },
  });

  private constructor() {
    const o = InterfaceOrchestrator.getInstance();
    const v = o.view();
    this.target = v.effective.environment;
    this.before = this.lookNow();
    // The browser windows' engine is joined first, so in one change both slots start on the same frame.
    const browsers = BrowserThemeEngine.getInstance();
    const offBrowsers = browsers.subscribe(() => { if (!browsers.coordinator.state.running && !this.coordinator.state.running) this.returnTo = null; });
    this.liveVersion = v.live.version;
    this.view = { shown: null, revision: 0, previewing: !!v.previewing, running: false };
    // A reload restores the environment that was approved, at once: there is nothing on screen to morph from.
    if (this.target) this.show(this.target);
    const offConfig = o.subscribe(() => this.sync());
    this.unsubscribe = () => { offBrowsers(); offConfig(); };
  }
  private lookNow(): LookBefore { const v = InterfaceOrchestrator.getInstance().view(); return { version: v.live.version, previewing: !!v.previewing, environment: v.live.environment, browsers: v.live.browserEnvironment }; }
  private stop(): void { this.unsubscribe(); setRuntimeLanguage(null); setEnvironmentSlot(null); }

  getView = (): EngineView => this.view;
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => void this.listeners.delete(fn); };
  onFrame(fn: Frame): () => void { this.frames.add(fn); return () => void this.frames.delete(fn); }
  private emit(): void { this.listeners.forEach((l) => l()); }

  /** The colours on screen now, between two environments if one is turning into the other. */
  palette(): EnvironmentPalette | null {
    const { running, progress, from, to } = this.coordinator.state;
    if (!running) return this.view.shown?.palette ?? null;
    const a = this.startPalette ?? from?.palette ?? null, b = to?.palette ?? null;
    if (!a || !b) return this.view.shown?.palette ?? null;
    const t = Math.max(0, Math.min(1, (progress - 0.08) / 0.8));
    return mixPalette(a, b, t * t * (3 - 2 * t));
  }

  private sync(): void {
    const v = InterfaceOrchestrator.getInstance().view();
    const next = v.effective.environment;
    const previousVersion = this.liveVersion;
    this.liveVersion = v.live.version;
    // Whatever was approved is kept as a version of its own, whoever made it, so it can always be returned to.
    const live = v.live.environment;
    if (v.live.version !== previousVersion && live) EnvironmentRegistry.save(live);
    if (this.view.previewing !== !!v.previewing) { this.view = { ...this.view, previewing: !!v.previewing }; this.emit(); }
    const was = this.before;
    this.before = { ...this.lookNow() };
    const cosmos = !same(next, this.target), moving = this.coordinator.state.running || BrowserThemeEngine.getInstance().coordinator.state.running;
    // A second change on top of a running one keeps the first way back.
    if (!this.turning && (cosmos || moving) && !(this.returnTo && moving && !cosmos)) this.returnTo = { ...was, previewing: !!v.previewing };
    if (!cosmos) return;
    const from = this.view.shown;
    this.target = next;
    const s = this.coordinator.state;
    // The clock is already running back to this environment.
    if (s.running && s.direction === -1 && same(s.from, next)) return;
    // Editing one environment is not a journey between two.
    const refine = !!from && !!next && from.id === next.id && from.geometry.form === next.geometry.form;
    const mode = this.nextMode ?? (refine ? "immediate" : this.chooseMode());
    this.nextMode = null;
    // An interrupted morph continues from the colours that are on screen, not from the ones it started with.
    this.startPalette = s.running ? this.palette() : null;
    this.coordinator.start(from, next, mode, this.now(), 1, v.effective.show.transitionSeconds);
    this.view = { ...this.view, running: this.coordinator.state.running };
    this.emit();
    if (this.coordinator.state.running) this.schedule(this.frame);
  }

  frame = (): void => {
    if (!this.coordinator.state.running) return;
    const state = this.coordinator.tick(this.now());
    const palette = this.palette();
    this.frames.forEach((f) => f(state, palette));
    if (state.running) this.schedule(this.frame);
  };

  private show(d: EnvironmentDefinition | null): void {
    const o = InterfaceOrchestrator.getInstance();
    const revision = this.view.revision + 1;
    this.view = { ...this.view, shown: d, revision };
    if (d) {
      const families = InterfaceOrchestrator.customFamilies(o.view().effective);
      setRuntimeLanguage({ ...environmentLanguage(d, families), id: `env:${d.id}.${revision}` });
    } else setRuntimeLanguage(null);
    setEnvironmentSlot(d ? { world: d.world, edit: (e) => this.editWorld(e), release: () => void this.leave("Return to a theme") } : null);
    this.emit();
  }
  languageId(): string | null { return this.view.shown ? `env:${this.view.shown.id}.${this.view.revision}` : null; }

  private editWorld(edit: Parameters<typeof editWorld>[1]) {
    const live = this.view.shown;
    if (!live) return { world: null, issues: ["no environment is on"] };
    const r = editWorld(live.world, edit);
    const saved = EnvironmentRegistry.save({ ...live, origin: live.origin === "builtin" ? "user" : live.origin, world: r.world });
    if (saved.definition) InterfaceOrchestrator.getInstance().applyDirect({ description: `Edit the world of ${live.name}`, definition: saved.definition });
    return { world: saved.definition?.world ?? null, issues: [...r.issues, ...saved.issues] };
  }

  /* ---------------- the owner's own controls (never called by a tool) ---------------- */

  apply(d: EnvironmentDefinition, mode?: TransitionMode): { ok: boolean; reason?: string } {
    this.nextMode = mode ?? null;
    const r = InterfaceOrchestrator.getInstance().applyDirect({ description: `Turn the app into ${d.name}`, definition: d });
    this.nextMode = null;
    return r;
  }
  /** Shows it on the whole app without saving it; the approval bar keeps or drops it. */
  preview(d: unknown, description?: string, mode?: TransitionMode): { ok: boolean; reason?: string; proposalId?: string } {
    const { definition, issues } = validateEnvironment(d);
    if (!definition) return { ok: false, reason: issues.join("; ") };
    this.nextMode = mode ?? null;
    const r = InterfaceOrchestrator.getInstance().propose({ description: description ?? `Try ${definition.name}`, definition }, { origin: "user" });
    this.nextMode = null;
    return { ok: r.ok, reason: r.reason, proposalId: r.proposal?.id };
  }
  leave(description = "Return to the original Cosmos", mode?: TransitionMode): { ok: boolean; reason?: string } {
    this.nextMode = mode ?? null;
    const r = InterfaceOrchestrator.getInstance().applyDirect({ description, definition: null });
    this.nextMode = null;
    return r;
  }
  /** Stops a running change in either slot: it plays back, and the stored look goes back with it. */
  cancel(): boolean {
    const back = this.returnTo, a = this.coordinator.cancel(), b = BrowserThemeEngine.getInstance().coordinator.cancel();
    if (!back || !(a || b)) return false;
    const o = InterfaceOrchestrator.getInstance();
    this.turning = true;
    try {
      if (back.previewing) o.stopPreview();
      else {
        if (o.getLive().version !== back.version) o.restoreVersion(back.version);
        // A step of a show is not a version of its own, so the look itself is put back.
        const live = o.getLive();
        if (!same(live.environment, back.environment) || !same(live.browserEnvironment, back.browsers)) o.rotate({ environment: back.environment, browserEnvironment: back.browsers });
      }
    } finally { this.turning = false; this.returnTo = null; }
    return true;
  }
  private turning = false;

  /** Any pair is allowed. `undefined` leaves a slot as it is; for the browsers null = follow the cosmos. A theme chosen by hand stays. */
  applyPair(pair: { cosmos?: EnvironmentDefinition | null; browsers?: EnvironmentDefinition | null }): { ok: boolean; reason?: string } {
    const say = [pair.cosmos !== undefined ? `${pair.cosmos?.name ?? "Original"} cosmos` : "", pair.browsers !== undefined ? (pair.browsers ? `${pair.browsers.name} browsers` : "browsers as the cosmos") : ""].filter(Boolean).join(" with ");
    return InterfaceOrchestrator.getInstance().applyDirect({
      description: say, ...(pair.cosmos !== undefined ? { definition: pair.cosmos } : {}), ...(pair.browsers !== undefined ? { browserDefinition: pair.browsers } : {}),
      show: { ...(pair.cosmos !== undefined ? { cosmos: "fixed" } : {}), ...(pair.browsers !== undefined ? { browsers: "fixed" } : {}) },
    });
  }
  /** The environment before this one. */
  restorePrevious(): boolean { return InterfaceOrchestrator.getInstance().undo(); }
}
