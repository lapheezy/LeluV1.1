/**
 * LÉLU — one live browser tab per order.
 *
 * Neko is ONE real Chromium. `/api/neko/navigate` shows one page at a time in
 * it, which is right while a person watches, and wrong the moment she works on
 * two orders at once: the second address closed the first one's page. A lane is
 * a tab that belongs to one order. Lanes work side by side and never touch each
 * other's tab or the person's own.
 *
 * What a lane can do is what a person does: type a search and press Enter, open
 * a result, read it, scroll it, close it. Each step returns what is really on
 * the page and a picture taken at that moment. A captcha or a refusal is
 * reported as `blocked`; it is never worked around.
 */
import { assertPublicUrl } from "./safeFetch.ts";

export const MAX_LANES = 4;
const LANE_ID = /^[\w-]{1,48}$/;
const IDLE_MS = 10 * 60_000;
const REFUSED_MS = 10 * 60_000;
/** Four orders, five pages each, a picture per screen she reads. */
const MAX_SHOTS = 140;
const TEXT_LIMIT = 16_000;

export interface LaneLink {
  title: string;
  url: string;
  snippet: string;
}

export interface LaneReply {
  ok: boolean;
  status?: "read" | "blocked" | "error";
  url?: string;
  title?: string;
  text?: string;
  links?: LaneLink[];
  /** Id of the picture taken of the page: GET /api/neko/lane/shot?id=… */
  shot?: string;
  /** Which search page answered. */
  engine?: string;
  /** Milliseconds this step took in the browser. */
  ms?: number;
  error?: string;
  /** After a scroll: how far down the page the view is now. */
  at?: { top: number; height: number; end: boolean };
  /** The scroll was stopped on the way, because the person started talking. */
  held?: boolean;
}

interface Target { id: string; type: string; url: string; title?: string; webSocketDebuggerUrl?: string }
type Send = (method: string, params?: Record<string, unknown>) => Promise<Record<string, unknown>>;
interface Snapshot { url: string; title: string; text: string; ready: string; links: LaneLink[] }

/** Search pages that answer a plain browser without an account. First that returns results wins. */
const ENGINES = [
  { name: "DuckDuckGo", home: "https://html.duckduckgo.com/html/", input: 'input[name="q"]', item: ".result:not(.result--ad)", link: "a.result__a", snippet: ".result__snippet" },
  { name: "Bing", home: "https://www.bing.com/", input: 'textarea[name="q"], input[name="q"]', item: "#b_results > li.b_algo", link: "h2 a", snippet: ".b_caption p, p" },
] as const;
type Engine = (typeof ENGINES)[number];

/** Result links are often wrapped in the engine's own redirect; the page itself is inside it. */
export function unwrapResultUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (/(^|\.)duckduckgo\.com$/.test(url.hostname)) {
      const inner = url.searchParams.get("uddg");
      return inner && /^https?:\/\//i.test(inner) ? inner : null;
    }
    if (/(^|\.)bing\.com$/.test(url.hostname)) {
      const inner = url.searchParams.get("u");
      if (!inner?.startsWith("a1")) return null;
      const decoded = Buffer.from(inner.slice(2).replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
      return /^https?:\/\//i.test(decoded) ? decoded : null;
    }
    return /^https?:$/.test(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

/** A page that asks for a human, or refuses, was not read. */
export function looksBlocked(title: string, text: string): string | null {
  const head = `${title}\n${text.slice(0, 1500)}`;
  if (/captcha|verify (that )?you('| a)re (a )?human|are you a (robot|human)|unusual traffic|checking your browser|just a moment\.\.\.|confirm this search was made by a human|press & hold/i.test(head) && text.length < 6000) {
    return "the site asked for a human check";
  }
  if (text.length < 1500 && /access denied|403 forbidden|error 403|too many requests|request blocked|you have been blocked/i.test(head)) return "the site refused the page";
  return null;
}

/** One DevTools conversation with one tab. */
async function withTab<T>(wsUrl: string, work: (send: Send) => Promise<T>): Promise<T> {
  const socket = new WebSocket(wsUrl);
  const waiting = new Map<number, { resolve: (v: Record<string, unknown>) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  let seq = 0;
  const failAll = (message: string) => {
    for (const entry of waiting.values()) {
      clearTimeout(entry.timer);
      entry.reject(new Error(message));
    }
    waiting.clear();
  };
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("the browser tab did not answer")), 4000);
    socket.addEventListener("open", () => { clearTimeout(timer); resolve(); });
    socket.addEventListener("error", () => { clearTimeout(timer); reject(new Error("the browser tab is gone")); });
  });
  socket.addEventListener("close", () => failAll("the browser tab closed"));
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data)) as { id?: number; result?: Record<string, unknown>; error?: { message?: string } };
    const entry = message.id === undefined ? undefined : waiting.get(message.id);
    if (!entry) return;
    waiting.delete(message.id!);
    clearTimeout(entry.timer);
    if (message.error) entry.reject(new Error(message.error.message ?? "browser error"));
    else entry.resolve(message.result ?? {});
  });
  const send: Send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      seq += 1;
      const id = seq;
      const timer = setTimeout(() => { waiting.delete(id); reject(new Error(`${method} timed out`)); }, 8000);
      waiting.set(id, { resolve, reject, timer });
      socket.send(JSON.stringify({ id, method, params }));
    });
  try {
    return await work(send);
  } finally {
    try { socket.close(); } catch { /* closed */ }
  }
}

