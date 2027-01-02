/**
 * LÉLU — SMART SCROLL
 *
 * What she writes, and what she reads in a browser, moves down by itself as it
 * appears. It stops at once when Heru touches the screen, turns the wheel, types
 * or speaks, and carries on when he is done. "Stop scrolling" turns it off until
 * he says "scroll again".
 *
 * One place knows whether Heru is busy, so the chat and every reading view stop
 * and carry on together. No model is involved and nothing runs while nothing moves.
 */

/** How long after his last touch, or the end of his sentence, she carries on. */
export const CARRY_ON_AFTER_MS = 2200;
/** Words left unsent in the box: he is probably thinking, so she waits longer. */
export const UNSENT_WAIT_MS = 6000;
/** A comfortable pace for reading along, in pixels a second. */
export const READING_PACE = 34;

type Listener = (free: boolean) => void;
type Source = "touch" | "voice" | "keys" | "wheel" | "scroll";

export class SmartScroll {
  private static instance: SmartScroll | null = null;
  private holding = new Set<Source>();
  private quietAt = 0;
  private off = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<Listener>();
  private wasFree = true;
  private watching = false;

  constructor(private readonly now: () => number = () => Date.now()) {}

  static getInstance(): SmartScroll {
    SmartScroll.instance ??= new SmartScroll();
    return SmartScroll.instance;
  }

  /** May things move by themselves right now? */
  isFree(): boolean {
    return !this.off && this.holding.size === 0 && this.now() >= this.quietAt;
  }

  /** Heru said "stop scrolling": off until he asks for it again. */
  isOff(): boolean {
    return this.off;
  }

  setOff(off: boolean): void {
    if (this.off === off) return;
    this.off = off;
    // He asked for it, so there is nothing to wait for.
    if (!off) this.quietAt = Math.min(this.quietAt, this.now());
    this.wasFree = !this.isFree();
    this.tell();
  }

  /** Something that lasts has begun: a finger is down, he is speaking. */
  hold(source: Source): void {
    this.holding.add(source);
    this.tell();
  }

  /** It has ended. She waits a moment before she moves again. */
  release(source: Source, wait = CARRY_ON_AFTER_MS): void {
    if (this.holding.delete(source)) this.pause(wait);
  }

  /** Something that happens once: a key, a turn of the wheel. */
  pause(wait = CARRY_ON_AFTER_MS): void {
    this.quietAt = Math.max(this.quietAt, this.now() + wait);
    this.tell();
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  /** Tell everyone when it changes, and come back by ourselves when the wait is over. */
  private tell(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const free = this.isFree();
    if (!free && !this.off && this.holding.size === 0) this.timer = setTimeout(() => this.tell(), Math.max(1, this.quietAt - this.now()));
    if (free === this.wasFree) return;
    this.wasFree = free;
    for (const listener of [...this.listeners]) listener(free);
  }

  /** Listen to the screen, the keys and the microphone, once for the whole app. */
  watchHeru(): void {
    if (this.watching || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
    this.watching = true;
    const on = (type: string, run: (event: Event) => void) => window.addEventListener(type, run, { capture: true, passive: true });
    // Touches, not pointers: a browser cancels the pointer the moment a finger starts to scroll.
    on("touchstart", () => this.hold("touch"));
    for (const end of ["touchend", "touchcancel"]) on(end, (event) => { if ((event as TouchEvent).touches.length === 0) this.release("touch"); });
    on("pointerdown", (event) => { if ((event as PointerEvent).pointerType === "mouse") this.hold("touch"); });
    on("pointerup", (event) => { if ((event as PointerEvent).pointerType === "mouse") this.release("touch"); });
    on("wheel", () => this.pause());
    // Sent: what he wanted to say is said, so the wait for unsent words is over.
    const said = () => { this.quietAt = Math.min(this.quietAt, this.now()); this.tell(); };
    const typed = (event: Event) => {
      const field = event.target as Partial<HTMLTextAreaElement> | null;
      this.pause(typeof field?.value === "string" && field.value.trim() ? UNSENT_WAIT_MS : CARRY_ON_AFTER_MS);
    };
    on("keydown", (event) => {
      const key = event as KeyboardEvent;
      // Enter sends, and a sent message is a finished one.
      if (key.key === "Enter" && !key.shiftKey && !key.isComposing) said();
      else typed(event);
    });
    on("input", typed);
    on("submit", said);
    on("blur", () => { this.release("touch"); });
    void import("../voice/VoiceEngine").then(({ default: VoiceEngine }) => {
      VoiceEngine.getInstance().onDiagnostics((heard) => {
        if (heard.userSpeaking || heard.pendingTurn) this.hold("voice");
        else this.release("voice", 400);
      });
    }).catch(() => undefined);
  }
}

/** Where a followed view should be next: close most of the distance, never stall, never overshoot. */
export function glideStep(from: number, to: number, elapsedMs: number): number {
  const distance = to - from;
  if (Math.abs(distance) < 1) return to;
  const share = 1 - Math.exp(-elapsedMs / 110);
  const step = Math.sign(distance) * Math.max(1, Math.abs(distance) * share);
  return Math.abs(step) >= Math.abs(distance) ? to : from + step;
}

/** Where a view read aloud by the eye should be next: a steady pace down, to the end. */
export function readStep(from: number, to: number, elapsedMs: number, pace = READING_PACE): number {
  return Math.min(to, from + (pace * Math.min(elapsedMs, 100)) / 1000);
}

/** "stop scrolling", "don't scroll", "scroll again": what he says about it, or null. */
export function scrollWish(said: string): "stop" | "start" | null {
  const text = said.trim().toLowerCase().replace(/[’]/g, "'").replace(/^(?:hey |ok |okay )?(?:l[ée]lu[,!]?\s+)?(?:please |can you |could you )?/, "").replace(/(?:\s+please)?[.!?]*$/, "");
  if (/^(?:stop|pause|no|quit|turn off)(?: the)?(?: smart| auto(?:matic)?)?[ -]?scroll(?:ing)?(?: now| for now| down)?$/.test(text) || /^(?:don't|do not) scroll(?: down)?(?: anymore| now| for now)?$/.test(text)) return "stop";
  if (/^(?:start|resume|continue|keep|turn on|carry on)(?: the)?(?: smart| auto(?:matic)?)?[ -]?scroll(?:ing)?(?: again| now| down)?$/.test(text) || /^scroll (?:again|by yourself|for me)$/.test(text)) return "start";
  return null;
}
