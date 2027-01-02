/**
 * ==========================================================
 * LÉLU — THE LAYOUT STORE (one per shell)
 *
 * One authoritative layout state, persisted through the app's
 * existing KvStore. There is deliberately no second store: the
 * dock, the module host and LÉLU's own tool actions all read and
 * write this one.
 *
 * On first use it migrates whatever the shell already kept —
 * per-module geometry and the `lelu.dock.v1` settings — and
 * reports what it could not read instead of inventing it.
 * ==========================================================
 */

import KvStore from "../../../../core/storage/KvStore";
import {
  DEFAULT_WORKSPACE,
  LAYOUT_STORAGE_KEY,
  LEGACY_DOCK_KEY,
  addEntry,
  autoArrange,
  dockOrder,
  migrateLayout,
  patchEntry,
  placeManual,
  readLayout,
  releaseManual,
  reorder,
  reflowForViewport,
  scaleToViewport,
  removeEntry,
  restoreAutoLayout,
  setMinimized,
  setPinned,
  swapPosture,
  workspaceEntries,
  type LayoutRect,
  type LayoutViewport,
  type ModuleLayoutEntry,
  type WorkspaceLayout,
} from "./moduleLayout";
import { isCompact } from "../../../../core/interface/WorkspaceSteward";

type Listener = (layout: WorkspaceLayout) => void;

export interface LayoutMigrationReport {
  skipped: number;
  migrated: string[];
}

const MODULE_STATE_KEY = "lelu.modules.v1";

function defaultViewport(): LayoutViewport {
  if (typeof window === "undefined") return { width: 1440, height: 900 };
  return {
    width: window.visualViewport?.width ?? window.innerWidth,
    height: window.visualViewport?.height ?? window.innerHeight,
  };
}

/** Is a text field focused on a touch screen (so the keyboard is what changed the height)? */
function typingOnScreen(): boolean {
  if (typeof document === "undefined") return false;
  const el = document.activeElement as HTMLElement | null;
  return Boolean(el && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable));
}

function readJson<T>(key: string): T | null {
  try {
    return KvStore.getInstance().get<T>(key) ?? null;
  } catch {
    return null;
  }
}

export default class ModuleLayoutStore {
  private static instance: ModuleLayoutStore | null = null;
  private layout: WorkspaceLayout;
  private listeners = new Set<Listener>();
  private migration: LayoutMigrationReport = { skipped: 0, migrated: [] };
  private viewport: LayoutViewport = defaultViewport();

  private constructor() {
    const stored = readJson<WorkspaceLayout>(LAYOUT_STORAGE_KEY);
    if (stored) {
      // Clamped to the screen the rects were made on; fitting them to THIS one
      // is viewportChanged's work below (clamping first would lose their place).
      const parsed = readLayout(stored, stored.viewport ?? this.viewport);
      this.layout = parsed.layout;
      this.migration = { skipped: parsed.skipped, migrated: parsed.layout.entries.map((e) => e.moduleId) };
    } else {
      const legacyModules = readJson<
        Record<string, { position?: { x: number; y: number }; size?: { width: number; height: number }; zIndex?: number }>
      >(MODULE_STATE_KEY);
      const migrated = migrateLayout(
        legacyModules,
        readJson(LEGACY_DOCK_KEY),
        defaultViewport(),
      );
      this.layout = migrated.layout;
      this.migration = { skipped: migrated.skipped, migrated: migrated.migrated };
      this.persist();
    }
    // Saved on another screen (a desktop session reopened on a phone): fit it here.
    const made = this.layout.viewport;
    if (made) {
      const here = this.viewport;
      this.viewport = made;
      this.viewportChanged(here);
    }
  }

  static getInstance(): ModuleLayoutStore {
    if (!ModuleLayoutStore.instance) {
      ModuleLayoutStore.instance = new ModuleLayoutStore();
    }
    return ModuleLayoutStore.instance;
  }

