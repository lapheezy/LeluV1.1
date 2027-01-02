import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import WidgetStore from "../../../../core/widgets/WidgetStore";
import { QUICK_PAGES, WIDGET_SKINS, WIDGET_SOURCES, addressToUrl, skinFor } from "../../../../core/widgets/catalog";
import type { BoardInsets } from "../../../../core/widgets/model";
import { nekoTabKey } from "../../../../core/widgets/providers";
import type { BrowserEngine, WidgetInstance, WidgetView } from "../../../../core/widgets/types";
import WidgetIcon from "./WidgetIcon";
import NekoTabView from "./NekoTabView";
import ReadingView from "./ReadingView";

interface WidgetCardProps {
  widget: WidgetInstance;
  index: number;
  total: number;
  now: number;
  insets: BoardInsets;
  focused: boolean;
  /** Another card is large over this one: kept in place, hidden, so the board comes back at once. */
  covered?: boolean;
  /** A narrow screen: cards are miniatures that open with one tap. */
  phone: boolean;
}

/**
 * Text that goes on below the edge of a card must end at a whole line, never through one.
 * Returns where the last whole item ends (from the top of the view) and how many are left.
 */
function wholeEdge(view: HTMLElement, sign: number): { edge: number; left: number } | null {
  if (view.scrollHeight - view.scrollTop - view.clientHeight <= 4) return null;
  const box = view.getBoundingClientRect();
  const limit = box.top + view.clientHeight - sign;
  const items = [...view.querySelectorAll<HTMLElement>("li, p, h3")];
  let edge = 0;
  let left = 0;
  let cut: HTMLElement | null = null;
  for (const item of items) {
    const bottom = item.getBoundingClientRect().bottom;
    if (bottom <= limit + 1) edge = Math.max(edge, bottom - box.top);
    else {
      cut ??= item;
      left += 1;
    }
  }
  if (edge <= 0 && cut) {
    // One item taller than the card: keep its whole lines.
    const words = document.createRange();
    words.selectNodeContents(cut);
    for (const line of words.getClientRects()) if (line.bottom <= limit + 1) edge = Math.max(edge, line.bottom - box.top);
  }
  return { edge: Math.round(edge > 0 ? edge : limit - box.top), left };
}

const ENGINE_NAMES: Record<BrowserEngine, string> = { neko: "Neko live", reader: "Reader", frame: "Web frame" };

function hostOf(url: string | undefined): string {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Every site gets its own steady colour, so tabs and windows are told apart at a glance. */
const HUES = [216, 264, 338, 8, 158, 190, 236, 300];
function siteHue(url: string | undefined): number {
  return HUES[[...hostOf(url)].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 0) % HUES.length];
}

function agoLabel(timestamp: number, now: number): string {
  if (!timestamp) return "waiting";
  const seconds = Math.max(0, Math.round((now - timestamp) / 1000));
  if (seconds < 2) return "updated just now";
  if (seconds < 60) return `updated ${seconds}s ago`;
  return `updated ${Math.round(seconds / 60)}m ago`;
}

