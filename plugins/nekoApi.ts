/**
 * LÉLU Neko service bridge.
 *
 * Neko is a separate Docker/WebRTC service, not part of the Vite process.
 * This endpoint only verifies the configured public Neko web client and
 * intentionally never returns passwords or ICE/network secrets.
 */

import net from "node:net";
import { request as httpRequest } from "node:http";
import { readFileSync } from "node:fs";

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
  end: (body: string) => void;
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
function nekoNavigate(cdp: string, target: string): Promise<{ ok: boolean; detail: string }> {
  const run = navQueue.then(() => nekoNavigateNow(cdp, target));
  navQueue = run.catch(() => undefined);
  return run;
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
  await Promise.all(tabs.filter((t) => t.type === "page" && t.id !== created.id).map((t) => fetch(`${cdp}/json/close/${t.id}`, { signal: AbortSignal.timeout(4000) }).catch(() => undefined)));
  return { ok: true, detail: "opened in Neko" };
}
interface CdpSnapshotResult {
  ok: boolean;
  url?: string;
  title?: string;
  text?: string;
  error?: string;
}

/**
 * Read the page Neko's Chromium currently shows through its DevTools endpoint.
 * Used to detect a sign-in wall in the Neko path and to confirm, after Heru signs
 * in himself, that the page is no longer a login screen. Never returns cookies.
 */
async function nekoInspectNow(cdp: string): Promise<CdpSnapshotResult> {
  let targets: Array<{ id?: string; type?: string; url?: string; title?: string; webSocketDebuggerUrl?: string }> = [];
  try {
    const response = await fetch(`${cdp}/json/list`, { signal: AbortSignal.timeout(4000) });
    if (!response.ok) return { ok: false, error: `Neko DevTools returned HTTP ${response.status}` };
    targets = (await response.json()) as typeof targets;
  } catch (error) {
    return { ok: false, error: `Neko DevTools is not reachable: ${error instanceof Error ? error.message : String(error)}` };
  }
  const page = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl && !/^(devtools|chrome|about):/i.test(t.url ?? ""));
  if (!page?.webSocketDebuggerUrl) return { ok: false, error: "Neko's browser has no open page to inspect" };

  const fallback = async (): Promise<CdpSnapshotResult> => {
    // Title and URL come from Neko's own target list (real Chromium state). The
    // page text is a best-effort server fetch of that exact URL, because some
    // Chromium builds ignore Runtime.evaluate on the page socket.
    let text = "";
    if (page.url && /^https?:/i.test(page.url)) {
      try {
        const response = await fetch(page.url, {
          signal: AbortSignal.timeout(4000),
          headers: { Accept: "text/html,application/xhtml+xml", "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/155 Safari/537.36" },
        });
        const html = await response.text();
        text = html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 4000);
      } catch { /* no text; title still classifies a sign-in wall */ }
    }
    return { ok: Boolean(page.title || page.url), url: page.url ?? "", title: page.title ?? "", text };
  };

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
    if (localPath === "/frame.jpg" || localPath.startsWith("/frame.jpg?")) {
      // Low-rate JPEG fallback captured from Neko's X display.
      try {
        const frame = readFileSync(env("NEKO_FRAME_FILE") || "/tmp/neko-frames/frame.jpg");
        res.statusCode = 200;
        res.setHeader("Content-Type", "image/jpeg");
        res.setHeader("Cache-Control", "no-store, max-age=0");
        res.setHeader("X-Neko-Frame", "fallback");
        res.setHeader("Content-Length", String(frame.byteLength));
        (res as unknown as { end: (body: unknown) => void }).end(frame);
      } catch {
        sendJson(res, { ok: false, error: "Neko frame fallback is not ready" }, 503);
      }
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
      middlewares.use("/api/neko/navigate", (req, res, next) => {
        if (req.method !== "POST") return next();
        if (!isLoopback(req)) return sendJson(res, { ok: false, detail: "Neko navigation is only available on this machine" }, 403);
        void readBody(req).then(async (body) => {
          let target = "";
          try {
            target = String((JSON.parse(body || "{}") as { url?: string }).url ?? "");
          } catch {
            target = "";
          }
          if (!validHttpUrl(target)) return sendJson(res, { ok: false, detail: "an http(s) url is required" }, 400);
          try {
            const r = await nekoNavigate((env("NEKO_CDP_URL") || "http://127.0.0.1:9222").replace(/\/$/, ""), target);
            sendJson(res, { ...r, url: target }, r.ok ? 200 : 502);
          } catch (error) {
            sendJson(res, { ok: false, detail: error instanceof Error ? error.message : String(error) }, 502);
          }
        });
      });
      middlewares.use("/api/neko/inspect", (req, res, next) => {
        if ((req.method ?? "GET") !== "GET") return next();
        if (!isLoopback(req)) return sendJson(res, { ok: false, error: "Neko inspection is only available on this machine" }, 403);
        const cdp = (env("NEKO_CDP_URL") || "http://127.0.0.1:9222").replace(/\/$/, "");
        void nekoInspectNow(cdp)
          .then((snapshot) => sendJson(res, snapshot, snapshot.ok ? 200 : 502))
          .catch((error) => sendJson(res, { ok: false, error: error instanceof Error ? error.message : String(error) }, 502));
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
