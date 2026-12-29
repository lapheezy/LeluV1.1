import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";

/**
 * Live Neko picture + input for phones where WebRTC media cannot cross the
 * network. The server streams newest 960x540 JPEG frames from Neko's X display
 * at /neko/stream.mjpeg (fallback: /neko/frame.jpg polling).
 *
 * Neko v3 sends its own input over the WebRTC data channel, which is not
 * available here. This view therefore puts a real input layer over the frame:
 * taps/drags/scroll map to Neko's 1280x720 screen and go to /api/neko/input,
 * where the server's XTest bridge delivers real pointer and key events to
 * Neko's Chromium. The keyboard field sends text and clears itself at once:
 * LÉLU never stores or reads what was typed.
 */
const SCREEN_W = 1280;
const SCREEN_H = 720;

type InputPayload = Record<string, unknown>;

async function postInput(payload: InputPayload): Promise<boolean> {
  try {
    const response = await fetch("/api/neko/input", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return response.ok;
  } catch {
    return false;
  }
}

function mapPoint(clientX: number, clientY: number, node: HTMLElement | null): { x: number; y: number } | null {
  if (!node) return null;
  const rect = node.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  // On a phone the frame fills the panel with object-fit: cover (the sign-in
  // form is centred, so the sides crop instead of leaving tall black bars);
  // desktop keeps contain. The tap map must use the same fit as the CSS.
  const cover = typeof window !== "undefined" && window.matchMedia("(max-width: 720px)").matches;
  const scale = cover
    ? Math.max(rect.width / SCREEN_W, rect.height / SCREEN_H)
    : Math.min(rect.width / SCREEN_W, rect.height / SCREEN_H);
  const drawW = SCREEN_W * scale;
  const drawH = SCREEN_H * scale;
  const offX = (rect.width - drawW) / 2;
  const offY = (rect.height - drawH) / 2;
  const px = (clientX - rect.left - offX) / scale;
  const py = (clientY - rect.top - offY) / scale;
  if (px < 0 || py < 0 || px >= SCREEN_W || py >= SCREEN_H) return null;
  return { x: Math.round(px), y: Math.round(py) };
}

interface NekoFrameViewProps {
  children?: ReactNode;
}

export default function NekoFrameView({ children }: NekoFrameViewProps) {
  const [streamOk, setStreamOk] = useState(true);
  const [tick, setTick] = useState(() => Date.now());
  const [started] = useState(() => Date.now());
  const [status, setStatus] = useState("");
  const frameRef = useRef<HTMLImageElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ id: number; x: number; y: number; lastMove: number } | null>(null);
  const fieldRef = useRef<HTMLInputElement | null>(null);
  const statusTimer = useRef<number | null>(null);

  // MJPEG stream if the browser supports it; otherwise poll the newest JPEG.
  useEffect(() => {
    if (streamOk) return;
    const id = window.setInterval(() => setTick(Date.now()), 90);
    return () => window.clearInterval(id);
  }, [streamOk]);

  const flashStatus = useCallback((text: string) => {
    setStatus(text);
    if (statusTimer.current) window.clearTimeout(statusTimer.current);
    statusTimer.current = window.setTimeout(() => setStatus(""), 1400);
  }, []);

  useEffect(() => () => {
    if (statusTimer.current) window.clearTimeout(statusTimer.current);
  }, []);

  // Wheel must be non-passive so the phone page does not scroll instead of Neko.
  useEffect(() => {
    const node = surfaceRef.current;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const pt = mapPoint(event.clientX, event.clientY, node);
      if (!pt) return;
      void postInput({ type: "scroll", x: pt.x, y: pt.y, deltaY: event.deltaY, deltaX: event.deltaX });
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const pt = mapPoint(event.clientX, event.clientY, surfaceRef.current);
    if (!pt) return;
    event.preventDefault();
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not supported */ }
    dragRef.current = { id: event.pointerId, x: pt.x, y: pt.y, lastMove: 0 };
    void postInput({ type: "down", x: pt.x, y: pt.y, button: 1 });
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    const pt = mapPoint(event.clientX, event.clientY, surfaceRef.current);
    if (!pt) return;
    const now = performance.now();
    if (pt.x === drag.x && pt.y === drag.y) return;
    drag.x = pt.x;
    drag.y = pt.y;
    if (now - drag.lastMove < 33) return;
    drag.lastMove = now;
    void postInput({ type: "move", x: pt.x, y: pt.y });
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    dragRef.current = null;
    const pt = mapPoint(event.clientX, event.clientY, surfaceRef.current);
    if (pt) void postInput({ type: "move", x: pt.x, y: pt.y }).then(() => postInput({ type: "up", button: 1 }));
    else void postInput({ type: "up", button: 1 });
  };

  const sendText = async (text: string) => {
    if (!text) return;
    const ok = await postInput({ type: "type", text: text.slice(0, 512) });
    flashStatus(ok ? "Sent to Neko" : "Neko input unavailable");
  };

  const submitText = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const field = fieldRef.current;
    if (!field) return;
    const text = field.value;
    // Card rule: the field is cleared before anything else happens; LÉLU keeps nothing.
    field.value = "";
    if (!text) return;
    void sendText(text);
  };

  const sendKey = async (key: string) => {
    const ok = await postInput({ type: "key", key });
    flashStatus(ok ? "Sent to Neko" : "Neko input unavailable");
  };

  const pasteFromPhone = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (fieldRef.current) fieldRef.current.value = "";
      if (text) await sendText(text);
    } catch {
      fieldRef.current?.focus();
      flashStatus("Long-press the field and choose Paste");
    }
  };

  const frameSrc = streamOk
    ? `/neko/stream.mjpeg?t=${started}`
    : `/neko/frame.jpg?t=${tick}`;

  return (
    <>
      <div className="lbr-neko-live-wrap">
        {children}
        <img
          ref={frameRef}
          key={streamOk ? "stream" : "poll"}
          className="lbr-neko-frame"
          src={frameSrc}
          alt="Neko live desktop (frame fallback)"
          data-neko-frame={streamOk ? "fallback-stream" : "fallback"}
          draggable={false}
          onError={() => setStreamOk(false)}
        />
        <div
          ref={surfaceRef}
          className="lbr-neko-input"
          data-neko-input="overlay"
          role="application"
          aria-label="Neko screen: tap to click, drag to move, scroll to scroll"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        />
      </div>
      <form className="lbr-neko-keys" data-neko-keyboard onSubmit={submitText}>
        <input
          ref={fieldRef}
          className="lbr-neko-text"
          type="text"
          name="neko-text"
          aria-label="Type into Neko"
          placeholder="Type here for Neko…"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="send"
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <button type="submit" className="lbr-neko-key" data-neko-send aria-label="Send text to Neko">Send</button>
        <button type="button" className="lbr-neko-key" aria-label="Enter" onClick={() => void sendKey("Enter")}>⏎</button>
        <button type="button" className="lbr-neko-key" aria-label="Tab" onClick={() => void sendKey("Tab")}>Tab</button>
        <button type="button" className="lbr-neko-key" aria-label="Backspace" onClick={() => void sendKey("Backspace")}>⌫</button>
        <button type="button" className="lbr-neko-key" aria-label="Paste from clipboard" onClick={() => void pasteFromPhone()}>Paste</button>
        <span className="lbr-neko-status" role="status" data-neko-input-status>{status}</span>
      </form>
    </>
  );
}
