/**
 * Is the phone's open-windows preview showing? (One flag, one owner.)
 *
 * On a phone every window is a full-screen sheet, so only one can be seen at
 * a time. The preview lays every open window out as a live, scaled card —
 * like an app switcher — so a person can see what is open, pick one, close
 * one or rearrange them without guessing from tab labels.
 */
import { useSyncExternalStore } from "react";

let open = false;
const listeners = new Set<() => void>();

export const WindowOverview = {
  isOpen: () => open,
  set(next: boolean) {
    if (open === next) return;
    open = next;
    for (const l of listeners) l();
  },
  toggle() {
    WindowOverview.set(!open);
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
};

export function useWindowOverviewOpen(): boolean {
  return useSyncExternalStore(WindowOverview.subscribe, WindowOverview.isOpen, WindowOverview.isOpen);
}

/** Where each window's live card sits in the preview (pure; exported for tests). */
export interface OverviewCard {
  id: string;
  x: number;
  y: number;
  /** Card (preview) width and height on screen. */
  w: number;
  h: number;
  /** The scale applied to the full-screen window to make the card. */
  scale: number;
}

/** One window as it really is on the desktop, for the preview there. */
export interface OverviewSource {
  id: string;
  width: number;
  height: number;
}

/**
 * Desktop: every window at one scale, in rows, so a small window still looks
 * small. The scale is the largest at which they all fit (pure).
 */
export function overviewDesk(windows: OverviewSource[], width: number, height: number): OverviewCard[] {
  const GAP = 28;
  const side = 48;
  const room = { width: width - side * 2, height: height - OVERVIEW_HEADER - 40 };
  for (let scale = 0.62; scale > 0.08; scale -= 0.02) {
    const rows: Array<{ items: OverviewSource[]; w: number; h: number }> = [];
    for (const win of windows) {
      const w = win.width * scale;
      const row = rows[rows.length - 1];
      if (!row || row.w + GAP + w > room.width) rows.push({ items: [win], w, h: win.height * scale });
      else {
        row.items.push(win);
        row.w += GAP + w;
        row.h = Math.max(row.h, win.height * scale);
      }
    }
    const total = rows.reduce((sum, r) => sum + r.h + OVERVIEW_LABEL + GAP, -GAP);
    if (total > room.height || rows.some((r) => r.w > room.width)) continue;
    const cards: OverviewCard[] = [];
    let y = OVERVIEW_HEADER + (room.height - total) / 2;
    for (const row of rows) {
      let x = (width - row.w) / 2;
      for (const win of row.items) {
        cards.push({ id: win.id, x: Math.round(x), y: Math.round(y + (row.h - win.height * scale)), w: Math.round(win.width * scale), h: Math.round(win.height * scale), scale });
        x += win.width * scale + GAP;
      }
      y += row.h + OVERVIEW_LABEL + GAP;
    }
    return cards;
  }
  return [];
}

export const OVERVIEW_HEADER = 112;
export const OVERVIEW_LABEL = 44;
const PAD = 14;

export function overviewCards(ids: string[], width: number, height: number): OverviewCard[] {
  const n = Math.max(1, ids.length);
  for (const cols of [width >= 700 ? 3 : 2, 3, 4]) {
    const c = Math.min(cols, n === 1 ? 1 : cols);
    const w = (width - PAD * (c + 1)) / c;
    const scale = Math.min(w / width, 0.62);
    const cardW = width * scale;
    const h = height * scale;
    const rows = Math.ceil(n / c);
    const total = OVERVIEW_HEADER + rows * (h + OVERVIEW_LABEL + PAD);
    if (total <= height - 8 || cols === 4) {
      const offset = (width - (c * cardW + (c - 1) * PAD)) / 2;
      return ids.map((id, i) => ({
        id,
        x: Math.round(offset + (i % c) * (cardW + PAD)),
        y: Math.round(OVERVIEW_HEADER + Math.floor(i / c) * (h + OVERVIEW_LABEL + PAD)),
        w: Math.round(cardW),
        h: Math.round(h),
        scale,
      }));
    }
  }
  return [];
}
