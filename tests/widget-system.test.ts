/**
 * LÉLU — WIDGET SYSTEM TESTS
 *
 * Covers the registry, add/remove/move/resize/edit/reorder, the live refresh
 * loop, LÉLU's own widget agent actions, multi-browser views and the News
 * fetch path (real endpoints only, mocked transport for the test).
 */

import test from "node:test";
import assert from "node:assert/strict";

import WidgetStore from "../src/core/widgets/WidgetStore";
import { BUILTIN_WIDGETS, WIDGET_SKINS, definitionFor } from "../src/core/widgets/catalog";
import {
  addView,
  backView,
  boardInsets,
  createWidget,
  layoutWidgets,
  moveWidget,
  readWidgetState,
  reorderWidget,
  resizeWidget,
  switchView,
  transformWidget,
  WIDGET_STORAGE_KEY,
} from "../src/core/widgets/model";
import { headlinesFromText, loadNews, parseNewsFeed } from "../src/core/widgets/news";
import { INTERFACE_EXECUTORS, INTERFACE_TOOLS } from "../src/core/interface/InterfaceTools";
import type { WidgetSnapshot } from "../src/core/widgets/types";

function freshStore(): WidgetStore {
  WidgetStore.resetForTests();
  WidgetStore.resetDefinitionsForTests();
  const store = WidgetStore.getInstance();
  store.clear();
  const staticCollector = (widget: { title: string; kind: string }) => ({
    status: "live" as const,
    title: widget.title,
    lines: [`live ${widget.kind}`],
    source: "test",
    fetchedAt: 1000,
  });
  for (const definition of BUILTIN_WIDGETS) store.setCollector(definition.kind, staticCollector);
  return store;
}

const executor = (id: string) => INTERFACE_EXECUTORS.find((item) => item.id === id)!;
const toolDef = (id: string) => INTERFACE_TOOLS.find((item) => item.id === id);

/* ------------------------------- registry ------------------------------- */

test("registry covers every non-UI subsystem on main, with looks and multi-view defaults", () => {
  const kinds = BUILTIN_WIDGETS.map((definition) => definition.kind);
  for (const required of ["brain", "agents", "memory", "tasks", "missions", "system", "notifications", "eagle-eye", "cosmos", "calendar", "news", "browser"]) {
    assert.ok(kinds.includes(required as never), `${required} has a widget definition`);
  }
  for (const definition of BUILTIN_WIDGETS) {
    assert.ok(definition.title && definition.body && definition.source, `${definition.kind} has title/body/source`);
    assert.ok(definition.views.length >= 1, `${definition.kind} has at least one view`);
    assert.ok(WIDGET_SKINS.some((skin) => skin.id === definition.skin), `${definition.kind} has a real skin`);
  }
  assert.ok(WIDGET_SKINS.length >= 5, "several real looks exist");
  const browser = definitionFor("browser")!;
  assert.ok(browser.views.length >= 3, "browser widget opens with several tabs");
  assert.ok(browser.views.every((view) => view.kind === "browser" && view.url?.startsWith("http")), "browser views point at real pages");
  const news = definitionFor("news")!;
  assert.ok(news.views.some((view) => view.kind === "news") && news.views.some((view) => view.kind === "browser"), "news widget can show headlines and the live page");
});

test("the registry accepts a new definition at runtime without a code change", () => {
  WidgetStore.resetDefinitionsForTests();
  WidgetStore.register({
    kind: "cosmos",
    title: "Cosmos Custom",
    body: "registered at runtime",
    glyph: "✦",
    source: "cosmos",
    skin: "hud",
    width: 300,
    height: 150,
    refreshMs: 5000,
    views: [{ label: "Custom", kind: "panel", source: "cosmos" }],
  });
  const definition = WidgetStore.definition("cosmos");
  assert.equal(definition?.title, "Cosmos Custom");
  assert.equal(WidgetStore.definitionsList().find((item) => item.kind === "cosmos")?.body, "registered at runtime");
  WidgetStore.resetDefinitionsForTests();
  assert.equal(WidgetStore.definition("cosmos")?.title, "Cosmos");
});

