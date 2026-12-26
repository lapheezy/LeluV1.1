/**
 * ==========================================================
 * LÉLU — THE INFINITE STRIP (phone pager model)
 *
 * Under the "Infinite Scroll" and "Infinite Chat" layouts a phone shows its
 * open windows — browsers, workspaces, tools, and her conversation — as ONE
 * horizontal strip of full-screen pages you swipe between, as many as are
 * open. Two neighbours may share a page side by side, split by a divider
 * that either side can be dragged over.
 *
 * This file is the model: which pages exist (from the windows that are
 * open, in her saved order), which page is on screen, which pairs share a
 * page and at what ratio — and its persistence, so the strip she left is
 * the strip she gets back after a reload. Window state itself stays with
 * GenesisCore and the layout store; nothing here owns a window.
 *
 * Pure functions + one small store. No React, no DOM.
 * ==========================================================
 */

import KvStore from "../../../../core/storage/KvStore";

export const PAGER_KEY = "lelu.infinite.pager.v1";
export const MIN_RATIO = 0.18;
export const MAX_RATIO = 0.82;
/** Dragging the divider past these hands the whole page to one side. */
export const EXPAND_LEFT_AT = 0.9;
export const EXPAND_RIGHT_AT = 0.1;

export interface PagerPair {
  a: string;
  b: string;
  /** Share of the page the left window takes (0..1). */
  ratio: number;
}

export interface PagerState {
  /** Window ids in strip order (may name windows that are not open right now). */
  order: string[];
  /** The window whose page is on screen. */
  current: string | null;
  pairs: PagerPair[];
}

export type PagerPage = { kind: "single"; id: string } | { kind: "pair"; a: string; b: string; ratio: number };

export const EMPTY_PAGER: PagerState = { order: [], current: null, pairs: [] };

const clampRatio = (r: number) => Math.min(MAX_RATIO, Math.max(MIN_RATIO, Number.isFinite(r) ? r : 0.5));

/**
 * The strip's order for the windows that are open now: her saved order first,
 * then anything newly opened at the end. `pinned` (her conversation, in the
 * chat variant) always leads.
 */
export function stripOrder(saved: string[], open: string[], pinned: string | null = null): string[] {
  const live = new Set(open);
  const out = saved.filter((id) => live.has(id));
  for (const id of open) if (!out.includes(id)) out.push(id);
  if (pinned && live.has(pinned)) return [pinned, ...out.filter((id) => id !== pinned)];
  return out;
}

/** Pages from an order: a pair is one page when both of its windows are open and adjacent-able. */
export function pagesOf(order: string[], pairs: PagerPair[]): PagerPage[] {
  const pages: PagerPage[] = [];
  const used = new Set<string>();
  for (const id of order) {
    if (used.has(id)) continue;
    const pair = pairs.find((p) => (p.a === id && order.includes(p.b)) || (p.b === id && order.includes(p.a)));
    if (pair && !used.has(pair.a) && !used.has(pair.b)) {
      pages.push({ kind: "pair", a: pair.a, b: pair.b, ratio: clampRatio(pair.ratio) });
      used.add(pair.a);
      used.add(pair.b);
    } else {
      pages.push({ kind: "single", id });
      used.add(id);
    }
  }
  return pages;
}

export function pageIndexOf(pages: PagerPage[], id: string | null): number {
  if (!id) return 0;
  const i = pages.findIndex((p) => (p.kind === "single" ? p.id === id : p.a === id || p.b === id));
  return i < 0 ? 0 : i;
}

export const idsOf = (page: PagerPage | undefined): string[] => (!page ? [] : page.kind === "single" ? [page.id] : [page.a, page.b]);

