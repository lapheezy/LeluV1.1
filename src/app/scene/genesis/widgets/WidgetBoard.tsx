import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import WidgetStore from "../../../../core/widgets/WidgetStore";
import { PHONE_WIDTH, phonePageStep } from "../../../../core/widgets/model";
import { WORKSPACE_OPEN_EVENT } from "../home/CosmosWorkspace";
import { getSceneRenderBudget } from "../SceneRenderBudget";
import WidgetCard from "./WidgetCard";
import WidgetIcon from "./WidgetIcon";
import "./widgets.css";

/** Top of the chat box on screen, with her last reply and attachments when they sit above it. */
function chatTop(): number | null {
  let top: number | null = null;
  for (const element of document.querySelectorAll<HTMLElement>("[data-lelu-composer]")) {
    const box = (element.closest<HTMLElement>(".ccx") ?? element).getBoundingClientRect();
    const style = getComputedStyle(element);
    if (box.width < 40 || box.height < 10 || style.visibility === "hidden" || box.top > window.innerHeight) continue;
    top = top === null ? box.top : Math.min(top, box.top);
  }
  return top;
}

/**
 * THE WIDGET BOARD — live cards for every non-UI subsystem, beside the shell.
 *
 * Mounted once by GenesisInterface. Heru drives it with touch/mouse controls
 * on every card; LÉLU drives the same store through her widgets.* tools. The
 * scheduler updates the cards on their own timer and on real data changes,
 * with no page reload. Cards live in an area that ends above the chat box.
 */