/* ---------------------- add / remove / move / resize -------------------- */

test("widgets can be added, edited, moved, resized, reordered and removed", () => {
  const store = freshStore();
  const news = store.add("news", { by: "heru", x: 100, y: 80, width: 420, height: 230 });
  const memory = store.add("memory");
  assert.equal(store.getState().widgets.length, 2);
  assert.ok(news.id && memory.id);

  assert.equal(store.update(news.id, { title: "Heru News", body: "edited", source: "clock", skin: "terminal", refreshMs: 9000 }), true);
  let edited = store.find(news.id)!;
  assert.equal(edited.title, "Heru News");
  assert.equal(edited.body, "edited");
  assert.equal(edited.source, "clock");
  assert.equal(edited.skin, "terminal");
  assert.equal(edited.settings.refreshMs, 9000);

  assert.equal(store.move(news.id, 220, 140), true);
  let moved = store.find(news.id)!;
  assert.equal(moved.x, 220);
  assert.equal(moved.y, 140);
  assert.equal(moved.manual, true);

  assert.equal(store.resize(news.id, 510, 310), true);
  let resized = store.find(news.id)!;
  assert.equal(resized.width, 510);
  assert.equal(resized.height, 310);
  assert.equal(resized.manual, true);

  assert.equal(store.reorder(memory.id, 0), true);
  const ordered = [...store.getState().widgets].sort((a, b) => a.order - b.order);
  assert.equal(ordered[0].id, memory.id);
  assert.equal(ordered[1].id, news.id);

  assert.equal(store.remove(memory.id), true);
  assert.equal(store.find(memory.id), undefined);
  // Add it back — the subsystem is untouched, only its card returns.
  const back = store.add("memory");
  assert.equal(back.kind, "memory");
  assert.equal(store.getState().widgets.length, 2);
});

test("store persists its board through the existing KvStore shape and reads it back", () => {
  const store = freshStore();
  const widget = store.add("calendar", { title: "Clock", skin: "neon" });
  store.update(widget.id, { x: 42, y: 84, width: 333, height: 222 });
  const raw = JSON.parse(JSON.stringify(store.getState())) as unknown;
  const parsed = readWidgetState(raw);
  assert.equal(parsed.version, 1);
  assert.equal(parsed.widgets.length, 1);
  assert.equal(parsed.widgets[0].title, "Clock");
  assert.equal(parsed.widgets[0].skin, "neon");
  assert.equal(parsed.widgets[0].x, 42);
  assert.equal(parsed.widgets[0].width, 333);
  assert.equal(parsed.widgets[0].views.length, 2);
  assert.ok(WIDGET_STORAGE_KEY.endsWith("widgets.v1"));
  // A fresh store on the same persisted data is not seeded again once a board exists.
  const seeded = readWidgetState({ version: 1, open: true, widgets: [], updatedAt: 1 });
  assert.equal(seeded.widgets.length, 0);
  assert.equal(seeded.open, true);
});

/* ------------------------------- layout --------------------------------- */

test("desktop and phone layouts tile widgets inside the safe area, clear of the composer", () => {
  const widgets = ["news", "browser", "notifications", "calendar", "system", "memory"].map((kind, index) =>
    createWidget(kind as never, { id: `w-${kind}`, order: index, z: index + 1 }),
  );
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const laid = layoutWidgets(widgets, viewport);
    const insets = boardInsets(viewport);
    assert.equal(laid.length, widgets.length);
    // A phone stacks six cards one under another: the board scrolls below its first cards.
    const scrolls = laid.some((widget) => widget.y + widget.height > viewport.height - insets.bottom + 1);
    assert.equal(scrolls, viewport.width < 720, `only the phone stack scrolls at ${viewport.width}`);
    for (const widget of laid) {
      assert.ok(widget.width >= 120 && widget.height >= 80, `${widget.kind} keeps usable size at ${viewport.width}`);
      assert.ok(widget.x >= insets.left - 1, `${widget.kind} starts after the left inset`);
      assert.ok(widget.y >= insets.top - 1, `${widget.kind} starts below the top inset`);
      assert.ok(widget.x + widget.width <= viewport.width - insets.right + 1, `${widget.kind} ends before the right edge`);
      if (!scrolls || widget.y === insets.top) assert.ok(widget.y + widget.height <= viewport.height - insets.bottom + 1, `${widget.kind} stays above the composer`);
    }
    for (let i = 0; i < laid.length; i += 1) {
      for (let j = i + 1; j < laid.length; j += 1) {
        const a = laid[i];
        const b = laid[j];
        const overlap = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
        assert.equal(overlap, false, `${a.kind} and ${b.kind} do not overlap at ${viewport.width}`);
      }
    }
  }
  // A hand-placed widget stays where the person / LÉLU put it.
  const moved = moveWidget(widgets, "w-news", 250, 180, { width: 1440, height: 900 });
  const laidAfter = layoutWidgets(moved, { width: 1440, height: 900 });
  const pinned = laidAfter.find((widget) => widget.id === "w-news")!;
  assert.equal(pinned.x, 250);
  assert.equal(pinned.y, 180);
});

