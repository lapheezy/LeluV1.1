/**
 * WIDGET TABS INSIDE NEKO
 *
 * Neko stays the one live browser. Until now it held one page at a time, so a
 * second browser widget replaced the first one's page. Here every widget view
 * owns a real tab of the same Chromium: opening, bringing to the front and
 * closing go through Neko's own target list, which its policy allows.
 *
 * Only one tab can be on Neko's screen, so only that one is moving. When a tab
 * leaves the front its last real picture is kept and labelled as such.
 */

import { readFileSync, statSync } from "node:fs";

/** Tabs Neko keeps open at once. Older ones are closed and reopened when wanted, so browsing has no end. */
export const MAX_LIVE_TABS = 12;

interface NekoTarget { id: string; type?: string; url?: string; title?: string }

interface WidgetTab {
  key: string;
  targetId: string;
  /** The address asked for; the page may have moved on from it. */
  requested: string;
  url: string;
  title: string;
  usedAt: number;
  picture?: { jpeg: Buffer; at: number };
}

export interface OpenTabRequest {
  key: string;
  url: string;
  /** Bring it to Neko's screen. A background refresh leaves the screen alone. */
  front: boolean;
  reload: boolean;
  frameFile: string;
}

export interface OpenTabResult {
  ok: boolean;
  tab: string;
  url: string;
  title: string;
  detail: string;
  front: boolean;
  reused: boolean;
}

interface Options {
  fetchImpl?: typeof fetch;
  wait?: (ms: number) => Promise<void>;
  now?: () => number;
  maxTabs?: number;
  /** Time a page gets to paint before its picture is taken. */
  settleMs?: number;
}

