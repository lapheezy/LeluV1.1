/**
 * LÉLU — her hands on the live browser, one tab per order.
 *
 * The client side of `/api/neko/lane` (plugins/nekoLanes.ts). Each call is one
 * real step in the live Chromium; nothing here invents a page.
 */
export interface LanePage {
  ok: boolean;
  status: "read" | "blocked" | "error";
  url: string;
  title: string;
  text: string;
  links: Array<{ title: string; url: string; snippet: string }>;
  /** Address of the picture taken of the page. */
  image?: string;
  engine?: string;
  ms?: number;
  error?: string;
  /** After a scroll: how far down the page she is. */
  at?: { top: number; height: number; end: boolean };
  /** She stopped on the way down, because the person started talking. */
  held?: boolean;
}

export interface LiveBrowser {
  /** Is there a live browser to work in right now? */
  ready(): Promise<boolean>;
  search(lane: string, query: string, front: boolean, signal: AbortSignal): Promise<LanePage>;
  open(lane: string, url: string, front: boolean, signal: AbortSignal): Promise<LanePage>;
  scroll(lane: string, front: boolean, signal: AbortSignal): Promise<LanePage>;
  /** Stand still now, in the middle of a scroll if need be. The next scroll goes on from there. */
  hold(lane: string): Promise<void>;
  close(lane: string): Promise<void>;
}

const READY_FOR_MS = 15_000;
let asked: { at: number; answer: Promise<boolean> } | null = null;

async function step(body: Record<string, unknown>, signal?: AbortSignal): Promise<LanePage> {
  const limit = AbortSignal.timeout(50_000);
  const empty = { url: typeof body.url === "string" ? body.url : "", title: "", text: "", links: [] };
  try {
    const response = await fetch("/api/neko/lane", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, limit]) : limit,
    });
    const reply = (await response.json()) as Partial<LanePage> & { shot?: string };
    return {
      ...empty,
      ...reply,
      ok: reply.ok === true,
      status: reply.status ?? (reply.ok ? "read" : "error"),
      ...(reply.shot ? { image: `/api/neko/lane/shot?id=${encodeURIComponent(reply.shot)}` } : {}),
    };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { ...empty, ok: false, status: "error", error: error instanceof Error && error.name === "TimeoutError" ? "the page took too long" : "the live browser did not answer" };
  }
}

export const nekoBrowser: LiveBrowser = {
  ready() {
    if (asked && Date.now() - asked.at < READY_FOR_MS) return asked.answer;
    const answer = fetch("/api/neko/lane", { signal: AbortSignal.timeout(3000) })
      .then((response) => response.ok)
      .catch(() => false);
    asked = { at: Date.now(), answer };
    return answer;
  },
  search: (lane, query, front, signal) => step({ lane, action: "search", query, front }, signal),
  open: (lane, url, front, signal) => step({ lane, action: "open", url, front }, signal),
  scroll: (lane, front, signal) => step({ lane, action: "scroll", front }, signal),
  async hold(lane) {
    await step({ lane, action: "hold" });
  },
  async close(lane) {
    await step({ lane, action: "close" });
  },
};
