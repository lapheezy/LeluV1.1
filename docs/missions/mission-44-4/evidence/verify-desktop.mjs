/**
 * Mission 44.4 — desktop integration validation, driven through the real UI.
 *
 * Run in the chat's cloud browser against the Vite dev server:
 *   const { run } = await import("/workspace/.../verify-desktop.mjs") — not used;
 * the function body is executed through the browser tool with `page` in scope,
 * with the server-side result written to docs/missions/mission-44-4/evidence/.
 *
 * Nothing here simulates a capability: every assertion reads the running app's
 * DOM, its localStorage workspace, or its own performance entries. Where an
 * action needs the app's own API (theme tokens), it reads the token the app set.
 */

export async function run(page, options = {}) {
  const BASE = options.base ?? page.url().split("?")[0];
  const out = { startedAt: new Date().toISOString(), base: BASE, steps: {}, errors: [] };
  const step = (name, value) => { out.steps[name] = value; return value; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const rects = () => page.evaluate(() =>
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

  const edge = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--w-edge").trim());
  const themeNow = () => page.evaluate(async () => {
    const m = await import("/src/core/worlds/cosmosTheme.ts");
    return { current: m.currentTheme(), count: m.themes().length, ids: m.themes().map((t) => t.id) };
  });
  const hideGate = async () => page.evaluate(() => {
    const gate = document.querySelector("[data-lelu-signin-gate]");
    if (gate) gate.style.display = "none";
  });

  try {
    /* ---------------------------------------------------------------- load */
    await page.setViewportSize({ width: 1440, height: 900 });
    // A first-run session: what the browser holds from an earlier session (an
    // open Universe, a restored layout) would otherwise decide the start screen.
    await page.goto(BASE, { waitUntil: "load", timeout: 60000 });
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    const t0 = Date.now();
    await page.goto(BASE, { waitUntil: "load", timeout: 60000 });
    await page.waitForSelector('[data-workspace="genesis-unified"]', { timeout: 60000 });
    const shellMs = Date.now() - t0;
    await page.waitForSelector("[data-core-chat]", { timeout: 60000 });
    const interactiveMs = Date.now() - t0;
    await hideGate();
    const timings = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0];
      const paints = Object.fromEntries(performance.getEntriesByType("paint").map((p) => [p.name, Math.round(p.startTime)]));
      return {
        domContentLoaded: Math.round(nav?.domContentLoadedEventEnd ?? 0),
        load: Math.round(nav?.loadEventEnd ?? 0),
        firstPaint: paints["first-paint"] ?? null,
        firstContentfulPaint: paints["first-contentful-paint"] ?? null,
        transferKB: Math.round(((nav?.transferSize ?? 0) / 1024)),
      };
    });
    step("load", {
      shellMs, interactiveMs, ...timings, viewport: "1440x900",
      barMode: await page.evaluate(() => document.querySelector("[data-lelu-workspace-bar]")?.getAttribute("data-lelu-workspace-bar") ?? null),
    });

    /* --------------------------------------------------------------- theme */
    await page.click('[data-core-chat] button[aria-label="Chat controls"]');
    await page.waitForSelector("[data-core-controls]", { timeout: 10000 });
    const picker = await page.evaluate(() => {
      const section = document.querySelector('[data-core-controls] [data-section="theme"]');
      return { sectionPresent: Boolean(section), buttons: section ? [...section.querySelectorAll("[data-theme]")].map((b) => b.getAttribute("data-theme")) : [] };
    });
    const registered = await themeNow();
    step("themePicker", {
      opens: picker.sectionPresent,
      buttons: picker.buttons.length,
      registeredThemes: registered.count,
      idsMatch: picker.buttons.length === registered.count && picker.buttons.every((id) => registered.ids.includes(id)),
    });

    // A draft is unrelated state: a theme switch must not destroy it.
    await page.fill("[data-core-chat] textarea", "draft survives a theme switch");
    await page.evaluate(() => {
      const w = document.querySelector("[data-core-chat] textarea");
      if (w) w.dataset.probeStable = "chat-draft";
    });

    const switches = {};
    for (const id of registered.ids) {
      const before = await edge();
      const t = Date.now();
      await page.click(`[data-core-controls] [data-theme="${id}"]`);
      let changed = false;
      for (let i = 0; i < 40; i++) {
        const now = await edge();
        if (now !== before) { changed = true; break; }
        await sleep(25);
      }
      const ms = Date.now() - t;
      const state = await page.evaluate(async () => {
        const m = await import("/src/core/worlds/cosmosTheme.ts");
        return m.currentTheme();
      });
      switches[id] = { ok: state === id, edge: await edge(), ms, tokenChanged: changed };
    }
    // Back to the primary Cosmos for the rest of the pass.
    await page.click(`[data-core-controls] [data-theme="primary-cosmos"]`);
    await sleep(200);
    const draftAfter = await page.evaluate(() => document.querySelector("[data-core-chat] textarea")?.value ?? null);
    const chatStable = await page.evaluate(() => document.querySelector('[data-probe-stable="chat-draft"]') !== null);
    step("themeSwitch", {
      measured: Object.keys(switches).length,
      allApplied: Object.values(switches).every((s) => s.ok),
      failures: Object.entries(switches).filter(([, s]) => !s.ok).map(([id]) => id),
      latencyMs: Object.fromEntries(Object.entries(switches).map(([id, s]) => [id, s.ms])),
      edges: Object.fromEntries(Object.entries(switches).map(([id, s]) => [id, s.edge])),
      draftSurvived: draftAfter === "draft survives a theme switch",
      chatNotRemounted: chatStable,
    });
    await page.fill("[data-core-chat] textarea", "");
    await page.click('[data-core-chat] button[aria-label="Chat controls"]'); // close controls

    /* --------------------------------------------------------- chat thread */
    const probe = `Mission 44.4 continuity probe ${Date.now().toString(36)}`;
    await page.fill("[data-core-chat] textarea", probe);
    await page.click('[data-core-chat] button[aria-label="Send to LÉLU"]');
    // The user's message is persisted by the app's own store; a reply may need a provider.
    let conv = null;
    for (let i = 0; i < 60; i++) {
      conv = await page.evaluate((text) => {
        try {
          const raw = localStorage.getItem("lelu.workspace");
          if (!raw) return null;
          const data = JSON.parse(raw);
          const list = data.conversations ?? data.state?.conversations ?? [];
          const c = list.find((x) => (x.messages ?? []).some((m) => m.role === "user" && m.text === text));
          if (!c) return null;
          return { id: c.id, title: c.title ?? null, messages: c.messages.map((m) => ({ role: m.role, text: (m.text ?? "").slice(0, 120), at: m.createdAt ?? m.at ?? null })) };
        } catch { return null; }
      }, probe);
      if (conv) break;
      await sleep(250);
    }
    step("thread", { probe, created: Boolean(conv), id: conv?.id ?? null, messages: conv?.messages ?? [] });
    const threadId = conv?.id ?? null;

    /* ---------------------------------------------------------- split view */
    // Two panes, through the Chat Universe (a real user path): a new chat
    // window, then the thread we just wrote in, then close the Universe so the
    // windows are the workspace.
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("lelu-open-universe")));
    await page.waitForTimeout(800);
    const newChatClicked = await page.evaluate(() => {
      const b = document.querySelector('[aria-label="New chat"]');
      if (!b) return false;
      b.click();
      return true;
    });
    await page.waitForTimeout(800);
    const cardClicked = await page.evaluate(() => {
      const card = [...document.querySelectorAll("button.lcu-card")].find((c) => !c.classList.contains("lcu-card-new"));
      if (!card) return false;
      card.click();
      return true;
    });
    await page.waitForTimeout(900);
    const closedUniverse = await page.evaluate(() => {
      const b = document.querySelector('[aria-label="Close Chat Universe"]');
      if (!b) return false;
      b.click();
      return true;
    });
    await page.waitForTimeout(600);
    let ids = await rects();
    step("panesOpened", { newChatClicked, cardClicked, closedUniverse, barMode: await page.evaluate(() => document.querySelector("[data-lelu-workspace-bar]")?.getAttribute("data-lelu-workspace-bar") ?? null), windows: ids });

    await page.evaluate(() => {
      const bar = document.querySelector("[data-lelu-workspace-bar]");
      const btn = bar?.querySelector('[data-lelu-layout="split"]');
      (btn)?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    const tSplit = Date.now();
    await page.waitForTimeout(500);
    const splitRects = await rects();
    step("split", {
      modePressed: await page.evaluate(() => document.querySelector('[data-lelu-layout="split"]')?.getAttribute("aria-pressed")),
      windows: splitRects,
      overlaps: overlaps(splitRects),
      bothVisible: splitRects.filter((r) => r.visible).length,
      transitionMs: Date.now() - tSplit,
      geometryStable: JSON.stringify(splitRects.map((r) => [r.id, r.x, r.w])) === JSON.stringify((await rects()).map((r) => [r.id, r.x, r.w])),
    });

    // Resize the first pane by dragging its real grip.
    const firstId = splitRects[0]?.id;
    const before = splitRects[0];
    const grip = await page.evaluate((id) => {
      const win = document.querySelector(`[data-lelu-module-window="${id}"]`);
      const g = win?.querySelector('[title="Resize"]');
      if (!g) return null;
      const r = g.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, firstId);
    let afterResize = null;
    if (grip) {
      await page.mouse.move(grip.x, grip.y);
      await page.mouse.down();
      await page.mouse.move(grip.x + 120, grip.y + 60, { steps: 12 });
      await page.mouse.up();
      await page.waitForTimeout(300);
      afterResize = (await rects()).find((r) => r.id === firstId) ?? null;
    }
    step("resize", { grip: Boolean(grip), before: before ?? null, after: afterResize, grew: Boolean(before && afterResize && afterResize.w > before.w && afterResize.h > before.h) });

    // Change one pane's content: stage the conversation, geometry must not move.
    const stageBefore = (await rects()).find((r) => r.id?.startsWith("chat:"));
    const stageClicked = await page.evaluate(() => {
      const btn = document.querySelector('[data-lelu-stage="cinematic"]');
      if (!btn) return false;
      btn.click();
      return true;
    });
    await page.waitForTimeout(700);
    const stageState = await page.evaluate(() => ({
      win: document.querySelector("[data-lelu-universe-window]")?.getAttribute("data-stage") ?? null,
      composer: document.querySelector("[data-stage-composer]")?.getAttribute("data-stage-composer") ?? null,
    }));
    const stageRect = (await rects()).find((r) => r.id?.startsWith("chat:"));
    await page.evaluate(() => document.querySelector('[data-lelu-stage="conversation"]')?.click());
    await page.waitForTimeout(400);
    step("paneContent", { stageClicked, ...stageState, geometryHeld: Boolean(stageBefore && stageRect && Math.abs(stageBefore.w - stageRect.w) < 3 && Math.abs(stageBefore.x - stageRect.x) < 3) });

    // Every layout mode: record geometry and overlaps, return to split.
    const modes = {};
    for (const mode of ["auto", "tile", "split", "focus", "stack", "fullscreen"]) {
      await page.evaluate((m) => document.querySelector(`[data-lelu-layout="${m}"]`)?.dispatchEvent(new MouseEvent("click", { bubbles: true })), mode);
      await page.waitForTimeout(450);
      const rs = await rects();
      modes[mode] = {
        pressed: await page.evaluate((m) => document.querySelector(`[data-lelu-layout="${m}"]`)?.getAttribute("aria-pressed"), mode),
        windows: rs,
        overlaps: overlaps(rs),
      };
    }
    await page.evaluate(() => document.querySelector('[data-lelu-layout="split"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    await page.waitForTimeout(400);
    step("layoutModes", modes);

    // Close one pane, then reopen it from the workspace bar.
    const closed = await page.evaluate(() => {
      const win = document.querySelector("[data-lelu-module-window]");
      const id = win?.getAttribute("data-lelu-module-window") ?? null;
      const close = win?.querySelector('[aria-label^="Close "]');
      (close)?.click();
      return id;
    });
    await page.waitForTimeout(500);
    const afterClose = await rects();
    const reopened = await page.evaluate((id) => {
      const tabs = [...document.querySelectorAll("[data-lelu-workspace-bar] [role='tab']")];
      const label = id?.startsWith("chat:") ? "chat" : "evolution";
      const tab = tabs.find((t) => (t.textContent ?? "").toLowerCase().includes(label));
      if (!tab) return false;
      tab.click();
      return true;
    }, closed);
    await page.waitForTimeout(600);
    const afterReopen = await rects();
    step("closeReopen", { closed, afterClose, reopened, afterReopen, countRestored: afterReopen.length === afterClose.length + 1 });

    // Theme change with windows open: no window may remount or lose its id.
    await page.evaluate(() => {
      document.querySelectorAll("[data-lelu-module-window]").forEach((el) => { el.dataset.probeStable = "window"; });
    });
    await page.evaluate(async () => {
      const m = await import("/src/core/worlds/cosmosTheme.ts");
      m.setTheme("volcano");
    });
    await sleep(400);
    const windowsAfterTheme = await page.evaluate(() => document.querySelectorAll('[data-lelu-module-window][data-probe-stable="window"]').length);
    step("themeKeepsWindows", { tagged: afterReopen.length, stillTagged: windowsAfterTheme });

    /* ------------------------------------------------------------- reload */
    const beforeReload = {
      mode: await page.evaluate(() => document.querySelector('[data-lelu-layout="split"]')?.getAttribute("aria-pressed")),
      windows: await rects(),
      theme: await themeNow().then((t) => t.current),
    };
    await page.reload({ waitUntil: "load", timeout: 60000 });
    await page.waitForSelector('[data-workspace="genesis-unified"]', { timeout: 60000 });
    await page.waitForSelector("[data-core-chat]", { timeout: 60000 });
    await hideGate();
    await page.waitForTimeout(1500);
    const afterReload = {
      mode: await page.evaluate(() => document.querySelector('[data-lelu-layout="split"]')?.getAttribute("aria-pressed")),
      windows: await rects(),
      theme: await themeNow().then((t) => t.current),
    };
    const threadAfterReload = await page.evaluate((id) => {
      try {
        const data = JSON.parse(localStorage.getItem("lelu.workspace") ?? "{}");
        const list = data.conversations ?? data.state?.conversations ?? [];
        const c = list.find((x) => x.id === id);
        return c ? { found: true, messages: c.messages.map((m) => ({ role: m.role, text: (m.text ?? "").slice(0, 120) })), title: c.title } : { found: false };
      } catch (e) { return { found: false, error: String(e) }; }
    }, threadId);
    step("reload", {
      before: beforeReload,
      after: afterReload,
      layoutRestored: beforeReload.mode === afterReload.mode && afterReload.windows.length === beforeReload.windows.length,
      themePersisted: afterReload.theme === "volcano",
      thread: threadAfterReload,
      messageCountHeld: (threadAfterReload.messages?.length ?? 0) >= 1,
    });

    /* ---------------------------------------------------------- laboratory */
    await page.keyboard.press("Control+k");
    await page.waitForSelector('input[placeholder="Type a command or workspace…"]', { timeout: 10000 });
    await page.fill('input[placeholder="Type a command or workspace…"]', "Evolution");
    await page.waitForTimeout(250);
    await page.evaluate(() => [...document.querySelectorAll("[data-lelu-command], li, button")].find((el) => (el.textContent ?? "").includes("Open Evolution"))?.click());
    await page.waitForTimeout(900);
    const labTab = await page.evaluate(() => {
      const tab = [...document.querySelectorAll('[role="tab"]')].find((t) => (t.textContent ?? "").trim() === "Laboratory");
      (tab)?.click();
      return Boolean(tab);
    });
    await page.waitForTimeout(1200);
    const lab = await page.evaluate(() => {
      const root = document.querySelector('[data-lab="root"]');
      const text = root?.textContent ?? "";
      return {
        mounted: Boolean(root),
        tabs: [...document.querySelectorAll('[role="tab"]')].map((t) => (t.textContent ?? "").trim()).filter(Boolean),
        hasBranch: /mission\/44-|branches|remote heads/i.test(text),
        hasCommit: /\b[0-9a-f]{7,40}\b/.test(text),
        hasSource: /source/i.test(text),
        hasLimits: /limit/i.test(text),
        staticOnly: /STATIC-ONLY|not reachable|not set/i.test(text),
        excerpt: text.replace(/\s+/g, " ").slice(0, 700),
      };
    });
    step("laboratory", { tabClicked: labTab, ...lab });

    const labBefore = await page.evaluate(() => document.querySelector('[data-lab="root"]')?.textContent?.length ?? 0);
    await page.evaluate(async () => { const m = await import("/src/core/worlds/cosmosTheme.ts"); m.setTheme("retro-terminal"); });
    await sleep(500);
    await page.evaluate(() => document.querySelector('[data-lelu-layout="stack"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    await sleep(600);
    const labAfter = await page.evaluate(() => ({
      present: Boolean(document.querySelector('[data-lab="root"]')),
      length: document.querySelector('[data-lab="root"]')?.textContent?.length ?? 0,
      panelVisible: (() => { const r = document.querySelector('[data-lab="root"]')?.getBoundingClientRect(); return Boolean(r && r.width > 0 && r.height > 0); })(),
    }));
    step("laboratorySurvives", { textLengthBefore: labBefore, ...labAfter, intact: labAfter.length === labBefore });

    await page.evaluate(() => document.querySelector('[data-lelu-layout="split"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    await sleep(300);
    await page.evaluate(async () => { const m = await import("/src/core/worlds/cosmosTheme.ts"); m.setTheme("primary-cosmos"); });

    /* ---------------------------------------------------------- perf probe */
    const frames = await page.evaluate(async () => {
      const stamps = [];
      await new Promise((resolve) => {
        const start = performance.now();
        const tick = (t) => { stamps.push(t); if (t - start < 1500) requestAnimationFrame(tick); else resolve(); };
        requestAnimationFrame(tick);
      });
      const deltas = stamps.slice(1).map((t, i) => t - stamps[i]);
      deltas.sort((a, b) => a - b);
      return {
        frames: stamps.length,
        seconds: 1.5,
        avgFps: Math.round(stamps.length / 1.5),
        p95FrameMs: Math.round(deltas[Math.floor(deltas.length * 0.95)] ?? 0),
        memoryMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
      };
    });
    step("frames", frames);
  } catch (error) {
    out.errors.push(String(error && error.stack ? error.stack.split("\n").slice(0, 4).join(" | ") : error));
  }
  out.finishedAt = new Date().toISOString();
  return out;
}
