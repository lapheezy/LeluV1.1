/**
 * LÉLU Neko service bridge.
 *
 * Neko is a separate Docker/WebRTC service, not part of the Vite process.
 * This endpoint only verifies the configured public Neko web client and
 * intentionally never returns passwords or ICE/network secrets.
 */

import net from "node:net";
import { request as httpRequest } from "node:http";
import { appendFileSync, existsSync, readFileSync, renameSync, statSync } from "node:fs";
import { readHeadings, type PageHeading } from "./pageHeadings.ts";
import { createNekoTabs } from "./nekoTabs.ts";

interface ConnectLikeReq {
  method?: string;
  url?: string;
  originalUrl?: string;
  headers?: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
  on?: (event: string, cb: (chunk?: unknown) => void) => void;
}

interface ConnectLikeRes {
  statusCode?: number;
  headersSent?: boolean;
  setHeader: (name: string, value: string) => void;
  end: (body: string | Buffer) => void;
  write?: (chunk: string | Buffer) => boolean;
  flushHeaders?: () => void;
  destroyed?: boolean;
  writableEnded?: boolean;
}

type EnvReader = (key: string) => string | undefined;

const isLoopback = (req: ConnectLikeReq) => /^(::1|127\.|::ffff:127\.)/.test(req.socket?.remoteAddress ?? "");

function readBody(req: ConnectLikeReq): Promise<string> {
  return new Promise((resolve) => {
    let data = "";
    req.on?.("data", (c) => (data += String(c)));
    req.on?.("end", () => resolve(data));
  });
}

/**
 * Open a page in Neko's own Chromium through its DevTools endpoint (bound to this
 * machine only: NEKO_CDP_URL, default http://127.0.0.1:9222). This is how LÉLU's
 * Browser drives the live Neko session: the address she or the owner types opens there.
 */
// Navigations run one at a time. Two at once (React dev mode runs effects twice) each closed the other's
// new tab, leaving an empty New Tab: measured.
let navQueue: Promise<unknown> = Promise.resolve();
function queued<T>(job: () => Promise<T>): Promise<T> {
  const run = navQueue.then(job);
  navQueue = run.catch(() => undefined);
  return run;
}
/**
 * Widget tabs: real tabs of this same Chromium, one per widget view, so several
 * browser widgets never overwrite each other (or the Browser window's page).
 */
const nekoTabs = createNekoTabs();
function nekoNavigate(cdp: string, target: string): Promise<{ ok: boolean; detail: string }> {
  return queued(() => {
    nekoTabs.sharedPageIsInFront();
    return nekoNavigateNow(cdp, target);
  });
}
async function nekoNavigateNow(cdp: string, target: string): Promise<{ ok: boolean; detail: string }> {
  // A new tab per address, brought to the front; the previous tab LÉLU opened is closed.
  // (Page.navigate from Chromium's own new-tab page does not answer, measured.)
  const created = (await (await fetch(`${cdp}/json/new?${target}`, { method: "PUT", signal: AbortSignal.timeout(5000) })).json()) as { id?: string };
  if (!created?.id) return { ok: false, detail: "Neko's browser did not open the page" };
  await fetch(`${cdp}/json/activate/${created.id}`, { signal: AbortSignal.timeout(4000) }).catch(() => undefined);
  // Close every other page tab, not only the one remembered here: that memory is lost when the dev
  // server restarts, and tabs piled up (7 open, measured). One page at a time in her one shared browser.
  const tabs = (await (await fetch(`${cdp}/json/list`, { signal: AbortSignal.timeout(4000) })).json().catch(() => [])) as { id: string; type: string }[];
  await Promise.all(tabs.filter((t) => t.type === "page" && t.id !== created.id && !nekoTabs.owns(t.id)).map((t) => fetch(`${cdp}/json/close/${t.id}`, { signal: AbortSignal.timeout(4000) }).catch(() => undefined)));
  // Wait for the page to really load (a real title or URL, no chrome-error page).
  // The reply must say "opened" only after this succeeds.
  const deadline = Date.now() + 12000;
  let loaded = false;
  let title = "";
  let finalUrl = "";
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 500));
    type Target = { id?: string; type?: string; url?: string; title?: string };
    let list: Target[] = [];
    try {
      list = (await (await fetch(`${cdp}/json/list`, { signal: AbortSignal.timeout(3000) })).json()) as Target[];
    } catch { continue; }
    const page = list.find((t) => t.id === created.id) ?? list.find((t) => t.type === "page");
    title = page?.title ?? "";
    finalUrl = page?.url ?? "";
    if (/chrome-error:|^about:(blank|newtab)/i.test(finalUrl)) {
      return { ok: false, detail: "Neko's browser showed an error page" };
    }
    if (title && finalUrl && /^https?:/i.test(finalUrl)) { loaded = true; break; }
  }
  if (!loaded) return { ok: false, detail: "Neko's browser did not finish loading the page in time" };
  return { ok: true, detail: `opened in Neko: ${title}` };
}
interface CdpSnapshotResult {
  ok: boolean;
  url?: string;
  title?: string;
  text?: string;
  /** Headings of the page with their links and any "3 hrs ago" printed beside them. */
  headings?: PageHeading[];
  error?: string;
}

