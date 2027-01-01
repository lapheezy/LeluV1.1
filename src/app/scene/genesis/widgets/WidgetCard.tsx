import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import WidgetStore from "../../../../core/widgets/WidgetStore";
import { WIDGET_SKINS, skinFor } from "../../../../core/widgets/catalog";
import { boardInsets } from "../../../../core/widgets/model";
import type { WidgetInstance, WidgetView } from "../../../../core/widgets/types";
import NekoLive from "../neko/NekoLive";

interface WidgetCardProps {
  widget: WidgetInstance;
  index: number;
  total: number;
  now: number;
}

function viewportSize() {
  return {
    width: Math.max(320, Math.round(window.visualViewport?.width ?? window.innerWidth ?? 1440)),
    height: Math.max(400, Math.round(window.visualViewport?.height ?? window.innerHeight ?? 900)),
  };
}

function hostOf(url: string | undefined): string {
  if (!url) return "new tab";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function agoLabel(timestamp: number, now: number): string {
  if (!timestamp) return "waiting";
  const seconds = Math.max(0, Math.round((now - timestamp) / 1000));
  if (seconds < 2) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  return `${Math.round(seconds / 60)}m ago`;
}

export default function WidgetCard({ widget, index, total, now }: WidgetCardProps) {
  const store = WidgetStore.getInstance();
  const [editing, setEditing] = useState(false);
  const [addingView, setAddingView] = useState(false);
  const [newUrl, setNewUrl] = useState("");
  const [draftTitle, setDraftTitle] = useState(widget.title);
  const [draftSource, setDraftSource] = useState(widget.source);
  const [draftRefresh, setDraftRefresh] = useState(String(Math.round(widget.settings.refreshMs / 1000)));
  const [draftSkin, setDraftSkin] = useState(widget.skin);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; originX: number; originY: number } | null>(null);
  const resizeRef = useRef<{ pointerId: number; startX: number; startY: number; originWidth: number; originHeight: number } | null>(null);
  const activeView: WidgetView = widget.views.find((view) => view.id === widget.activeViewId) ?? widget.views[0];
  const snapshot = widget.snapshot;
  const skin = skinFor(widget.skin);
  const status = snapshot?.status ?? "idle";
  const isBrowserView = activeView?.kind === "browser";
  const isNewsView = activeView?.kind === "news";

  useEffect(() => {
    if (!editing) {
      setDraftTitle(widget.title);
      setDraftSource(widget.source);
      setDraftRefresh(String(Math.round(widget.settings.refreshMs / 1000)));
      setDraftSkin(widget.skin);
    }
  }, [editing, widget.title, widget.source, widget.settings.refreshMs, widget.skin]);

  function startDrag(event: ReactPointerEvent<HTMLElement>) {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest("button,input,select,textarea,a")) return;
    event.preventDefault();
    store.raise(widget.id, "heru");
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: widget.x,
      originY: widget.y,
    };
    const onMove = (move: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== move.pointerId) return;
      const viewport = viewportSize();
      const insets = boardInsets(viewport);
      const maxX = Math.max(insets.left, viewport.width - insets.right - widget.width);
      const maxY = Math.max(insets.top, viewport.height - insets.bottom - widget.height);
      const nextX = Math.max(insets.left, Math.min(maxX, drag.originX + move.clientX - drag.startX));
      const nextY = Math.max(insets.top, Math.min(maxY, drag.originY + move.clientY - drag.startY));
      store.move(widget.id, nextX, nextY, undefined, "heru");
    };
    const onUp = (up: PointerEvent) => {
      if (dragRef.current?.pointerId !== up.pointerId) return;
      dragRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function startResize(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    store.raise(widget.id, "heru");
    resizeRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originWidth: widget.width,
      originHeight: widget.height,
    };
    const onMove = (move: PointerEvent) => {
      const resize = resizeRef.current;
      if (!resize || resize.pointerId !== move.pointerId) return;
      const viewport = viewportSize();
      const insets = boardInsets(viewport);
      const maxW = Math.max(160, viewport.width - insets.right - widget.x);
      const maxH = Math.max(96, viewport.height - insets.bottom - widget.y);
      const width = Math.max(160, Math.min(maxW, resize.originWidth + move.clientX - resize.startX));
      const height = Math.max(96, Math.min(maxH, resize.originHeight + move.clientY - resize.startY));
      store.resize(widget.id, width, height, undefined, "heru");
    };
    const onUp = (up: PointerEvent) => {
      if (resizeRef.current?.pointerId !== up.pointerId) return;
      resizeRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function saveEdit(event: React.FormEvent) {
    event.preventDefault();
    const seconds = Number(draftRefresh);
    store.update(
      widget.id,
      {
        title: draftTitle,
        source: draftSource,
        skin: draftSkin,
        refreshMs: Number.isFinite(seconds) && seconds > 0 ? Math.round(seconds * 1000) : undefined,
      },
      "heru",
    );
    void store.refresh(widget.id, { force: true });
    setEditing(false);
  }

  function openNewView(event: React.FormEvent) {
    event.preventDefault();
    const url = newUrl.trim();
    if (!url) return;
    store.addView(widget.id, { url, label: hostOf(url) }, "heru");
    setNewUrl("");
    setAddingView(false);
  }

  const orderUp = () => store.reorder(widget.id, Math.max(0, index - 1), "heru");
  const orderDown = () => store.reorder(widget.id, Math.min(total - 1, index + 1), "heru");

  const newsLive = snapshot?.livePage;
  const nekoConfigured = typeof snapshot?.meta?.nekoOk === "boolean" ? snapshot.meta.nekoOk === true : false;
  const liveTag = newsLive?.ok ? (nekoConfigured || /neko/i.test(newsLive.detail ?? "") ? "neko" : "reader") : "offline";

  return (
    <article
      className="wg-card"
      data-widget-id={widget.id}
      data-widget-kind={widget.kind}
      data-widget-skin={widget.skin}
      data-widget-manual={widget.manual ? "true" : "false"}
      data-widget-updated-by={widget.updatedBy}
      data-widget-refreshed-at={widget.lastRefreshedAt}
      data-widget-order={widget.order}
      data-widget-active-view={widget.activeViewId}
      style={{ left: widget.x, top: widget.y, width: widget.width, height: widget.height, zIndex: 450 + widget.z }}
      onPointerDown={() => store.raise(widget.id, "heru")}
    >
      <header
        className="wg-head"
        data-widget-drag-handle
        title="Drag to move"
        onPointerDown={startDrag}
      >
        <span className="wg-glyph" aria-hidden>{widget.kind === "browser" ? "" : skin.glyph}</span>
        <div className="wg-titles">
          <strong data-widget-title>{widget.title}</strong>
          <small>{widget.body}</small>
        </div>
        {widget.updatedBy === "lelu" ? <span className="wg-lelu-badge" data-widget-lelu-badge>LÉLU</span> : null}
        <div className="wg-head-actions">
          <button
            type="button"
            className="wg-iconbtn"
            data-widget-action="edit"
            aria-label={`Edit ${widget.title}`}
            title="Edit title, source, skin, refresh"
            onClick={() => setEditing((value) => !value)}
          >
            ✎
          </button>
          <button
            type="button"
            className="wg-iconbtn"
            data-widget-action="transform"
            aria-label={`Transform ${widget.title}`}
            title={`Transform look (now ${skin.name})`}
            onClick={() => store.transform(widget.id, undefined, undefined, "heru")}
          >
            ◈
          </button>
          <button
            type="button"
            className="wg-iconbtn"
            data-widget-action="remove"
            data-danger="true"
            aria-label={`Remove ${widget.title}`}
            title="Remove this widget"
            onClick={() => store.remove(widget.id)}
          >
            ×
          </button>
        </div>
      </header>

      <div className="wg-views" data-widget-views>
        <button
          type="button"
          className="wg-viewbtn"
          data-widget-action="back"
          aria-label={`Back to the previous view of ${widget.title}`}
          title="Back to the previous tab/window"
          onClick={() => store.backView(widget.id, "heru")}
        >
          ←
        </button>
        {widget.views.map((view) => (
          <button
            key={view.id}
            type="button"
            className="wg-viewchip"
            data-widget-view={view.id}
            data-active={view.id === activeView.id ? "true" : "false"}
            title={view.url ?? view.label}
            onClick={() => store.switchView(widget.id, view.id, "heru")}
          >
            {view.kind === "browser" ? "◉ " : ""}{view.label}
          </button>
        ))}
        <button
          type="button"
          className="wg-viewbtn"
          data-widget-action="add-view"
          aria-label={`Open a new tab in ${widget.title}`}
          title="Open a new tab/window in this widget"
          onClick={() => setAddingView((value) => !value)}
        >
          ＋
        </button>
      </div>

      {addingView ? (
        <form className="wg-inline-form" data-widget-new-view-form onSubmit={openNewView}>
          <label>
            New tab address (real page)
            <input
              data-widget-new-view-url
              value={newUrl}
              onChange={(event) => setNewUrl(event.target.value)}
              placeholder="https://news.google.com/"
              inputMode="url"
              autoFocus
            />
          </label>
          <button type="submit" className="wg-btn" data-widget-new-view-open>Open</button>
          <button type="button" className="wg-btn" onClick={() => setAddingView(false)}>Cancel</button>
        </form>
      ) : null}

      {editing ? (
        <form className="wg-inline-form" data-widget-edit-form onSubmit={saveEdit}>
          <label>
            Title
            <input data-widget-edit-title value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} />
          </label>
          <label>
            Content source
            <input data-widget-edit-source value={draftSource} onChange={(event) => setDraftSource(event.target.value)} />
          </label>
          <label>
            Refresh (s)
            <input data-widget-edit-refresh value={draftRefresh} onChange={(event) => setDraftRefresh(event.target.value)} inputMode="numeric" />
          </label>
          <label>
            Look
            <select data-widget-edit-skin value={draftSkin} onChange={(event) => setDraftSkin(event.target.value)}>
              {WIDGET_SKINS.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="wg-btn" data-widget-edit-save>Save</button>
          <button type="button" className="wg-btn" onClick={() => setEditing(false)}>Cancel</button>
        </form>
      ) : null}

      <div className="wg-body" data-widget-body>
        {isNewsView ? (
          <>
            <div className="wg-news-live" data-news-live-page={liveTag}>
              {liveTag === "neko" ? "◉ Neko live" : liveTag === "reader" ? "◉ Browser tools" : "○ Live page"}:{" "}
              {newsLive?.title ?? (status === "idle" || status === "loading" ? "loading page…" : "unavailable")}
            </div>
            {snapshot?.error ? <div className="wg-error">{snapshot.error}</div> : null}
            {snapshot?.headlines?.length ? (
              <ul className="wg-news-list" data-news-headlines>
                {snapshot.headlines.slice(0, 8).map((headline) => (
                  <li key={headline.id} data-news-headline>
                    {headline.url ? (
                      <a href={headline.url} target="_blank" rel="noreferrer" title={headline.title}>{headline.title}</a>
                    ) : (
                      <span>{headline.title}</span>
                    )}
                    <span className="wg-news-meta">
                      <span className="wg-news-source" data-news-source>{headline.source}</span>
                      <span data-news-time>{headline.timeLabel}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="wg-empty">
                {status === "idle" || status === "loading" ? "Reading current headlines from real news pages…" : snapshot?.lines?.[0] ?? "No headlines yet."}
              </div>
            )}
          </>
        ) : isBrowserView ? (
          <div className="wg-browser" data-browser-view data-browser-url={activeView.url ?? ""}>
            <div className="wg-browser-bar">
              <span className="wg-traffic" aria-hidden><i /><i /><i /></span>
              <div className="wg-address">
                <span aria-hidden>{activeView.url?.startsWith("https://") ? "🔒" : "◌"}</span>
                <span className="wg-address-url" data-browser-address>{activeView.url || "about:blank"}</span>
                <span className="wg-address-pill" data-neko={snapshot?.meta?.nekoOk === true ? "true" : "false"}>
                  {snapshot?.meta?.nekoOk === true ? "NEKO LIVE" : status === "live" ? "READER" : status === "error" ? "OFFLINE" : "LOADING"}
                </span>
              </div>
            </div>
            <div className="wg-browser-page">
              {activeView.url && snapshot?.meta?.nekoOk === true ? (
                <NekoLive url={activeView.url} height="100%" surface={`widget:${widget.id}:${activeView.id}`} fixedSize />
              ) : (
                <div className="wg-browser-reader" data-browser-reader>
                  {snapshot?.lines?.length ? (
                    snapshot.lines.map((line) => <div key={line}>{line}</div>)
                  ) : (
                    <div>{status === "error" ? snapshot?.error ?? "Page unavailable." : "Loading live page through Neko and the browser tools…"}</div>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <>
            {snapshot?.error ? <div className="wg-error">{snapshot.error}</div> : null}
            {snapshot?.lines?.length ? (
              <ul className="wg-lines" data-widget-lines>
                {snapshot.lines.map((line, lineIndex) => (
                  <li key={`${lineIndex}-${line.slice(0, 24)}`}>{line}</li>
                ))}
              </ul>
            ) : (
              <div className="wg-empty">
                {status === "idle" || status === "loading" ? `Reading ${widget.title} live data…` : widget.body}
              </div>
            )}
          </>
        )}
      </div>

      <footer className="wg-foot" data-live-status={status} data-widget-live-status={status}>
        <span className="wg-status-dot" aria-hidden />
        <span className="wg-foot-meta" data-widget-meta>
          {status === "live" ? "live" : status === "error" ? "error" : status} · {skin.name} · updated {agoLabel(widget.lastRefreshedAt, now)}
        </span>
        <div className="wg-order">
          <button type="button" data-widget-action="order-up" aria-label={`Move ${widget.title} earlier`} title="Move earlier" onClick={orderUp}>↑</button>
          <button type="button" data-widget-action="order-down" aria-label={`Move ${widget.title} later`} title="Move later" onClick={orderDown}>↓</button>
        </div>
        <div
          className="wg-resize"
          data-widget-resize
          role="button"
          tabIndex={0}
          aria-label={`Resize ${widget.title}`}
          title="Drag to resize"
          onPointerDown={startResize}
        >
          ⤡
        </div>
      </footer>
    </article>
  );
}