export default function WidgetCard({ widget, index, total, now, insets, focused, covered = false, phone }: WidgetCardProps) {
  const store = WidgetStore.getInstance();
  const [panel, setPanel] = useState<"none" | "edit" | "new-tab">("none");
  const card = useRef<HTMLElement | null>(null);
  const body = useRef<HTMLDivElement | null>(null);
  const tabs = useRef<HTMLDivElement | null>(null);
  const [more, setMore] = useState<{ edge: number; left: number } | null>(null);
  const dragged = useRef(false);
  const view: WidgetView = widget.views.find((item) => item.id === widget.activeViewId) ?? widget.views[0];
  const snapshot = widget.snapshot;
  const skin = skinFor(widget.skin);
  const status = snapshot?.status ?? "loading";
  const isPage = view.kind === "browser" || view.kind === "news";
  const engine: BrowserEngine = view.engine ?? "neko";
  const folded = Boolean(widget.minimized) && !focused;
  const mini = phone && !focused && !folded;
  const shownUrl = snapshot?.livePage?.ok ? snapshot.livePage.url : view.url;
  const canGoBack = Boolean(view.trail?.length) || widget.history.filter((id) => widget.views.some((item) => item.id === id)).length > 1;

  // Text that goes on below the card ends at a whole line, and the card says there is more.
  const checkBody = useCallback(() => {
    const node = body.current;
    const next = node ? wholeEdge(node, mini ? 0 : 24) : null;
    setMore((was) => (was?.edge === next?.edge && was?.left === next?.left ? was : next));
  }, [mini]);
  useEffect(() => {
    checkBody();
    const node = body.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(checkBody);
    observer.observe(node);
    return () => observer.disconnect();
  }, [checkBody]);
  useEffect(() => { checkBody(); });

  // Keep the active tab in sight when LÉLU or Heru switches.
  useEffect(() => {
    const strip = tabs.current;
    const active = strip?.querySelector<HTMLElement>('[data-active="true"]');
    if (strip && active) strip.scrollTo({ left: active.offsetLeft - 40, behavior: "smooth" });
  }, [widget.activeViewId, widget.views.length]);

  /** Forms need room: a small card is shown large first. */
  function openPanel(next: "edit" | "new-tab") {
    const box = card.current?.getBoundingClientRect();
    if (panel !== next && !focused && box && (box.height < 300 || box.width < 320)) store.focus(widget.id);
    setPanel(panel === next ? "none" : next);
  }

  function follow(event: ReactPointerEvent<HTMLElement>, apply: (dx: number, dy: number) => void, done?: () => void) {
    const { pointerId, clientX, clientY } = event;
    const onMove = (move: PointerEvent) => {
      if (move.pointerId === pointerId) apply(move.clientX - clientX, move.clientY - clientY);
    };
    const onUp = (up: PointerEvent) => {
      if (up.pointerId !== pointerId) return;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      done?.();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function startDrag(event: ReactPointerEvent<HTMLElement>) {
    if (event.button !== 0 || focused || folded || (event.target as HTMLElement).closest("button,input,select,textarea,a")) return;
    event.preventDefault();
    const { x, y } = widget;
    dragged.current = false;
    store.hold(widget.id);
    follow(event, (dx, dy) => {
      // A tap that trembles is not a move.
      if (Math.abs(dx) + Math.abs(dy) < 5 && !dragged.current) return;
      dragged.current = true;
      store.move(widget.id, Math.max(insets.left, x + dx), Math.max(insets.top, y + dy), undefined, "heru");
    }, () => store.letGo({ moved: dragged.current }));
  }

  /** One tap on a miniature shows it large; its page comes to Neko's screen on the way. */
  function openLarge() {
    store.focus(widget.id);
    if (isPage) void store.refresh(widget.id, { force: true, front: true });
  }

  function startResize(event: ReactPointerEvent<HTMLElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    store.raise(widget.id);
    const { width, height } = widget;
    dragged.current = false;
    store.hold(widget.id);
    follow(event, (dx, dy) => {
      dragged.current = true;
      store.resize(widget.id, width + dx, height + dy, undefined, "heru");
    }, () => store.letGo({ sized: dragged.current }));
  }

  function resizeByKey(event: React.KeyboardEvent) {
    const step = { ArrowRight: [24, 0], ArrowLeft: [-24, 0], ArrowDown: [0, 24], ArrowUp: [0, -24] }[event.key];
    if (!step) return;
    event.preventDefault();
    store.resize(widget.id, widget.width + step[0], widget.height + step[1], undefined, "heru");
  }

  function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "").trim();
    const seconds = Number(text("refresh"));
    const source = text("source");
    store.update(widget.id, {
      title: text("title"),
      source: source !== (view.url ?? view.source ?? widget.source) ? source : undefined,
      skin: text("skin"),
      refreshMs: seconds > 0 ? Math.round(seconds * 1000) : undefined,
      ...(data.has("content") ? { settings: { content: String(data.get("content") ?? "") } } : {}),
    }, "heru");
    void store.refresh(widget.id, { force: true, front: true });
    setPanel("none");
  }

  function openTab(input: { url?: string; source?: string; label?: string }) {
    store.addView(widget.id, { ...input, kind: input.url ? "browser" : "panel" }, "heru");
    setPanel("none");
  }

  function openTyped(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = String(new FormData(event.currentTarget).get("address") ?? "");
    const url = addressToUrl(address);
    if (url) openTab({ url, label: hostOf(url) });
  }

  const frame: CSSProperties = focused
    ? { inset: 0 }
    : { left: Math.max(0, widget.x - insets.left), top: Math.max(0, widget.y - insets.top), width: widget.width, height: widget.height, zIndex: widget.z };

  return (
    <article
      ref={card}
      className="wg-card"
      data-widget-id={widget.id}
      data-widget-kind={widget.kind}
      data-skin={widget.skin}
      data-view={view.kind}
      data-focused={focused ? "true" : "false"}
      data-covered={covered ? "true" : undefined}
      data-mini={mini ? "true" : undefined}
      data-widget-minimized={folded ? "true" : "false"}
      data-widget-manual={widget.manual ? "true" : "false"}
      data-widget-updated-by={widget.updatedBy}
      data-widget-refreshed-at={widget.lastRefreshedAt}
      data-widget-live-status={status}
      data-widget-order={widget.order}
      data-widget-active-view={widget.activeViewId}
      aria-label={widget.title}
      style={{ ...frame, "--site": siteHue(view.url) } as CSSProperties}
      onPointerDown={() => store.raise(widget.id)}
      onClick={mini ? (event) => {
        // The end of a drag also counts as a click; it is not a tap.
        if (dragged.current) dragged.current = false;
        else if (!(event.target as HTMLElement).closest("button,[data-widget-resize]")) openLarge();
      } : undefined}
    >
      {mini ? <MiniHead widget={widget} status={status} left={more?.left ?? 0} onDrag={startDrag} onOpen={openLarge} /> : <header className="wg-head" data-widget-drag-handle title={folded ? "Tap to open" : focused ? undefined : "Drag to move"} onPointerDown={startDrag} onClick={folded ? () => store.minimize(widget.id, false) : undefined} onDoubleClick={folded ? undefined : () => store.focus(focused ? null : widget.id)}>
        <span className="wg-glyph" aria-hidden>{WidgetStore.definition(widget.kind)?.glyph ?? skin.glyph}</span>
        <div className="wg-titles">
          <strong data-widget-title>{widget.title}</strong>
          <small>{widget.body}</small>
        </div>
        {widget.updatedBy === "lelu" ? <span className="wg-lelu-badge" data-widget-lelu-badge title="LÉLU changed this last">LÉLU</span> : null}
        {folded ? <span className="wg-status-dot" data-live-status={status} aria-hidden /> : null}
        {folded ? <button type="button" className="wg-iconbtn" data-widget-action="restore" aria-label={`Open ${widget.title}`} title="Open"><WidgetIcon name="open" /></button> : <div className="wg-head-actions">
          <button type="button" className="wg-iconbtn wg-wide-only" data-widget-action="transform" aria-label={`Change the look of ${widget.title}`} title={`Look: ${skin.name}. Tap for the next one.`} onClick={() => store.transform(widget.id, undefined, undefined, "heru")}><WidgetIcon name="look" /></button>
          <button type="button" className="wg-iconbtn wg-wide-only" data-widget-action="edit" aria-label={`Edit ${widget.title}`} title="Edit" aria-expanded={panel === "edit"} onClick={() => openPanel("edit")}><WidgetIcon name="edit" /></button>
          <button type="button" className="wg-iconbtn" data-widget-action="focus" aria-label={focused ? "Show all widgets" : `Show ${widget.title} large`} title={focused ? "Show all widgets" : "Show large"} onClick={() => store.focus(focused ? null : widget.id)}><WidgetIcon name={focused ? "shrink" : "expand"} /></button>
          <button type="button" className="wg-iconbtn wg-wide-only" data-widget-action="minimize" aria-label={`Minimize ${widget.title}`} title="Minimize" onClick={() => store.minimize(widget.id, true)}><WidgetIcon name="minimize" /></button>
          <button type="button" className="wg-iconbtn wg-wide-only" data-widget-action="remove" data-danger="true" aria-label={`Remove ${widget.title}`} title="Remove" onClick={() => store.remove(widget.id)}><WidgetIcon name="close" /></button>
        </div>}
      </header>}

      {mini ? (
        <div className="wg-body-wrap">
          <div className="wg-body wg-mini-body" data-widget-body ref={body}>
            {view.kind === "browser" ? <MiniPage widget={widget} view={view} engine={engine} /> : <MiniLines widget={widget} view={view} />}
          </div>
          {more ? <span className="wg-more" data-widget-more style={{ top: more.edge }} aria-hidden /> : null}
        </div>
      ) : null}
      {folded || mini ? null : <>
      <div className="wg-tabs" data-widget-views>
        <button type="button" className="wg-tabbtn" data-widget-action="back" aria-label={`Go back in ${widget.title}`} title="Back" disabled={!canGoBack} onClick={() => store.backView(widget.id, "heru")}><WidgetIcon name="back" /></button>
        <div className="wg-tabstrip" ref={tabs}>
          {widget.views.map((item) => (
            <span key={item.id} className="wg-tab" data-active={item.id === view.id ? "true" : "false"} style={{ "--site": siteHue(item.url) } as CSSProperties}>
              <button type="button" data-widget-view={item.id} title={item.url ?? item.label} aria-pressed={item.id === view.id} onClick={() => store.switchView(widget.id, item.id, "heru")}>
                <i className="wg-favicon" aria-hidden>{item.url ? hostOf(item.url).charAt(0).toUpperCase() : "▪"}</i>{item.label}
              </button>
              {item.id === view.id && widget.views.length > 1 ? (
                <button type="button" className="wg-tab-close" data-widget-action="close-view" aria-label={`Close the tab ${item.label}`} onClick={() => store.removeView(widget.id, item.id, "heru")}><WidgetIcon name="close" /></button>
              ) : null}
            </span>
          ))}
        </div>
        <button type="button" className="wg-tabbtn" data-widget-action="add-view" aria-label={`New tab in ${widget.title}`} title="New tab" aria-expanded={panel === "new-tab"} onClick={() => openPanel("new-tab")}><WidgetIcon name="add" /></button>
      </div>

      {isPage ? (
        <form
          className="wg-address"
          data-news-address={view.kind === "news" ? "" : undefined}
          key={`${view.id}-${shownUrl}`}
          onSubmit={(event) => {
            event.preventDefault();
            store.navigate(widget.id, String(new FormData(event.currentTarget).get("address") ?? ""), "heru");
          }}
        >
          <input name="address" data-browser-address defaultValue={phone ? (shownUrl ?? "").replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, "") : shownUrl ?? ""} aria-label="Address, or words to search" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} onFocus={(event) => event.currentTarget.select()} />
          <select data-widget-engine aria-label="Browser" value={engine} onChange={(event) => store.setEngine(widget.id, event.target.value as BrowserEngine, "heru")}>
            {(Object.keys(ENGINE_NAMES) as BrowserEngine[]).filter((name) => name !== "frame" || view.kind === "browser").map((name) => <option key={name} value={name}>{ENGINE_NAMES[name]}</option>)}
          </select>
          <button type="button" className="wg-tabbtn" data-widget-action="reload" aria-label="Load this page again" title="Reload" onClick={() => void store.refresh(widget.id, { force: true, front: true, reload: true })}><WidgetIcon name="reload" /></button>
          <button type="button" className="wg-tabbtn" data-widget-action="popout" aria-label="Move this tab into its own window" title="Own window" onClick={() => store.popOut(widget.id, view.id, "heru")}><WidgetIcon name="window" /></button>
        </form>
      ) : null}

      {panel === "new-tab" ? (
        <div className="wg-panel" data-widget-new-view-form>
          <form onSubmit={openTyped}>
            <input name="address" data-widget-new-view-url aria-label="Address, or words to search" placeholder="Address, or words to search" inputMode="url" autoCapitalize="off" autoCorrect="off" autoFocus />
            <button type="submit" className="wg-btn" data-widget-new-view-open>Open</button>
          </form>
          <div className="wg-quick">
            {QUICK_PAGES.map((page) => <button key={page.url} type="button" className="wg-btn" data-widget-quick-page={page.label} onClick={() => openTab({ url: page.url, label: page.label })}>{page.label}</button>)}
          </div>
          <label>
            Or show a part of LÉLU in this tab
            <select data-widget-new-view-source defaultValue="" onChange={(event) => event.target.value && openTab({ source: event.target.value, label: event.target.selectedOptions[0].text })}>
              <option value="">Choose…</option>
              {WIDGET_SOURCES.map((source) => <option key={source} value={source}>{source.charAt(0).toUpperCase() + source.slice(1)}</option>)}
            </select>
          </label>
        </div>
      ) : null}

      {panel === "edit" ? (
        <form className="wg-panel wg-edit" data-widget-edit-form onSubmit={saveEdit}>
          <label>Title<input name="title" data-widget-edit-title defaultValue={widget.title} /></label>
          <label>
            Content source
            <input name="source" data-widget-edit-source list="wg-sources" defaultValue={view.url ?? view.source ?? widget.source} autoCapitalize="off" autoCorrect="off" />
            <datalist id="wg-sources">{WIDGET_SOURCES.map((source) => <option key={source} value={source} />)}</datalist>
          </label>
          <label>Refresh every (seconds)<input name="refresh" data-widget-edit-refresh defaultValue={String(widget.settings.refreshMs / 1000)} inputMode="decimal" /></label>
          <label>Look<select name="skin" data-widget-edit-skin defaultValue={widget.skin}>{WIDGET_SKINS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          {widget.kind === "note" || view.source === "note" ? <label className="wg-full">Text<textarea name="content" data-widget-edit-content rows={4} defaultValue={String(widget.settings.content ?? "")} /></label> : null}
          <div className="wg-full wg-quick">
            <button type="submit" className="wg-btn" data-widget-edit-save>Save</button>
            <button type="button" className="wg-btn" onClick={() => setPanel("none")}>Cancel</button>
            <button type="button" className="wg-btn" data-danger="true" onClick={() => store.remove(widget.id)}>Remove widget</button>
          </div>
        </form>
      ) : null}

      <div className="wg-body-wrap">
        <div className="wg-body" data-widget-body ref={body} onScroll={checkBody}>
          {view.kind === "news" ? <NewsBody widget={widget} view={view} /> : view.kind === "browser" ? <PageBody widget={widget} view={view} engine={engine} phone={phone} /> : (
            <>
              {snapshot?.error ? <p className="wg-error">{snapshot.error}</p> : null}
              <ul className="wg-lines" data-widget-lines>
                {(snapshot?.error ? [] : snapshot?.lines ?? [`Reading ${view.label}…`]).map((line, at) => <li key={`${at}-${line.slice(0, 24)}`}>{line}</li>)}
              </ul>
            </>
          )}
        </div>
        {more ? <span className="wg-more" data-widget-more style={{ top: more.edge }}>Scroll for more ▾</span> : null}
      </div>

      <footer className="wg-foot" data-live-status={status}>
        <span className="wg-status-dot" aria-hidden />
        <span className="wg-foot-meta" data-widget-meta>{status === "error" ? "Could not update" : status === "loading" ? "Loading" : agoLabel(widget.lastRefreshedAt, now)}</span>
        <button type="button" className="wg-tabbtn" data-widget-action="order-up" aria-label={`Move ${widget.title} earlier`} title="Earlier" disabled={index === 0} onClick={() => store.reorder(widget.id, index - 1, "heru")}><WidgetIcon name="up" /></button>
        <button type="button" className="wg-tabbtn" data-widget-action="order-down" aria-label={`Move ${widget.title} later`} title="Later" disabled={index === total - 1} onClick={() => store.reorder(widget.id, index + 1, "heru")}><WidgetIcon name="down" /></button>
      </footer>
      </>}
      {focused || folded ? null : <div className="wg-resize" data-widget-resize role="slider" tabIndex={0} aria-label={`Resize ${widget.title}`} aria-valuenow={widget.width} title="Drag to resize" onPointerDown={startResize} onKeyDown={resizeByKey} />}
    </article>
  );
}

