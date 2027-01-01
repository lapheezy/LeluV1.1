/** What Heru and LÉLU can do to the board: sources, history, browsers, new kinds, sentences, live changes. */
import "./support/browserStorage";
import test from "node:test";
import assert from "node:assert/strict";

import WidgetStore from "../src/core/widgets/WidgetStore";
import { BUILTIN_WIDGETS, WIDGET_SOURCES, addressToUrl } from "../src/core/widgets/catalog";
import { boardInsets, createWidget, layoutWidgets, moveWidget, resizeWidget } from "../src/core/widgets/model";
import { loadNews } from "../src/core/widgets/news";
import { SUBSYSTEMS, watchers } from "../src/core/widgets/subsystems";
import { widgetPlan } from "../src/core/widgets/commands";
import { INTERFACE_EXECUTORS } from "../src/core/interface/InterfaceTools";
import { directPlanFor } from "../src/core/router/DirectResolver";
import TaskEngine from "../src/core/tasks/TaskEngine";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const act = (id: string, args: Record<string, unknown>) => INTERFACE_EXECUTORS.find((item) => item.id === id)!.run(args as never);

/** Neko as the widgets see it: each tab key holds its own page. */
function neko() {
  const tabs = new Map<string, string>();
  const calls: Array<Record<string, unknown>> = [];
  const fetchImpl = async (input: string, init?: RequestInit) => {
    if (input === "/api/neko/navigate") {
      const body = JSON.parse(String(init?.body)) as { url?: string; tab: string; close?: boolean };
      calls.push(body);
      if (body.close) tabs.delete(body.tab);
      else tabs.set(body.tab, body.url!);
      return json({ ok: true, url: body.url, detail: "opened in Neko" });
    }
    if (input === "/api/neko/inspect") {
      const url = tabs.get(new Headers(init?.headers).get("X-Neko-Tab") ?? "")!;
      return json({ ok: true, url, title: `Title of ${url}`, text: "" });
    }
    if (input.startsWith("/api/browse")) return json({ ok: true, url: decodeURIComponent(input.split("url=")[1]), title: "Read page", text: "A sentence that is long enough to be shown by the reader." });
    return json({ ok: false, error: "not here" }, 502);
  };
  return { tabs, calls, fetchImpl };
}