export function createNekoTabs(options: Options = {}) {
  const request = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const wait = options.wait ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const now = options.now ?? Date.now;
  const maxTabs = options.maxTabs ?? MAX_LIVE_TABS;
  const settleMs = options.settleMs ?? 1400;
  const tabs = new Map<string, WidgetTab>();
  let front: string | null = null;

  const readFrame = (file: string): { jpeg: Buffer; at: number } | undefined => {
    try {
      const at = statSync(file).mtimeMs;
      const jpeg = readFileSync(file);
      return jpeg.length ? { jpeg, at } : undefined;
    } catch {
      return undefined;
    }
  };
  /** The tab on screen is about to leave it: keep what it looked like. */
  const keepPicture = (file: string): void => {
    const tab = front ? tabs.get(front) : undefined;
    const picture = tab ? readFrame(file) : undefined;
    if (tab && picture) tab.picture = { jpeg: picture.jpeg, at: now() };
  };
  const targets = async (cdp: string): Promise<NekoTarget[]> =>
    ((await (await request(`${cdp}/json/list`, { signal: AbortSignal.timeout(4000) })).json()) as NekoTarget[])
      // Chromium writes titles into this list as HTML.
      .map((target) => ({ ...target, title: target.title?.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&") }));
  /** Give the page time to paint: until Neko's picture stops changing, within limits. */
  const settle = async (file: string): Promise<void> => {
    const changedAt = () => { try { return statSync(file).mtimeMs; } catch { return 0; } };
    await wait(settleMs);
    for (let rounds = 0, last = changedAt(); rounds < 8; rounds += 1) {
      await wait(450);
      const at = changedAt();
      if (at === last) return;
      last = at;
    }
  };
  const activate = (cdp: string, id: string) =>
    request(`${cdp}/json/activate/${id}`, { signal: AbortSignal.timeout(4000) }).then((r) => r.ok).catch(() => false);
  const closeTarget = (cdp: string, id: string) =>
    request(`${cdp}/json/close/${id}`, { signal: AbortSignal.timeout(4000) }).then((r) => r.ok).catch(() => false);

  async function waitLoaded(cdp: string, id: string): Promise<NekoTarget | string> {
    const deadline = now() + 12_000;
    while (now() < deadline) {
      await wait(350);
      const page = (await targets(cdp).catch(() => [] as NekoTarget[])).find((t) => t.id === id);
      if (!page) continue;
      if (/^chrome-error:/i.test(page.url ?? "")) return "Neko's browser showed an error page";
      // Until the document names itself, Chromium reports the address as the title.
      const named = page.title && !(page.url ?? "").includes(page.title.replace(/\/$/, ""));
      if (named && /^https?:/i.test(page.url ?? "")) return page;
    }
    const page = (await targets(cdp).catch(() => [] as NekoTarget[])).find((t) => t.id === id);
    return page && /^https?:/i.test(page.url ?? "") ? page : "Neko's browser did not finish loading the page in time";
  }

  async function open(cdp: string, { key, url, front: toFront, reload, frameFile }: OpenTabRequest): Promise<OpenTabResult> {
    const result = (ok: boolean, tab: Pick<WidgetTab, "url" | "title">, detail: string, reused: boolean): OpenTabResult =>
      ({ ok, tab: key, url: tab.url, title: tab.title, detail, front: front === key, reused });
    const existing = tabs.get(key);
    if (existing && existing.requested === url && !reload) {
      const page = (await targets(cdp)).find((t) => t.id === existing.targetId);
      if (page) {
        existing.url = page.url || existing.url;
        existing.title = page.title || existing.title;
        if (toFront && front !== key) {
          keepPicture(frameFile);
          await activate(cdp, existing.targetId);
          front = key;
          existing.usedAt = now();
        }
        return result(true, existing, `opened in Neko: ${existing.title}`, true);
      }
      tabs.delete(key);
      if (front === key) front = null;
    }
    // Chromium puts a new tab on its screen, whoever asked for it. Keep the picture of the one it replaces.
    keepPicture(frameFile);
    const previous = front ? tabs.get(front) : undefined;
    const created = (await (await request(`${cdp}/json/new?${url}`, { method: "PUT", signal: AbortSignal.timeout(5000) })).json()) as NekoTarget;
    if (!created?.id) return result(false, { url, title: "" }, "Neko's browser did not open the page", false);
    const tab: WidgetTab = { key, targetId: created.id, requested: url, url, title: "", usedAt: now(), picture: existing?.picture };
    tabs.set(key, tab);
    front = key;
    if (existing) await closeTarget(cdp, existing.targetId);
    await activate(cdp, created.id);
    const page = await waitLoaded(cdp, created.id);
    if (typeof page === "string") {
      await closeTarget(cdp, created.id);
      tabs.delete(key);
      front = null;
      return result(false, { url, title: "" }, page, false);
    }
    tab.url = page.url || url;
    tab.title = page.title || url;
    await settle(frameFile);
    keepPicture(frameFile);
    for (const old of [...tabs.values()].sort((a, b) => a.usedAt - b.usedAt).slice(0, Math.max(0, tabs.size - maxTabs))) {
      if (old.key === key) continue;
      await closeTarget(cdp, old.targetId);
      tabs.delete(old.key);
    }
    // A background refresh hands the screen back to the tab the person was using.
    if (!toFront && previous && tabs.has(previous.key) && previous.key !== key && (await activate(cdp, previous.targetId))) front = previous.key;
    return result(true, tab, `opened in Neko: ${tab.title}`, false);
  }

  async function close(cdp: string, key: string): Promise<boolean> {
    const tab = tabs.get(key);
    if (!tab) return false;
    // Chromium quits with its last tab: leave an empty one behind.
    const pages = (await targets(cdp).catch(() => [] as NekoTarget[])).filter((t) => t.type === "page");
    if (pages.length <= 1) await request(`${cdp}/json/new?about:blank`, { method: "PUT", signal: AbortSignal.timeout(5000) }).catch(() => undefined);
    tabs.delete(key);
    if (front === key) front = null;
    return closeTarget(cdp, tab.targetId);
  }

  return {
    open,
    close,
    owns: (targetId: string) => [...tabs.values()].some((tab) => tab.targetId === targetId),
    targetOf: (key: string) => tabs.get(key)?.targetId,
    /** The Browser window took Neko's screen back. */
    sharedPageIsInFront: () => { front = null; },
    list: () => [...tabs.values()].map(({ key, url, title, usedAt, picture }) => ({ tab: key, url, title, usedAt, front: key === front, pictureAt: picture?.at ?? null })),
    frame: (key: string, frameFile: string): { jpeg: Buffer; at: number; live: boolean } | null => {
      const tab = tabs.get(key);
      if (!tab) return null;
      const live = front === key ? readFrame(frameFile) : undefined;
      if (live) return { ...live, live: true };
      return tab.picture ? { ...tab.picture, live: false } : null;
    },
  };
}
