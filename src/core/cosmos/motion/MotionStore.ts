import { MotionEngine } from "./MotionEngine";
import type { MotionCommand, MotionSnapshot, MotionState } from "./MotionEngine";
import type { Vec3 } from "./kinematics";

export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const MOTION_KEY = "lelu.cosmos.motion.v1";

const MAX_STEP_MS = 1000;
const MAX_CATCHUP_MS = 600000;
const SAVE_INTERVAL_MS = 5000;

export class MotionStore {
  readonly engine: MotionEngine = new MotionEngine();
  private storage: KeyValue | null;
  private now: () => number;
  private lastTick: number | null = null;
  private restoredAt: number | null = null;
  private lastSave: number;
  private listeners: Set<() => void> = new Set();

  constructor({ storage, now }: { storage: KeyValue | null; now: () => number }) {
    this.storage = storage;
    this.now = now;
    this.lastSave = now();
    this.restoreFromStorage();
  }

  private restoreFromStorage() {
    if (!this.storage) return;
    let raw: string | null = null;
    try {
      raw = this.storage.getItem(MOTION_KEY);
    } catch {
      return;
    }
    if (typeof raw !== "string" || raw.length === 0) return;
    let parsed: any;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    if (!parsed || typeof parsed !== "object") return;
    const savedAt = parsed.savedAt;
    if (typeof savedAt !== "number" || !Number.isFinite(savedAt)) return;
    const snapshot = parsed.snapshot;
    if (!snapshot || typeof snapshot !== "object") return;
    let res: { ok: boolean; reason: string };
    try {
      res = this.engine.restore(snapshot as MotionSnapshot);
    } catch {
      return;
    }
    if (!res.ok) return;
    this.restoredAt = savedAt;
  }

  body(id: string, home: Vec3): MotionState {
    this.engine.add(id, home);
    return this.engine.get(id)!;
  }

  tick(nowMs: number) {
    if (typeof nowMs !== "number" || !Number.isFinite(nowMs)) return;
    if (this.lastTick !== null && nowMs <= this.lastTick) return;
    if (this.lastTick === null) {
      this.lastTick = nowMs;
      if (this.restoredAt === null) return;
      const gap = nowMs - this.restoredAt;
      this.restoredAt = null;
      if (gap > 0) this.advance(gap);
      this.maybeSave(nowMs);
      return;
    }
    const gap = nowMs - this.lastTick;
    this.lastTick = nowMs;
    if (gap > 0) this.advance(gap);
    this.maybeSave(nowMs);
  }

  private advance(gapMs: number) {
    let remaining = Math.min(gapMs, MAX_CATCHUP_MS);
    while (remaining > 0) {
      const dt = Math.min(remaining, MAX_STEP_MS);
      this.engine.step(dt / 1000);
      remaining -= dt;
    }
  }

  private maybeSave(nowMs: number) {
    if (nowMs - this.lastSave >= SAVE_INTERVAL_MS) this.save();
  }

  command(id: string, cmd: MotionCommand): { ok: boolean; reason: string } {
    const res = this.engine.command(id, cmd);
    if (res.ok) {
      this.save();
      this.notify();
    }
    return res;
  }

  pause(id: string): { ok: boolean; reason: string } {
    const res = this.engine.pause(id);
    if (res.ok) {
      this.save();
      this.notify();
    }
    return res;
  }

  resume(id: string): { ok: boolean; reason: string } {
    const res = this.engine.resume(id);
    if (res.ok) {
      this.save();
      this.notify();
    }
    return res;
  }

  setTimeScale(id: string, scale: number): { ok: boolean; reason: string } {
    const res = this.engine.setTimeScale(id, scale);
    if (res.ok) {
      this.save();
      this.notify();
    }
    return res;
  }

  setSpin(id: string, spin: { axis: Vec3; rate: number }): { ok: boolean; reason: string } {
    const res = this.engine.setSpin(id, spin);
    if (res.ok) {
      this.save();
      this.notify();
    }
    return res;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    for (const listener of Array.from(this.listeners)) {
      try {
        listener();
      } catch {
        // a broken listener must not break the store
      }
    }
  }

  save() {
    const savedAt = this.now();
    this.lastSave = savedAt;
    if (!this.storage) return;
    try {
      this.storage.setItem(MOTION_KEY, JSON.stringify({ savedAt, snapshot: this.engine.snapshot() }));
    } catch {
      // storage failures are ignored; the store keeps working in memory
    }
  }
}

let shared: MotionStore | null = null;

export function motionStore(): MotionStore {
  if (!shared) {
    let storage: KeyValue | null = null;
    try {
      if (typeof window !== "undefined" && window.localStorage) storage = window.localStorage;
    } catch {
      storage = null;
    }
    shared = new MotionStore({ storage, now: () => Date.now() });
  }
  return shared;
}
