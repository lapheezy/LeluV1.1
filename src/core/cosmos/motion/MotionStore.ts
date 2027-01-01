import { MotionEngine } from "./MotionEngine";
import type { MotionCommand, MotionSnapshot, MotionState } from "./MotionEngine";
import type { Vec3 } from "./kinematics";

export interface KeyValue {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const MOTION_KEY = "lelu.cosmos.motion.v1";
export const MOTION_BACKUP_KEY = "lelu.cosmos.motion.v1.last";

const MAX_CATCHUP_MS = 600000;
const MAX_STEP_MS = 1000;
const SAVE_INTERVAL_MS = 5000;

const MOTION_MODES: string[] = ["still", "cruise", "orbit", "drift", "highspeed", "lightspeed", "cinematic"];

function isFiniteNumber(n: any): n is number {
  return typeof n === "number" && Number.isFinite(n);
}


export class MotionStore {
  readonly engine: MotionEngine = new MotionEngine();
  private storage: KeyValue | null;
  private now: () => number;
  private lastTick: number | null = null;
  private restoredAt: number | null = null;
  private lastSave: number;
  private orders: Map<string, number> = new Map();
  private listeners: Set<() => void> = new Set();

  constructor({ storage, now }: { storage: KeyValue | null; now: () => number }) {
    this.storage = storage;
    this.now = now;
    this.lastSave = now();
    this.restoreFromStorage();
  }

  private _recovery: "none" | "saved" | "backup" | "partial" = "none";
  get recovery(): "none" | "saved" | "backup" | "partial" { return this._recovery; }
  private restoreFromStorage() {
    if (!this.storage) return;
    const primary = this.readSnapshot(MOTION_KEY);
    if (primary.ok) {
      const applied = this.applySnapshot(primary.snapshot!);
      if (applied.ok) {
        this.restoredAt = primary.savedAt!;
        this.orders = new Map(Object.entries(primary.orders ?? {}));
        const partial = !!primary.partial || applied.partial;
        this._recovery = partial ? "partial" : "saved";
        return;
      }
    }
    const backup = this.readSnapshot(MOTION_BACKUP_KEY);
    if (backup.ok) {
      const applied = this.applySnapshot(backup.snapshot!);
      if (applied.ok) {
        this.restoredAt = backup.savedAt!;
        this.orders = new Map(Object.entries(backup.orders ?? {}));
        const partial = !!backup.partial || applied.partial;
        this._recovery = partial ? "partial" : "backup";
      }
    }
  }

  private readSnapshot(key: string): { ok: boolean; snapshot?: MotionSnapshot; savedAt?: number; partial?: boolean; orders?: Record<string, number> } {
    let raw: string | null = null;
    try { raw = this.storage!.getItem(key); } catch { return { ok: false }; }
    return this.parseText(raw);
  }

  private parseText(raw: string | null): { ok: boolean; snapshot?: MotionSnapshot; savedAt?: number; partial?: boolean; orders?: Record<string, number> } {
    if (typeof raw !== "string" || raw.length === 0) return { ok: false };
    let parsed: any;
    try { parsed = JSON.parse(raw); } catch { return { ok: false }; }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { ok: false };
    const savedAt = parsed.savedAt;
    if (!isFiniteNumber(savedAt)) return { ok: false };
    const snapshot = parsed.snapshot;
    if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return { ok: false };
    if (snapshot.version !== 1) return { ok: false };
    if (!Array.isArray(snapshot.bodies)) return { ok: false };
    const bodies = snapshot.bodies as any[];
    const valid = bodies.filter((b) => this.isValidBody(b));
    const partial = valid.length !== bodies.length;
    const orders: Record<string, number> = {};
    const rawOrders = parsed.orders;
    if (rawOrders && typeof rawOrders === "object" && !Array.isArray(rawOrders)) {
      for (const id of Object.keys(rawOrders)) {
        const t = rawOrders[id];
        if (isFiniteNumber(t)) orders[id] = t;
      }
    }
    return { ok: true, snapshot: { version: 1, bodies: valid }, savedAt, partial, orders };
  }

