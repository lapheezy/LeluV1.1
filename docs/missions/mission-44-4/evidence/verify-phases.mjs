/**
 * Mission 44.4 — browser validation, split into phases so no single run
 * exceeds the browser tool's limit. Each phase returns a compact result; the
 * page keeps its state between phases (same tab), only the viewport resets.
 *
 * Every reading comes from the running app: its DOM, its localStorage
 * workspace, its own module state, or its performance entries.
 */
const BASE = "https://pv-08af6cc9ef21-agent37-d7b6d97a-d4c0-4a53-8b17-fe2b020d959b.freebuff.site/";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const hideGate = (page) => page.evaluate(() => {
  const gate = document.querySelector("[data-lelu-signin-gate]");
  if (gate) gate.style.display = "none";
});

const rects = (page) => page.evaluate(() =>
  [...document.querySelectorAll("[data-lelu-module-window]")].map((el) => {
    const r = el.getBoundingClientRect();
    return { id: el.getAttribute("data-lelu-module-window"), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), visible: r.width > 0 && r.height > 0 };
  }));

const overlaps = (list) => {
  const hits = [];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    if (!a.visible || !b.visible) continue;
    const ix = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const iy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (ix > 1 && iy > 1) hits.push({ a: a.id, b: b.id, area: Math.round(ix * iy) });
  }
  return hits;
};

/** The app's real conversation store (MultiChatStore, persisted by KvStore). */
const conversations = (page) => page.evaluate(() => {
  try {
    const data = JSON.parse(localStorage.getItem("lelu.multichat.workspace.v1") ?? '{"conversations":[]}');
    return (data.conversations ?? []).map((c) => ({ id: c.id, title: c.title ?? null, count: (c.messages ?? []).length, messages: (c.messages ?? []).map((m) => ({ role: m.role, text: (m.text ?? "").slice(0, 60), at: m.timestamp ?? null })) }));
  } catch { return []; }
});

const themeNow = (page) => page.evaluate(async () => {
  const m = await import("/src/core/worlds/cosmosTheme.ts");
  return { current: m.currentTheme(), count: m.themes().length, ids: m.themes().map((t) => t.id) };
});

export async function phaseLoad(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(BASE, { waitUntil: "load", timeout: 60000 });
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  const t0 = Date.now();
  await page.goto(BASE, { waitUntil: "load", timeout: 60000 });
  await page.waitForSelector('[data-workspace="genesis-unified"]', { timeout: 60000 });
  const shellMs = Date.now() - t0;
  await page.waitForSelector("[data-core-chat]", { timeout: 60000 });
  const interactiveMs = Date.now() - t0;
  await hideGate(page);
  const timings = await page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    const paints = Object.fromEntries(performance.getEntriesByType("paint").map((p) => [p.name, Math.round(p.startTime)]));
    return { domContentLoaded: Math.round(nav?.domContentLoadedEventEnd ?? 0), load: Math.round(nav?.loadEventEnd ?? 0), firstPaint: paints["first-paint"] ?? null, firstContentfulPaint: paints["first-contentful-paint"] ?? null };
  });
  return {
    shellMs, interactiveMs, ...timings,
    barMode: await page.evaluate(() => document.querySelector("[data-lelu-workspace-bar]")?.getAttribute("data-lelu-workspace-bar") ?? null),
    theme: await themeNow(page),
    chatPresent: await page.evaluate(() => Boolean(document.querySelector("[data-core-chat]"))),
    homePresent: await page.evaluate(() => Boolean(document.querySelector("[data-lelu-home]"))),
    storyOpen: await page.evaluate(() => document.documentElement.dataset.leluUniverse ?? null),
  };
}

