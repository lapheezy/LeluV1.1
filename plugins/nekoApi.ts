/**
 * LÉLU Neko service bridge.
 *
 * Neko is a separate Docker/WebRTC service, not part of the Vite process.
 * This endpoint only verifies the configured public Neko web client and
 * intentionally never returns passwords or ICE/network secrets.
 */

interface ConnectLikeReq {
  method?: string;
  url?: string;
  socket?: { remoteAddress?: string };
  on?: (event: string, cb: (chunk?: unknown) => void) => void;
}

interface ConnectLikeRes {
  statusCode?: number;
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
  let targets: Array<{ id?: string; type?: string; url?: string; webSocketDebuggerUrl?: string }> = [];
  try {
    const response = await fetch(`${cdp}/json/list`, { signal: AbortSignal.timeout(4000) });
    if (!response.ok) return { ok: false, error: `Neko DevTools returned HTTP ${response.status}` };
    targets = (await response.json()) as typeof targets;
  } catch (error) {
    return { ok: false, error: `Neko DevTools is not reachable: ${error instanceof Error ? error.message : String(error)}` };
  }
  const page = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl && !/^(devtools|chrome|about):/i.test(t.url ?? ""));
  if (!page?.webSocketDebuggerUrl) return { ok: false, error: "Neko's browser has no open page to inspect" };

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
    const timer = setTimeout(() => done({ ok: false, error: "Neko DevTools timed out" }), 5000);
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
  return read;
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

export function createNekoApi(env: EnvReader): {
  attach: (middlewares: { use: (path: string, handler: Handler) => void }) => void;
} {
  return {
    attach(middlewares) {
      // The client URL with the join credentials, for the owner's own Browser panel on
      // this machine only. A remote request gets the plain URL and must log in itself.
      middlewares.use("/api/neko/client", (req, res, next) => {
        if ((req.method ?? "GET") !== "GET") return next();
        const url = configuredUrl(env);
        if (!url) return sendJson(res, { configured: false }, 404);
        const pwd = env("NEKO_PASSWORD") ?? "";
        const local = isLoopback(req) && pwd;
        sendJson(res, { configured: true, url: local ? `${url}/?usr=lelu&pwd=${encodeURIComponent(pwd)}` : url, autoJoin: Boolean(local) });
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
