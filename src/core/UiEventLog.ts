/**
 * Tiny phone-side UI event log. Batches one JSON line per event every 2 s
 * to POST /api/ui-log. Never blocks a tap; never sends message text, audio,
 * or secrets — only label/route/error metadata and viewport size.
 */
type UiEvent = {
  type: string;
  label?: string;
  route?: string;
  from?: string;
  to?: string;
  ms?: number;
  component?: string;
  error?: string;
  ts?: string;
  vw?: number;
  vh?: number;
  dpr?: number;
};

let queue: UiEvent[] = [];
let started = false;
let lastRoute = "";
let lastRouteAt = 0;

function base(): Omit<UiEvent, "type"> {
  return {
    ts: new Date().toISOString(),
    vw: window.innerWidth,
    vh: window.innerHeight,
    dpr: Math.round(window.devicePixelRatio * 100) / 100,
  };
}

function routeNow(): string {
  return `${location.pathname}${location.search}${location.hash}`;
}

export function emitUiEvent(event: UiEvent): void {
  if (typeof window === "undefined") return;
  try {
    queue.push({ ...event, ...base() });
    if (queue.length >= 30) flushUiLog();
  } catch {
    /* logging must never break the app */
  }
}

function flushUiLog(): void {
  if (queue.length === 0) return;
  const batch = queue;
  queue = [];
  try {
    void fetch("/api/ui-log", {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events: batch }),
    }).catch(() => {
      /* log endpoint unreachable; drop quietly */
    });
  } catch {
    /* logging must never break the app */
  }
}

function checkRoute(): void {
  const to = routeNow();
  if (to === lastRoute) return;
  const from = lastRoute;
  const now = Date.now();
  const ms = lastRouteAt ? now - lastRouteAt : 0;
  lastRoute = to;
  lastRouteAt = now;
  emitUiEvent({ type: "route", from, to, ms });
}

function labelFor(el: Element): string {
  const aria = el.getAttribute("aria-label");
  if (aria && aria.trim()) return aria.trim().slice(0, 60);
  const text = (el.textContent || "").trim().replace(/\s+/g, " ");
  if (text) return text.slice(0, 60);
  const title = el.getAttribute("title");
  return title ? title.trim().slice(0, 60) : el.tagName.toLowerCase();
}

export function initUiEventLog(): void {
  if (started || typeof window === "undefined") return;
  started = true;
  lastRoute = routeNow();
  lastRouteAt = Date.now();
  emitUiEvent({ type: "route", from: "", to: lastRoute, ms: 0 });

  // Tap on any button, tab, option, link or thread row.
  document.addEventListener(
    "click",
    (ev) => {
      const target = ev.target instanceof Element ? ev.target : null;
      if (!target) return;
      const el = target.closest(
        'button,[role="tab"],[role="option"],[role="button"],a,[data-thread-id],[data-conversation-id],[class*="thread-row"],[class*="threadRow"]',
      );
      if (!el) return;
      if (el.closest("#lelu-boot")) return;
      emitUiEvent({ type: "tap", label: labelFor(el), route: routeNow() });
      // Route updates often happen after the click handler; check on the next tick.
      window.setTimeout(checkRoute, 0);
      window.setTimeout(checkRoute, 300);
    },
    true,
  );

  // Route changes via history API and back/forward.
  const wrap = (name: "pushState" | "replaceState") => {
    const original = history[name];
    if (typeof original !== "function") return;
    history[name] = function (this: History, ...args: Parameters<History["pushState"]>) {
      const out = original.apply(this, args);
      window.setTimeout(checkRoute, 0);
      return out;
    } as History["pushState"];
  };
  wrap("pushState");
  wrap("replaceState");
  window.addEventListener("popstate", checkRoute);
  window.addEventListener("hashchange", checkRoute);

  // Any uncaught error or rejected promise.
  window.addEventListener("error", (event) => {
    if (event.target && event.target !== window) return; // resource errors are not exceptions
    emitUiEvent({
      type: "error",
      component: "window",
      error: String(event.message || "Uncaught error").slice(0, 200),
      route: routeNow(),
    });
  });
  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason;
    emitUiEvent({
      type: "error",
      component: "promise",
      error: String(reason instanceof Error ? reason.message : reason).slice(0, 200),
      route: routeNow(),
    });
  });

  window.setInterval(flushUiLog, 2000);
  window.addEventListener("pagehide", flushUiLog);
}