/** Put the page holding `id` beside its next neighbour (or previous, at the end). */
export function pairWithNeighbour(state: PagerState, open: string[], id: string): PagerState {
  const order = stripOrder(state.order, open);
  const pages = pagesOf(order, state.pairs);
  const i = pageIndexOf(pages, id);
  const page = pages[i];
  if (!page || page.kind === "pair") return state;
  const other = pages[i + 1] ?? pages[i - 1];
  if (!other || other.kind === "pair") return state;
  const [a, b] = pages[i + 1] ? [page.id, other.id] : [other.id, page.id];
  return { ...state, order, pairs: [...state.pairs.filter((p) => ![p.a, p.b].some((x) => x === a || x === b)), { a, b, ratio: 0.5 }] };
}

/** Separate a pair into two pages again; `keep` is the window left on screen. */
export function unpair(state: PagerState, id: string, keep: string = id): PagerState {
  return { ...state, pairs: state.pairs.filter((p) => p.a !== id && p.b !== id), current: keep };
}

/**
 * A divider drag. Inside the limits it resizes; past an edge it hands the
 * whole page to the side that was dragged over it (the pair separates and
 * that window stays on screen).
 */
export function dragDivider(state: PagerState, a: string, ratio: number): PagerState {
  const pair = state.pairs.find((p) => p.a === a);
  if (!pair) return state;
  if (ratio >= EXPAND_LEFT_AT) return unpair(state, a, pair.a);
  if (ratio <= EXPAND_RIGHT_AT) return unpair(state, a, pair.b);
  return { ...state, pairs: state.pairs.map((p) => (p.a === a ? { ...p, ratio: clampRatio(ratio) } : p)) };
}

/** Saved data, read defensively: unknown shapes become an empty strip. */
export function readPager(raw: unknown): PagerState {
  if (!raw || typeof raw !== "object") return { ...EMPTY_PAGER };
  const r = raw as Partial<PagerState>;
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length < 200).slice(0, 200) : []);
  const order = [...new Set(ids(r.order))];
  const pairs = Array.isArray(r.pairs)
    ? (r.pairs as unknown[])
        .filter((p): p is PagerPair => Boolean(p) && typeof (p as PagerPair).a === "string" && typeof (p as PagerPair).b === "string" && (p as PagerPair).a !== (p as PagerPair).b)
        .map((p) => ({ a: p.a, b: p.b, ratio: clampRatio(Number(p.ratio)) }))
        .slice(0, 50)
    : [];
  return { order, current: typeof r.current === "string" ? r.current : null, pairs };
}

/* ---------------- the store (one owner of the strip's saved shape) ---------------- */

type Listener = () => void;
let state: PagerState = { ...EMPTY_PAGER };
/** A window raised by the system (not by her): the strip does not chase it. */
let quiet: { id: string; until: number } | null = null;
let loaded = false;
const listeners = new Set<Listener>();

function load(): void {
  if (loaded) return;
  loaded = true;
  try {
    state = readPager(typeof window !== "undefined" ? KvStore.getInstance().get(PAGER_KEY) : null);
  } catch {
    state = { ...EMPTY_PAGER };
  }
}

export const InfinitePagerStore = {
  get(): PagerState {
    load();
    return state;
  },
  set(next: PagerState): void {
    load();
    if (JSON.stringify(next) === JSON.stringify(state)) return;
    state = next;
    try {
      if (typeof window !== "undefined") KvStore.getInstance().set(PAGER_KEY, state);
    } catch {
      /* persistence must never break the strip */
    }
    for (const l of listeners) l();
  },
  update(fn: (s: PagerState) => PagerState): void {
    InfinitePagerStore.set(fn(InfinitePagerStore.get()));
  },
  subscribe(l: Listener): () => void {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
  /** Mark the next raise of `id` as the system's own (e.g. her conversation reopening). */
  quietRaise(id: string, ms = 3000): void {
    quiet = { id, until: Date.now() + ms };
  },
  isQuiet(id: string | null): boolean {
    return Boolean(id && quiet && quiet.id === id && Date.now() < quiet.until);
  },
  /** Tests only. */
  reset(next: PagerState = { ...EMPTY_PAGER }): void {
    state = next;
    loaded = true;
  },
};
