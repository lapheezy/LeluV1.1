/**
 * ==========================================================
 * H1.1 — INDEPENDENT BROWSER INSTANCES
 *
 * CATEGORY: unit. No browser, no network.
 *
 * The WP21.5 audit found routing was `modules[id]` and
 * `browser` was one id, so the Browser could only ever be one
 * session. These tests pin the replacement: many sessions, each
 * with its own url, history, index and scroll, and no shared
 * mutable state between them.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";

import {
  BROWSER_WINDOW_PREFIX,
  browserInstanceIdOf,
  browserStorageKey,
  browserWindowId,
  BrowserInstanceRegistry,
  DEFAULT_BROWSER_INSTANCE,
  isBrowserModuleId,
} from "../src/core/workspace/BrowserInstances";

test("the legacy `browser` module id still resolves to the default session", () => {
  assert.equal(browserInstanceIdOf("browser"), DEFAULT_BROWSER_INSTANCE);
  assert.equal(isBrowserModuleId("browser"), true);
  assert.equal(browserWindowId(DEFAULT_BROWSER_INSTANCE), "browser");
});

test("an extra instance gets a prefixed module id that round-trips", () => {
  const moduleId = browserWindowId("abc123");
  assert.equal(moduleId, `${BROWSER_WINDOW_PREFIX}abc123`);
  assert.equal(browserInstanceIdOf(moduleId), "abc123");
});

test("a non-browser module id is not mistaken for a Browser", () => {
  assert.equal(browserInstanceIdOf("memory"), null);
  assert.equal(browserInstanceIdOf("chat:conversation-a"), null);
  assert.equal(browserInstanceIdOf("browser:"), null, "an empty instance id is not a session");
  assert.equal(isBrowserModuleId("memory"), false);
});

test("the default instance keeps the historical storage key so saved tabs are not lost", () => {
  assert.equal(browserStorageKey(DEFAULT_BROWSER_INSTANCE), "lelu.browser.tabs.v1");
});

test("every other instance gets its own storage key", () => {
  const a = browserStorageKey("instance-a");
  const b = browserStorageKey("instance-b");
  assert.notEqual(a, b);
  assert.notEqual(a, "lelu.browser.tabs.v1");
  assert.match(a, /instance-a/);
});

test("two instances keep independent urls and histories — one is not a pane over the other", () => {
  const registry = new BrowserInstanceRegistry();
  registry.navigate("one", "https://www.nasa.gov", "NASA");
  registry.navigate("two", "https://arxiv.org", "arXiv");

  assert.equal(registry.get("one")?.url, "https://www.nasa.gov");
  assert.equal(registry.get("two")?.url, "https://arxiv.org");
  assert.deepEqual(registry.get("one")?.history, ["https://www.nasa.gov"]);
  assert.deepEqual(registry.get("two")?.history, ["https://arxiv.org"]);
});

test("navigating an instance pushes only its own history", () => {
  const registry = new BrowserInstanceRegistry();
  registry.navigate("one", "https://a.example");
  registry.navigate("one", "https://b.example");
  registry.navigate("two", "https://c.example");

  assert.deepEqual(registry.get("one")?.history, ["https://a.example", "https://b.example"]);
  assert.deepEqual(registry.get("two")?.history, ["https://c.example"]);
  assert.equal(registry.get("one")?.historyIndex, 1);
  assert.equal(registry.get("two")?.historyIndex, 0);
});

test("back and forward are per instance and bounded", () => {
  const registry = new BrowserInstanceRegistry();
  registry.navigate("one", "https://a.example");
  registry.navigate("one", "https://b.example");
  registry.navigate("two", "https://only.example");

  assert.equal(registry.back("one").url, "https://a.example");
  assert.equal(registry.get("two")?.url, "https://only.example", "the other instance did not move");
  assert.equal(registry.back("two").url, "https://only.example", "back at the start is a no-op");
  assert.equal(registry.forward("one").url, "https://b.example");
});

test("scroll position is independent per instance", () => {
  const registry = new BrowserInstanceRegistry();
  registry.navigate("one", "https://a.example");
  registry.navigate("two", "https://b.example");
  registry.setScroll("one", 900);
  registry.setScroll("two", 25);

  assert.equal(registry.get("one")?.scrollY, 900);
  assert.equal(registry.get("two")?.scrollY, 25);
  assert.equal(registry.navigate("one", "https://next.example").scrollY, 0, "a new page starts at the top");
});

test("no two instances share a history array by reference", () => {
  const registry = new BrowserInstanceRegistry();
  registry.navigate("one", "https://a.example");
  registry.navigate("two", "https://b.example");

  const one = registry.get("one");
  const two = registry.get("two");
  assert.ok(one && two);
  assert.notEqual(one.history, two.history);

  // Mutating a returned copy cannot reach back into the registry's state.
  one.history.push("https://injected.example");
  assert.deepEqual(registry.get("one")?.history, ["https://a.example"]);
});

test("closing one instance leaves every other instance intact", () => {
  const registry = new BrowserInstanceRegistry();
  registry.navigate("keep", "https://keep.example");
  registry.navigate("drop", "https://drop.example");

  registry.close("drop");

  assert.equal(registry.has("drop"), false);
  assert.equal(registry.get("drop"), null);
  assert.equal(registry.get("keep")?.url, "https://keep.example");
});

test("a created instance has a stable id and starts empty", () => {
  const registry = new BrowserInstanceRegistry();
  const id = registry.create();
  assert.ok(id.length > 0);
  assert.equal(registry.has(id), true);
  assert.equal(registry.get(id)?.url, "");
  assert.deepEqual(registry.get(id)?.history, []);
  assert.equal(browserWindowId(id), `${BROWSER_WINDOW_PREFIX}${id}`);
});

test("created instances have distinct ids", () => {
  const registry = new BrowserInstanceRegistry();
  const ids = new Set([registry.create(), registry.create(), registry.create()]);
  assert.equal(ids.size, 3);
});

test("sessions survive a snapshot round trip, independently", () => {
  const registry = new BrowserInstanceRegistry();
  registry.navigate("one", "https://a.example", "A");
  registry.navigate("one", "https://b.example", "B");
  registry.navigate("two", "https://c.example", "C");
  registry.setScroll("one", 480);

  const projected = registry.toSnapshot();
  assert.equal(projected.length >= 2, true);

  const revived = new BrowserInstanceRegistry();
  revived.fromSnapshot(projected);

  assert.equal(revived.get("one")?.url, "https://b.example");
  assert.deepEqual(revived.get("one")?.history, ["https://a.example", "https://b.example"]);
  assert.equal(revived.get("one")?.scrollY, 480);
  assert.equal(revived.get("two")?.url, "https://c.example");
  assert.deepEqual(revived.get("two")?.history, ["https://c.example"]);
});

test("restored sessions are not shared arrays with the projection they came from", () => {
  const registry = new BrowserInstanceRegistry();
  registry.navigate("one", "https://a.example");
  const projected = registry.toSnapshot();

  const revived = new BrowserInstanceRegistry();
  revived.fromSnapshot(projected);

  const one = projected.find((entry) => entry.instanceId === "one");
  assert.ok(one, "the `one` session must be in the projection");
  one.history.push("https://later.example");
  assert.deepEqual(revived.get("one")?.history, ["https://a.example"]);
});

test("two instances keep separate persisted tab sets — the exact defect that made Browser single-instance", () => {
  // The audit's finding was one global key ("lelu.browser.tabs.v1") shared by
  // every Browser window, so two windows overwrote each other's tabs. Model the
  // storage the panel actually uses and prove the keys cannot collide.
  const store = new Map<string, { tabs: string[]; activeId: string }>();
  const write = (instanceId: string, tabs: string[]) => {
    store.set(browserStorageKey(instanceId), { tabs, activeId: tabs[0] });
  };
  const read = (instanceId: string) => store.get(browserStorageKey(instanceId)) ?? null;

  write("alpha", ["https://a.example/one", "https://a.example/two"]);
  write("beta", ["https://b.example/only"]);

  assert.deepEqual(read("alpha")?.tabs, ["https://a.example/one", "https://a.example/two"]);
  assert.deepEqual(read("beta")?.tabs, ["https://b.example/only"]);
  assert.equal(store.size, 2, "two instances must occupy two storage entries, not one");

  // The default instance writes to the legacy key and is also isolated.
  write(DEFAULT_BROWSER_INSTANCE, ["https://legacy.example"]);
  assert.deepEqual(read(DEFAULT_BROWSER_INSTANCE)?.tabs, ["https://legacy.example"]);
  assert.deepEqual(read("alpha")?.tabs, ["https://a.example/one", "https://a.example/two"]);
  assert.equal(store.size, 3);
});

test("every instance id is usable as a module id that routes back to it", () => {
  const registry = new BrowserInstanceRegistry();
  for (const instanceId of [DEFAULT_BROWSER_INSTANCE, registry.create(), registry.create()]) {
    const moduleId = browserWindowId(instanceId);
    assert.equal(browserInstanceIdOf(moduleId), instanceId);
  }
});