test("phone layout stacks every card and folded bar full width, one per row", () => {
  const viewport = { width: 390, height: 844 };
  const widgets = ["news", "browser", "notifications", "calendar"].map((kind, index) =>
    createWidget(kind as never, { id: `w-${kind}`, order: index }),
  );
  const folded = { ...createWidget("memory", { id: "w-memory", order: 4 }), minimized: true };
  const laid = layoutWidgets([...widgets, folded], viewport);
  const left = 8;
  const width = viewport.width - 16;
  for (const widget of laid) {
    assert.equal(widget.x, left, `${widget.kind} fills the phone width from the left margin`);
    assert.equal(widget.width, width, `${widget.kind} is full width`);
  }
  const open = laid.filter((widget) => !widget.minimized).sort((a, b) => a.y - b.y);
  for (let i = 1; i < open.length; i += 1) assert.ok(open[i].y >= open[i - 1].y + open[i - 1].height, `${open[i].kind} sits below the card before it, not on it`);
  const bar = laid.find((widget) => widget.id === "w-memory")!;
  assert.ok(bar.y >= open[open.length - 1].y + open[open.length - 1].height, "the folded bar sits below the open cards");
  assert.ok(bar.height < 60, "a folded bar is a title bar");
});

/* --------------------------- multi-browsing ----------------------------- */

test("each widget is multi-browsing: add endless views, switch, go back, close and transform", () => {
  const store = freshStore();
  const widget = store.add("memory");
  assert.ok(widget.views.length >= 2, "every widget starts with multiple views");
  const original = widget.activeViewId;

  const tabA = store.addView(widget.id, { url: "https://news.google.com/", label: "News", kind: "browser", source: "neko" });
  const tabB = store.addView(widget.id, { url: "https://www.bbc.com/news", label: "BBC", kind: "browser", source: "neko" });
  const tabC = store.addView(widget.id, { url: "https://en.wikipedia.org/wiki/Bioluminescence", label: "Wikipedia", kind: "browser", source: "neko" });
  assert.ok(tabA && tabB && tabC);
  let current = store.find(widget.id)!;
  assert.equal(current.views.length, widget.views.length + 3, "views are unlimited");
  assert.equal(current.activeViewId, tabC, "a new tab becomes active");

  assert.equal(store.switchView(widget.id, tabA), true);
  current = store.find(widget.id)!;
  assert.equal(current.activeViewId, tabA);
  assert.equal(store.backView(widget.id), true);
  current = store.find(widget.id)!;
  assert.equal(current.activeViewId, tabC, "back returns to the previous tab");
  assert.equal(store.backView(widget.id), true);
  current = store.find(widget.id)!;
  assert.equal(current.activeViewId, tabB, "back walks its own history");
  assert.equal(store.backView(widget.id), true);
  current = store.find(widget.id)!;
  assert.equal(current.activeViewId, original, "history stops at the original view");
  assert.equal(store.backView(widget.id), false, "no earlier view is reported honestly");

  assert.equal(store.removeView(widget.id, tabC), true);
  current = store.find(widget.id)!;
  assert.equal(current.views.some((view) => view.id === tabC), false);

  assert.equal(store.transform(widget.id, "terminal"), true);
  assert.equal(store.find(widget.id)!.skin, "terminal");
  assert.equal(store.transform(widget.id), true);
  assert.notEqual(store.find(widget.id)!.skin, "terminal", "transform cycles real looks");
});

