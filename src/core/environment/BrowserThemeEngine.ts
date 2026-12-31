/**
 * The browser windows' own theme (Mission 47.1, round 2). The same journey as the cosmos has, through the same
 * TransitionCoordinator and the same authority (InterfaceOrchestrator's config), for one scope of the screen.
 * `shown` null = the browser windows follow the cosmos. It stores nothing. EnvironmentEngine owns cancelling.
 * No React and no DOM here.
 */
import InterfaceOrchestrator from "../interface/InterfaceOrchestrator";
import { setRuntimeLanguage } from "../interface/CosmosLanguages";
import type { EnvironmentDefinition, EnvironmentPalette } from "./EnvironmentSchema";
import { environmentLanguage, mixPalette } from "./EnvironmentStyle";
import TransitionCoordinator, { type TransitionMode } from "./TransitionCoordinator";

export interface BrowserThemeView { shown: EnvironmentDefinition | null; revision: number; running: boolean }
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

export default class BrowserThemeEngine {
  private static instance: BrowserThemeEngine | null = null;
  static getInstance(): BrowserThemeEngine { return (BrowserThemeEngine.instance ??= new BrowserThemeEngine()); }
  static resetForTests(): void { BrowserThemeEngine.instance?.unsubscribe(); setRuntimeLanguage(null, "browsers"); BrowserThemeEngine.instance = null; }

  chooseMode: () => TransitionMode = () => "animated";
  now: () => number = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
  schedule: (fn: () => void) => void = (fn) => { if (typeof requestAnimationFrame === "function") requestAnimationFrame(fn); else setTimeout(fn, 16); };

  private target: EnvironmentDefinition | null;
  private view: BrowserThemeView = { shown: null, revision: 0, running: false };
  private listeners = new Set<() => void>();
  private frames = new Set<(palette: EnvironmentPalette | null) => void>();
  private unsubscribe: () => void;
  private startPalette: EnvironmentPalette | null = null;
  readonly coordinator = new TransitionCoordinator({
    onSwap: (shown) => this.show(shown),
    onEnd: () => { this.view = { ...this.view, running: false }; this.emit(); },
  });

  private constructor() {
    const o = InterfaceOrchestrator.getInstance();
    this.target = o.view().effective.browserEnvironment;
    if (this.target) this.show(this.target);
    this.unsubscribe = o.subscribe(() => this.sync());
  }

  getView = (): BrowserThemeView => this.view;
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => void this.listeners.delete(fn); };
  onFrame(fn: (palette: EnvironmentPalette | null) => void): () => void { this.frames.add(fn); return () => void this.frames.delete(fn); }
  private emit(): void { this.listeners.forEach((l) => l()); }
  languageId(): string | null { return this.view.shown ? `env:browsers:${this.view.shown.id}.${this.view.revision}` : null; }

  /** What the browser windows look like, whichever slot it comes from. */
  private look(d: EnvironmentDefinition | null): EnvironmentPalette | null { return (d ?? InterfaceOrchestrator.getInstance().view().effective.environment)?.palette ?? null; }
  palette(): EnvironmentPalette | null {
    const { running, progress, from, to } = this.coordinator.state;
    const own = this.view.shown?.palette ?? null;
    if (!running) return own;
    const a = this.startPalette ?? this.look(from), b = this.look(to);
    if (!a || !b) return own;
    const t = Math.max(0, Math.min(1, (progress - 0.08) / 0.8));
    return mixPalette(a, b, t * t * (3 - 2 * t));
  }

  private sync(): void {
    const v = InterfaceOrchestrator.getInstance().view(), next = v.effective.browserEnvironment, s = this.coordinator.state;
    if (same(next, this.target)) return;
    const from = this.view.shown;
    this.target = next;
    if (s.running && s.direction === -1 && same(s.from, next)) return;
    this.startPalette = s.running ? this.palette() : null;
    const refine = !!from && !!next && from.id === next.id && from.geometry.form === next.geometry.form;
    this.coordinator.start(from, next, refine ? "immediate" : this.chooseMode(), this.now(), 1, v.effective.show.transitionSeconds);
    this.view = { ...this.view, running: this.coordinator.state.running };
    this.emit();
    if (this.view.running) this.schedule(this.frame);
  }
  frame = (): void => {
    if (!this.coordinator.state.running) return;
    const state = this.coordinator.tick(this.now()), palette = this.palette();
    this.frames.forEach((f) => f(palette));
    if (state.running) this.schedule(this.frame);
  };
  private show(d: EnvironmentDefinition | null): void {
    const o = InterfaceOrchestrator.getInstance();
    this.view = { ...this.view, shown: d, revision: this.view.revision + 1 };
    setRuntimeLanguage(d ? { ...environmentLanguage(d, InterfaceOrchestrator.customFamilies(o.view().effective)), id: this.languageId() as `env:${string}` } : null, "browsers");
    this.emit();
  }
}
