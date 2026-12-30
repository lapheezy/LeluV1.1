/** Two Browser windows are two sessions, not two views of one (H1.1). */
import assert from "node:assert/strict";
import test from "node:test";
import { browserInstanceIdOf, browserStorageKey, browserWindowId, browserWindowLabel, DEFAULT_BROWSER_INSTANCE, newBrowserInstance } from "../src/core/workspace/BrowserInstances";

test("the first window keeps its id and its saved tabs", () => {
  assert.equal(browserInstanceIdOf("browser"), DEFAULT_BROWSER_INSTANCE);
  assert.equal(browserWindowId(DEFAULT_BROWSER_INSTANCE), "browser");
  assert.equal(browserStorageKey(DEFAULT_BROWSER_INSTANCE), "lelu.browser.tabs.v1");
});

test("another window has its own id and its own saved tabs", () => {
  const a = newBrowserInstance(["browser"]);
  const b = newBrowserInstance(["browser", browserWindowId(a)]);
  assert.notEqual(a, b);
  assert.equal(browserInstanceIdOf(browserWindowId(a)), a);
  assert.equal(new Set([DEFAULT_BROWSER_INSTANCE, a, b].map(browserStorageKey)).size, 3);
  assert.equal(browserWindowLabel(browserWindowId(a)), "Browser 2");
  assert.equal(browserWindowLabel("browser"), undefined);
});

test("another kind of window is not taken for a Browser", () => {
  for (const id of ["chat", "chat:browser", "browsers", "browser:", "browser: "]) assert.equal(browserInstanceIdOf(id), null, id);
});