function fresh() {
  localStorage.clear();
  WidgetStore.resetForTests();
  WidgetStore.resetDefinitionsForTests();
  const store = WidgetStore.getInstance();
  store.clear();
  const browser = neko();
  store.setFetchImplementation(browser.fetchImpl);
  return { store, browser };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const activeView = (store: WidgetStore, id: string) => {
  const widget = store.find(id)!;
  return widget.views.find((view) => view.id === widget.activeViewId)!;
};

test("every subsystem source a card offers reads its real store", async () => {
  const { store } = fresh();
  for (const source of WIDGET_SOURCES) {
    const widget = store.add("note", { title: source, source, views: [{ label: source, kind: "panel", source }] });
    const snapshot = await store.refresh(widget.id);
    assert.equal(snapshot?.status, "live", `${source}: ${snapshot?.error ?? snapshot?.lines.join(" | ")}`);
    assert.ok(snapshot!.lines.length > 0, `${source} says something`);
    assert.doesNotMatch(snapshot!.lines.join(" "), /unavailable: /, `${source} could be read`);
    store.remove(widget.id);
  }
  const shown = new Set(BUILTIN_WIDGETS.flatMap((definition) => definition.views.map((view) => view.source)));
  for (const source of Object.keys(SUBSYSTEMS)) assert.ok(shown.has(source), `${source} has a card of its own`);
});

test("changing the content source changes what the card shows", async () => {
  const { store } = fresh();
  const widget = store.add("memory");
  store.update(widget.id, { source: "clock" });
  assert.match((await store.refresh(widget.id, { force: true }))!.source, /clock/);
  store.update(widget.id, { source: "tasks, memory" });
  const joined = await store.refresh(widget.id, { force: true });
  assert.match(joined!.lines.join("\n"), /— Tasks & Missions —[\s\S]*— Memory —/);
  store.update(widget.id, { source: "https://a.example/" });
  assert.equal(activeView(store, widget.id).kind, "browser");
  store.update(widget.id, { source: "moonbeams" });
  const wrong = await store.refresh(widget.id, { force: true });
  assert.equal(wrong!.status, "error");
  assert.match(wrong!.error!, /No source named "moonbeams"/);
});

test("back walks the pages of a tab, then the tabs", async () => {
  const { store } = fresh();
  const widget = store.add("browser");
  const first = widget.activeViewId;
  const tab = store.addView(widget.id, { url: "https://a.example/" })!;
  store.navigate(widget.id, "b.example");
  store.navigate(widget.id, "https://c.example/x");
  const urls = [activeView(store, widget.id).url];
  while (store.backView(widget.id) && activeView(store, widget.id).id === tab) urls.push(activeView(store, widget.id).url);
  assert.deepEqual(urls, ["https://c.example/x", "https://b.example/", "https://a.example/"]);
  assert.equal(store.find(widget.id)!.activeViewId, first);
  await settle();
});

test("each tab of each widget has its own page in Neko, and a closed tab is closed there", async () => {
  const { store, browser } = fresh();
  const one = store.add("browser", { views: [{ kind: "browser", url: "https://a.example/" }, { kind: "browser", url: "https://b.example/" }] });
  const two = store.add("browser", { views: [{ kind: "browser", url: "https://c.example/" }] });
  await store.refreshMany();
  store.switchView(one.id, one.views[1].id);
  await settle();
  assert.deepEqual([...browser.tabs.values()].sort(), ["https://a.example/", "https://b.example/", "https://c.example/"]);
  assert.equal(store.find(one.id)!.snapshot!.livePage!.url, "https://b.example/");
  assert.equal(store.find(two.id)!.snapshot!.livePage!.url, "https://c.example/", "the other window kept its page");
  const front = browser.calls.map((call) => call.front);
  assert.deepEqual(front, [false, false, true], "only the switch someone asked for takes the screen");
  store.removeView(one.id, one.views[1].id);
  store.remove(two.id);
  await settle();
  assert.deepEqual([...browser.tabs.values()], ["https://a.example/"]);
});

test("a tab never shows another tab's page, even when the old one answers late", async () => {
  const { store } = fresh();
  const widget = store.add("browser", { views: [{ kind: "browser", url: "https://slow.example/" }, { kind: "browser", url: "https://fast.example/" }] });
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  store.setCollector("browser", async (item, context) => {
    const url = item.views.find((view) => view.id === item.activeViewId)!.url!;
    if (url.includes("slow")) await held;
    return { status: "live", title: url, lines: [url], source: "test", fetchedAt: context.now };
  });
  const late = store.refresh(widget.id);
  store.switchView(widget.id, widget.views[1].id);
  assert.equal(store.find(widget.id)!.snapshot, null, "nothing is shown rather than the wrong page");
  release();
  await late;
  await settle();
  assert.equal(store.find(widget.id)!.snapshot!.title, "https://fast.example/");
});

test("a tab moves between the existing browsers and out into its own window", async () => {
  const { store, browser } = fresh();
  const widget = store.add("browser", { views: [{ label: "A", kind: "browser", url: "https://a.example/" }, { label: "B", kind: "browser", url: "https://b.example/" }] });
  await store.refresh(widget.id);
  assert.equal(store.setEngine(widget.id, "reader"), true);
  await settle();
  assert.equal(store.find(widget.id)!.snapshot!.meta!.via, "reader");
  const before = browser.calls.length;
  store.setEngine(widget.id, "frame");
  await settle();
  assert.equal(store.find(widget.id)!.snapshot!.meta!.via, "frame");
  assert.equal(browser.calls.length, before, "a framed page is not also opened in Neko");
  const out = store.popOut(widget.id, "B")!;
  assert.notEqual(out.id, widget.id);
  assert.equal(activeView(store, out.id).url, "https://b.example/");
  assert.deepEqual(store.find(widget.id)!.views.map((view) => view.label), ["A"]);
  await settle();
});

test("LÉLU drives the same browsing: go, next, back, engine, popout", async () => {
  const { store } = fresh();
  const made = await act("widgets.create", { kind: "browser", title: "Hers", url: "a.example", views: [{ label: "Start", kind: "browser", url: "https://start.example/" }] });
  const id = (made.data as { id: string }).id;
  assert.equal(activeView(store, id).url, "https://a.example/");
  assert.equal((await act("widgets.browse", { id, action: "go", url: "https://b.example/" })).ok, true);
  assert.equal(activeView(store, id).url, "https://b.example/");
  await act("widgets.browse", { id, action: "back" });
  assert.equal(activeView(store, id).url, "https://a.example/");
  await act("widgets.browse", { id, action: "next" });
  assert.equal(activeView(store, id).label, "Start");
  assert.equal((await act("widgets.browse", { id, action: "engine", engine: "reader" })).ok, true);
  assert.equal(activeView(store, id).engine, "reader");
  assert.equal((await act("widgets.browse", { id, action: "popout" })).ok, true);
  assert.equal(store.getState().widgets.length, 2);
  assert.equal((await act("widgets.browse", { id, action: "open", url: "javascript:alert(1)" })).ok, false);
  assert.ok(store.getState().widgets.every((widget) => widget.updatedBy === "lelu"));
  await settle();
});

test("LÉLU makes a kind of widget that did not exist, and it is still there after a reload", async () => {
  const { store } = fresh();
  const made = await act("widgets.define", { title: "Morning Desk", source: "tasks, memory", urls: ["https://a.example/"], skin: "neon", refreshSec: 5 });
  assert.equal(made.ok, true);
  const { id } = made.data as { id: string };
  assert.equal(store.find(id)!.kind, "morning-desk");
  assert.match((await store.refresh(id, { force: true }))!.lines.join("\n"), /— Memory —/);
  WidgetStore.resetForTests();
  WidgetStore.resetDefinitionsForTests();
  const reloaded = WidgetStore.getInstance();
  assert.equal(reloaded.find(id)!.title, "Morning Desk");
  assert.equal(reloaded.find(id)!.snapshot, null, "old data is not shown as current");
  assert.ok(WidgetStore.definitionsList().some((definition) => definition.kind === "morning-desk"), "it is in the Add list");
  assert.equal((await act("widgets.define", { title: "News" })).ok, false, "a built-in kind is not overwritten");
  assert.equal((await act("widgets.define", { title: "X", source: "moonbeams" })).ok, false);
});

test("LÉLU writes to Heru on a card, and rewrites it", async () => {
  const { store } = fresh();
  const made = await act("widgets.create", { kind: "note", title: "For Heru", content: "The build passed.\nTwo things wait for you." });
  const { id } = made.data as { id: string };
  assert.deepEqual((await store.refresh(id, { force: true }))!.lines, ["The build passed.", "Two things wait for you."]);
  await act("widgets.update", { id, content: "All done." });
  await settle();
  assert.deepEqual(store.find(id)!.snapshot!.lines, ["All done."]);
});

test("a change in a real store reaches its card without waiting for the timer", async () => {
  const { store } = fresh();
  const widget = store.add("tasks", { settings: { refreshMs: 3_600_000 } });
  store.openBoard();
  store.startScheduler();
  try {
    await store.refresh(widget.id);
    const before = store.find(widget.id)!.snapshot!.lines[0];
    await settle();
    TaskEngine.getInstance().create({ goal: "Water the plants in the atrium" });
    await new Promise((resolve) => setTimeout(resolve, 400));
    const lines = store.find(widget.id)!.snapshot!.lines;
    assert.notEqual(lines[0], before);
    assert.match(lines.join("\n"), /Water the plants/);
  } finally {
    store.stopScheduler();
  }
});

test("a slow source is not asked again while it is still answering", async () => {
  const { store } = fresh();
  store.add("system", { settings: { refreshMs: 1000 } });
  let calls = 0;
  let finish = () => {};
  store.setCollector("system", async (item, context) => {
    calls += 1;
    await new Promise<void>((resolve) => { finish = resolve; });
    return { status: "live", title: item.title, lines: ["ok"], source: "test", fetchedAt: context.now };
  });
  const first = store.tick(1000);
  await store.tick(2500);
  await store.tick(4000);
  finish();
  await first;
  assert.equal(calls, 1);
});

test("stores are watched once each, and every watcher can be stopped", async () => {
  const names = watchers().map(([source]) => source);
  assert.equal(new Set(names).size, names.length);
  for (const [source, watch] of watchers()) assert.equal(typeof (await watch(() => undefined)), "function", source);
});

test("nothing is placed over the chat bar, wherever it is and whoever moves the widget", () => {
  const { store } = fresh();
  const widget = store.add("news");
  store.setClearFrom(480);
  store.move(widget.id, 300, 5000, undefined, "lelu");
  assert.ok(store.find(widget.id)!.y + store.find(widget.id)!.height <= 480);
  store.update(widget.id, { width: 900, height: 2000, x: 900, y: 400 }, "lelu");
  const grown = store.find(widget.id)!;
  assert.ok(grown.y + grown.height <= 480 && grown.x + grown.width <= 1440, JSON.stringify(grown));
  // An iPhone with a desktop-placed widget: pulled back onto the screen.
  const phone = { width: 390, height: 664 };
  const [moved] = layoutWidgets([{ ...createWidget("news", { x: 900, y: 500 }), width: 500 }], phone, boardInsets(phone, 484));
  assert.ok(moved.x + moved.width <= 390 && moved.y + moved.height <= 484, JSON.stringify(moved));
});

test("tidy returns hand-placed widgets to the grid; reordering changes what is seen first", () => {
  const { store } = fresh();
  const a = store.add("memory");
  const b = store.add("tasks");
  store.move(a.id, 700, 300);
  store.arrange();
  assert.equal(store.find(a.id)!.manual, false);
  assert.ok(store.find(a.id)!.x < store.find(b.id)!.x);
  store.reorder(b.id, 0);
  assert.ok(store.find(b.id)!.x < store.find(a.id)!.x);
});

test("touching a card is not changing it: LÉLU's mark stays until Heru edits", () => {
  const { store } = fresh();
  store.present(["memory", "tasks"], "lelu");
  const id = store.find("memory")!.id;
  store.raise(id);
  assert.equal(store.find(id)!.updatedBy, "lelu");
  store.update(id, { title: "Mine" });
  assert.equal(store.find(id)!.updatedBy, "heru");
});

test("a named news page gives its own headlines; the outlet is named once", async () => {
  const page = await loadNews({
    pageUrl: "https://www.bbc.com/news",
    tab: "w:v",
    fetchImpl: async (input) => input === "/api/neko/navigate" ? json({ ok: true }) : input === "/api/neko/inspect"
      ? json({ ok: true, url: "https://www.bbc.com/news", title: "BBC News", headings: [{ title: "A story printed on the page itself", url: "https://www.bbc.com/news/1", time: "2 hrs ago" }, { title: "Another story with no printed time" }] })
      : assert.fail(`the feed is not asked: ${input}`),
  });
  assert.deepEqual(page.headlines!.map((item) => [item.title, item.source, item.timeLabel]), [
    ["A story printed on the page itself", "bbc.com", "2 hrs ago"],
    ["Another story with no printed time", "bbc.com", "on the page now"],
  ]);
  const top = await loadNews({ fetchImpl: async (input) => input.startsWith("/api/rss") ? json({ ok: true, data: [{ title: "Storm closes the coast road - Los Angeles Times", source: "Google News", publisher: "Los Angeles Times", timestamp: new Date().toISOString() }] }) : json({ ok: false }, 502) });
  assert.deepEqual([top.headlines![0].title, top.headlines![0].source], ["Storm closes the coast road", "Los Angeles Times"]);
});

test("the top-stories feed is the front page, not a search for those words", async (t) => {
  const { createRssApi } = await import("../plugins/rssApi.ts");
  const asked: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    asked.push(String(url));
    return new Response("<rss><item><title>T - Paper</title><source>Paper</source></item></rss>");
  });
  const ask = (query: string) => new Promise<{ data: Array<{ publisher?: string }> }>((resolve) => {
    createRssApi(() => undefined).attach({ use: (_path, handler) => handler({ method: "GET", url: `/?query=${encodeURIComponent(query)}` } as never, { setHeader() {}, end: (body: string) => resolve(JSON.parse(body)) } as never, () => undefined) });
  });
  assert.equal((await ask("top stories")).data[0].publisher, "Paper");
  await ask("solar power");
  assert.deepEqual(asked, ["https://news.google.com/rss?hl=en-US&gl=US&ceid=US:en", "https://news.google.com/rss/search?q=solar%20power&hl=en-US&gl=US&ceid=US:en"]);
});

