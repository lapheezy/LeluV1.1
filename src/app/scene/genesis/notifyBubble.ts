/**
 * Round 12: the floating notification bubble's remembered place and hidden state.
 *
 * One small store outside React so the bubble (GenesisNotificationCenter) and the Controls
 * sheet (CoreChat) share it. The position is saved in localStorage and restored on reload;
 * hiding is saved too, and lifted either by the Controls button or by a new notification.
 */
export const BUBBLE_KEY = "lelu.notify.bubble.v1";
export const BUBBLE_SIZE = 40;
export const BUBBLE_PAD = 8;
export const LONG_PRESS_MS = 500;
export const DRAG_SLOP = 6;

export type BubblePrefs = {
  x?: number;
  y?: number;
  hidden?: boolean;
  hiddenAt?: number;
};

/** At rest: tucked into the right screen edge, a little below the middle, clear of the header, workspace pill and chat box. */
export function defaultBubble(vw: number, vh: number): { x: number; y: number } {
  return { x: Math.max(BUBBLE_PAD, Math.round(vw - BUBBLE_SIZE - BUBBLE_PAD)), y: Math.round(vh * 0.58) };
}

/** Keeps the whole bubble inside the viewport with a small margin. */
export function clampBubble(x: number, y: number, vw: number, vh: number): { x: number; y: number } {
  const maxX = Math.max(BUBBLE_PAD, vw - BUBBLE_SIZE - BUBBLE_PAD);
  const maxY = Math.max(BUBBLE_PAD, vh - BUBBLE_SIZE - BUBBLE_PAD);
  return {
    x: Math.min(Math.max(BUBBLE_PAD, Math.round(x)), maxX),
    y: Math.min(Math.max(BUBBLE_PAD, Math.round(y)), maxY),
  };
}

/** The list panel opens beside the bubble: on the side with room (left of a right-edge bubble), clamped to the screen. */
export function panelPlacement(
  bubble: { x: number; y: number },
  vw: number,
  vh: number,
  panelW: number,
  panelH: number,
): { left: number; top: number; side: "left" | "right" } {
  const gap = 10;
  const side: "left" | "right" = bubble.x + BUBBLE_SIZE / 2 > vw / 2 ? "left" : "right";
  const rawLeft = side === "left" ? bubble.x - gap - panelW : bubble.x + BUBBLE_SIZE + gap;
  const maxLeft = Math.max(BUBBLE_PAD, vw - panelW - BUBBLE_PAD);
  const maxTop = Math.max(BUBBLE_PAD, vh - panelH - BUBBLE_PAD);
  return {
    left: Math.min(Math.max(BUBBLE_PAD, Math.round(rawLeft)), maxLeft),
    top: Math.min(Math.max(BUBBLE_PAD, Math.round(bubble.y - 8)), maxTop),
    side,
  };
}

let prefs: BubblePrefs = {};
let loaded = false;
const listeners = new Set<() => void>();

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function load(): void {
  if (loaded) return;
  loaded = true;
  try {
    const raw = storage()?.getItem(BUBBLE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as BubblePrefs;
      if (parsed && typeof parsed === "object") prefs = parsed;
    }
  } catch {
    prefs = {};
  }
}

function emit(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // contained
    }
  }
}

function save(next: BubblePrefs): void {
  load();
  prefs = next;
  try {
    storage()?.setItem(BUBBLE_KEY, JSON.stringify(next));
  } catch {
    // storage unavailable; keep the in-memory state
  }
  emit();
}

export function getBubblePrefs(): BubblePrefs {
  load();
  return prefs;
}

export function subscribeBubble(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function moveBubble(x: number, y: number): void {
  save({ ...getBubblePrefs(), x: Math.round(x), y: Math.round(y) });
}

export function hideBubble(now = Date.now()): void {
  save({ ...getBubblePrefs(), hidden: true, hiddenAt: now });
}

export function showBubble(): void {
  save({ ...getBubblePrefs(), hidden: false, hiddenAt: 0 });
}

/** True when a notification newer than the moment the bubble was hidden has arrived. */
export function hasNewSinceHidden(p: BubblePrefs, history: Array<{ timestamp?: number }>): boolean {
  if (!p.hidden) return false;
  const since = p.hiddenAt ?? 0;
  return history.some((record) => (record.timestamp ?? 0) > since);
}

/** Badge text: the unread count, capped at 99+. */
export function badgeText(unread: number): string {
  return unread > 99 ? "99+" : String(Math.max(0, unread));
}