  /** Tests only: drop the singleton so a fresh migration can be observed. */
  static resetForTests(): void {
    ModuleLayoutStore.instance = null;
  }

  getState(): WorkspaceLayout {
    return this.layout;
  }

  getMigrationReport(): LayoutMigrationReport {
    return this.migration;
  }

  entries(workspace = DEFAULT_WORKSPACE): ModuleLayoutEntry[] {
    return workspaceEntries(this.layout.entries, workspace);
  }

  rectFor(moduleId: string): LayoutRect | null {
    return this.layout.entries.find((entry) => entry.moduleId === moduleId)?.rect ?? null;
  }

  isManual(moduleId: string): boolean {
    return this.layout.entries.find((entry) => entry.moduleId === moduleId)?.manual === true;
  }

  order(): string[] {
    return dockOrder(this.layout.entries);
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private commit(entries: ModuleLayoutEntry[]): WorkspaceLayout {
    this.layout = { ...this.layout, entries, updatedAt: Date.now(), viewport: this.viewport };
    this.persist();
    for (const listener of this.listeners) listener(this.layout);
    return this.layout;
  }

  private persist(): void {
    try {
      KvStore.getInstance().set(LAYOUT_STORAGE_KEY, this.layout);
    } catch {
      // Persistence must never take the shell down with it.
    }
  }

  ensure(moduleId: string, workspace = DEFAULT_WORKSPACE): void {
    if (this.layout.entries.some((entry) => entry.moduleId === moduleId)) return;
    this.commit(autoArrange(addEntry(this.layout.entries, moduleId, workspace), defaultViewport()));
  }

  /** A drag or resize the person performed: manual from now on. */
  place(moduleId: string, rect: Partial<LayoutRect>, viewport = defaultViewport()): void {
    const current = this.rectFor(moduleId) ?? { x: 0, y: 0, width: 320, height: 240 };
    this.ensure(moduleId);
    this.commit(
      placeManual(
        this.layout.entries,
        moduleId,
        {
          x: rect.x ?? current.x,
          y: rect.y ?? current.y,
          width: rect.width ?? current.width,
          height: rect.height ?? current.height,
        },
        viewport,
      ),
    );
  }

  entry(moduleId: string): ModuleLayoutEntry | null {
    return this.layout.entries.find((entry) => entry.moduleId === moduleId) ?? null;
  }

  /** Change how a window is presented (form, edge, share, look, group) in one write. */
  present(moduleId: string, patch: Partial<Omit<ModuleLayoutEntry, "moduleId">>): void {
    this.ensure(moduleId);
    this.commit(patchEntry(this.layout.entries, moduleId, patch));
  }

  /** Put a whole arrangement back (undoing something LÉLU did). */
  replace(entries: ModuleLayoutEntry[]): void {
    this.commit(entries);
  }

  /** Put a window in another's frame, as tabs; it takes that frame's place and form. */
  tabWith(moduleId: string, otherId: string): void {
    if (moduleId === otherId) return;
    this.ensure(moduleId);
    this.ensure(otherId);
    const other = this.entry(otherId)!;
    const group = other.group ?? `tabs-${otherId}`;
    this.commit(
      this.dissolve(
        this.layout.entries.map((entry) =>
          entry.moduleId === moduleId
            ? { ...entry, group, rect: other.rect, manual: other.manual, form: other.form, edge: other.edge, share: other.share }
            : entry.moduleId === otherId ? { ...entry, group } : entry,
        ),
      ),
    );
  }

  /** Take a window out of its frame. */
  untab(moduleId: string): void {
    this.commit(this.dissolve(this.layout.entries.map((entry) => (entry.moduleId === moduleId ? { ...entry, group: undefined } : entry))));
  }

  /** A frame with one window left in it is not a tab group. */
  private dissolve(entries: ModuleLayoutEntry[]): ModuleLayoutEntry[] {
    const count = new Map<string, number>();
    for (const entry of entries) if (entry.group) count.set(entry.group, (count.get(entry.group) ?? 0) + 1);
    return entries.map((entry) => (entry.group && count.get(entry.group) === 1 ? { ...entry, group: undefined } : entry));
  }

  /**
   * The hand has taken over the arrangement: every window on screen keeps the
   * place it is in, so moving one never makes the others jump.
   */
  hold(rects: Record<string, LayoutRect>, viewport = defaultViewport()): void {
    let entries = this.layout.entries;
    for (const [id, rect] of Object.entries(rects)) {
      const entry = entries.find((e) => e.moduleId === id);
      if (entry && !entry.manual && (!entry.form || entry.form === "auto")) entries = placeManual(entries, id, rect, viewport);
    }
    if (entries !== this.layout.entries) this.commit(entries);
  }

  release(moduleId: string): void {
    this.commit(releaseManual(this.layout.entries, moduleId));
  }

  arrange(viewport = defaultViewport()): void {
    this.commit(autoArrange(this.layout.entries, viewport));
  }

  /** Explicit "regenerate my layout": every entry returns to auto. */
  restore(viewport = defaultViewport()): string[] {
    const { entries, changed } = restoreAutoLayout(this.layout.entries, viewport);
    this.commit(entries);
    return changed;
  }

  reflow(viewport = defaultViewport()): void {
    this.viewport = viewport;
    this.commit(reflowForViewport(this.layout.entries, viewport));
  }

  /**
   * The screen changed size (rotation, a desktop window, a device emulation).
   * Hand-placed windows keep their relative place and size; auto windows are
   * re-tiled. Called by the shell on resize, never by a timer.
   */
  viewportChanged(next: LayoutViewport): void {
    const previous = this.viewport;
    this.viewport = next;
    if (Math.abs(previous.width - next.width) < 2 && Math.abs(previous.height - next.height) < 2) return;
    /*
     * The on-screen keyboard takes height and gives it back. It is not another
     * screen: scaling to it and back left hand-placed windows a little smaller
     * after every message typed.
     */
    if (isCompact(previous) && previous.width === next.width && next.height < previous.height && typingOnScreen()) {
      this.viewport = previous;
      return;
    }
    if (isCompact(previous) !== isCompact(next)) {
      this.commit(reflowForViewport(swapPosture(this.layout.entries), next));
      return;
    }
    const scaled = scaleToViewport(this.layout.entries, previous, next);
    const reflowed = reflowForViewport(scaled, next);
    /*
     * The conversation is the primary surface. Auto-arrange gives a dock
     * module the minimum tile, which on a wide screen left the chat a 407×160
     * stamp in the corner. One open conversation opens like a document
     * instead; several keep the tiled arrangement.
     */
    const chats = reflowed.filter((entry) => entry.moduleId.startsWith("chat:"));
    const entries =
      next.width >= 900 && chats.length === 1
        ? reflowed.map((entry) =>
            entry.moduleId.startsWith("chat:") && !entry.manual && !entry.form
              ? {
                  ...entry,
                  rect: {
                    x: 24,
                    y: 72,
                    width: Math.min(960, next.width - 48),
                    height: Math.max(420, Math.min(next.height - 150, 900)),
                  },
                }
              : entry,
          )
        : reflowed;
    this.commit(entries);
  }

  /** The viewport this arrangement was last known to fit. */
  currentViewport(): LayoutViewport {
    return this.viewport;
  }

  pin(moduleId: string, pinned: boolean): void {
    this.commit(setPinned(this.layout.entries, moduleId, pinned));
  }

  minimize(moduleId: string, minimized: boolean): void {
    this.commit(setMinimized(this.layout.entries, moduleId, minimized));
  }

  move(moduleId: string, overId: string): void {
    this.commit(reorder(this.layout.entries, moduleId, overId));
  }

  forget(moduleId: string): void {
    this.commit(this.dissolve(removeEntry(this.layout.entries, moduleId)));
  }
}
