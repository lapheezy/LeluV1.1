/**
 * ==========================================================
 * LÉLU — INFINITE STRIP (phone)
 *
 * Every open window as one full-screen page in a horizontal strip: swipe
 * between browsers, workspaces, tools and her conversation, as many as are
 * open. Built for speed and for the whole screen:
 *
 *   • native scroll-snap does the swiping (the compositor moves the pages;
 *     no script animates them), one page per swipe;
 *   • every window stays MOUNTED — a reply she is streaming keeps streaming
 *     while you are three pages away — and pages off screen skip painting
 *     (content-visibility), so many pages cost little;
 *   • one thin bar for the whole strip, nothing else takes screen space.
 *
 * Two neighbours can share a page side by side. Drag the divider to give
 * either side more room; drag it over an edge and that side takes the page.
 *
 * The strip's order, the page on screen and every pair are saved
 * (infinitePagerStore.ts) and come back after a reload, windows included.
 * The windows themselves are the host's (GenesisModuleHost) — this only
 * places them.
 * ==========================================================
 */

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import HomeStore from "../home/homeStore";
import { layoutOf } from "../home/homeComposition";
import {
  EXPAND_LEFT_AT,
  EXPAND_RIGHT_AT,
  InfinitePagerStore,
  dragDivider,
  idsOf,
  pageIndexOf,
  pagesOf,
  pairWithNeighbour,
  stripOrder,
  unpair,
} from "./infinitePagerStore";
import { WindowOverview, useWindowOverviewOpen } from "./windowOverview";
import { APPS } from "../home/homeCatalog";
import { HomeIcon } from "../home/HomeIcon";
import "./infinitePager.css";

/** Does the active layout ask for the strip (and for her conversation as its first page)? */
function pagerFlags(): string {
  try {
    const p = layoutOf(HomeStore.activePresentation()).params ?? {};
    return p.pager ? (p.pagerChat ? "chat" : "strip") : "off";
  } catch {
    return "off";
  }
}
const subscribeHome = (cb: () => void) => HomeStore.subscribe(() => cb());
export function usePagerMode(): "off" | "strip" | "chat" {
  return useSyncExternalStore(subscribeHome, pagerFlags, pagerFlags) as "off" | "strip" | "chat";
}

let restored = false;

export interface InfinitePagerProps {
  /** The windows, rendered by the host in pager presentation, by id. */
  windows: Record<string, ReactNode>;
  /** Ids of the windows open now. */
  open: string[];
  /** Always the first page (her conversation, in the chat variant). */
  pinned: string | null;
  /** The window most recently raised (a tab tap, a new window) — the strip follows it. */
  top: string | null;
  /** The bar (WorkspaceBar compact) — the strip's one header. */
  bar: ReactNode;
  zIndex: number;
  /** Screen held by windows lifted out of the strip (px from the top / the bottom). */
  room?: { top: number; bottom: number };
  onActivate: (id: string) => void;
  /** Reopen a window she had in the strip before a reload. */
  reopen: (id: string) => void;
  canOpen: (id: string) => boolean;
  labelOf: (id: string) => string;
}

