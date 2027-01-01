/**
 * ==========================================================
 * LÉLUVERSE
 * GENESIS NOTIFICATION CENTER
 *
 * Round 12: the always-visible notification list is replaced by one small floating bubble.
 * It rests at a screen edge with only an unread count on its corner. Tapping it opens the
 * full list BESIDE the bubble (never spread over the screen). It can be dragged by touch
 * or mouse; the place is saved and restored on reload. A long press (~500 ms) hides it;
 * it stays hidden until the Controls sheet brings it back or a new notification arrives.
 *
 * The notifications are the app's real ones: `state.notifications` are recorded into the
 * NotificationProvider history (silent, no toast) and dismissed, and the bubble reads that
 * same history (unread count, list, mark read, open, dismiss).
 *
 * What is kept from before: `state.notifications` and `notify()` are still the read side,
 * nothing is put over a full-screen phone chat/workspace (`chatOwnsScreen` returns null),
 * and NoticeCard is still exported for the isolated studio preview.
 * ==========================================================
 */

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { useGenesis } from "./GenesisCore";
import { useSurface } from "./surface/useSurface";
import NotificationProvider, { isUnread, type NotificationRecord } from "../../../core/notifications/NotificationProvider";
import { stayMs, toneOf, type Notice } from "../../../core/notifications/NoticeStack";
import type { NoteEntry } from "../../../core/environment/EnvironmentSchema";
import {
  BUBBLE_SIZE,
  DRAG_SLOP,
  LONG_PRESS_MS,
  badgeText,
  clampBubble,
  defaultBubble,
  getBubblePrefs,
  hasNewSinceHidden,
  hideBubble,
  moveBubble,
  panelPlacement,
  showBubble,
  subscribeBubble,
  type BubblePrefs,
} from "./notifyBubble";
import "./notices.css";

/** The bubble and its panel sit above the chat box (515) and dial (520) so they can be dragged anywhere. */
const BUBBLE_Z = 540;