test("pure view operations preserve history and never drop the last view", () => {
  let widgets = [createWidget("browser", { id: "b1" })];
  const initial = widgets[0].activeViewId;
  const added = addView(widgets, "b1", { url: "https://example.com/a", label: "A" });
  widgets = added.widgets;
  assert.ok(added.view);
  assert.equal(widgets[0].activeViewId, added.view!.id);
  widgets = switchView(widgets, "b1", initial);
  assert.equal(widgets[0].activeViewId, initial);
  widgets = backView(widgets, "b1");
  assert.equal(widgets[0].activeViewId, added.view!.id);
  widgets = transformWidget(widgets, "b1", "neon");
  assert.equal(widgets[0].skin, "neon");
  // Resizing/moving never drops the views.
  widgets = resizeWidget(widgets, "b1", 500, 300);
  widgets = moveWidget(widgets, "b1", 10, 20);
  assert.equal(widgets[0].views.length, 4);
  // Reordering keeps every widget.
  const two = [...widgets, createWidget("memory", { id: "m1", order: 1 })];
  const ordered = reorderWidget(two, "m1", 0);
  assert.equal(ordered.find((item) => item.id === "m1")?.order, 0);
});

/* ------------------------------ live data ------------------------------- */

test("live refresh updates a widget from its collector and records the fetch time", async () => {
  const store = freshStore();
  const widget = store.add("system");
  let calls = 0;
  store.setCollector("system", (item, context) => {
    calls += 1;
    return {
      status: "live",
      title: item.title,
      lines: [`refresh #${calls} at ${context.now}`],
      source: "test",
      fetchedAt: context.now,
    };
  });
  const first = await store.refresh(widget.id, { now: 5000 });
  assert.equal(first?.status, "live");
  assert.deepEqual(first?.lines, ["refresh #1 at 5000"]);
  assert.equal(store.find(widget.id)!.lastRefreshedAt, 5000);
  assert.equal(store.find(widget.id)!.snapshot?.lines[0], "refresh #1 at 5000");

  const second = await store.refresh(widget.id, { now: 9000, force: true });
  assert.equal(second?.lines[0], "refresh #2 at 9000");
  assert.equal(store.find(widget.id)!.lastRefreshedAt, 9000);
});

test("the scheduler loop refreshes only widgets whose own timer is due", async () => {
  const store = freshStore();
  const calendar = store.add("calendar", { settings: { refreshMs: 1000 } });
  const news = store.add("news", { settings: { refreshMs: 60000 } });
  let calendarCalls = 0;
  let newsCalls = 0;
  store.setCollector("calendar", (item, context) => {
    calendarCalls += 1;
    return { status: "live", title: item.title, lines: [`${context.now}`], source: "clock", fetchedAt: context.now };
  });
  store.setCollector("news", (item, context) => {
    newsCalls += 1;
    return { status: "live", title: item.title, lines: [`${context.now}`], source: "news", fetchedAt: context.now };
  });

  assert.equal(await store.tick(1000), 2, "both refresh on their first tick");
  assert.equal(calendarCalls, 1);
  assert.equal(newsCalls, 1);
  await store.tick(1500);
  assert.equal(calendarCalls, 1, "calendar is not due yet");
  await store.tick(2100);
  assert.equal(calendarCalls, 2, "calendar refreshed after its 1s timer");
  assert.equal(newsCalls, 1, "news keeps its 60s timer");
  assert.equal(store.find(calendar.id)!.lastRefreshedAt, 2100);
  assert.equal(store.find(news.id)!.lastRefreshedAt, 1000);
});