/**
 * Read the page Neko's Chromium currently shows through its DevTools endpoint.
 * Used to detect a sign-in wall in the Neko path and to confirm, after Heru signs
 * in himself, that the page is no longer a login screen. Never returns cookies.
 */
async function nekoInspectNow(cdp: string, tabId?: string): Promise<CdpSnapshotResult> {
  let targets: Array<{ id?: string; type?: string; url?: string; title?: string; webSocketDebuggerUrl?: string }> = [];
  try {
    const response = await fetch(`${cdp}/json/list`, { signal: AbortSignal.timeout(4000) });
    if (!response.ok) return { ok: false, error: `Neko DevTools returned HTTP ${response.status}` };
    targets = (await response.json()) as typeof targets;
  } catch (error) {
    return { ok: false, error: `Neko DevTools is not reachable: ${error instanceof Error ? error.message : String(error)}` };
  }
  const page = tabId
    ? targets.find((t) => t.id === tabId)
    : targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl && !nekoTabs.owns(t.id ?? "") && !/^(devtools|chrome|about):/i.test(t.url ?? ""));
  if (!page?.webSocketDebuggerUrl) return { ok: false, error: "Neko's browser has no open page to inspect" };

  const fallback = async (): Promise<CdpSnapshotResult> => {
    // Title and URL come from Neko's own target list (real Chromium state). The
    // page text is a best-effort server fetch of that exact URL, because some
    // Chromium builds ignore Runtime.evaluate on the page socket.
    let text = "";
    let headings: PageHeading[] | undefined;
    if (page.url && /^https?:/i.test(page.url)) {
      try {
        const response = await fetch(page.url, {
          signal: AbortSignal.timeout(4000),
          headers: { Accept: "text/html,application/xhtml+xml", "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/155 Safari/537.36" },
        });
        const html = await response.text();
        headings = readHeadings(html, page.url);
        text = html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 4000);
      } catch { /* no text; title still classifies a sign-in wall */ }
    }
    return { ok: Boolean(page.title || page.url), url: page.url ?? "", title: page.title ?? "", text, headings };
  };
  // A widget tab asks for the page's headlines, which only the HTML carries; Neko's own policy
  // refuses script evaluation anyway, so there is nothing to wait two seconds for.
  if (tabId) return fallback();

  const expression = "JSON.stringify({url:location.href,title:document.title,text:(document.body?.innerText||'').slice(0,4000)})";
  const read = new Promise<CdpSnapshotResult>((resolve) => {
    let settled = false;
    const done = (value: CdpSnapshotResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { socket.close(); } catch { /* closed */ }
      resolve(value);
    };
    const socket = new WebSocket(page.webSocketDebuggerUrl!);
    const timer = setTimeout(() => done({ ok: false, error: "Neko DevTools timed out" }), 2000);
    socket.addEventListener("open", () => {
      socket.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression, returnByValue: true } }));
    });
    socket.addEventListener("message", (event) => {
      try {
        const message = JSON.parse(String(event.data)) as { id?: number; result?: { result?: { value?: string } } };
        if (message.id !== 1) return;
        const raw = message.result?.result?.value;
        const parsed = raw ? (JSON.parse(raw) as { url?: string; title?: string; text?: string }) : null;
        if (!parsed) return done({ ok: false, error: "Neko's page returned no text" });
        done({ ok: true, url: parsed.url ?? page.url ?? "", title: parsed.title ?? "", text: parsed.text ?? "" });
      } catch (error) {
        done({ ok: false, error: error instanceof Error ? error.message : String(error) });
      }
    });
    socket.addEventListener("error", () => done({ ok: false, error: "Neko DevTools connection failed" }));
  });
  const result = await read;
  return result.ok ? result : fallback();
}