function clock(timestamp: number, now = Date.now()): string {
  const d = new Date(timestamp);
  const sameDay = new Date(now).toDateString() === d.toDateString();
  return sameDay
    ? d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function GenesisNotificationCenter() {
  const { state, dismissNotification } = useGenesis();
  // A full-screen workspace on a phone is covered the same way: measured,
  // an "I read that" toast at the top lay over the Browser's title bar and
  // swallowed the tap on "◎ Chat".
  const surface = useSurface();
  const chatOwnsScreen = surface.chatOwnsScreen || surface.workspaceOwnsScreen;
  const provider = NotificationProvider.getInstance();

  const [history, setHistory] = useState<NotificationRecord[]>(() => provider.history());
  const [prefs, setPrefs] = useState<BubblePrefs>(() => getBubblePrefs());
  const [open, setOpen] = useState(false);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window === "undefined" ? 390 : window.innerWidth,
    h: typeof window === "undefined" ? 844 : window.innerHeight,
  }));
  const gesture = useRef<{
    id: number;
    x0: number;
    y0: number;
    bx: number;
    by: number;
    moved: boolean;
    longFired: boolean;
    timer: number | null;
  } | null>(null);

  /*
   * Every notification the app raises is recorded in the real NotificationProvider history
   * (silent, so no toast is thrown over the scene), then dismissed from the transient feed.
   * When the conversation owns a phone screen the same path applies and the bubble returns
   * null below, so nothing is toasted over the transcript; the list stays in Notifications.
   */
  useEffect(() => {
    if (state.notifications.length === 0) return;
    const recorded = new Set(provider.history().map((record) => record.id));
    for (const notification of state.notifications) {
      if (!recorded.has(notification.id)) {
        provider.notify({
          type: "info",
          title: notification.title,
          body: notification.description,
          silent: true,
          tag: `toast:${notification.id}`,
        });
      }
      dismissNotification(notification.id);
    }
  }, [state.notifications, dismissNotification, provider]);

  useEffect(() => provider.subscribeHistory(setHistory), [provider]);
  useEffect(() => subscribeBubble(() => setPrefs(getBubblePrefs())), []);

  useEffect(() => {
    const measure = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  // Hidden bubble comes back by itself when a new notification arrives, with the new count on its corner.
  useEffect(() => {
    if (hasNewSinceHidden(prefs, history)) {
      showBubble();
      setOpen(false);
    }
  }, [prefs, history]);

  // Leaving a full-screen chat / workspace closes the list; the bubble is hidden there.
  useEffect(() => {
    if (chatOwnsScreen) setOpen(false);
  }, [chatOwnsScreen]);

  if (chatOwnsScreen) return null;
  if (typeof document === "undefined") return null;
  if (prefs.hidden) return null;

  const base = prefs.x !== undefined && prefs.y !== undefined ? { x: prefs.x, y: prefs.y } : defaultBubble(viewport.w, viewport.h);
  const resting = clampBubble(base.x, base.y, viewport.w, viewport.h);
  const at = drag ?? resting;
  const unread = history.filter(isUnread).length;
  const maxH = Math.min(Math.round(viewport.h * 0.46), 360);
  const panelW = Math.min(300, viewport.w - BUBBLE_SIZE - 28);
  const place = panelPlacement(at, viewport.w, viewport.h, panelW, maxH);
  const newestFirst = [...history].reverse();

  const clearGesture = () => {
    const g = gesture.current;
    if (g?.timer) window.clearTimeout(g.timer);
    gesture.current = null;
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic pointer */
    }
    clearGesture();
    gesture.current = {
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      bx: resting.x,
      by: resting.y,
      moved: false,
      longFired: false,
      timer: window.setTimeout(() => {
        const g = gesture.current;
        if (!g || g.moved || g.longFired) return;
        g.longFired = true;
        g.timer = null;
        gesture.current = null;
        setDrag(null);
        setOpen(false);
        hideBubble();
      }, LONG_PRESS_MS),
    };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    if (!g.moved && Math.hypot(dx, dy) > DRAG_SLOP) {
      g.moved = true;
      if (g.timer) {
        window.clearTimeout(g.timer);
        g.timer = null;
      }
    }
    if (g.moved) setDrag(clampBubble(g.bx + dx, g.by + dy, viewport.w, viewport.h));
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    if (g.timer) window.clearTimeout(g.timer);
    gesture.current = null;
    if (g.moved) {
      const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
      const p = clampBubble(g.bx + dx, g.by + dy, viewport.w, viewport.h);
      setDrag(null);
      moveBubble(p.x, p.y);
    } else if (!g.longFired) {
      setDrag(null);
      setOpen((v) => !v);
    }
  };

  const onPointerCancel = () => {
    clearGesture();
    setDrag(null);
  };

  return createPortal(
    <>
      <button
        type="button"
        className="nt-bubble"
        data-notify-bubble
        data-open={open ? "true" : undefined}
        data-dragging={drag ? "true" : undefined}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}. Tap to open, hold to hide, drag to move.`}
        aria-expanded={open}
        style={{ left: at.x, top: at.y, zIndex: BUBBLE_Z }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setOpen((v) => !v);
          }
        }}
        onContextMenu={(e) => e.preventDefault()}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9a6 6 0 0 1 12 0c0 4 1.4 5.6 2 6.4H4c.6-.8 2-2.4 2-6.4Z" />
          <path d="M10 19a2.2 2.2 0 0 0 4 0" />
        </svg>
        {unread > 0 ? <span className="nt-badge" data-notify-count>{badgeText(unread)}</span> : null}
      </button>

      {open ? (
        <aside
          className="nt-panel"
          data-notify-panel
          data-side={place.side}
          aria-label="Notifications"
          style={{ left: place.left, top: place.top, width: panelW, maxHeight: maxH, zIndex: BUBBLE_Z }}
        >
          <header className="nt-panel-head">
            <b>Notifications</b>
            <span className="nt-panel-count" data-notify-unread={unread}>
              {unread ? `${unread} unread` : history.length ? `${history.length} kept` : "empty"}
            </span>
            {unread ? (
              <button type="button" data-notify-read-all onClick={() => provider.markAllRead()}>Mark all read</button>
            ) : null}
            <button type="button" className="nt-panel-close" aria-label="Close notifications" onClick={() => setOpen(false)}>×</button>
          </header>
          <div className="nt-list" role="list">
            {newestFirst.length === 0 ? (
              <p className="nt-empty">No notifications yet.</p>
            ) : (
              newestFirst.map((record) => (
                <div className="nt-row" role="listitem" key={record.id} data-unread={isUnread(record) ? "true" : undefined} data-notify-record={record.id}>
                  <button
                    type="button"
                    className="nt-open"
                    onClick={() => {
                      provider.open(record.id);
                      setOpen(false);
                    }}
                  >
                    <b>{record.title}</b>
                    {record.body ? <span>{record.body}</span> : null}
                    <time dateTime={new Date(record.timestamp).toISOString()}>{clock(record.timestamp)}</time>
                  </button>
                  <button type="button" className="nt-drop" aria-label={`Dismiss ${record.title}`} onClick={() => provider.dismiss(record.id)}>×</button>
                </div>
              ))
            )}
          </div>
        </aside>
      ) : null}
    </>,
    document.body,
  );
}

export function NoticeCard({ n, entry, leaving, onLeave, onMinimize }: { n: Notice; entry: NoteEntry; leaving: boolean; onLeave: (id: string) => void; onMinimize: (id: string) => void }) {
  const [open, setOpen] = useState(false), [held, setHeld] = useState(false), [dx, setDx] = useState(0);
  const stay = stayMs(n), tone = toneOf(n), long = (n.body?.length ?? 0) > 90 || !!n.conversationId;
  // Someone reading it (open, touched, or under the pointer) is not interrupted by it leaving.
  useEffect(() => {
    if (stay === null || open || held || leaving) return;
    const t = window.setTimeout(() => onLeave(n.id), stay);
    return () => window.clearTimeout(t);
  }, [stay, open, held, leaving, n.id, onLeave]);
  const swipe = (e: ReactPointerEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    const x0 = e.clientX, el = e.currentTarget as HTMLElement;
    setHeld(true);
    try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    const move = (ev: PointerEvent) => setDx(ev.clientX - x0), end = (ev: PointerEvent) => {
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", end); el.removeEventListener("pointercancel", end);
      setHeld(false);
      const d = ev.clientX - x0;
      if (Math.abs(d) > 90) return onLeave(n.id);
      setDx(0);
      if (Math.abs(d) < 6 && ev.type === "pointerup") setOpen((x) => !x);
    };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
  };
  return (
    <article className="nt" data-notice-card data-entry={entry} data-tone={tone} data-open={open} data-leaving={leaving || undefined} data-priority={n.priority} role={tone === "danger" ? "alert" : "status"} style={{ "--dx": `${dx}px` } as CSSProperties} onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}>
      <NoticeMotif entry={entry} />
      <div className="nt-body" onPointerDown={swipe}>
        <b>{n.title}</b>
        {n.body ? <p>{n.body}</p> : null}
      </div>
      <div className="nt-keys">
        {long ? <button type="button" aria-expanded={open} aria-label={open ? "Show less" : "Show all"} onClick={() => setOpen((x) => !x)}><Key d={open ? "M3 9l4-4 4 4" : "M3 5l4 4 4-4"} /></button> : null}
        <button type="button" aria-label="Keep for later" onClick={() => onMinimize(n.id)}><Key d="M3 10h8" /></button>
        <button type="button" aria-label={`Dismiss ${n.title}`} onClick={() => onLeave(n.id)}><Key d="M3.5 3.5l7 7M10.5 3.5l-7 7" /></button>
      </div>
      {open && n.conversationId ? <button type="button" className="nt-go" onClick={() => { NotificationProvider.getInstance().open(n.id); onLeave(n.id); }}>Open the conversation</button> : null}
    </article>
  );
}
const Key = ({ d }: { d: string }) => <svg viewBox="0 0 14 14" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;

/** The part of the arrival a box cannot do by itself: a waterline, two leaves, petals, facets, a trace, a pen line. */
function NoticeMotif({ entry }: { entry: NoteEntry }) {
  if (entry === "echo") return <span className="nt-fx" aria-hidden><i /><i /><i /></span>;
  if (entry === "surface") return <svg className="nt-fx" viewBox="0 0 300 20" preserveAspectRatio="none" aria-hidden><path d="M0 10Q19 0 38 10T75 10T113 10T150 10T188 10T225 10T263 10T300 10V20H0Z" /></svg>;
  if (entry === "unfold") return <span className="nt-fx" aria-hidden><i /><i /></span>;
  if (entry === "bloom") return <span className="nt-fx" aria-hidden>{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} style={{ "--i": i } as CSSProperties} />)}</span>;
  if (entry === "assemble") return <span className="nt-fx" aria-hidden>{[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ "--i": i } as CSSProperties} />)}</span>;
  if (entry === "trace") return <svg className="nt-fx" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden><path d="M100 50V99H1V1H100V50" /><path d="M100 50H130" /></svg>;
  if (entry === "unfurl") return <span className="nt-fx" aria-hidden>{[0, 1, 2, 3, 4, 5, 6].map((i) => <i key={i} style={{ "--i": i } as CSSProperties} />)}</span>;
  if (entry === "caption") return <span className="nt-fx" aria-hidden><i /></span>;
  if (entry === "refract") return <span className="nt-fx" aria-hidden><i /><i /><i /></span>;
  if (entry === "spray") return <span className="nt-fx" aria-hidden>{[0, 1, 2, 3, 4, 5, 6].map((i) => <i key={i} style={{ "--i": i } as CSSProperties} />)}</span>;
  if (entry === "decode") return <span className="nt-fx" aria-hidden>{["01λ{};=", "∑x+=1;/", "<θ>()0f", "π[i]^=1", "if(t)&&", "Δ=b-a;#", "0x4c45~", "let n=9"].map((s, i) => <i key={i} style={{ "--i": i } as CSSProperties}>{s}</i>)}</span>;
  if (entry === "draw") return <svg className="nt-fx" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden><path d="M2 5C30 1 70 6 98 3C100 30 97 70 99 96C70 99 30 95 1 98C3 70 0 30 3 2" /></svg>;
  return null;
}