export default function WidgetBoard() {
  const store = WidgetStore.getInstance();
  const subscribe = useCallback((listener: () => void) => store.subscribe(listener), [store]);
  const getSnapshot = useCallback(() => store.getState(), [store]);
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const areaRef = useRef<HTMLDivElement | null>(null);
  const [boardScrolls, setBoardScrolls] = useState(false);
  const [page, setPage] = useState(0);
  const restAt = useRef(0);
  const checkArea = useCallback(() => {
    const node = areaRef.current;
    if (!node || store.getState().focusedId) return setBoardScrolls(false);
    restAt.current = node.scrollTop;
    setPage(Math.round(node.scrollTop / (node.clientHeight + 6)));
    setBoardScrolls(node.scrollHeight - node.scrollTop - node.clientHeight > 8);
  }, [store]);
  useEffect(() => {
    if (!state.open) {
      setBoardScrolls(false);
      return;
    }
    checkArea();
    const node = areaRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(checkArea);
    observer.observe(node);
    return () => observer.disconnect();
  }, [state.open, checkArea]);
  useEffect(() => { checkArea(); });
  // Back from one large card: the board is where it was left.
  useLayoutEffect(() => {
    if (!state.focusedId && areaRef.current) areaRef.current.scrollTop = restAt.current;
  }, [state.focusedId]);
  // Something new took the first place, so that is what there is to see.
  const firstId = state.widgets.reduce<{ id: string; order: number } | null>((first, widget) => (!first || widget.order < first.order ? widget : first), null)?.id;
  useEffect(() => { areaRef.current?.scrollTo({ top: 0, behavior: "smooth" }); }, [firstId]);

  useEffect(() => {
    if (!state.open) {
      setPaletteOpen(false);
      return;
    }
    document.body.dataset.leluWidgetBoard = "open";
    // On a phone the board is a full-screen sheet: the scene behind it stops painting.
    const budget = getSceneRenderBudget();
    const coverScene = () => budget.setOccluded("widget-board", window.innerWidth < PHONE_WIDTH);
    coverScene();
    const measure = () => store.setClearFrom(chatTop());
    const resized = () => {
      measure();
      coverScene();
      store.reflow();
    };
    resized();
    store.startScheduler(1000);
    void store.tick();
    const clock = window.setInterval(() => {
      setNow(Date.now());
      measure();
    }, 1000);
    // The chat box slides to its docked place; measure where it lands.
    const settled = window.setTimeout(measure, 300);
    // Asking for the workspace puts the board away; both are whole-screen.
    const toWorkspace = () => store.closeBoard();
    window.addEventListener(WORKSPACE_OPEN_EVENT, toWorkspace);
    window.addEventListener("resize", resized);
    window.visualViewport?.addEventListener("resize", resized);
    return () => {
      delete document.body.dataset.leluWidgetBoard;
      budget.setOccluded("widget-board", false);
      store.stopScheduler();
      window.clearInterval(clock);
      window.clearTimeout(settled);
      window.removeEventListener(WORKSPACE_OPEN_EVENT, toWorkspace);
      window.removeEventListener("resize", resized);
      window.visualViewport?.removeEventListener("resize", resized);
    };
  }, [state.open, store]);

  if (!state.open) {
    return (
      <button type="button" className="wg-toggle" data-lelu-widgets-toggle data-open="false" aria-label="Open widget board" aria-expanded={false} onClick={() => store.openBoard()}>
        ▦ Widgets · {state.widgets.length}
      </button>
    );
  }

  const ordered = [...state.widgets].sort((a, b) => a.order - b.order || a.z - b.z);
  const focused = ordered.find((widget) => widget.id === state.focusedId) ?? null;
  const liveCount = state.widgets.filter((widget) => widget.snapshot?.status === "live").length;
  const insets = store.boardArea();
  const phone = window.innerWidth < PHONE_WIDTH;
  const lowest = ordered.reduce((bottom, widget) => Math.max(bottom, widget.y + widget.height - insets.top), 0);
  // A phone board comes in whole pages, so it never rests with half a card at the edge.
  const pageStep = phonePageStep({ width: window.innerWidth, height: window.innerHeight }, insets);
  const pages = phone ? Math.max(1, Math.ceil((lowest + 1) / pageStep)) : 1;
  const canvasHeight = focused ? 0 : phone ? pages * pageStep - 6 : lowest;
  const turnPage = () => areaRef.current?.scrollTo({ top: ((page + 1) % pages) * pageStep, behavior: "smooth" });

  function addWidget(kind: string) {
    const widget = store.add(kind);
    void store.refresh(widget.id, { force: true, front: true });
    setPaletteOpen(false);
    requestAnimationFrame(() => document.querySelector(`[data-widget-id="${widget.id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  }

  return (
    <section
      className="wg-board"
      data-lelu-widget-board="open"
      data-widget-count={state.widgets.length}
      data-widgets-live={liveCount}
      aria-label="LÉLU widget board"
    >
      <div className="wg-board-bar" data-widget-board-bar>
        <strong>Widgets</strong>
        <span className="wg-bar-count">{state.widgets.length} on the board, {liveCount} live</span>
        {phone && pages > 1 && !focused ? <button type="button" className="wg-pages" data-widget-board-more aria-label={`Page ${page + 1} of ${pages}. Show the next page`} onClick={turnPage}>{page + 1}/{pages} ▾</button> : null}
        <button type="button" className="wg-btn" data-widget-action="add" aria-expanded={paletteOpen} onClick={() => setPaletteOpen((value) => !value)}>+ Add</button>
        <button type="button" className="wg-btn" data-widget-action="tidy" title="Put every widget back in the grid" onClick={() => store.arrange("heru")}>Tidy</button>
        <button type="button" className="wg-btn" data-widget-action="refresh-all" aria-label="Refresh every widget" onClick={() => void store.refreshMany(undefined, { force: true, reload: true })}>{phone ? <WidgetIcon name="reload" /> : "Refresh"}</button>
        <button type="button" className="wg-btn" data-lelu-widgets-toggle data-widget-board-close aria-label="Close widget board" onClick={() => store.closeBoard()}>Close</button>
      </div>

      {paletteOpen ? (
        <div className="wg-palette" data-widget-palette style={{ maxHeight: `calc(100% - ${insets.top + insets.bottom}px)` }}>
          {WidgetStore.definitionsList().map((definition) => (
            <button key={definition.kind} type="button" data-widget-add={definition.kind} onClick={() => addWidget(definition.kind)}>
              <b><span aria-hidden>{definition.glyph}</span> {definition.title}</b>
              <small>{definition.body}</small>
            </button>
          ))}
        </div>
      ) : null}

      <div className="wg-area" data-widget-area ref={areaRef} onScroll={checkArea} data-focused={focused ? "true" : "false"} data-phone={phone ? "true" : undefined} style={{ top: insets.top, bottom: insets.bottom, left: insets.left, right: insets.right }}>
        <div style={{ height: canvasHeight }} aria-hidden />
        {phone && !focused ? Array.from({ length: pages }, (_, at) => <div key={`page-${at}`} className="wg-page-stop" aria-hidden style={{ top: at * pageStep }} />) : null}
        {ordered.length === 0 ? <p className="wg-none">No widgets here. Tap Add, or ask LÉLU to show you some.</p> : null}
        {ordered.map((widget) => (
          <WidgetCard key={widget.id} widget={widget} index={ordered.indexOf(widget)} total={ordered.length} now={now} insets={insets} focused={widget.id === focused?.id} covered={Boolean(focused && widget.id !== focused.id)} phone={phone} />
        ))}
      </div>
      {boardScrolls && !focused && !phone ? <span className="wg-board-more" data-widget-board-more style={{ bottom: insets.bottom + 8 }}>Scroll for more ▾</span> : null}
    </section>
  );
}