  private applySnapshot(snapshot: MotionSnapshot): { ok: boolean; partial: boolean } {
    const res = this.engine.restore(snapshot);
    if (res.ok) return { ok: true, partial: false };
    // one body the engine refuses must not cost us the healthy ones
    const accepted: MotionState[] = [];
    let dropped = false;
    for (const body of snapshot.bodies) {
      const attempt = this.engine.restore({ version: 1, bodies: [...accepted, body] });
      if (attempt.ok) accepted.push(body);
      else dropped = true;
    }
    const final = this.engine.restore({ version: 1, bodies: accepted });
    if (!final.ok) {
      this.engine.restore({ version: 1, bodies: [] });
      return { ok: false, partial: false };
    }
    return { ok: true, partial: dropped };
  }

  // Take over what another window saved. Per body the state with the later
  // order wins; only with equal orders does the later savedAt decide. Bodies
  // only this window knows stay as they are.
  adopt(text: string | null): boolean {
    const read = this.parseText(text);
    if (!read.ok) return false;
    const savedAt = read.savedAt!;
    const incoming = read.snapshot!;
    const incomingOrders = read.orders ?? {};
    const newerOverall = savedAt > this.lastSave;
    const nowMs = this.now();

    const mineStates = new Map<string, MotionState>();
    for (const b of this.engine.list()) mineStates.set(b.id, b);

    const take: MotionState[] = [];
    const keep: MotionState[] = [];
    const incomingIds = new Set<string>();
    for (const body of incoming.bodies) {
      incomingIds.add(body.id);
      const inOrder = incomingOrders[body.id] ?? 0;
      const myOrder = this.orders.get(body.id) ?? 0;
      const wins = inOrder > myOrder || (inOrder === myOrder && newerOverall);
      if (wins) take.push(body);
      else if (mineStates.has(body.id)) keep.push(mineStates.get(body.id)!);
    }
    for (const b of mineStates.values()) if (!incomingIds.has(b.id)) keep.push(b);
    if (take.length === 0) return false;

    // bodies only this window knows keep moving on their own clock
    const mineGap = this.lastTick === null ? 0 : nowMs - this.lastTick;
    let keptAdvanced: MotionState[] = keep;
    if (keep.length > 0 && mineGap > 0) {
      const kept = this.applySnapshot({ version: 1, bodies: keep });
      if (kept.ok) {
        this.advance(mineGap);
        keptAdvanced = this.engine.list();
      }
    }

    const applied = this.applySnapshot({ version: 1, bodies: take });
    if (!applied.ok) return false;
    const gap = nowMs - savedAt;
    if (gap > 0) this.advance(gap);
    const takenAdvanced = this.engine.list();

    const merged: MotionSnapshot = { version: 1, bodies: [...takenAdvanced, ...keptAdvanced] };
    const final = this.applySnapshot(merged);
    if (!final.ok) return false;

    for (const body of take) {
      const inOrder = incomingOrders[body.id] ?? 0;
      const myOrder = this.orders.get(body.id) ?? 0;
      this.orders.set(body.id, Math.max(inOrder, myOrder));
    }
    this.lastSave = Math.max(this.lastSave, savedAt);
    this.restoredAt = null;
    this.lastTick = nowMs;
    this.notify();
    return true;
  }

  // Read what is stored now and take it over when it is newer than us.
  private adoptNewerFromStorage(): boolean {
    if (!this.storage) return false;
    let raw: string | null = null;
    try { raw = this.storage.getItem(MOTION_KEY); } catch { return false; }
    return this.adopt(raw);
  }