export async function phaseThemes(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  const picker = await page.evaluate(() => {
    const plus = document.querySelector('[data-core-chat] button[aria-label="Chat controls"]');
    (plus)?.click();
    return Boolean(plus);
  });
  await page.waitForSelector("[data-core-controls]", { timeout: 10000 });
  await hideGate(page);
  const listed = await page.evaluate(() => {
    const section = document.querySelector('[data-core-controls] [data-section="theme"]');
    return { sectionPresent: Boolean(section), ids: section ? [...section.querySelectorAll("[data-theme]")].map((b) => b.getAttribute("data-theme")) : [] };
  });
  const registered = await themeNow(page);

  await page.fill("[data-core-chat] textarea", "draft survives a theme switch");
  await page.evaluate(() => { const w = document.querySelector("[data-core-chat] textarea"); if (w) w.dataset.probeStable = "draft"; });

  const switches = {};
  for (const id of registered.ids) {
    const before = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--w-edge").trim());
    const t = Date.now();
    await page.evaluate((theme) => document.querySelector(`[data-core-controls] [data-theme="${theme}"]`)?.click(), id);
    let applied = false;
    for (let i = 0; i < 16; i++) {
      applied = await page.evaluate((theme) => document.querySelector(`[data-core-controls] [data-theme="${theme}"]`)?.getAttribute("aria-checked") === "true", id);
      if (applied) break;
      await sleep(30);
    }
    const ms = Date.now() - t;
    const edge = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--w-edge").trim());
    switches[id] = { applied, ms, tokenChanged: edge !== before, edge };
  }
  await page.evaluate(() => document.querySelector('[data-core-controls] [data-theme="primary-cosmos"]')?.click());
  await sleep(200);
  const after = await page.evaluate(() => ({
    draft: document.querySelector("[data-core-chat] textarea")?.value ?? null,
    stable: document.querySelector('[data-probe-stable="draft"]') !== null,
    current: null,
  }));
  after.current = (await themeNow(page)).current;
  // Persistence of the theme lives in the app's own world store.
  const persisted = await page.evaluate(() => {
    const keys = Object.keys(localStorage).filter((k) => /world/i.test(k));
    return Object.fromEntries(keys.map((k) => [k, String(localStorage.getItem(k)).slice(0, 160)]));
  });
  return {
    pickerOpens: picker,
    listed: listed.ids.length,
    registered: registered.count,
    idsMatch: listed.ids.length === registered.count && listed.ids.every((id) => registered.ids.includes(id)),
    themes: switches,
    allApplied: Object.values(switches).every((s) => s.applied),
    failures: Object.entries(switches).filter(([, s]) => !s.applied).map(([id]) => id),
    latencyMs: Object.fromEntries(Object.entries(switches).map(([id, s]) => [id, s.ms])),
    edges: Object.fromEntries(Object.entries(switches).map(([id, s]) => [id, s.edge])),
    draftSurvived: after.draft === "draft survives a theme switch",
    chatNotRemounted: after.stable,
    restored: after.current,
    persistedStore: persisted,
  };
}

export async function phaseThread(page) {
  const probe = `Mission 44.4 continuity probe ${Date.now().toString(36)}`;
  await page.fill("[data-core-chat] textarea", probe);
  const t0 = Date.now();
  await page.click('[data-core-chat] button[aria-label="Send to LÉLU"]');
  let conv = null;
  for (let i = 0; i < 40; i++) {
    const list = await conversations(page);
    conv = list.find((c) => c.messages.some((m) => m.role === "user" && m.text.startsWith(probe))) ?? null;
    if (conv) break;
    await sleep(250);
  }
  return { probe, created: Boolean(conv), persistedAfterMs: Date.now() - t0, thread: conv, all: await conversations(page) };
}

