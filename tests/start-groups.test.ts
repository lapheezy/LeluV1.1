/** Round 14: what loads at every start comes in a handful of files, so the chat box does not wait for 900 of them. */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { START_ROOTS, startGroup } from "../plugins/startGroups.ts";

const graph = (edges: Record<string, string[]>) => ({ getModuleInfo: (id: string) => (edges[id] ? { importedIds: edges[id] } : null) });

test("every root of the start groups is a real file", () => {
  for (const [, files] of START_ROOTS) for (const f of files) assert.ok(existsSync(f), f);
});

test("a shared module belongs to the first group that needs it, and no group leans on a later one", () => {
  const edges = { "/r/home": ["/r/shared", "/r/node_modules/react"], "/r/brain": ["/r/shared", "/r/think"], "/r/shared": ["/r/deep"], "/r/deep": [], "/r/think": ["/r/home"], "/r/node_modules/react": [], "/r/panel": ["/r/shared"] };
  const order = ["home", "brain"], g = graph(edges), name = startGroup("/r", [["home", ["home"]], ["brain", ["brain"]]]);
  assert.equal(name("/r/shared", g), "home-app"); assert.equal(name("/r/deep", g), "home-app");
  assert.equal(name("/r/think", g), "brain-app"); assert.equal(name("/r/node_modules/react", g), "home-vendor");
  assert.equal(name("/r/panel", g), null, "a lazy panel stays its own file");
  for (const [id, needs] of Object.entries(edges)) for (const n of needs) {
    const a = name(id, g), b = name(n, g); if (a && b) assert.ok(order.indexOf(b.split("-")[0]) <= order.indexOf(a.split("-")[0]), `${id} → ${n}`);
  }
});

test("a root that left the build stops the build instead of silently splitting again", () => {
  assert.throws(() => startGroup("/r", [["home", ["gone"]]])("/r/x", graph({})), /gone is not in the build/);
});

test("the build uses the groups, after the two boot groups", () => {
  const config = readFileSync("vite.config.ts", "utf8");
  assert.ok(config.indexOf('name: "boot-app"') > 0 && config.indexOf("name: startGroup(") > config.indexOf('name: "boot-app"'));
});