async function evaluate<T>(send: Send, expression: string): Promise<T | null> {
  const reply = (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })) as { result?: { value?: unknown } };
  const value = reply.result?.value;
  return typeof value === "string" ? (JSON.parse(value) as T) : null;
}

const readExpression = (engine?: Engine) => `(() => {
  const clean = (s) => (s || "").replace(/[ \\t\\u00a0]+/g, " ").replace(/\\n\\s*\\n+/g, "\\n").trim();
  const roots = [...document.querySelectorAll("article, main, [role=main]")].map((n) => n.innerText || "").sort((a, b) => b.length - a.length);
  const body = document.body ? document.body.innerText || "" : "";
  const text = clean(roots[0] && roots[0].length > 600 ? roots[0] : body).slice(0, ${TEXT_LIMIT});
  const links = ${engine
    ? `[...document.querySelectorAll(${JSON.stringify(engine.item)})].slice(0, 14).map((n) => { const a = n.querySelector(${JSON.stringify(engine.link)}); const s = n.querySelector(${JSON.stringify(engine.snippet)}); const t = a && (a.querySelector(".title, .search-snippet-title") || a); return a ? { url: a.href, title: clean(t.innerText).slice(0, 180), snippet: clean(s && s.innerText).slice(0, 320) } : null; }).filter(Boolean)`
    : "[]"};
  return JSON.stringify({ url: location.href, title: document.title, text, ready: document.readyState, links });
})()`;

