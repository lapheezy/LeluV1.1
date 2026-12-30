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
