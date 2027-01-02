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
  BOARD_WORKSPACE,
  DEFAULT_WORKSPACE,
  LAYOUT_STORAGE_KEY,
  LEGACY_DOCK_KEY,
  addEntry,
  autoArrange,
  dockOrder,
  migrateLayout,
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
  workspaceEntries,
  type LayoutRect,
  type LayoutViewport,
  type ModuleLayoutEntry,
  type WorkspaceLayout,
} from "./moduleLayout";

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
      const parsed = readLayout(stored);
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
    return dockOrder(this.shellEntries());
  }

  /** Windows, portals and chats. The widget board's cards are kept beside them and tiled by their own rules. */
  private shellEntries(): ModuleLayoutEntry[] {
    return this.layout.entries.filter((entry) => entry.workspace !== BOARD_WORKSPACE);
  }

  /**
   * The widget board's cards, as this manager keeps them. The board decides
   * where they go (it has to stay clear of the chat bar); their place, size,
   * order of depth and folding live here with every other surface.
   */
  setBoardEntries(cards: ModuleLayoutEntry[]): void {
    const before = this.entries(BOARD_WORKSPACE);
    const next = workspaceEntries(cards.map((card) => ({ ...card, workspace: BOARD_WORKSPACE })), BOARD_WORKSPACE);
    if (JSON.stringify(before) === JSON.stringify(next)) return;
    // Shell windows did not move, so nobody who draws them is woken: a drag on a card stays smooth.
    this.layout = { ...this.layout, entries: [...this.shellEntries(), ...next], updatedAt: Date.now() };
    this.persist();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Save new shell entries; the board's cards ride along untouched. */
  private commit(shell: ModuleLayoutEntry[]): WorkspaceLayout {
    this.layout = { ...this.layout, entries: [...shell, ...this.entries(BOARD_WORKSPACE)], updatedAt: Date.now() };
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
    if (this.shellEntries().some((entry) => entry.moduleId === moduleId)) return;
    this.commit(autoArrange(addEntry(this.shellEntries(), moduleId, workspace), defaultViewport()));
  }

  /** A drag or resize the person performed: manual from now on. */
  place(moduleId: string, rect: Partial<LayoutRect>, viewport = defaultViewport()): void {
    const current = this.rectFor(moduleId) ?? { x: 0, y: 0, width: 320, height: 240 };
    this.ensure(moduleId);
    this.commit(
      placeManual(
        this.shellEntries(),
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

  release(moduleId: string): void {
    this.commit(releaseManual(this.shellEntries(), moduleId));
  }

  arrange(viewport = defaultViewport()): void {
    this.commit(autoArrange(this.shellEntries(), viewport));
  }

  /** Explicit "regenerate my layout": every entry returns to auto. */
  restore(viewport = defaultViewport()): string[] {
    const { entries, changed } = restoreAutoLayout(this.shellEntries(), viewport);
    this.commit(entries);
    return changed;
  }

  reflow(viewport = defaultViewport()): void {
    this.viewport = viewport;
    this.commit(reflowForViewport(this.shellEntries(), viewport));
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
    const scaled = scaleToViewport(this.shellEntries(), previous, next);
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
            entry.moduleId.startsWith("chat:")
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
    this.commit(setPinned(this.shellEntries(), moduleId, pinned));
  }

  minimize(moduleId: string, minimized: boolean): void {
    this.commit(setMinimized(this.shellEntries(), moduleId, minimized));
  }

  move(moduleId: string, overId: string): void {
    this.commit(reorder(this.shellEntries(), moduleId, overId));
  }

  forget(moduleId: string): void {
    this.commit(removeEntry(this.shellEntries(), moduleId));
  }
}
