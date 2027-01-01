import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import WidgetStore from "../../../../core/widgets/WidgetStore";
import WidgetCard from "./WidgetCard";
import "./widgets.css";

/**
 * THE WIDGET BOARD — live cards for every non-UI subsystem, beside the shell.
 *
 * Mounted once by GenesisInterface. Heru drives it with touch/mouse controls
 * on every card; LÉLU drives the same store through her widgets.* tools. The
 * scheduler updates the cards on their own timer and on real data changes,
 * with no page reload.
 */
export default function WidgetBoard() {
  const store = WidgetStore.getInstance();
  const subscribe = useCallback((listener: () => void) => store.subscribe(listener), [store]);
  const getSnapshot = useCallback(() => store.getState(), [store]);
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    store.startScheduler(1000);
    return () => store.stopScheduler();
  }, [store]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!state.open) {
      setPaletteOpen(false);
      return;
    }
    store.reflow();
    void store.refreshMany(undefined, {});
    // Refresh once on open; the scheduler keeps them live after this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.open]);

  useEffect(() => {
    const onResize = () => {
      if (store.getState().open) store.reflow();
    };
    window.addEventListener("resize", onResize);
    window.visualViewport?.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
    };
  }, [store]);

  const ordered = [...state.widgets].sort((a, b) => a.order - b.order || a.z - b.z);
  const liveCount = state.widgets.filter((widget) => widget.snapshot?.status === "live").length;

  function addWidget(kind: string) {
    const widget = store.add(kind as never);
    void store.refresh(widget.id, { force: true });
    setPaletteOpen(false);
  }

  return (
    <>
      <button
        type="button"
        className="wg-toggle"
        data-lelu-widgets-toggle
        data-open={state.open ? "true" : "false"}
        aria-label={state.open ? "Close widget board" : "Open widget board"}
        aria-expanded={state.open}
        onClick={() => store.toggleBoard()}
      >
        ▦ Widgets · {state.widgets.length}
      </button>

      <section
        className="wg-board"
        data-lelu-widget-board={state.open ? "open" : "closed"}
        data-widget-count={state.widgets.length}
        data-widgets-live={liveCount}
        aria-label="LÉLU widget board"
      >
        <div className="wg-board-bar" data-widget-board-bar>
          <strong>LÉLU Widgets</strong>
          <span className="wg-bar-count">{state.widgets.length} widgets · {liveCount} live · self-updating</span>
          <button type="button" className="wg-btn" data-widget-action="add" onClick={() => setPaletteOpen((value) => !value)}>
            ＋ Add widget
          </button>
          <button type="button" className="wg-btn" data-widget-action="refresh-all" onClick={() => void store.refreshMany(undefined, { force: true })}>
            ⟳ Refresh
          </button>
          <button type="button" className="wg-btn" data-widget-board-close onClick={() => store.closeBoard()}>
            Close
          </button>
        </div>

        {paletteOpen ? (
          <div className="wg-palette" data-widget-palette>
            {WidgetStore.definitionsList().map((definition) => (
              <button key={definition.kind} type="button" data-widget-add={definition.kind} onClick={() => addWidget(definition.kind)}>
                <b>{definition.glyph} {definition.title}</b>
                <small>{definition.body}</small>
              </button>
            ))}
          </div>
        ) : null}

        {state.open
          ? ordered.map((widget, index) => (
              <WidgetCard key={widget.id} widget={widget} index={index} total={ordered.length} now={now} />
            ))
          : null}
      </section>
    </>
  );
}
