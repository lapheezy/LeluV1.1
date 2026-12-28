import type { KeyValue } from "../motion/MotionStore";
import type { Vec3 } from "../motion/kinematics";
import { parseSectorId, sectorAt, sectorKeyAt, sectorPath } from "./Sectors";
import type { SectorKind } from "./Sectors";

/** One region that was reached, and who reached it first. */
export interface Found {
  id: string;
  name: string;
  kind: SectorKind;
  at: number;
  by: string;
}

export const DISCOVERY_KEY = "lelu.cosmos.regions.v1";

const MAX_SAVED = 1000;
const KINDS: SectorKind[] = ["void", "nebula", "cluster", "system", "ruin", "gate"];

/** A stored entry is only kept when every field is what it claims to be. */
function properFound(value: unknown): Found | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== "string" || !parseSectorId(v.id)) return null;
  if (typeof v.name !== "string") return null;
  if (typeof v.kind !== "string" || !KINDS.includes(v.kind as SectorKind)) return null;
  if (typeof v.at !== "number" || !Number.isFinite(v.at)) return null;
  if (typeof v.by !== "string") return null;
  return { id: v.id, name: v.name, kind: v.kind as SectorKind, at: v.at, by: v.by };
}

/**
 * Remembers which regions of the cosmos have been reached. Pure apart from
 * the key-value storage it is handed: no window, no clock of its own.
 */
export class Discovery {
  private storage: KeyValue | null;
  private now: () => number;
  private found: Map<string, Found> = new Map();
  private order: Map<string, number> = new Map();
  private counter = 0;
  private listeners: Set<() => void> = new Set();

  constructor({ storage, now }: { storage: KeyValue | null; now: () => number }) {
    this.storage = storage;
    this.now = now;
    this.restore();
  }

  private restore() {
    if (!this.storage) return;
    let raw: string | null = null;
    try {
      raw = this.storage.getItem(DISCOVERY_KEY);
    } catch {
      return;
    }
    if (typeof raw !== "string" || raw.length === 0) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    if (!Array.isArray(parsed)) return;
    const good: Found[] = [];
    for (const entry of parsed) {
      const ok = properFound(entry);
      if (ok && !good.some((g) => g.id === ok.id)) good.push(ok);
    }
    // The saved list is newest first, so the first entry is the newest:
    // give it the highest order number and count down from there.
    const total = good.length;
    for (let i = 0; i < total; i += 1) {
      this.found.set(good[i].id, good[i]);
      this.order.set(good[i].id, total - i);
    }
    this.counter = total;
  }

  /**
   * Walks the sectors between `from` and `to` (or only the sector of `to`
   * when there is no `from`) and remembers every one not known yet. Returns
   * the new ones in the order of the way.
   */
  visit(from: Vec3 | null, to: Vec3, by: string): Found[] {
    const keys = from ? sectorPath(from, to) : [sectorKeyAt(to)];
    const fresh: Found[] = [];
    for (const key of keys) {
      const sector = sectorAt(key);
      if (this.found.has(sector.id)) continue;
      const entry: Found = {
        id: sector.id,
        name: sector.name,
        kind: sector.kind,
        at: this.now(),
        by,
      };
      this.found.set(sector.id, entry);
      this.counter += 1;
      this.order.set(sector.id, this.counter);
      fresh.push({ ...entry });
    }
    if (fresh.length > 0) {
      this.save();
      this.notify();
    }
    return fresh;
  }

  /** Every region known, newest first, as a copy. */
  list(): Found[] {
    return this.newest().map((entry) => ({ ...entry }));
  }

  has(id: string): boolean {
    return this.found.has(id);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private newest(): Found[] {
    // Newest first. When two regions were found at the same moment, the one
    // found later comes first. The order number is kept separately from the
    // map so that a restored list (saved newest first) keeps its order too.
    const entries = Array.from(this.found.values());
    return entries
      .map((entry) => ({ entry, order: this.order.get(entry.id) ?? 0 }))
      .sort((a, b) => b.entry.at - a.entry.at || b.order - a.order)
      .map(({ entry }) => entry);
  }

  private save() {
    if (!this.storage) return;
    const kept = this.newest().slice(0, MAX_SAVED);
    try {
      this.storage.setItem(DISCOVERY_KEY, JSON.stringify(kept));
    } catch {
      // storage failures are ignored; discovery keeps working in memory
    }
  }

  private notify() {
    for (const listener of Array.from(this.listeners)) {
      try {
        listener();
      } catch {
        // a broken listener must not break discovery
      }
    }
  }
}

let shared: Discovery | null = null;

/** The one discovery of this page, kept in the browser's own storage. */
export function discovery(): Discovery {
  if (!shared) {
    let storage: KeyValue | null = null;
    try {
      if (typeof window !== "undefined" && window.localStorage) storage = window.localStorage;
    } catch {
      storage = null;
    }
    shared = new Discovery({ storage, now: () => Date.now() });
  }
  return shared;
}