export default function InfinitePager({ windows, open, pinned, top, bar, zIndex, room, onActivate, reopen, canOpen, labelOf }: InfinitePagerProps) {
  const saved = useSyncExternalStore(InfinitePagerStore.subscribe, InfinitePagerStore.get, InfinitePagerStore.get);
  const zoom = useWindowOverviewOpen();
  const order = useMemo(() => stripOrder(saved.order, open, pinned), [saved.order, open, pinned]);
  const pages = useMemo(() => pagesOf(order, saved.pairs), [order, saved.pairs]);
  const stripRef = useRef<HTMLDivElement | null>(null);
  /* Live values for timers and handlers that outlive the render they came from. */
  const openRef = useRef(open);
  openRef.current = open;
  const pinnedRef = useRef(pinned);
  pinnedRef.current = pinned;
  const [index, setIndex] = useState(() => pageIndexOf(pages, saved.current));
  const indexRef = useRef(index);
  indexRef.current = index;
  const settling = useRef<number | null>(null);
  const programmatic = useRef(false);
  const restoringUntil = useRef(0);
  const [drag, setDrag] = useState<{ a: string; ratio: number } | null>(null);
  /* "+" — open another window without leaving the strip (the Home is under it). */
  const [picker, setPicker] = useState(false);

  /* Recover: windows she had in the strip before a reload come back, then her page. */
  useEffect(() => {
    if (restored) return;
    restored = true;
    const missing = saved.order.filter((id) => !open.includes(id) && canOpen(id));
    const want = saved.current;
    // While windows come back (and her conversation reopens) they are raised
    // one by one; the strip must not chase them — it returns to HER page.
    restoringUntil.current = Date.now() + (missing.length ? 2200 : 900);
    for (const id of missing) reopen(id);
    if (want) {
      window.setTimeout(() => goTo(want, "auto"), missing.length ? 700 : 80);
      window.setTimeout(() => goTo(want, "auto"), missing.length ? 2300 : 1000);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* The pages can take a few frames to regain their full width after the preview;
     a jump made before that is clamped to the narrow strip and lands pages short. */
  const whenFullWidth = (go: () => void, frames = 30) => {
    requestAnimationFrame(() => {
      const strip = stripRef.current;
      if (!strip) return;
      const wide = strip.scrollWidth >= strip.children.length * strip.clientWidth - 2;
      if (wide || frames <= 0) go();
      else whenFullWidth(go, frames - 1);
    });
  };

  /* Leaving the zoomed-out preview: back to full-width pages, on the current one. */
  const wasZoom = useRef(zoom);
  useEffect(() => {
    if (wasZoom.current && !zoom) {
      const id = InfinitePagerStore.get().current;
      if (id) whenFullWidth(() => goTo(id, "auto"));
    }
    wasZoom.current = zoom;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom]);

  /* Save the order as windows open and close (closed ones leave the strip). */
  useEffect(() => {
    if (order.join("|") !== saved.order.join("|")) InfinitePagerStore.update((s) => ({ ...s, order }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order.join("|")]);

  const goTo = (id: string, behavior: ScrollBehavior = "smooth") => {
    const strip = stripRef.current;
    if (!strip) return;
    const i = pageIndexOf(pagesOf(stripOrder(InfinitePagerStore.get().order, openRef.current, pinnedRef.current), InfinitePagerStore.get().pairs), id);
    programmatic.current = true;
    strip.scrollTo({ left: i * strip.clientWidth, behavior });
    setIndex(i);
    InfinitePagerStore.update((s) => ({ ...s, current: id }));
    window.setTimeout(() => (programmatic.current = false), behavior === "smooth" ? 450 : 30);
  };

  /* Follow a tab tap or a newly opened window to its page. */
  useEffect(() => {
    if (Date.now() < restoringUntil.current) return;
    if (InfinitePagerStore.isQuiet(top)) return;
    if (!top || idsOf(pages[indexRef.current]).includes(top)) return;
    if (!order.includes(top)) return;
    goTo(top);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [top]);

  /* Keep the page on screen when pages are added, removed or paired. */
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const i = Math.min(pageIndexOf(pages, InfinitePagerStore.get().current), pages.length - 1);
    if (i >= 0 && Math.abs(strip.scrollLeft - i * strip.clientWidth) > 2) {
      programmatic.current = true;
      strip.scrollTo({ left: i * strip.clientWidth, behavior: "auto" });
      setIndex(i);
      window.setTimeout(() => (programmatic.current = false), 30);
    }
  }, [pages.length, saved.pairs.length]);

  /* A swipe: when the strip settles on a page, that page becomes the active window. */
  const onScroll = () => {
    const strip = stripRef.current;
    if (!strip) return;
    if (settling.current !== null) window.clearTimeout(settling.current);
    settling.current = window.setTimeout(() => {
      settling.current = null;
      const i = Math.max(0, Math.min(pages.length - 1, Math.round(strip.scrollLeft / Math.max(1, strip.clientWidth))));
      if (programmatic.current && i === indexRef.current) return;
      setIndex(i);
      const ids = idsOf(pages[i]);
      const keep = ids.includes(InfinitePagerStore.get().current ?? "") ? InfinitePagerStore.get().current! : ids[0];
      if (keep) {
        InfinitePagerStore.update((s) => ({ ...s, current: keep }));
        onActivate(keep);
      }
    }, 120);
  };

  /* From the zoomed-out preview: let the pages return to full width, then go. */
  const pickFromZoom = (id: string) => {
    InfinitePagerStore.update((st) => ({ ...st, current: id }));
    WindowOverview.set(false);
    whenFullWidth(() => {
      goTo(id, "auto");
      onActivate(id);
    });
  };

  const current = idsOf(pages[index]);
  const currentPage = pages[index];
  const split = () => {
    const id = InfinitePagerStore.get().current ?? current[0];
    if (!id) return;
    if (currentPage?.kind === "pair") InfinitePagerStore.update((s) => unpair(s, id, id));
    else InfinitePagerStore.update((s) => ({ ...pairWithNeighbour(s, open, id), current: id }));
  };

  /* The divider: drag to resize; past an edge, the side dragged over takes the page. */
  const dividerDown = (e: ReactPointerEvent<HTMLDivElement>, a: string, ratio: number) => {
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    setDrag({ a, ratio });
  };
  const dividerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const box = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
    setDrag({ a: drag.a, ratio: Math.min(0.98, Math.max(0.02, (e.clientX - box.left) / Math.max(1, box.width))) });
  };
  const dividerUp = () => {
    if (!drag) return;
    const before = InfinitePagerStore.get();
    const next = dragDivider(before, drag.a, drag.ratio);
    InfinitePagerStore.set(next);
    setDrag(null);
    // Dragged over an edge: the pair separated; stay on the side that won the page.
    if (next.pairs.length < before.pairs.length && next.current) window.setTimeout(() => goTo(next.current!, "auto"), 0);
  };

  /* A press in a pane makes it the current one. Listened for on the element
     itself: a window's content is carried in from outside this tree. */
  const activate = useRef(onActivate);
  activate.current = onActivate;
  useEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const onPress = (e: PointerEvent) => {
      const id = (e.target as Element | null)?.closest<HTMLElement>("[data-lip-pane]")?.dataset.lipPane;
      if (!id || InfinitePagerStore.get().current === id) return;
      InfinitePagerStore.update((s) => ({ ...s, current: id }));
      activate.current(id);
    };
    strip.addEventListener("pointerdown", onPress, true);
    return () => strip.removeEventListener("pointerdown", onPress, true);
  }, []);

  const pane = (id: string) => (
    <div
      key={id}
      className="lip-pane"
      data-lip-pane={id}
      data-active={InfinitePagerStore.get().current === id ? "true" : "false"}
    >
      {windows[id] ?? null}
    </div>
  );

  return (
    <div className="lip" data-lelu-infinite-strip data-zoom={zoom ? "true" : undefined} data-pages={pages.length} style={{ zIndex, ...(room?.top ? { top: room.top, paddingTop: 0 } : {}), ...(room?.bottom ? { bottom: room.bottom, paddingBottom: 0 } : {}) }}>
      <div className="lip-bar">
        {zoom ? (
          <div className="lip-zoom-head">
            <strong>All pages · {pages.length}</strong>
            <button type="button" className="lws-icon lip-done" onClick={() => WindowOverview.set(false)}>Done</button>
          </div>
        ) : (
          <>
            {bar}
            <button type="button" className="lws-icon lip-add" data-lip-add aria-label="Open another window" aria-expanded={picker} title="Open another window" onClick={() => setPicker((v) => !v)}>
              ＋
            </button>
            <button
              type="button"
              className="lws-icon lip-split"
              data-lip-split
              aria-pressed={currentPage?.kind === "pair"}
              aria-label={currentPage?.kind === "pair" ? "Unpair — one window per page" : "Pair with the next window — side by side"}
              title={currentPage?.kind === "pair" ? "Unpair" : "Side by side"}
              disabled={pages.length < 2 && currentPage?.kind !== "pair"}
              onClick={split}
            >
              {currentPage?.kind === "pair" ? "▭" : "◫"}
            </button>
          </>
        )}
      </div>
      {picker ? (
        <div className="lip-picker" data-lip-picker role="dialog" aria-label="Open another window">
          <div className="lip-picker-grid">
            {APPS.filter((app) => canOpen(app.id)).map((app) => (
              <button
                key={app.id}
                type="button"
                data-lip-app={app.id}
                data-open={open.includes(app.id) ? "true" : undefined}
                onClick={() => {
                  setPicker(false);
                  if (open.includes(app.id)) {
                    goTo(app.id);
                    onActivate(app.id);
                  } else reopen(app.id);
                }}
              >
                <HomeIcon name={app.icon} size={22} />
                <span>{app.label}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <div className="lip-strip" ref={stripRef} onScroll={onScroll} role="region" aria-label="Open windows — swipe between them" aria-roledescription="carousel">
        {pages.map((page, i) => {
          const key = idsOf(page).join("+");
          const label = idsOf(page).map(labelOf).join(" + ");
          if (page.kind === "single") {
            return (
              <section key={key} className="lip-page" data-lip-page={i} data-on={i === index ? "true" : "false"} aria-label={`${label} — page ${i + 1} of ${pages.length}`}>
                <div className="lip-inner">{pane(page.id)}</div>
                {zoom ? <button type="button" className="lip-pick" aria-label={`Open ${label}`} onClick={() => pickFromZoom(page.id)} /> : null}
              </section>
            );
          }
          const ratio = drag && drag.a === page.a ? drag.ratio : page.ratio;
          const edge = ratio >= EXPAND_LEFT_AT ? "left" : ratio <= EXPAND_RIGHT_AT ? "right" : null;
          return (
            <section key={key} className="lip-page" data-lip-page={i} data-on={i === index ? "true" : "false"} data-pair aria-label={`${label} — side by side, page ${i + 1} of ${pages.length}`}>
              <div className="lip-inner lip-pair" style={{ gridTemplateColumns: `minmax(0, ${ratio}fr) 14px minmax(0, ${1 - ratio}fr)` }} data-edge={edge ?? undefined}>
                {pane(page.a)}
                <div
                  className="lip-divider"
                  role="separator"
                  aria-orientation="vertical"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(ratio * 100)}
                  aria-label={`Resize ${labelOf(page.a)} and ${labelOf(page.b)}`}
                  tabIndex={0}
                  data-lip-divider={page.a}
                  onPointerDown={(e) => dividerDown(e, page.a, ratio)}
                  onPointerMove={dividerMove}
                  onPointerUp={dividerUp}
                  onPointerCancel={dividerUp}
                  onDoubleClick={() => InfinitePagerStore.update((s) => ({ ...s, pairs: s.pairs.map((p) => (p.a === page.a ? { ...p, ratio: 0.5 } : p)) }))}
                  onKeyDown={(e) => {
                    const step = e.key === "ArrowLeft" ? -0.05 : e.key === "ArrowRight" ? 0.05 : 0;
                    if (step) InfinitePagerStore.update((s) => dragDivider(s, page.a, page.ratio + step));
                  }}
                >
                  <i aria-hidden />
                  {edge ? <span className="lip-edge-hint">{edge === "left" ? `Release: ${labelOf(page.a)} full` : `Release: ${labelOf(page.b)} full`}</span> : null}
                </div>
                {pane(page.b)}
              </div>
              {zoom ? <button type="button" className="lip-pick" aria-label={`Open ${label}`} onClick={() => pickFromZoom(page.a)} /> : null}
            </section>
          );
        })}
      </div>
      <div className="lip-dots" aria-hidden>
        {pages.length > 1 ? pages.map((p, i) => <i key={idsOf(p).join("+")} data-on={i === index ? "true" : "false"} data-pair={p.kind === "pair" ? "true" : undefined} />) : null}
      </div>
    </div>
  );
}