  private canRestoreText(raw: string): boolean {
    let parsed: any;
    try { parsed = JSON.parse(raw); } catch { return false; }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return false;
    if (!isFiniteNumber(parsed.savedAt)) return false;
    const snapshot = parsed.snapshot;
    if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return false;
    if (snapshot.version !== 1) return false;
    if (!Array.isArray(snapshot.bodies)) return false;
    return (snapshot.bodies as any[]).every((b) => this.isValidBody(b));
  }

  private isValidBody(b: any): boolean {
    if (!b || typeof b !== "object" || Array.isArray(b)) return false;
    if (typeof b.id !== "string" || b.id.length === 0) return false;
    if (typeof b.mode !== "string" || !MOTION_MODES.includes(b.mode)) return false;
    if (!this.isValidVec3(b.home)) return false;
    if (!this.isValidVec3(b.position)) return false;
    if (!this.isValidVec3(b.velocity)) return false;
    if (!isFiniteNumber(b.speed)) return false;
    if (!isFiniteNumber(b.elapsed)) return false;
    if (!isFiniteNumber(b.timeScale)) return false;
    if (typeof b.paused !== "boolean") return false;
    if (typeof b.arrived !== "boolean") return false;
    if (typeof b.physical !== "boolean") return false;
    const cmd = b.command;
    if (!cmd || typeof cmd !== "object" || Array.isArray(cmd)) return false;
    if (typeof cmd.mode !== "string" || !MOTION_MODES.includes(cmd.mode)) return false;
    if (cmd.destination !== undefined && !this.isValidVec3(cmd.destination)) return false;
    if (cmd.direction !== undefined && !this.isValidVec3(cmd.direction)) return false;
    if (cmd.center !== undefined && !this.isValidVec3(cmd.center)) return false;
    if (cmd.orbit !== undefined && !this.isValidOrbit(cmd.orbit)) return false;
    if (cmd.speed !== undefined && (!isFiniteNumber(cmd.speed) || cmd.speed < 0)) return false;
    if (cmd.acceleration !== undefined && (!isFiniteNumber(cmd.acceleration) || cmd.acceleration <= 0)) return false;
    if (cmd.beta !== undefined && (!isFiniteNumber(cmd.beta) || cmd.beta < 0 || cmd.beta >= 1)) return false;
    if (cmd.multiplier !== undefined && (!isFiniteNumber(cmd.multiplier) || cmd.multiplier < 0 || cmd.multiplier > 1000)) return false;
    if (cmd.entry !== undefined && (!isFiniteNumber(cmd.entry) || cmd.entry < 0)) return false;
    if ((cmd.mode === "cruise" || cmd.mode === "highspeed" || cmd.mode === "lightspeed") && !cmd.destination && !cmd.direction) return false;
    if ((cmd.mode === "cruise" || cmd.mode === "highspeed") && (cmd.speed === undefined || cmd.acceleration === undefined)) return false;
    if (cmd.mode === "lightspeed" && cmd.beta === undefined) return false;
    if (cmd.mode === "orbit" && !cmd.orbit) return false;
    if (cmd.mode === "drift" && (!cmd.direction || cmd.speed === undefined)) return false;
    if (cmd.direction && cmd.direction.x === 0 && cmd.direction.y === 0 && cmd.direction.z === 0) return false;
    if (b.spin !== undefined) {
      if (!b.spin || typeof b.spin !== "object" || !this.isValidVec3(b.spin.axis) || !isFiniteNumber(b.spin.rate)) return false;
      const len = Math.hypot(b.spin.axis.x, b.spin.axis.y, b.spin.axis.z);
      if (!isFiniteNumber(len) || len === 0) return false;
    }
    if (b.angle !== undefined) {
      if (!isFiniteNumber(b.angle) || b.angle < 0 || b.angle >= Math.PI * 2) return false;
    }
    if (b.glide !== undefined) {
      if (!b.glide || typeof b.glide !== "object" || !this.isValidVec3(b.glide.from) || !isFiniteNumber(b.glide.since)) return false;
    }
    if (b.radius !== undefined) {
      if (!isFiniteNumber(b.radius) || b.radius < 0) return false;
    }
    return true;
  }