type Handler = (req: ConnectLikeReq, res: ConnectLikeRes, next: () => void) => void;

function sendJson(res: ConnectLikeRes, payload: unknown, status = 200): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

function configuredUrl(env: EnvReader): string {
  return (env("VITE_NEKO_URL") ?? env("NEKO_URL") ?? "").trim().replace(/\/$/, "");
}

/** Where the frame publisher writes Neko's newest picture. */
function frameFileOf(env: EnvReader): string {
  return env("NEKO_FRAME_FILE") || "/tmp/neko-frames/frame.jpg";
}

function validHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

interface ServerLike {
  prependListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

/**
 * Serve the Neko web client under /neko/ on LÉLU's own origin (HTTP + websocket
 * upgrade), so one public preview port is enough for the live view on a phone.
 * Neko's client JS derives its API and websocket base from location.pathname, so
 * serving it at /neko/ keeps its /api/ws and relative ./assets paths working.
 */
function attachNekoProxy(middlewares: { use: (path: string, handler: Handler) => void }, httpServer: ServerLike | undefined, env: EnvReader): void {
  const target = () => {
    const raw = env("NEKO_PROXY_TARGET") || "http://127.0.0.1:8080";
    try {
      const u = new URL(raw);
      return { host: u.hostname, port: Number(u.port || 80) };
    } catch {
      return { host: "127.0.0.1", port: 8080 };
    }
  };
  middlewares.use("/neko", (req, res, next) => {
    const original = req.originalUrl ?? req.url ?? "";
    const localPath = req.url ?? "";
    const frameFile = env("NEKO_FRAME_FILE") || "/tmp/neko-frames/frame.jpg";
    if (localPath === "/frame.jpg" || localPath.startsWith("/frame.jpg?")) {
      // Newest JPEG fallback captured from Neko's X display (already 960x540).
      try {
        const frame = readFileSync(frameFile);
        res.statusCode = 200;
        res.setHeader("Content-Type", "image/jpeg");
        res.setHeader("Cache-Control", "no-store, max-age=0");
        res.setHeader("X-Neko-Frame", "fallback");
        res.setHeader("Content-Length", String(frame.byteLength));
        res.end(frame);
      } catch {
        sendJson(res, { ok: false, error: "Neko frame fallback is not ready" }, 503);
      }
      return;
    }
    if (localPath === "/stream.mjpeg" || localPath.startsWith("/stream.mjpeg?")) {
      // Multipart MJPEG: push each new JPEG as soon as the publisher writes it.
      res.statusCode = 200;
      res.setHeader("Content-Type", "multipart/x-mixed-replace; boundary=neko_frame");
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Neko-Frame", "fallback-stream");
      res.flushHeaders?.();
      let lastKey = "";
      let closed = false;
      const stop = () => {
        closed = true;
        clearInterval(timer);
      };
      (req as unknown as { on?: (event: string, cb: () => void) => void }).on?.("close", stop);
      (req as unknown as { on?: (event: string, cb: () => void) => void }).on?.("aborted", stop);
      const timer = setInterval(() => {
        if (closed || res.destroyed || res.writableEnded) return stop();
        try {
          const info = statSync(frameFile);
          const key = `${info.ino}:${info.mtimeMs}:${info.size}`;
          if (key === lastKey) return;
          const jpeg = readFileSync(frameFile);
          if (!jpeg.length) return;
          lastKey = key;
          const head = `--neko_frame\r\nContent-Type: image/jpeg\r\nContent-Length: ${jpeg.byteLength}\r\n\r\n`;
          res.write?.(head);
          res.write?.(jpeg);
          res.write?.("\r\n");
        } catch {
          // stream starts once the first frame file exists
        }
      }, 15);
      return;
    }
    if (original === "/neko") {
      res.statusCode = 302;
      res.setHeader("Location", "/neko/");
      res.end("");
      return;
    }
    const t = target();
    let path = req.url || "/";
    if (!path.startsWith("/")) path = "/" + path;
    path = path.replace(/^\/{2,}/, "/");
    const headers: Record<string, string | string[] | undefined> = { ...(req.headers ?? {}), host: `${t.host}:${t.port}` };
    const proxyReq = httpRequest({ hostname: t.host, port: t.port, path, method: req.method, headers }, (proxyRes) => {
      res.statusCode = proxyRes.statusCode ?? 502;
      for (const [key, value] of Object.entries(proxyRes.headers)) {
        if (value !== undefined) res.setHeader(key, value as never);
      }
      proxyRes.pipe(res as never);
    });
    proxyReq.on("error", () => {
      if (!res.headersSent) sendJson(res, { ok: false, error: "Neko is not reachable" }, 502);
      else res.end?.("");
    });
    (req as unknown as { pipe?: (d: unknown) => void }).pipe?.(proxyReq);
    void next;
  });
  if (httpServer?.prependListener) {
    httpServer.prependListener("upgrade", (rawReq, rawSocket, head) => {
      const req = rawReq as ConnectLikeReq;
      const socket = rawSocket as net.Socket;
      const url = req.url ?? "";
      if (!url.startsWith("/neko")) return;
      const t = target();
      let path = url.slice("/neko".length) || "/";
      if (!path.startsWith("/")) path = "/" + path;
      path = path.replace(/^\/{2,}/, "/");
      const upstream = net.connect(t.port, t.host, () => {
        const lines: string[] = [];
        for (const [key, value] of Object.entries(req.headers ?? {})) {
          if (key.toLowerCase() === "host") continue;
          if (Array.isArray(value)) value.forEach((v) => lines.push(`${key}: ${v}`));
          else if (value !== undefined) lines.push(`${key}: ${value}`);
        }
        upstream.write(`${req.method || "GET"} ${path} HTTP/1.1\r\nHost: ${t.host}:${t.port}\r\n${lines.join("\r\n")}\r\n\r\n`);
        const extra = head as Buffer | undefined;
        if (extra && extra.length) upstream.write(extra);
        upstream.pipe(socket);
        socket.pipe(upstream);
      });
      upstream.on("error", () => socket.destroy());
      socket.on("error", () => upstream.destroy());
    });
  }
}

export function createNekoApi(env: EnvReader): {
  attach: (middlewares: { use: (path: string, handler: Handler) => void }, httpServer?: ServerLike) => void;
} {
  return {
    attach(middlewares, httpServer) {
      attachNekoProxy(middlewares, httpServer, env);
      // The client URL with the join credentials. With NEKO_PUBLIC_URL=/neko the
      // iframe joins through LÉLU's own origin (works on the phone preview port).
      // Phone UI event log: one JSON line per tap/route error, capped at 2 MB with rotation.
      middlewares.use("/api/ui-log", (req, res, next) => {
        const file = env("LELU_UI_LOG_FILE") || "/tmp/lelu-ui-log.jsonl";
        const method = req.method ?? "GET";
        if (method === "GET") {
          let lines: string[] = [];
          try {
            lines = readFileSync(file, "utf8").split("\n").filter(Boolean);
          } catch {
            lines = [];
          }
          const entries = lines.slice(-200).map((line) => { try { return JSON.parse(line) as unknown; } catch { return null; } }).filter((e) => e !== null);
          sendJson(res, { ok: true, count: entries.length, entries });
          return;
        }
        if (method === "POST") {
          void readBody(req).then((body) => {
            if (body.length > 64 * 1024) { sendJson(res, { ok: false, error: "log request is too large" }, 413); return; }
            let raw: unknown;
            try { raw = JSON.parse(body || "{}"); } catch { sendJson(res, { ok: false, error: "invalid JSON" }, 400); return; }
            const src = raw && typeof raw === "object" ? (raw as { events?: unknown }).events : undefined;
            const items: unknown[] = Array.isArray(src) ? src : Array.isArray(raw) ? raw : raw && typeof raw === "object" ? [raw] : [];
            const clean = items.slice(0, 100).map((item) => {
              const e = item as Record<string, unknown>;
              const o: Record<string, unknown> = {};
              const str = (k: string, max: number) => { if (typeof e[k] === "string" && e[k]) o[k] = (e[k] as string).slice(0, max); };
              str("type", 24); str("label", 60); str("route", 160); str("from", 160); str("to", 160);
              str("component", 80); str("error", 200); str("ts", 40);
              if (typeof e.ms === "number" && Number.isFinite(e.ms)) o.ms = Math.round(e.ms);
              for (const k of ["vw", "vh", "dpr"] as const) if (typeof e[k] === "number" && Number.isFinite(e[k])) o[k] = e[k];
              return o;
            }).filter((e) => Object.keys(e).length > 0);
            if (clean.length > 0) {
              try {
                if (existsSync(file) && statSync(file).size > 2 * 1024 * 1024) renameSync(file, `${file}.1`);
                appendFileSync(file, clean.map((e) => JSON.stringify(e)).join("\n") + "\n");
              } catch { /* log write failure must not break the app */ }
            }
            sendJson(res, { ok: true, count: clean.length });
          });
          return;
        }
        next();
      });

      middlewares.use("/api/neko/client", (req, res, next) => {
        if ((req.method ?? "GET") !== "GET") return next();
        const url = configuredUrl(env);
        if (!url) return sendJson(res, { configured: false }, 404);
        const pwd = env("NEKO_PASSWORD") ?? "";
        // Remote preview/phone clients get the join URL only when the operator
        // explicitly enables public join (LÉLU's own preview is already gated).
        const publicJoin = env("NEKO_ALLOW_PUBLIC_JOIN") === "true";
        const local = (isLoopback(req) || publicJoin) && pwd;
        const publicBase = (env("NEKO_PUBLIC_URL") ?? "").trim().replace(/\/$/, "");
        const base = publicBase || url;
        sendJson(res, { configured: true, url: local ? `${base}/?usr=lelu&pwd=${encodeURIComponent(pwd)}` : base, autoJoin: Boolean(local), frameFallback: env("NEKO_FRAME_FALLBACK") === "true" });
      });
      // Live public link held by the tunnel supervisor (deploy/neko/rootless/tunnel-supervisor.sh).
      // The supervisor writes the URL to a file; this endpoint returns it so the app page can show it.
      middlewares.use("/api/public-link", (req, res, next) => {
        if ((req.method ?? "GET") !== "GET") return next();
        const file = env("LELU_PUBLIC_LINK_FILE") || "/tmp/lelu-public-link.txt";
        try {
          const url = readFileSync(file, "utf8").trim().split(/\s+/)[0] ?? "";
          if (!/^https:\/\//.test(url)) return sendJson(res, { ok: false, url: "", detail: "No live link yet" }, 404);
          const updatedAt = statSync(file).mtime.toISOString();
          return sendJson(res, { ok: true, url, updatedAt });
        } catch {
          return sendJson(res, { ok: false, url: "", detail: "No live link yet" }, 404);
        }
      });
      middlewares.use("/api/neko/navigate", (req, res, next) => {
        if (req.method !== "POST") return next();
        if (!isLoopback(req)) return sendJson(res, { ok: false, detail: "Neko navigation is only available on this machine" }, 403);
        void readBody(req).then(async (body) => {
          let target = "";
          let tab = "";
          let request: { url?: string; tab?: string; front?: boolean; reload?: boolean; close?: boolean } = {};
          try {
            request = JSON.parse(body || "{}") as typeof request;
            target = String(request.url ?? "");
            tab = String(request.tab ?? "").slice(0, 160);
          } catch {
            target = "";
          }
          const cdp = (env("NEKO_CDP_URL") || "http://127.0.0.1:9222").replace(/\/$/, "");
          if (tab && request.close) {
            const closed = await queued(() => nekoTabs.close(cdp, tab)).catch(() => false);
            return sendJson(res, { ok: closed, tab }, closed ? 200 : 404);
          }
          if (!validHttpUrl(target)) return sendJson(res, { ok: false, detail: "an http(s) url is required" }, 400);
          try {
            if (tab) {
              const opened = await queued(() => nekoTabs.open(cdp, { key: tab, url: target, front: request.front !== false, reload: request.reload === true, frameFile: frameFileOf(env) }));
              return sendJson(res, opened, opened.ok ? 200 : 502);
            }
            const r = await nekoNavigate(cdp, target);
            sendJson(res, { ...r, url: target }, r.ok ? 200 : 502);
          } catch (error) {
            sendJson(res, { ok: false, detail: error instanceof Error ? error.message : String(error) }, 502);
          }
        });
      });
      // The widget tabs Neko holds now, and the last real picture of each one.
      middlewares.use("/api/neko/tabs", (req, res, next) => {
        if ((req.method ?? "GET") !== "GET") return next();
        if (!isLoopback(req) && env("NEKO_ALLOW_PUBLIC_JOIN") !== "true") return sendJson(res, { ok: false, error: "Neko tabs are only available on this machine" }, 403);
        const key = new URL(req.originalUrl ?? req.url ?? "/", "http://local").searchParams.get("frame");
        if (!key) return sendJson(res, { ok: true, tabs: nekoTabs.list() });
        const frame = nekoTabs.frame(key, frameFileOf(env));
        if (!frame) return sendJson(res, { ok: false, error: "no picture of this tab yet" }, 404);
        res.statusCode = 200;
        res.setHeader("Content-Type", "image/jpeg");
        res.setHeader("Cache-Control", "no-store, max-age=0");
        res.setHeader("X-Neko-Tab-State", frame.live ? "live" : "last-picture");
        res.setHeader("X-Neko-Frame-At", String(frame.at));
        res.end(frame.jpeg);
      });
      middlewares.use("/api/neko/inspect", (req, res, next) => {
        if ((req.method ?? "GET") !== "GET") return next();
        if (!isLoopback(req)) return sendJson(res, { ok: false, error: "Neko inspection is only available on this machine" }, 403);
        const cdp = (env("NEKO_CDP_URL") || "http://127.0.0.1:9222").replace(/\/$/, "");
        const tab = String(req.headers?.["x-neko-tab"] ?? "");
        const tabId = tab ? nekoTabs.targetOf(tab) : undefined;
        if (tab && !tabId) return sendJson(res, { ok: false, error: "this widget tab is not open in Neko" }, 404);
        void nekoInspectNow(cdp, tabId)
          .then((snapshot) => sendJson(res, snapshot, snapshot.ok ? 200 : 502))
          .catch((error) => sendJson(res, { ok: false, error: error instanceof Error ? error.message : String(error) }, 502));
      });
      middlewares.use("/api/neko/input", (req, res, next) => {
        if (req.method !== "POST") return next();
        // Input is for the phone: allowed on loopback or when public join is on
        // (the preview is already gated). Disable with NEKO_INPUT_ENABLED=false.
        const allowed = isLoopback(req) || env("NEKO_ALLOW_PUBLIC_JOIN") === "true";
        if (!allowed || env("NEKO_INPUT_ENABLED") === "false") {
          return sendJson(res, { ok: false, error: "Neko input is not enabled for remote clients" }, 403);
        }
        void readBody(req).then(async (body) => {
          if (body.length > 4096) return sendJson(res, { ok: false, error: "input request is too large" }, 413);
          let raw: Record<string, unknown>;
          try {
            raw = JSON.parse(body || "{}") as Record<string, unknown>;
          } catch {
            return sendJson(res, { ok: false, error: "invalid input JSON" }, 400);
          }
          const type = String(raw.type ?? "");
          const clamp = (value: unknown, hi: number) => Math.max(0, Math.min(hi, Math.round(Number(value) || 0)));
          const payload: Record<string, unknown> = { type };
          if (type === "move" || type === "down" || type === "click" || type === "scroll") {
            payload.x = clamp(raw.x, 1279);
            payload.y = clamp(raw.y, 719);
            if (type === "down" || type === "click") payload.button = clamp(raw.button ?? 1, 1) || 1;
            if (type === "scroll") {
              payload.delta_y = Math.max(-800, Math.min(800, Number(raw.deltaY ?? raw.delta_y) || 0));
              payload.delta_x = Math.max(-800, Math.min(800, Number(raw.deltaX ?? raw.delta_x) || 0));
            }
          } else if (type === "up") {
            payload.button = clamp(raw.button ?? 1, 1) || 1;
          } else if (type === "key") {
            const key = String(raw.key ?? "").slice(0, 32);
            if (!key) return sendJson(res, { ok: false, error: "a key is required" }, 400);
            payload.key = key;
          } else if (type === "type") {
            const text = String(raw.text ?? "").slice(0, 512);
            if (!text) return sendJson(res, { ok: true, count: 0 });
            payload.text = text;
          } else {
            return sendJson(res, { ok: false, error: "unknown input type" }, 400);
          }
          // The text goes only to the local X display bridge. It is never logged
          // or stored here; the caller clears its field right after sending.
          const socketPath = env("NEKO_INPUT_SOCKET") || "/tmp/neko-input.sock";
          const result = await new Promise<{ ok: boolean; error?: string; count?: number }>((resolve) => {
            let settled = false;
            const finish = (value: { ok: boolean; error?: string; count?: number }) => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              try { conn.destroy(); } catch { /* closed */ }
              resolve(value);
            };
            const conn = net.createConnection(socketPath);
            const timer = setTimeout(() => finish({ ok: false, error: "input bridge timed out" }), 3000);
            let data = "";
            conn.on("connect", () => conn.write(`${JSON.stringify(payload)}\n`));
            conn.on("data", (chunk) => {
              data += String(chunk);
              if (!data.includes("\n")) return;
              try {
                const reply = JSON.parse(data.split("\n", 1)[0]) as { ok?: boolean; error?: string; count?: number };
                finish({ ok: Boolean(reply.ok), error: reply.error, count: reply.count });
              } catch {
                finish({ ok: false, error: "input bridge returned a bad reply" });
              }
            });
            conn.on("error", () => finish({ ok: false, error: "input bridge is not available" }));
          });
          if (!result.ok) return sendJson(res, { ok: false, error: result.error ?? "input failed" }, result.error?.includes("timed out") ? 504 : 503);
          sendJson(res, result.count === undefined ? { ok: true } : { ok: true, count: result.count });
        });
      });
      middlewares.use("/api/neko/status", (req, res, next) => {
        if ((req.method ?? "GET") !== "GET") {
          next();
          return;
        }

        const url = configuredUrl(env);
        if (!url) {
          sendJson(res, {
            configured: false,
            reachable: false,
            service: "m1k1o/neko",
            httpPort: 8080,
            webrtcUdpRange: "52000-52100",
            message: "Neko is not configured. Set VITE_NEKO_URL to the reachable Neko web client.",
          });
          return;
        }

        if (!validHttpUrl(url)) {
          sendJson(res, {
            configured: true,
            reachable: false,
            service: "m1k1o/neko",
            url,
            message: "VITE_NEKO_URL must be an http(s) URL.",
          }, 503);
          return;
        }

        void fetch(url, {
          method: "GET",
          redirect: "manual",
          signal: AbortSignal.timeout(6000),
          headers: { Accept: "text/html,application/xhtml+xml" },
        }).then((response) => {
          sendJson(res, {
            configured: true,
            reachable: response.status >= 200 && response.status < 400,
            service: "m1k1o/neko",
            url,
            httpStatus: response.status,
            webClient: response.status >= 200 && response.status < 400,
            message: response.status >= 200 && response.status < 400
              ? "Neko web client is reachable; WebRTC availability still depends on its UDP/NAT configuration."
              : `Neko web client returned HTTP ${response.status}.`,
          }, response.status >= 200 && response.status < 400 ? 200 : 503);
        }).catch((error) => {
          sendJson(res, {
            configured: true,
            reachable: false,
            service: "m1k1o/neko",
            url,
            message: error instanceof Error ? error.message : String(error),
          }, 503);
        });
      });
    },
  };
}