/** One reading stride is this share of the screen, in small steps that can stop anywhere. */
const STRIDE = 0.8;
const STEPS = 12;
const STEP_MS = 55;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class NekoLanes {
  private readonly lanes = new Map<string, { target: string; usedAt: number }>();
  private readonly shots = new Map<string, Buffer>();
  private readonly queues = new Map<string, Promise<unknown>>();
  private shotSeq = 0;
  /** Lanes told to stand still. Looked at between the small steps of a scroll. */
  private readonly still = new Set<string>();
  /** Search pages that asked for a human check, and when: left alone for a while. */
  private readonly refused = new Map<string, number>();

  private readonly cdp: () => string;
  private readonly checkUrl: (url: string) => Promise<unknown>;

  constructor(cdp: () => string, checkUrl: (url: string) => Promise<unknown> = assertPublicUrl) {
    this.cdp = cdp;
    this.checkUrl = checkUrl;
  }

  /** Tabs that belong to orders: the one-page navigation leaves these alone. */
  targets(): Set<string> {
    return new Set([...this.lanes.values()].map((lane) => lane.target));
  }

  list(): string[] {
    return [...this.lanes.keys()];
  }

  shot(id: string): Buffer | null {
    return this.shots.get(id) ?? null;
  }

  /** Steps within a lane are in order; different lanes do not wait for each other. */
  run(lane: string, action: string, input: Record<string, unknown>): Promise<LaneReply> {
    if (!LANE_ID.test(lane)) return Promise.resolve({ ok: false, error: "a lane name is required" });
    // Not queued behind the scroll it has to stop.
    if (action === "hold") {
      if (this.lanes.has(lane)) this.still.add(lane);
      return Promise.resolve({ ok: true });
    }
    if (action === "scroll") this.still.delete(lane);
    const started = Date.now();
    const job = (this.queues.get(lane) ?? Promise.resolve()).then(async (): Promise<LaneReply> => {
      try {
        const reply = await this.step(lane, action, input);
        return { ...reply, ms: Date.now() - started };
      } catch (error) {
        return { ok: false, status: "error", error: error instanceof Error ? error.message : String(error), ms: Date.now() - started };
      }
    });
    this.queues.set(lane, job);
    void job.then(() => { if (this.queues.get(lane) === job) this.queues.delete(lane); });
    return job;
  }

  private async step(lane: string, action: string, input: Record<string, unknown>): Promise<LaneReply> {
    if (action === "close") return this.close(lane);
    await this.dropIdle(lane);
    if (action === "search") {
      const query = String(input.query ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
      if (!query) return { ok: false, error: "a search needs words" };
      return this.search(lane, query, input.front === true);
    }
    if (action === "open") {
      const url = String(input.url ?? "");
      await this.checkUrl(url);
      return this.onTab(lane, input.front === true, async (send) => {
        await this.go(send, url);
        const reply = await this.report(send);
        // A public page may redirect somewhere that is not public.
        if (reply.url) await this.checkUrl(reply.url);
        return reply;
      });
    }
    if (action === "scroll") {
      return this.onTab(lane, input.front === true, async (send) => {
        // Small steps from here, not one smooth scroll inside the page: a page
        // in a background tab animates nothing, and this can stop at any step.
        let at: LaneReply["at"];
        let held = false;
        for (let step = 0; step < STEPS; step += 1) {
          if ((held = this.still.has(lane))) break;
          at = (await evaluate<NonNullable<LaneReply["at"]>>(send, `(() => { scrollBy({ top: Math.ceil(innerHeight * ${STRIDE} / ${STEPS}), behavior: "instant" }); const e = document.scrollingElement || document.documentElement; return JSON.stringify({ top: Math.round(e.scrollTop), height: e.scrollHeight, end: e.scrollTop + innerHeight >= e.scrollHeight - 4 }); })()`)) ?? undefined;
          if (!at || at.end) break;
          await wait(STEP_MS);
        }
        if (!held) await wait(200); // what came into view may still be loading
        return { ...(await this.report(send)), ...(at ? { at } : {}), ...(held ? { held } : {}) };
      });
    }
    return { ok: false, error: "unknown browser step" };
  }

  private async search(lane: string, query: string, front: boolean): Promise<LaneReply> {
    let last: LaneReply = { ok: false, status: "error", error: "no search page answered" };
    const rested = ENGINES.filter((engine) => Date.now() - (this.refused.get(engine.name) ?? 0) > REFUSED_MS);
    for (const engine of rested.length ? rested : ENGINES) {
      last = await this.onTab(lane, front, async (send) => {
        await this.go(send, engine.home);
        const focused = await evaluate<boolean>(send, `(() => { const i = document.querySelector(${JSON.stringify(engine.input)}); if (!i) return "false"; i.focus(); i.value = ""; return "true"; })()`);
        if (!focused) return { ...(await this.report(send)), ok: false, status: "blocked" as const, error: `${engine.name} did not show a search box` };
        const before = (await evaluate<string>(send, "JSON.stringify(location.href)")) ?? "";
        // Typed and submitted the way a person does it.
        await send("Input.insertText", { text: query });
        for (const type of ["keyDown", "keyUp"]) {
          await send("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, ...(type === "keyDown" ? { text: "\r" } : {}) });
        }
        const page = await this.settle(send, engine, before);
        const links = (page?.links ?? [])
          .map((link) => ({ ...link, url: unwrapResultUrl(link.url) ?? "" }))
          .filter((link) => link.url && link.title);
        const reply = await this.report(send, page ?? undefined);
        if (!links.length) {
          return { ...reply, ok: false, status: reply.status === "blocked" ? "blocked" as const : "error" as const, engine: engine.name, error: reply.error ?? `${engine.name} showed no results` };
        }
        return { ...reply, ok: true, status: "read" as const, error: undefined, engine: engine.name, links };
      }).catch((error) => ({ ok: false, status: "error" as const, engine: engine.name, error: error instanceof Error ? error.message : String(error) }));
      if (last.ok) return last;
      if (last.status === "blocked") this.refused.set(engine.name, Date.now());
    }
    return last;
  }

  private async go(send: Send, url: string): Promise<void> {
    const before = (await evaluate<string>(send, "JSON.stringify(location.href)").catch(() => null)) ?? "";
    const result = await send("Page.navigate", { url });
    if (typeof result.errorText === "string" && result.errorText) throw new Error(`the page did not open (${result.errorText.replace(/^net::/, "")})`);
    await this.settle(send, undefined, before);
  }

  /** Wait until the page has really arrived: a new address, and text that stopped growing. */
  private async settle(send: Send, engine: Engine | undefined, before: string): Promise<Snapshot | null> {
    const deadline = Date.now() + 14_000;
    let size = -1;
    let page: Snapshot | null = null;
    while (Date.now() < deadline) {
      await wait(300);
      const next = await evaluate<Snapshot>(send, readExpression(engine)).catch(() => null);
      // Results can arrive at the same address (DuckDuckGo posts its form), so they count wherever they are.
      if (!next || next.ready === "loading" || next.url === "about:blank") continue;
      if (next.url === before && !next.links.length && !looksBlocked(next.title, next.text)) continue;
      page = next;
      if (engine ? next.links.length > 0 : next.text.length > 200 && next.text.length === size) return page;
      if (looksBlocked(next.title, next.text)) return page;
      // A short page that is finished is finished.
      if (next.ready === "complete" && next.text.length === size && Date.now() > deadline - 9_000) return page;
      size = next.text.length;
    }
    return page;
  }

  private async report(send: Send, known?: Snapshot): Promise<LaneReply> {
    const page = known ?? (await evaluate<Snapshot>(send, readExpression()));
    if (!page) return { ok: false, status: "error", error: "the page returned no text" };
    if (/^chrome-error:/.test(page.url)) return { ok: false, status: "error", error: "the browser showed an error page" };
    const shot = await this.picture(send);
    const blocked = looksBlocked(page.title, page.text);
    const base = { url: page.url, title: page.title, text: page.text, ...(shot ? { shot } : {}) };
    if (blocked) return { ...base, ok: false, status: "blocked", text: "", error: blocked };
    if (page.text.length < 80) return { ...base, ok: false, status: "error", error: "the page had almost no readable text" };
    return { ...base, ok: true, status: "read" };
  }

  private async picture(send: Send): Promise<string | null> {
    try {
      const reply = (await send("Page.captureScreenshot", { format: "jpeg", quality: 55, optimizeForSpeed: true })) as { data?: string };
      if (!reply.data) return null;
      this.shotSeq += 1;
      const id = `${Date.now().toString(36)}-${this.shotSeq}`;
      this.shots.set(id, Buffer.from(reply.data, "base64"));
      while (this.shots.size > MAX_SHOTS) this.shots.delete(this.shots.keys().next().value!);
      return id;
    } catch {
      return null; // the text still stands; there is just no picture of it
    }
  }

  private async targetList(): Promise<Target[]> {
    const reply = await fetch(`${this.cdp()}/json/list`, { signal: AbortSignal.timeout(4000) });
    return (await reply.json()) as Target[];
  }

  private async onTab(lane: string, front: boolean, work: (send: Send) => Promise<LaneReply>): Promise<LaneReply> {
    let tab: Target | undefined;
    const known = this.lanes.get(lane);
    if (known) tab = (await this.targetList()).find((target) => target.id === known.target);
    if (!tab) {
      if (!known && this.lanes.size >= MAX_LANES) return { ok: false, status: "error", error: `all ${MAX_LANES} browser tabs for work are in use` };
      const created = (await (await fetch(`${this.cdp()}/json/new?about:blank`, { method: "PUT", signal: AbortSignal.timeout(5000) })).json()) as Target;
      if (!created?.id) return { ok: false, status: "error", error: "the live browser did not open a tab" };
      tab = created;
    }
    this.lanes.set(lane, { target: tab.id, usedAt: Date.now() });
    // The order in front is the page shown in the live view.
    if (front) await fetch(`${this.cdp()}/json/activate/${tab.id}`, { signal: AbortSignal.timeout(4000) }).catch(() => undefined);
    return withTab(tab.webSocketDebuggerUrl!, async (send) => {
      await send("Emulation.setFocusEmulationEnabled", { enabled: true }).catch(() => undefined);
      return work(send);
    });
  }

  private async close(lane: string): Promise<LaneReply> {
    const known = this.lanes.get(lane);
    this.lanes.delete(lane);
    this.still.delete(lane);
    if (known) {
      // Chromium quits with its last tab, and with it the person's live view.
      const pages = (await this.targetList().catch(() => [])).filter((target) => target.type === "page");
      if (pages.length <= 1) await fetch(`${this.cdp()}/json/new?about:blank`, { method: "PUT", signal: AbortSignal.timeout(4000) }).catch(() => undefined);
      await fetch(`${this.cdp()}/json/close/${known.target}`, { signal: AbortSignal.timeout(4000) }).catch(() => undefined);
    }
    return { ok: true };
  }

  private async dropIdle(except: string): Promise<void> {
    const now = Date.now();
    for (const [lane, info] of this.lanes) if (lane !== except && now - info.usedAt > IDLE_MS) await this.close(lane);
  }
}
