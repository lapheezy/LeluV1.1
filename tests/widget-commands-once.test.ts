/** A command to the board happens once, flies nowhere, and the cards read live answers instead of the last ones. */
import "./support/browserStorage";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

import AIService from "../src/core/AIService";
import EarthCore from "../src/core/earth/EarthCore";
import { registerInterfaceTools } from "../src/core/interface/InterfaceTools";
import WidgetStore from "../src/core/widgets/WidgetStore";

test("asking for one new widget makes one widget, however the reply reads", async () => {
  registerInterfaceTools();
  const reply = await AIService.getInstance().chat("make a widget called Once Only with tasks and memory");
  assert.equal(reply.provider, "lelu-direct", reply.text);
  assert.equal(WidgetStore.getInstance().getState().widgets.filter((widget) => widget.kind === "once-only").length, 1);
});

test("showing widgets is not a flight to a place on Earth, and a real place still is", async (t) => {
  const flown: string[] = [];
  t.mock.method(EarthCore.getInstance(), "execute", async (operation: { query?: string }) => {
    flown.push(String(operation.query));
    return { ok: true };
  });
  // The scene's modules listen on the window as they load.
  const scope = globalThis as unknown as Record<string, unknown>;
  const events = new EventTarget();
  for (const name of ["addEventListener", "removeEventListener", "dispatchEvent"] as const) scope[name] ??= events[name].bind(events);
  const { default: ExplorationController } = await import("../src/app/scene/genesis/ExplorationController");
  const controller = ExplorationController.getInstance();
  assert.equal(controller.parseCommand("show me the briefings, usage and voice widgets"), false);
  assert.deepEqual(flown, []);
  controller.parseCommand("show me Tokyo");
  assert.deepEqual(flown, ["tokyo"]);
});

test("the service worker leaves live answers alone and still serves the shell's assets", () => {
  for (const scope of ["https://lelu.test/", "https://lelu.test/LeluV1.1/"]) {
    const handlers: Record<string, (event: unknown) => void> = {};
    vm.runInNewContext(readFileSync("public/sw.js", "utf8"), {
      URL,
      fetch: async () => new Response("x"),
      caches: { match: async () => undefined, open: async () => ({ put() {} }) },
      self: { location: new URL(scope), registration: { scope }, addEventListener: (name: string, handler: (event: unknown) => void) => { handlers[name] = handler; } },
    });
    const answered = (path: string) => {
      let taken = false;
      handlers.fetch({ request: { method: "GET", url: scope + path, mode: "cors" }, respondWith: () => { taken = true; } });
      return taken;
    };
    for (const live of ["api/neko/inspect", "api/rss/search?query=x", "neko/frame.jpg"]) assert.equal(answered(live), false, scope + live);
    for (const asset of ["assets/index.js", "favicon.svg"]) assert.equal(answered(asset), true, scope + asset);
  }
});