/** Headlines with their source and time, above the real page they came from. */
function NewsBody({ widget, view }: { widget: WidgetInstance; view: WidgetView }) {
  const store = WidgetStore.getInstance();
  const snapshot = widget.snapshot;
  const page = snapshot?.livePage;
  const inNeko = snapshot?.meta?.nekoOk === true;
  return (
    <div className="wg-news">
      <div className="wg-news-page" data-news-live-page={inNeko ? "neko" : page?.ok ? "reader" : "offline"}>
        {inNeko && view.url ? <NekoTabView tab={nekoTabKey(widget.id, view.id)} url={view.url} onBringForward={() => void store.refresh(widget.id, { force: true, front: true })} /> : null}
        <p className="wg-news-from">{!snapshot ? "Opening the news page…" : inNeko ? <>Open in Neko: <b>{page?.title}</b></> : page?.ok ? <>Read from <b>{page.title}</b></> : "The news page could not be opened."}</p>
      </div>
      <div className="wg-news-side">
        {snapshot?.error ? <p className="wg-error">{snapshot.error}</p> : null}
        <ul className="wg-news-list" data-news-headlines>
          {(snapshot?.headlines ?? []).map((headline) => (
            <li key={headline.id} data-news-headline>
              {headline.url
                ? <a href={headline.url} title="Open in a new tab of this widget" onClick={(event) => { event.preventDefault(); store.addView(widget.id, { url: headline.url, label: headline.source, kind: "browser" }, "heru"); }}>{headline.title}</a>
                : <span>{headline.title}</span>}
              <span className="wg-news-meta"><b data-news-source>{headline.source}</b> <span data-news-time>{headline.timeLabel}</span></span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** A phone card's title row: the symbol is the handle, the name is whole, and the arrows open it. */
function MiniHead({ widget, status, left, onDrag, onOpen }: { widget: WidgetInstance; status: string; left: number; onDrag: (event: ReactPointerEvent<HTMLElement>) => void; onOpen: () => void }) {
  return (
    <header className="wg-head wg-mini-head">
      <span className="wg-grip" data-widget-drag-handle title="Drag to move" onPointerDown={onDrag}><span className="wg-glyph" aria-hidden>{WidgetStore.definition(widget.kind)?.glyph ?? skinFor(widget.skin).glyph}</span></span>
      <strong className="wg-mini-title" data-widget-title>{widget.title}</strong>
      {widget.updatedBy === "lelu" ? <span className="wg-lelu-badge" data-widget-lelu-badge title="LÉLU changed this last">LÉLU</span> : null}
      <span className="wg-mini-left">{left > 0 ? `+${left} more` : ""}</span>
      <span className="wg-status-dot" data-live-status={status} aria-hidden />
      <button type="button" className="wg-iconbtn" data-widget-action="focus" aria-label={`Show ${widget.title} large`} title="Show large" onClick={onOpen}><WidgetIcon name="expand" /></button>
    </header>
  );
}

/** What a phone card says: whole lines only. The rest is one tap away. */
function MiniLines({ widget, view }: { widget: WidgetInstance; view: WidgetView }) {
  const snapshot = widget.snapshot;
  if (snapshot?.error) return <p className="wg-error">{snapshot.error}</p>;
  if (view.kind === "news") {
    return (
      <ul className="wg-mini-lines" data-news-headlines>
        {snapshot?.headlines?.length ? snapshot.headlines.map((headline) => (
          <li key={headline.id} data-news-headline><b>{headline.title}</b> <span className="wg-mini-by"><span data-news-source>{headline.source}</span> <span data-news-time>{headline.timeLabel}</span></span></li>
        )) : <li>Opening the news page…</li>}
      </ul>
    );
  }
  return (
    <ul className="wg-mini-lines" data-widget-lines>
      {(snapshot?.lines ?? [`Reading ${view.label}…`]).map((line, at) => <li key={`${at}-${line.slice(0, 24)}`}>{line}</li>)}
    </ul>
  );
}

/** The whole page, small, beside what it is. */
function MiniPage({ widget, view, engine }: { widget: WidgetInstance; view: WidgetView; engine: BrowserEngine }) {
  const snapshot = widget.snapshot;
  const url = snapshot?.livePage?.ok ? snapshot.livePage.url : view.url;
  const words = (
    <div className="wg-mini-page" data-page-miniature>
      <div className="wg-mini-text">
        <h3>{snapshot?.livePage?.title ?? view.label}</h3>
        {(snapshot?.lines ?? [`Opening ${hostOf(view.url)}…`]).slice(0, 12).map((line, at) => <p key={at}>{line}</p>)}
      </div>
    </div>
  );
  return (
    <div className="wg-mini-web" data-browser-view={snapshot?.meta?.nekoOk === true ? "neko" : engine === "frame" ? "frame" : snapshot ? "reader" : "loading"} data-browser-url={view.url}>
      {engine === "neko" && view.url && snapshot?.meta?.nekoOk === true ? <NekoTabView mini tab={nekoTabKey(widget.id, view.id)} url={view.url} onBringForward={() => undefined} instead={words} /> : words}
      <div className="wg-mini-about">
        <b>{hostOf(url) || view.label}</b>
        <span>{widget.views.length} {widget.views.length === 1 ? "tab" : "tabs"}</span>
        <span className="wg-mini-open">Tap to open</span>
      </div>
    </div>
  );
}

/** A web page in whichever of the existing browsers this tab uses. */
function PageBody({ widget, view, engine, phone }: { widget: WidgetInstance; view: WidgetView; engine: BrowserEngine; phone: boolean }) {
  const store = WidgetStore.getInstance();
  const snapshot = widget.snapshot;
  if (!view.url) return <p className="wg-empty">Type an address above to start.</p>;
  if (engine === "frame") {
    // A page from this app's own address must not get its origin: that would undo the sandbox.
    const own = new URL(view.url).origin === window.location.origin;
    return <iframe className="wg-frame" data-browser-view="frame" src={view.url} title={view.label} sandbox={`allow-scripts allow-forms allow-popups${own ? "" : " allow-same-origin"}`} referrerPolicy="no-referrer" />;
  }
  if (phone && engine === "neko" && snapshot?.meta?.nekoOk === true) {
    // A whole page is 374 points wide here: it is shown live, and its words are set large below it.
    return (
      <div className="wg-page wg-page-phone" data-browser-view="neko" data-browser-url={view.url}>
        <NekoTabView tuckTyping tab={nekoTabKey(widget.id, view.id)} url={view.url} onBringForward={() => void store.refresh(widget.id, { force: true, front: true })} />
        <ReadingView url={snapshot.livePage?.ok ? snapshot.livePage.url : view.url} title={snapshot.livePage?.title} />
      </div>
    );
  }
  if (engine === "neko" && snapshot?.meta?.nekoOk === true) {
    return (
      <div className="wg-page" data-browser-view="neko" data-browser-url={view.url}>
        <NekoTabView tab={nekoTabKey(widget.id, view.id)} url={view.url} onBringForward={() => void store.refresh(widget.id, { force: true, front: true })} />
      </div>
    );
  }
  return <ReadingView url={snapshot?.livePage?.ok ? snapshot.livePage.url : view.url} title={snapshot?.livePage?.title} lines={snapshot?.error ? undefined : snapshot?.lines} error={snapshot?.error} />;
}