test("a data change in a real subsystem refreshes its widget at once", async () => {
  const store = freshStore();
  const notifications = store.add("notifications");
  const memory = store.add("memory");
  let notificationRefreshes = 0;
  store.setCollector("notifications", (item, context) => {
    notificationRefreshes += 1;
    return { status: "live", title: item.title, lines: [`notification refresh ${notificationRefreshes}`], source: "inbox", fetchedAt: context.now };
  });
  await store.refreshKinds(["notifications"], { now: 100 });
  assert.equal(notificationRefreshes, 1);
  await store.refreshKinds(["notifications"], { now: 200 });
  assert.equal(notificationRefreshes, 2);
  assert.equal(store.find(notifications.id)!.snapshot?.lines[0], "notification refresh 2");
  assert.equal(store.find(memory.id)!.lastRefreshedAt, 0, "unrelated widgets are untouched");
});

/* --------------------------- LÉLU's own actions -------------------------- */

test("LÉLU has widget tools registered on her existing interface tool surface", () => {
  for (const id of ["widgets.list", "widgets.present", "widgets.create", "widgets.update", "widgets.remove", "widgets.reorder", "widgets.browse", "widgets.refresh"]) {
    assert.ok(toolDef(id), `${id} is registered in INTERFACE_TOOLS`);
    assert.ok(executor(id), `${id} has an executor`);
  }
  assert.equal(toolDef("widgets.create")!.riskLevel, 0);
  assert.equal(toolDef("widgets.browse")!.riskLevel, 0);
});

test("LÉLU creates, changes, multi-browses, reorders and removes widgets through her actions", async () => {
  const store = freshStore();
  // LÉLU presents several widgets at once through her tool.
  const presented = await executor("widgets.present").run({ widgets: ["news", "browser", "notifications", "calendar"] });
  assert.equal(presented.ok, true);
  assert.equal(store.getState().open, true);
  assert.equal(store.getState().widgets.length, 4);
  assert.ok(store.getState().widgets.every((widget) => widget.updatedBy === "lelu"), "presented widgets show LÉLU as the actor");

  // LÉLU creates a new widget without a code change.
  const created = await executor("widgets.create").run({
    kind: "browser",
    title: "LÉLU Research Window",
    skin: "hud",
    url: "https://news.google.com/",
    refreshSec: 30,
  });
  assert.equal(created.ok, true);
  const createdId = (created.data as { id: string }).id;
  let widget = store.find(createdId)!;
  assert.equal(widget.title, "LÉLU Research Window");
  assert.equal(widget.skin, "hud");
  assert.equal(widget.settings.refreshMs, 30000);
  assert.equal(widget.updatedBy, "lelu");

  // LÉLU changes it.
  const updated = await executor("widgets.update").run({ id: createdId, title: "LÉLU World Desk", skin: "neon", width: 460, height: 280 });
  assert.equal(updated.ok, true);
  widget = store.find(createdId)!;
  assert.equal(widget.title, "LÉLU World Desk");
  assert.equal(widget.skin, "neon");
  assert.equal(widget.width, 460);
  assert.equal(widget.height, 280);

  // LÉLU opens another tab, switches between tabs and goes back in the widget.
  const added = await executor("widgets.browse").run({ id: createdId, action: "window", url: "https://www.bbc.com/news", label: "BBC" });
  assert.equal(added.ok, true);
  const tabId = (added.data as { viewId: string }).viewId;
  widget = store.find(createdId)!;
  assert.equal(widget.activeViewId, tabId);
  const switched = await executor("widgets.browse").run({ id: createdId, action: "switch", label: "Neko live" });
  assert.equal(switched.ok, true);
  assert.ok(store.find(createdId)!.activeViewId !== tabId);
  const back = await executor("widgets.browse").run({ id: createdId, action: "back" });
  assert.equal(back.ok, true);
  assert.equal(store.find(createdId)!.activeViewId, tabId);
  const transformed = await executor("widgets.browse").run({ id: createdId, action: "transform", skin: "terminal" });
  assert.equal(transformed.ok, true);
  assert.equal(store.find(createdId)!.skin, "terminal");

  // LÉLU reorders and removes.
  const reordered = await executor("widgets.reorder").run({ id: createdId, index: 0 });
  assert.equal(reordered.ok, true);
  assert.equal([...store.getState().widgets].sort((a, b) => a.order - b.order)[0].id, createdId);
  const removed = await executor("widgets.remove").run({ id: createdId });
  assert.equal(removed.ok, true);
  assert.equal(store.find(createdId), undefined);
  assert.equal(store.getState().widgets.length, 4, "the other widgets stay");

  const list = await executor("widgets.list").run({});
  assert.equal(list.ok, true);
  assert.match(list.content, /4 widget/);
});