test("an address opens, words search, and nothing but the web is opened", () => {
  assert.equal(addressToUrl("bbc.com/news"), "https://bbc.com/news");
  assert.equal(addressToUrl("http://a.example:8080/x"), "http://a.example:8080/x");
  assert.equal(addressToUrl("rose bowl weather"), "https://duckduckgo.com/?q=rose%20bowl%20weather");
  for (const bad of ["javascript:alert(1)", "file:///etc/passwd", "data:text/html,x", "chrome://settings", "  "]) assert.equal(addressToUrl(bad), null, bad);
});

test("sentences about widgets become LÉLU's own widget tools, without a model", () => {
  const plans: Array<[string, string, Record<string, unknown>]> = [
    ["Show me the news, browser and memory widgets", "widgets.present", { widgets: ["news", "browser", "memory"] }],
    ["add a voice widget", "widgets.create", { kind: "voice" }],
    ["Remove the calendar widget", "widgets.remove", { id: "calendar" }],
    ["open bbc.com/news in the browser widget", "widgets.browse", { id: "browser", action: "open", url: "bbc.com/news" }],
    ["switch the browser widget to the wikipedia tab", "widgets.browse", { id: "browser", action: "switch", label: "wikipedia" }],
    ["switch the news widget to the next tab", "widgets.browse", { id: "news", action: "next" }],
    ["go back in the browser widget", "widgets.browse", { id: "browser", action: "back" }],
    ["make the memory widget terminal", "widgets.browse", { id: "memory", action: "transform", skin: "terminal" }],
    ["make a widget called Morning Desk with tasks and memory", "widgets.define", { title: "Morning Desk", source: "tasks, memory" }],
    ["put the news widget first", "widgets.reorder", { id: "news", index: 0 }],
    ["tidy my widgets", "widgets.arrange", { action: "tidy" }],
  ];
  for (const [said, tool, args] of plans) {
    const plan = directPlanFor(said);
    assert.deepEqual([plan?.steps[0]?.tool, plan?.steps[0]?.args, plan?.explicit], [tool, args, true], said);
  }
  for (const said of ["what is a widget?", "how do I write a React widget component", "show me the news", "the market for widgets fell today"]) assert.equal(widgetPlan(said), null, said);
});

