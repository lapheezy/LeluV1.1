/**
 * LÉLU — WHICH SECONDARY SURFACE IS SHOWING (one answer)
 *
 * The zodiac card, the Core sheet, the recovery sheet, Eagle Eye's two panels and
 * the lowered chat each kept their own `useState` for "am I open". Nobody could ask
 * what was on screen, so they were drawn over each other: a card had no way to close
 * because its visibility was a camera distance, two recovery offers lay on top of
 * one another, and the lower one could not be tapped.
 *
 * This is the one record. Three states, and one rule: at most ONE sheet is open.
 * Opening another folds the first. The conversation is not a sheet: it is either
 * raised or lowered to its strip, by the person, and that is remembered.
 */

import KvStore from "../storage/KvStore";

/** Sheets share one place on the screen, so only one of them is open at a time. */
export type SheetId = "zodiac" | "core" | "recovery" | "eagle-core" | "eagle-activity";
export type SurfaceId = SheetId | "chat";
export type SurfaceMode = "closed" | "minimized" | "open";

const KEY = "interface.surfaces.v1";
/** The zodiac folds to a chip that keeps the rising sign in view. The others have a button of their own on screen, so folding them is closing them. */
const FOLDS: ReadonlySet<SurfaceId> = new Set<SurfaceId>(["zodiac", "chat"]);

interface Saved { chat?: "open" | "minimized"; zodiacClosed?: boolean }

class SurfaceStateStore {
  private modes: Record<SurfaceId, SurfaceMode> = { zodiac: "closed", core: "closed", recovery: "closed", "eagle-core": "closed", "eagle-activity": "closed", chat: "open" };
  /** They closed the zodiac readout: flying past the zodiac does not bring it back. Asking for it does. */
  private zodiacClosed = false;
  private readonly listeners = new Set<() => void>();
  private loaded = false;

  private load(): void {
    if (this.loaded) return;
    this.loaded = true;
    const saved = KvStore.getInstance().get<Saved>(KEY);
    if (saved?.chat === "minimized") this.modes.chat = "minimized";
    this.zodiacClosed = saved?.zodiacClosed === true;
  }

  get = (id: SurfaceId): SurfaceMode => { this.load(); return this.modes[id]; };

  /** The one open sheet, or null. */
  openSheet = (): SheetId | null => {
    this.load();
    return (Object.keys(this.modes) as SurfaceId[]).find((id): id is SheetId => id !== "chat" && this.modes[id] === "open") ?? null;
  };

  open(id: SurfaceId): void {
    this.load();
    const next = { ...this.modes, [id]: "open" as const };
    if (id !== "chat") for (const other of Object.keys(next) as SurfaceId[]) if (other !== id && other !== "chat" && next[other] === "open") next[other] = folded(other);
    if (id === "zodiac") this.zodiacClosed = false;
    this.commit(next);
  }

  /** Put it out of the way. It can be brought back from where it folded to. */
  minimize(id: SurfaceId): void {
    this.load();
    this.commit({ ...this.modes, [id]: folded(id) });
  }

  close(id: SheetId): void {
    this.load();
    if (id === "zodiac") this.zodiacClosed = true;
    this.commit({ ...this.modes, [id]: "closed" });
  }

  toggle(id: SurfaceId): void {
    if (this.get(id) === "open") this.minimize(id); else this.open(id);
  }

  /**
   * The camera reached or left the zodiac. Being near only OFFERS the readout, as its
   * chip; leaving takes the chip away. A card the person opened stays until they fold it.
   */
  zodiacNear(near: boolean): void {
    this.load();
    const now = this.modes.zodiac;
    if (near && now === "closed" && !this.zodiacClosed) this.commit({ ...this.modes, zodiac: "minimized" });
    if (!near && now === "minimized") this.commit({ ...this.modes, zodiac: "closed" });
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private commit(next: Record<SurfaceId, SurfaceMode>): void {
    const same = (Object.keys(next) as SurfaceId[]).every((id) => next[id] === this.modes[id]);
    this.modes = next;
    KvStore.getInstance().set<Saved>(KEY, { chat: next.chat === "minimized" ? "minimized" : "open", zodiacClosed: this.zodiacClosed });
    if (same) return;
    for (const listener of [...this.listeners]) {
      try { listener(); } catch (error) { console.error("[SurfaceState] a listener threw (contained)", error); }
    }
  }

  /** Test hook. */
  resetForTests(): void {
    this.modes = { zodiac: "closed", core: "closed", recovery: "closed", "eagle-core": "closed", "eagle-activity": "closed", chat: "open" };
    this.zodiacClosed = false;
    this.loaded = false;
    this.listeners.clear();
  }
}

const folded = (id: SurfaceId): SurfaceMode => (FOLDS.has(id) ? "minimized" : "closed");

const SurfaceState = new SurfaceStateStore();
export default SurfaceState;