export async function phaseSplit(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("lelu-open-universe")));
  await page.waitForTimeout(900);
  const newChat = await page.evaluate(() => { const b = document.querySelector('[aria-label="New chat"]'); (b)?.click(); return Boolean(b); });
  await page.waitForTimeout(900);
  // Two panes: two different conversations, each opened as its own window.
  const cards = [];
  for (const index of [0, 1]) {
    cards.push(await page.evaluate((idx) => {
      const list = [...document.querySelectorAll("button.lcu-card")].filter((c) => !c.classList.contains("lcu-card-new"));
      (list[idx])?.click();
      return list[idx]?.getAttribute("aria-label") ?? null;
    }, index));
    await page.waitForTimeout(900);
  }
  const card = cards;
  const closed = await page.evaluate(() => { const b = document.querySelector('[aria-label="Close Chat Universe"]'); (b)?.click(); return Boolean(b); });
  await page.waitForTimeout(500);
  const opened = await rects(page);
  await page.evaluate(() => document.querySelector('[data-lelu-layout="split"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  const t1 = Date.now();
  await page.waitForTimeout(500);
  const splitRects = await rects(page);
  return {
    newChat, card, closedUniverse: closed,
    barMode: await page.evaluate(() => document.querySelector("[data-lelu-workspace-bar]")?.getAttribute("data-lelu-workspace-bar") ?? null),
    opened,
    split: {
      pressed: await page.evaluate(() => document.querySelector('[data-lelu-layout="split"]')?.getAttribute("aria-pressed")),
      windows: splitRects,
      overlaps: overlaps(splitRects),
      visible: splitRects.filter((r) => r.visible).length,
      transitionMs: Date.now() - t1,
    },
  };
}

export async function phaseResize(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(300);
  const before = (await rects(page))[0];
  const grip = await page.evaluate((id) => {
    const win = document.querySelector(`[data-lelu-module-window="${id}"]`);
    const g = win?.querySelector('[title="Resize"]');
    if (!g) return null;
    const r = g.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, before?.id);
  if (!grip) return { grip: false, before };
  await page.mouse.move(grip.x, grip.y);
  await page.mouse.down();
  await page.mouse.move(grip.x + 120, grip.y + 60, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(400);
  const after = (await rects(page)).find((r) => r.id === before.id) ?? null;
  const stored = await page.evaluate((id) => {
    const raw = localStorage.getItem("lelu.lelu.layout.v1") ?? Object.entries(localStorage).find(([k]) => /layout/i.test(k))?.[1] ?? null;
    if (!raw) return null;
    try {
      const data = JSON.parse(raw);
      const e = (data.entries ?? []).find((x) => x.moduleId === id);
      return e ? e.rect : null;
    } catch { return null; }
  }, before.id);
  return { grip: true, before, after, grew: Boolean(after && after.w > before.w && after.h > before.h), stored };
}

export async function phaseLayouts(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  const modes = {};
  for (const mode of ["auto", "tile", "split", "focus", "stack", "fullscreen"]) {
    await page.evaluate((m) => document.querySelector(`[data-lelu-layout="${m}"]`)?.dispatchEvent(new MouseEvent("click", { bubbles: true })), mode);
    await page.waitForTimeout(450);
    const rs = await rects(page);
    modes[mode] = { pressed: await page.evaluate((m) => document.querySelector(`[data-lelu-layout="${m}"]`)?.getAttribute("aria-pressed"), mode), windows: rs, overlaps: overlaps(rs) };
  }
  await page.evaluate(() => document.querySelector('[data-lelu-layout="split"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  await page.waitForTimeout(400);
  // One pane's content changes: stage the conversation, geometry must hold.
  const stageBefore = (await rects(page)).find((r) => r.id?.startsWith("chat:"));
  const stageClicked = await page.evaluate(() => { const b = document.querySelector('[data-lelu-stage="cinematic"]'); (b)?.click(); return Boolean(b); });
  await page.waitForTimeout(900);
  const staged = await page.evaluate(() => ({
    win: document.querySelector("[data-lelu-universe-window]")?.getAttribute("data-stage") ?? null,
    composer: document.querySelector("[data-stage-composer]")?.getAttribute("data-stage-composer") ?? null,
  }));
  const stageAfter = (await rects(page)).find((r) => r.id?.startsWith("chat:"));
  await page.evaluate(() => document.querySelector('[data-lelu-stage="conversation"]')?.click());
  await page.waitForTimeout(400);
  return {
    modes,
    paneContent: { stageClicked, ...staged, geometryHeld: Boolean(stageBefore && stageAfter && Math.abs(stageBefore.w - stageAfter.w) < 3 && Math.abs(stageBefore.x - stageAfter.x) < 3) },
  };
}

export async function phaseCloseReopen(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(300);
  const before = await rects(page);
  const closed = await page.evaluate(() => {
    const win = document.querySelector("[data-lelu-module-window]");
    const id = win?.getAttribute("data-lelu-module-window") ?? null;
    (win?.querySelector('[aria-label^="Close "]'))?.click();
    return id;
  });
  await page.waitForTimeout(500);
  const afterClose = await rects(page);
  const reopened = await page.evaluate((id) => {
    const tabs = [...document.querySelectorAll("[data-lelu-workspace-bar] [role='tab']")];
    const label = id?.startsWith("chat:") ? "chat" : "evolution";
    const tab = tabs.find((t) => (t.textContent ?? "").toLowerCase().includes(label)) ?? tabs[0];
    (tab)?.click();
    return tab?.textContent?.trim() ?? null;
  }, closed);
  await page.waitForTimeout(700);
  const afterReopen = await rects(page);
  // A theme change with windows open must not remount them.
  await page.evaluate(() => document.querySelectorAll("[data-lelu-module-window]").forEach((el) => { el.dataset.probeStable = "window"; }));
  const tagged = await page.evaluate(() => document.querySelectorAll('[data-lelu-module-window][data-probe-stable="window"]').length);
  await page.evaluate(async () => { const m = await import("/src/core/worlds/cosmosTheme.ts"); m.setTheme("volcano"); });
  await sleep(500);
  const stillTagged = await page.evaluate(() => document.querySelectorAll('[data-lelu-module-window][data-probe-stable="window"]').length);
  return { before, closed, afterClose, reopened, afterReopen, restoredCount: afterReopen.length === before.length, themeKeepsWindows: { tagged, stillTagged } };
}

export async function phaseReload(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  const before = {
    mode: await page.evaluate(() => document.querySelector('[data-lelu-layout="split"]')?.getAttribute("aria-pressed")),
    windows: await rects(page),
    theme: (await themeNow(page)).current,
    thread: (await conversations(page)).find((c) => c.count > 0) ?? null,
  };
  await page.reload({ waitUntil: "load", timeout: 60000 });
  await page.waitForSelector('[data-workspace="genesis-unified"]', { timeout: 60000 });
  await page.waitForTimeout(2500);
  await hideGate(page);
  const after = {
    mode: await page.evaluate(() => document.querySelector('[data-lelu-layout="split"]')?.getAttribute("aria-pressed")),
    windows: await rects(page),
    theme: (await themeNow(page)).current,
    chatBox: await page.evaluate(() => Boolean(document.querySelector("[data-core-chat]"))),
    thread: (await conversations(page)).find((c) => c.id === before.thread?.id) ?? null,
  };
  return {
    before, after,
    layoutRestored: before.mode === after.mode && before.windows.length === after.windows.length,
    themePersisted: before.theme === after.theme,
    threadHeld: Boolean(before.thread && after.thread && after.thread.count === before.thread.count),
  };
}

export async function phaseLab(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.keyboard.press("Control+k");
  await page.waitForSelector('input[placeholder="Type a command or workspace…"]', { timeout: 10000 });
  await page.fill('input[placeholder="Type a command or workspace…"]', "Evolution");
  await page.waitForTimeout(300);
  const opened = await page.evaluate(() => {
    const item = [...document.querySelectorAll("[data-lelu-command], li, button")].find((el) => (el.textContent ?? "").includes("Open Evolution"));
    (item)?.click();
    return Boolean(item);
  });
  await page.waitForTimeout(1200);
  const tabClicked = await page.evaluate(() => {
    const tab = [...document.querySelectorAll('[role="tab"]')].find((t) => (t.textContent ?? "").trim() === "Laboratory");
    (tab)?.click();
    return Boolean(tab);
  });
  await page.waitForTimeout(1500);
  const lab = await page.evaluate(() => {
    const root = document.querySelector('[data-lab="root"]');
    const text = root?.textContent ?? "";
    const repo = document.querySelector('[data-lab="repository"]')?.textContent ?? "";
    return {
      mounted: Boolean(root),
      tabs: [...document.querySelectorAll('[role="tab"]')].map((t) => (t.textContent ?? "").trim()).filter(Boolean),
      repository: repo.replace(/\s+/g, " ").slice(0, 400),
      hasBranch: /mission\/|branch/i.test(text),
      hasCommit: /\b[0-9a-f]{7,40}\b/.test(text),
      hasSource: /source/i.test(text),
      hasLimits: /limit/i.test(text),
      staticOnly: /STATIC-ONLY|not reachable|not set|unavailable/i.test(text),
      excerpt: text.replace(/\s+/g, " ").slice(0, 600),
      length: text.length,
    };
  });
  // Tab to Development, then back.
  const development = await page.evaluate(() => {
    const tab = [...document.querySelectorAll('[role="tab"]')].find((t) => (t.textContent ?? "").trim() === "Development");
    (tab)?.click();
    return Boolean(tab);
  });
  await page.waitForTimeout(1200);
  const devText = await page.evaluate(() => (document.querySelector("[data-dev-record], [data-lab]")?.textContent ?? "").replace(/\s+/g, " ").slice(0, 300));
  await page.evaluate(() => { const tab = [...document.querySelectorAll('[role="tab"]')].find((t) => (t.textContent ?? "").trim() === "Laboratory"); (tab)?.click(); });
  await page.waitForTimeout(900);
  const beforeTheme = await page.evaluate(() => document.querySelector('[data-lab="root"]')?.textContent?.length ?? 0);
  await page.evaluate(async () => { const m = await import("/src/core/worlds/cosmosTheme.ts"); m.setTheme("retro-terminal"); });
  await sleep(600);
  await page.evaluate(() => document.querySelector('[data-lelu-layout="stack"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  await sleep(800);
  const after = await page.evaluate(() => {
    const root = document.querySelector('[data-lab="root"]');
    const r = root?.getBoundingClientRect();
    return { present: Boolean(root), length: root?.textContent?.length ?? 0, visible: Boolean(r && r.width > 0 && r.height > 0) };
  });
  await page.evaluate(() => document.querySelector('[data-lelu-layout="split"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  await page.evaluate(async () => { const m = await import("/src/core/worlds/cosmosTheme.ts"); m.setTheme("primary-cosmos"); });
  return { opened, tabClicked, ...lab, developmentTab: development, developmentExcerpt: devText, survivesThemeAndLayout: { beforeTheme, ...after, intact: after.length === beforeTheme } };
}

export async function phaseFrames(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  const frames = await page.evaluate(async () => {
    const stamps = [];
    await new Promise((resolve) => {
      const start = performance.now();
      const tick = (t) => { stamps.push(t); if (t - start < 1500) requestAnimationFrame(tick); else resolve(); };
      requestAnimationFrame(tick);
    });
    const deltas = stamps.slice(1).map((t, i) => t - stamps[i]).sort((a, b) => a - b);
    return {
      frames: stamps.length, seconds: 1.5, avgFps: Math.round(stamps.length / 1.5),
      p95FrameMs: Math.round(deltas[Math.floor(deltas.length * 0.95)] ?? 0),
      memoryMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
      windowsOpen: document.querySelectorAll("[data-lelu-module-window]").length,
      renderer: (() => { const c = document.createElement("canvas"); const gl = c.getContext("webgl2") ?? c.getContext("webgl"); const dbg = gl?.getExtension("WEBGL_debug_renderer_info"); return dbg && gl ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : null; })(),
    };
  });
  return frames;
}

export const PHASE_BASE = BASE;