test("a card low on a scrolled phone board still moves and grows under the finger", () => {
  const phone = { width: 390, height: 760 };
  const insets = boardInsets(phone, 484);
  const low = { ...createWidget("system", { id: "low", x: 8, y: 720, width: 183, height: 138 }) };
  const high = createWidget("news", { id: "high", x: 8, y: insets.top, width: 374, height: 248 });
  const moved = moveWidget([high, low], "low", 60, 690, phone, "heru", insets);
  assert.deepEqual([moved[1].x, moved[1].y], [60, 690]);
  const grown = resizeWidget(moved, "low", 253, 228, phone, "heru", insets)[1];
  assert.deepEqual([grown.width, grown.height], [253, 228]);
  const huge = resizeWidget(moved, "low", 253, 5000, phone, "heru", insets)[1];
  assert.equal(huge.height, phone.height - insets.top - insets.bottom);
});

test("what LÉLU presents gets the room, and older cards fold to one tap from open", async () => {
  WidgetStore.resetForTests();
  const store = WidgetStore.getInstance();
  const reads: string[] = [];
  for (const kind of BUILTIN_WIDGETS.map((item) => item.kind)) store.setCollector(kind, (widget) => { reads.push(widget.kind); return { status: "live", title: kind, lines: [kind], source: kind, fetchedAt: 1 }; });
  for (const widget of store.getState().widgets) store.remove(widget.id);
  for (const kind of ["news", "browser", "notifications", "calendar", "system", "memory"]) store.add(kind);
  store.move(store.find("memory")!.id, 300, 300);
  const said = await act("widgets.present", { widgets: ["briefings", "usage"] });
  assert.match(said.content, /6 older widget\(s\) are minimized/);
  const folded = () => store.getState().widgets.filter((item) => item.minimized).map((item) => item.kind);
  assert.equal(folded().length, 6);
  assert.ok(folded().includes("memory"), "a hand-placed card folds as well");
  assert.notEqual(store.find("memory")!.updatedBy, "lelu", "folding is not changing");
  const lowestOpen = Math.max(...["briefings", "usage"].map((kind) => store.find(kind)!.y + store.find(kind)!.height));
  for (const kind of folded()) {
    assert.ok(store.find(kind)!.y >= lowestOpen, `${kind} is below the new cards`);
    assert.ok(store.find(kind)!.height < 60, kind);
  }

  // Folded pages leave Neko alone; the rest keep reading.
  reads.length = 0;
  await store.tick(Date.now() + 3_600_000);
  assert.ok(reads.includes("memory") && !reads.includes("browser") && !reads.includes("news"), reads.join());

  // It survives a reload, and a tap or a request for its page opens it.
  WidgetStore.resetForTests();
  const again = WidgetStore.getInstance();
  assert.equal(again.find("memory")!.minimized, true);
  again.minimize("memory", false);
  assert.equal(again.find("memory")!.minimized, false);
  again.setCollector("browser", () => ({ status: "live", title: "b", lines: [], source: "browser", fetchedAt: 1 }));
  again.navigate("browser", "example.com", "lelu");
  assert.equal(again.find("browser")!.minimized, false);
  for (const [words, args] of [["minimize the usage widget", { action: "minimize", id: "usage" }], ["minimize my widgets", { action: "minimize" }], ["restore all widgets", { action: "restore" }]] as const) {
    assert.deepEqual([widgetPlan(words)?.steps[0].tool, widgetPlan(words)?.steps[0].args], ["widgets.arrange", args], words);
  }
});