  private isValidVec3(v: any): boolean {
    return !!v && typeof v === "object" &&
      isFiniteNumber(v.x) && isFiniteNumber(v.y) && isFiniteNumber(v.z);
  }

  private isValidOrbit(o: any): boolean {
    return !!o && typeof o === "object" &&
      isFiniteNumber(o.semiMajor) && o.semiMajor > 0 &&
      isFiniteNumber(o.eccentricity) && o.eccentricity >= 0 && o.eccentricity <= 0.95 &&
      isFiniteNumber(o.inclination) &&
      isFiniteNumber(o.node) &&
      isFiniteNumber(o.periapsis) &&
      isFiniteNumber(o.period) && o.period > 0 &&
      isFiniteNumber(o.phase);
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

  private holdsNewerOrder(storedOrders: Record<string, number>): boolean {
    for (const [id, t] of this.orders) {
      if (t > (storedOrders[id] ?? 0)) return true;
    }
    return false;
  }

  private maybeSave(nowMs: number) {
    if (nowMs - this.lastSave < SAVE_INTERVAL_MS) return;
    // never overwrite newer work from another window: adopt it instead
    if (this.storage) {
      let raw: string | null = null;
      try { raw = this.storage.getItem(MOTION_KEY); } catch { raw = null; }
      const read = this.parseText(raw);
      if (read.ok) {
        const adopted = this.adopt(raw);
        if (adopted && !this.holdsNewerOrder(read.orders ?? {})) return;
      }
    }
    this.save();
  }

  private told(id: string) {
    this.orders.set(id, this.now());
  }

  command(id: string, cmd: MotionCommand): { ok: boolean; reason: string } {
    this.adoptNewerFromStorage();
    const res = this.engine.command(id, cmd);
    if (res.ok) {
      this.told(id);
      this.save();
      this.notify();
    }
    return res;
  }

  pause(id: string): { ok: boolean; reason: string } {
    this.adoptNewerFromStorage();
    const res = this.engine.pause(id);
    if (res.ok) {
      this.told(id);
      this.save();
      this.notify();
    }
    return res;
  }

  resume(id: string): { ok: boolean; reason: string } {
    this.adoptNewerFromStorage();
    const res = this.engine.resume(id);
    if (res.ok) {
      this.told(id);
      this.save();
      this.notify();
    }
    return res;
  }

  setTimeScale(id: string, scale: number): { ok: boolean; reason: string } {
    this.adoptNewerFromStorage();
    const res = this.engine.setTimeScale(id, scale);
    if (res.ok) {
      this.told(id);
      this.save();
      this.notify();
    }
    return res;
  }

  setSpin(id: string, spin: { axis: Vec3; rate: number }): { ok: boolean; reason: string } {
    this.adoptNewerFromStorage();
    const res = this.engine.setSpin(id, spin);
    if (res.ok) {
      this.told(id);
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
      const previous = this.storage.getItem(MOTION_KEY);
      if (typeof previous === "string" && previous.length > 0 && this.canRestoreText(previous)) {
        this.storage.setItem(MOTION_BACKUP_KEY, previous);
      }
    } catch {
      // a failed backup must not stop the new save
    }
    try {
      const orders: Record<string, number> = {};
      for (const [id, t] of this.orders) orders[id] = t;
      this.storage.setItem(MOTION_KEY, JSON.stringify({ savedAt, snapshot: this.engine.snapshot(), orders }));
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
    try {
      if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
        window.addEventListener("storage", (event: any) => {
          if (event && event.key === MOTION_KEY) shared!.adopt(event.newValue ?? null);
        });
      }
    } catch {
      // no storage events here; the store still works on its own
    }
  }
  return shared;
}
