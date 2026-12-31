/**
 * ==========================================================
 * LÉLUVERSE
 * GENESIS NOTIFICATION CENTER
 *
 * Phase 6.
 *
 * `state.notifications` and `notify()` have existed since
 * before this pass (GenesisCore.tsx) and GenesisChat already
 * calls `notify("Lélu Error", ...)` on failure — but nothing
 * ever rendered the array. Notifications accumulated silently
 * and were invisible to the user. This component is the
 * missing read side, plus `dismissNotification()` (added this
 * pass) so the list doesn't grow forever.
 *
 * What may be on screen, in which order and for how long is
 * decided by NoticeStack from the event itself; how a notice
 * arrives, looks and leaves is the environment's (Mission 47.1).
 * A burst never tiles the screen; what does not fit waits, and
 * every notice is kept in the history. Whether one may appear
 * at all is still PresenceCore's decision (GenesisCore), and
 * nothing is thrown over a conversation on a phone.
 * ==========================================================
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { useGenesis } from "./GenesisCore";
import { layer } from "../../../core/ui/Layers";
import { useWorkspace } from "./useWorkspace";
import { useSurface } from "./surface/useSurface";
import NotificationProvider from "../../../core/notifications/NotificationProvider";
import { noticeOf, stackNotices, stayMs, toneOf, type Notice } from "../../../core/notifications/NoticeStack";
import type { NoteEntry } from "../../../core/environment/EnvironmentSchema";
import useEnvironment from "./environment/useEnvironment";
import "./notices.css";

const LEAVE_MS = 420;

/**
 * Height of the chat header band on a compact layout, plus a gap.
 *
 * Measured: the header occupies the top 49px and carries the LÉLU menu
 * control at its right edge.
 */
const COMPACT_HEADER_CLEARANCE = 64;

/** On a phone the row under the header belongs to Eagle Eye, whose text grows and shrinks: a notice starts below it. */
function useClearTop(on: boolean): number {
  const [top, setTop] = useState(COMPACT_HEADER_CLEARANCE);
  useLayoutEffect(() => {
    if (!on) return;
    const bars = [...document.querySelectorAll<HTMLElement>('[data-testid="eagle-eye-readout"], [data-testid="eagle-eye-filter"]')];
    const measure = () => setTop(Math.min(window.innerHeight * .34, Math.max(COMPACT_HEADER_CLEARANCE, ...bars.map((b) => { const r = b.getBoundingClientRect(); return r.height > 0 ? r.bottom + 10 : 0; }))));
    measure();
    const watch = new ResizeObserver(measure);
    bars.forEach((b) => watch.observe(b));
    return () => watch.disconnect();
  }, [on]);
  return top;
}

export default function GenesisNotificationCenter() {
  const { state, dismissNotification } = useGenesis();
  const workspace = useWorkspace();
  // A full-screen workspace on a phone is covered the same way: measured,
  // an "I read that" toast at the top lay over the Browser's title bar and
  // swallowed the tap on "◎ Chat".
  const surface = useSurface();
  const chatOwnsScreen = surface.chatOwnsScreen || surface.workspaceOwnsScreen;
  const environment = useEnvironment().shown;
  const [minimized, setMinimized] = useState<ReadonlySet<string>>(new Set());
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set());
  const [tray, setTray] = useState(false);
  const leave = useCallback((id: string) => {
    // Everything that was on screen can be found again: callers that used notify() directly are recorded here.
    const provider = NotificationProvider.getInstance(), t = notices.current.find((x) => x.id === id);
    if (t && !provider.history().some((r) => r.id === id)) provider.notify({ type: t.type, title: t.title, body: t.body, silent: true, tag: `toast:${id}` });
    setLeaving((s) => new Set(s).add(id));
    window.setTimeout(() => { dismissNotification(id); setLeaving((s) => { const n = new Set(s); n.delete(id); return n; }); setMinimized((s) => { const n = new Set(s); n.delete(id); return n; }); }, LEAVE_MS);
  }, [dismissNotification]);
  const notices = useRef<Notice[]>([]);

  /*
   * While the conversation is the whole phone screen, nothing is thrown
   * over it: each notification goes to the Chats panel's NOTIFICATIONS
   * (the NotificationProvider history) instead of a toast across the
   * transcript. Ones that came from the provider are already there; the
   * direct notify() calls (errors, voice) are recorded there now.
   */
  useEffect(() => {
    if (!chatOwnsScreen || state.notifications.length === 0) return;
    const provider = NotificationProvider.getInstance();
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
  }, [chatOwnsScreen, state.notifications, dismissNotification]);

  const top = useClearTop(workspace.compact && !chatOwnsScreen && state.notifications.length > 0);

  if (chatOwnsScreen) return null;

  const records = new Map(state.notifications.length ? NotificationProvider.getInstance().history().map((r) => [r.id, r]) : []);
  notices.current = state.notifications.map((t) => noticeOf(t, records.get(t.id), t.created));
  const { shown, waiting, minimized: small } = stackNotices(notices.current, minimized, workspace.compact ? 2 : 4);
  const aside = [...small, ...waiting], entry: NoteEntry = environment?.notifications.entry ?? "rise", bottom = environment?.notifications.place === "bottom";
  if (!state.notifications.length) return null;

  return (
    <div
      data-lelu-notifications
      data-place={bottom ? "bottom" : "top"}
      style={{
        position: "absolute",
        // On a phone this stack is 340px wide against a 390px viewport, so
        // at top:16 it ran straight through the chat header and swallowed
        // taps meant for the LÉLU menu control — measured with
        // elementFromPoint. A notification must never cover the
        // navigation it is announcing, so on compact widths it starts below
        // the header instead; at the bottom it stays above the chat box.
        ...(bottom ? { bottom: workspace.compact ? 290 : 110 } : { top: workspace.compact ? top : 16 }),
        right: 16,
        display: "flex",
        flexDirection: "column",
        gap: 10,
        alignItems: "flex-end",
        pointerEvents: "none",
        // Transient cognition surfaces belong on the notification
        // layer, which sits above panels and below overlays and modals.
        zIndex: layer("notification"),
        width: "min(90vw, 350px)",
      }}
    >
      {shown.map((n) => <NoticeCard key={n.id} n={n} entry={entry} leaving={leaving.has(n.id)} onLeave={leave} onMinimize={(id) => setMinimized((s) => new Set(s).add(id))} />)}
      {aside.length ? (
        <button type="button" className="nt-aside" data-notice-tray aria-expanded={tray} onClick={() => setTray((x) => !x)}>
          {small.length ? `${small.length} kept` : ""}{small.length && waiting.length ? ", " : ""}{waiting.length ? `${waiting.length} waiting` : ""}
        </button>
      ) : null}
      {tray && aside.length ? (
        <div className="nt-tray">
          {aside.map((n) => <button key={n.id} type="button" onClick={() => { setMinimized((s) => { const m = new Set(s); m.delete(n.id); if (waiting.includes(n)) shown.slice(-1).forEach((x) => m.add(x.id)); return m; }); setTray(false); }}><b>{n.title}</b>{n.body ? <span>{n.body}</span> : null}</button>)}
          <button type="button" onClick={() => { notices.current.forEach((n) => leave(n.id)); setTray(false); }}>Dismiss all</button>
        </div>
      ) : null}
    </div>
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