/* ------------------------------ news path ------------------------------- */

const RSS_XML = `<?xml version="1.0"?><rss><channel>
  <item><title>First real headline</title><link>https://news.example/a</link><pubDate>${new Date(1_700_000_000_000).toUTCString()}</pubDate><source>Example News</source><description>First summary</description></item>
  <item><title><![CDATA[Second real headline]]></title><link>https://news.example/b</link><pubDate>${new Date(1_700_000_600_000).toUTCString()}</pubDate><source>Example Wire</source></item>
</channel></rss>`;

test("the news parser turns a real RSS feed into headlines with source and time", () => {
  const now = 1_700_000_900_000;
  const headlines = parseNewsFeed(RSS_XML, "Google News", now);
  assert.equal(headlines.length, 2);
  assert.equal(headlines[0].title, "First real headline");
  assert.equal(headlines[0].source, "Example News");
  assert.equal(headlines[0].timeLabel, "15m ago");
  assert.equal(headlines[0].url, "https://news.example/a");
  assert.equal(headlines[1].title, "Second real headline");
  assert.equal(headlines[1].source, "Example Wire");
  assert.equal(headlines[1].timeLabel, "5m ago");
});

test("the news fetch path reads the real RSS bridge and loads the page in Neko live", async () => {
  const calls: string[] = [];
  const mockFetch = async (input: string, init?: RequestInit) => {
    calls.push(input);
    if (input.startsWith("/api/rss/search")) {
      return new Response(JSON.stringify({ ok: true, configured: true, data: [
        { id: "1", title: "Top story one", content: "summary", url: "https://news.example/1", source: "Example News", timestamp: new Date(1_700_000_000_000).toISOString() },
        { id: "2", title: "Top story two", content: "summary", url: "https://news.example/2", source: "Example Wire", timestamp: new Date(1_700_000_300_000).toISOString() },
      ] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (input === "/api/neko/navigate") {
      assert.equal(init?.method, "POST");
      assert.deepEqual(JSON.parse(String(init?.body)), { url: "https://news.google.com/" });
      return new Response(JSON.stringify({ ok: true, url: "https://news.google.com/", detail: "opened in Neko: Google News" }), { status: 200 });
    }
    if (input === "/api/neko/inspect") {
      return new Response(JSON.stringify({ ok: true, url: "https://news.google.com/", title: "Google News - Top stories", text: "Top stories from real news" }), { status: 200 });
    }
    if (input.startsWith("/api/browse")) {
      return new Response(JSON.stringify({ ok: true, url: "https://news.google.com/", title: "Google News", text: "fallback page", embeddable: true }), { status: 200 });
    }
    throw new Error(`unexpected fetch ${input}`);
  };
  const snapshot: WidgetSnapshot = await loadNews({ fetchImpl: mockFetch, now: 1_700_000_600_000, limit: 2 });
  assert.equal(snapshot.status, "live");
  assert.equal(snapshot.headlines?.length, 2);
  assert.equal(snapshot.headlines?.[0].title, "Top story one");
  assert.equal(snapshot.headlines?.[0].source, "Example News");
  assert.equal(snapshot.headlines?.[0].timeLabel, "10m ago");
  assert.equal(snapshot.headlines?.[1].source, "Example Wire");
  assert.equal(snapshot.livePage?.ok, true);
  assert.equal(snapshot.livePage?.url, "https://news.google.com/");
  assert.match(snapshot.livePage?.title ?? "", /Google News/);
  assert.equal(snapshot.meta?.nekoOk, true, "the real page was loaded through Neko");
  assert.equal(snapshot.meta?.via, "rss");
  assert.ok(calls.includes("/api/rss/search?query=top%20stories"));
  assert.ok(calls.includes("/api/neko/navigate"));
  assert.ok(calls.includes("/api/neko/inspect"));
});

test("the news path falls back to the real page loaded in Neko when the feed is empty", async () => {
  const mockFetch = async (input: string) => {
    if (input.startsWith("/api/rss/search")) {
      return new Response(JSON.stringify({ ok: false, configured: false, error: "No RSS feeds are configured." }), { status: 503 });
    }
    if (input === "/api/neko/navigate") {
      return new Response(JSON.stringify({ ok: true, url: "https://news.google.com/", detail: "opened in Neko" }), { status: 200 });
    }
    if (input === "/api/neko/inspect") {
      return new Response(JSON.stringify({
        ok: true,
        url: "https://news.google.com/",
        title: "Google News - Top stories",
        text: "A real headline from the Neko browser page today\nAnother current story from the live Neko page now",
      }), { status: 200 });
    }
    if (input.startsWith("/api/browse")) {
      return new Response(JSON.stringify({ ok: true, url: "https://news.google.com/", title: "Google News", text: "A real headline from the reader page today\nAnother story from the reader page now", embeddable: true }), { status: 200 });
    }
    throw new Error(`unexpected fetch ${input}`);
  };
  const snapshot = await loadNews({ fetchImpl: mockFetch, now: 1_700_000_600_000, limit: 4 });
  assert.equal(snapshot.status, "live");
  assert.equal(snapshot.meta?.via, "neko-page");
  assert.ok((snapshot.headlines?.length ?? 0) >= 2);
  assert.equal(snapshot.headlines?.[0].source, "news.google.com");
  assert.equal(snapshot.meta?.nekoOk, true);
});

test("the news path reports a real error when every source fails — never inventing headlines", async () => {
  const failFetch = async () => {
    throw new Error("offline");
  };
  const snapshot = await loadNews({ fetchImpl: failFetch, now: 1000 });
  assert.equal(snapshot.status, "error");
  assert.equal(snapshot.headlines?.length, 0);
  assert.match(snapshot.error ?? "", /No real news source answered|offline|RSS|Reader|Neko/);
  assert.equal(headlinesFromText("too short", "x", 1000).length, 0);
});

test("the News widget refreshes its live headlines through the store without a reload", async () => {
  const store = freshStore();
  store.setCollector("news", null);
  const widget = store.add("news");
  let fetchCalls = 0;
  let rssCalls = 0;
  store.setFetchImplementation(async (input: string) => {
    fetchCalls += 1;
    if (input.startsWith("/api/rss/search")) {
      rssCalls += 1;
      return new Response(JSON.stringify({ ok: true, configured: true, data: [
        { id: `h-${rssCalls}`, title: `Current headline ${rssCalls}`, url: "https://news.example/x", source: "Example News", timestamp: new Date().toISOString() },
      ] }), { status: 200 });
    }
    if (input === "/api/neko/navigate") {
      return new Response(JSON.stringify({ ok: true, url: "https://news.google.com/", detail: "opened in Neko" }), { status: 200 });
    }
    if (input === "/api/neko/inspect") {
      return new Response(JSON.stringify({ ok: true, url: "https://news.google.com/", title: "Google News - Top stories", text: "" }), { status: 200 });
    }
    return new Response(JSON.stringify({ ok: false, error: "not needed" }), { status: 502 });
  });
  const first = await store.refresh(widget.id, { now: 1000, force: true });
  assert.equal(first?.headlines?.[0].title, "Current headline 1");
  assert.equal(first?.meta?.nekoOk, true);
  const second = await store.refresh(widget.id, { now: 2000, force: true });
  assert.equal(second?.headlines?.[0].title, "Current headline 2");
  assert.equal(store.find(widget.id)!.snapshot?.headlines?.[0].title, "Current headline 2");
  assert.equal(store.find(widget.id)!.lastRefreshedAt, 2000);
  assert.ok(fetchCalls >= 6, "RSS + Neko navigate + inspect were all called");
});
