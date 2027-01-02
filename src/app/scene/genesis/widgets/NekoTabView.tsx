import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import NekoLive from "../neko/NekoLive";

/** Neko's screen, and the strip of it that is Chromium's own tab and address bar. */
const SCREEN = { width: 1280, height: 720, chrome: 87 };
const PAGE_HEIGHT = SCREEN.height - SCREEN.chrome;

interface NekoTabViewProps {
  tab: string;
  url: string;
  /** Put this tab on Neko's screen. */
  onBringForward: () => void;
  /** Only the whole page, small. Taps belong to the card around it. */
  mini?: boolean;
  /** Keep the typing field behind a button, where height is short. */
  tuckTyping?: boolean;
  /** Shown in the miniature when this Neko publishes no pictures. */
  instead?: ReactNode;
}

async function send(payload: Record<string, unknown>): Promise<boolean> {
  return fetch("/api/neko/input", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
    .then((response) => response.ok)
    .catch(() => false);
}

/**
 * One tab of the live Neko browser, inside a widget.
 *
 * Neko has one screen: the tab on it moves and takes taps, scrolling and typing.
 * The others show the last real picture Neko took of them, say so, and come to
 * the front with a tap. Typed text goes straight to Neko and is not kept.
 */
export default function NekoTabView({ tab, url, onBringForward, mini = false, tuckTyping = false, instead = null }: NekoTabViewProps) {
  const [typing, setTyping] = useState(false);
  const [picture, setPicture] = useState<string | null>(null);
  const [state, setState] = useState<"waiting" | "live" | "last-picture" | "no-pictures">("waiting");
  const surface = useRef<HTMLDivElement | null>(null);
  const press = useRef<{ x: number; y: number; scrolled: boolean } | null>(null);
  const live = state === "live";

  useEffect(() => {
    let stopped = false;
    let misses = 0;
    let current = "";
    // The server stamps every picture with Neko's frame time. A page that sits still keeps
    // the same stamp, and swapping the same picture again would only repaint the widget.
    let shownAt = "";
    let timer = 0;
    const next = async () => {
      let wait = 1500;
      try {
        const response = await fetch(`/api/neko/tabs?frame=${encodeURIComponent(tab)}`, { signal: AbortSignal.timeout(6000) });
        if (stopped) return;
        if (response.ok) {
          const moving = response.headers.get("X-Neko-Tab-State") === "live";
          const stamp = response.headers.get("X-Neko-Frame-At") ?? "";
          if (!current || !stamp || stamp !== shownAt) {
            const blob = URL.createObjectURL(await response.blob());
            if (stopped) return URL.revokeObjectURL(blob);
            shownAt = stamp;
            setPicture(blob);
            if (current) URL.revokeObjectURL(current);
            current = blob;
          } else {
            // Same picture: let the reply go so the connection is free for the next poll.
            try { void response.body?.cancel(); } catch { /* already read or closed */ }
          }
          misses = 0;
          setState(moving ? "live" : "last-picture");
          // A miniature needs to be current, not fluent: the large view has the full rate.
          wait = mini ? 1500 : moving ? 220 : 2500;
        } else if ((misses += 1) >= 4 && !current) {
          // This Neko publishes no pictures: use its own streaming client instead.
          setState("no-pictures");
          return;
        }
      } catch { /* the next round tries again */ }
      if (!stopped) timer = window.setTimeout(() => void next(), wait);
    };
    void next();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      if (current) URL.revokeObjectURL(current);
    };
  }, [tab, url, mini]);

  const pointOnNeko = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const box = surface.current?.getBoundingClientRect();
    if (!box?.width) return null;
    const scale = box.width / SCREEN.width;
    const y = (clientY - box.top) / scale;
    return y > PAGE_HEIGHT ? null : { x: Math.round((clientX - box.left) / scale), y: Math.round(y + SCREEN.chrome) };
  };

  // React listens to wheel passively; the card must not scroll while the page inside does.
  useEffect(() => {
    const node = surface.current;
    if (!node || !live || mini) return;
    const onWheel = (event: WheelEvent) => {
      const at = pointOnNeko(event.clientX, event.clientY);
      if (!at) return;
      event.preventDefault();
      void send({ type: "scroll", ...at, deltaY: event.deltaY, deltaX: event.deltaX });
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, [live, mini]);

  function down(event: ReactPointerEvent<HTMLDivElement>) {
    if (!live) return;
    press.current = { x: event.clientX, y: event.clientY, scrolled: false };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }
  function move(event: ReactPointerEvent<HTMLDivElement>) {
    const start = press.current;
    if (!start || !live || event.pointerType === "mouse") return;
    const distance = start.y - event.clientY;
    if (Math.abs(distance) < 14) return;
    const at = pointOnNeko(event.clientX, event.clientY);
    press.current = { x: event.clientX, y: event.clientY, scrolled: true };
    if (at) void send({ type: "scroll", ...at, deltaY: distance * 3, deltaX: 0 });
  }
  function up(event: ReactPointerEvent<HTMLDivElement>) {
    const start = press.current;
    press.current = null;
    if (!live) return onBringForward();
    if (!start || start.scrolled) return;
    const at = pointOnNeko(event.clientX, event.clientY);
    if (at) void send({ type: "click", ...at, button: 1 });
  }

  function type(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const field = event.currentTarget.elements.namedItem("text") as HTMLInputElement;
    const text = field.value;
    field.value = "";
    void (async () => {
      if (text) await send({ type: "type", text });
      await send({ type: "key", key: "Enter" });
    })();
  }

  if (mini) {
    return state === "no-pictures" ? instead : (
      <div className="wg-mini-page" data-neko-tab={tab} data-neko-tab-state={state} data-page-miniature>
        {picture ? <img src={picture} alt={`Neko showing ${url}`} draggable={false} data-neko-tab-picture /> : <p className="wg-neko-wait">Neko is opening the page…</p>}
      </div>
    );
  }
  if (state === "no-pictures") return <NekoLive url={url} height="100%" surface={`widget:${tab}`} fixedSize navigate={false} />;
  return (
    <div className="wg-neko" data-neko-tab={tab} data-neko-tab-state={state}>
      <div
        ref={surface}
        className="wg-neko-screen"
        role="application"
        aria-label={live ? "Live page: tap to click, drag or scroll to move" : "Last picture of this page: tap to make it live"}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => { press.current = null; }}
      >
        {picture ? <img src={picture} alt={`Neko showing ${url}`} draggable={false} data-neko-tab-picture /> : <p className="wg-neko-wait">Neko is opening the page…</p>}
        {state === "last-picture" ? <span className="wg-neko-tap">Tap to go live</span> : null}
      </div>
      {live && tuckTyping ? <button type="button" className="wg-neko-keys" aria-expanded={typing} onClick={() => setTyping((open) => !open)}>{typing ? "Hide typing" : "Type"}</button> : null}
      {live && (typing || !tuckTyping) ? (
        <form className="wg-neko-type" onSubmit={type}>
          <input name="text" aria-label="Type into this page" placeholder="Type into the page" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="send" />
          <button type="submit">Enter</button>
        </form>
      ) : null}
    </div>
  );
}
