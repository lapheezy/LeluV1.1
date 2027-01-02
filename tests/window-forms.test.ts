import test from "node:test";
import assert from "node:assert/strict";

import { PHONE_TOP, dockRelease, floatArea, planSpatial, readWindowChange, resizeRect, shareAt, sheetRelease, snapAt, workArea, type SpatialWindow } from "../src/core/interface/WindowForms";
import { parseWorkspaceCommand } from "../src/core/interface/WorkspaceSteward";
import { workspacePlan } from "../src/core/router/DirectResolver";
import { INTERFACE_EXECUTORS, INTERFACE_TOOLS } from "../src/core/interface/InterfaceTools";
import UIActionBus from "../src/core/cognition/UIActionBus";
import ModuleLayoutStore from "../src/app/scene/genesis/layout/ModuleLayoutStore";
import { readLayout } from "../src/app/scene/genesis/layout/moduleLayout";
import { arrangeWorkspace, transformWindow, type StewardHost } from "../src/app/scene/genesis/layout/stewardActions";
import WorkspaceStewardStore from "../src/core/interface/WorkspaceStewardStore";

type R = { x: number; y: number; width: number; height: number };
const DESK = { width: 1440, height: 900 };
const PHONE = { width: 393, height: 852 };
const INSETS = { top: 64, left: 96, right: 16, bottom: 172 };
const win = (id: string, order: number, extra: Partial<SpatialWindow> = {}): SpatialWindow => ({ id, label: id, order, presentation: "inline", ...extra });
const overlaps = (a: R, b: R) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const inside = (r: R, v: { width: number; height: number }) => r.x >= 0 && r.y >= 0 && r.x + r.width <= v.width && r.y + r.height <= v.height;
const desk = (windows: SpatialWindow[]) => planSpatial({ viewport: DESK, mode: "auto", insets: INSETS, windows });
const phone = (windows: SpatialWindow[]) => planSpatial({ viewport: PHONE, mode: "auto", insets: { top: 0 }, windows, safe: { top: 47, bottom: 34 } });

test("a window placed by hand stays exactly where it was put, over other windows too", () => {
  const rect = { x: 396, y: 76, width: 620, height: 480 };
  const plan = desk([win("browser", 2, { manual: true, rect }), win("memory", 1)]);
  assert.deepEqual(plan.placements.browser.rect, rect);
  assert.equal(plan.forms.browser, "floating");
  assert.ok(plan.placements.memory, "the other window is still on screen");
});

test("no form puts a window's edges off the screen, on a desktop or a phone", () => {
  for (const form of ["floating", "docked", "split", "expanded", "focused", "compact"] as const) {
    for (const [v, plan] of [
      [DESK, desk([win("browser", 2, { form, manual: true, rect: { x: 1400, y: 880, width: 700, height: 700 } }), win("memory", 1)])],
      [PHONE, phone([win("browser", 2, { form, manual: true, rect: { x: 380, y: 840, width: 300, height: 400 } }), win("memory", 1)])],
    ] as const) {
      for (const p of Object.values(plan.placements)) assert.ok(inside(p.rect, v), `${form} on ${v.width}: ${JSON.stringify(p.rect)}`);
      assert.ok(plan.placements.browser, `${form}: the window is on screen`);
    }
  }
});

test("a docked window holds its edge and the rest make room", () => {
  const plan = desk([win("browser", 3, { form: "docked", edge: "right", share: 0.4 }), win("memory", 2), win("projects", 1)]);
  const b = plan.placements.browser.rect;
  assert.equal(b.x + b.width, DESK.width - INSETS.right);
  for (const id of ["memory", "projects"]) assert.equal(overlaps(plan.placements[id].rect, b), false, id);
  assert.equal(plan.dividers.length, 1);
});

test("a split window never squeezes the others below their readable width: at 1280 px they stack in rows", () => {
  const plan = planSpatial({
    viewport: { width: 1280, height: 800 },
    mode: "auto",
    insets: { top: 64, left: 36, right: 16, bottom: 142 },
    sequence: ["chat:orbit", "chat:voyage", "browser"],
    windows: [win("chat:orbit", 300), win("chat:voyage", 200, { form: "split", edge: "left", share: 0.5 }), win("browser", 400)],
  });
  const orbit = plan.placements["chat:orbit"].rect;
  const browser = plan.placements.browser.rect;
  const voyage = plan.placements["chat:voyage"].rect;
  assert.equal(overlaps(orbit, browser), false);
  assert.equal(overlaps(orbit, voyage), false);
  assert.equal(overlaps(browser, voyage), false);
  assert.ok(orbit.width >= 360, `a chat keeps its readable width (got ${orbit.width})`);
  assert.ok(browser.width >= 500, `the browser keeps the width of the strip (got ${browser.width})`);
  assert.equal(orbit.x, browser.x, "both take the strip left by the split window, one above the other");
  assert.notEqual(orbit.y, browser.y);
});

test("clicking a tile does not reshuffle the tiles", () => {
  const at = (raised: string) => planSpatial({ viewport: { width: 1920, height: 1080 }, mode: "auto", insets: INSETS, sequence: ["a", "b"], windows: ["a", "b"].map((id) => win(id, id === raised ? 9 : 1)) });
  assert.deepEqual(at("a").placements.a.rect, at("b").placements.a.rect);
  assert.deepEqual(at("a").placements.b.rect, at("b").placements.b.rect);
});

test("tabs share one frame; the member raised last shows, none is lost", () => {
  const plan = desk([win("browser", 1, { group: "g" }), win("memory", 5, { group: "g" }), win("projects", 3)]);
  assert.deepEqual(plan.frames.memory, ["browser", "memory"]);
  assert.equal(plan.placements.browser, undefined);
  assert.ok(plan.tabs.includes("browser"));
});

test("phone: docked windows divide the screen under one bar; two halves never overlap", () => {
  const plan = phone([win("chat:a", 2, { form: "docked", edge: "bottom", share: 0.5 }), win("browser", 1, { form: "docked", edge: "top" })]);
  const [a, b] = [plan.placements["chat:a"].rect, plan.placements.browser.rect];
  assert.equal(overlaps(a, b), false);
  assert.equal(b.y, PHONE_TOP + 47, "under the bar, which is under the notch");
  assert.equal(a.y + a.height, PHONE.height);
  assert.equal(plan.dividers.length, 1);
});

test("phone: a card and a miniature float above the window that fills the screen", () => {
  const plan = phone([win("chat:a", 1), win("browser", 3, { form: "compact" }), win("memory", 2, { form: "floating" })]);
  assert.equal(plan.placements["chat:a"].sheet, true);
  assert.ok(plan.placements.memory.rank > plan.placements["chat:a"].rank);
  assert.ok(plan.placements.browser.rank > plan.placements.memory.rank);
});

test("phone: raising a window that fills the screen never buries a miniature", () => {
  const plan = phone([win("chat:a", 9), win("browser", 1, { form: "compact" })]);
  assert.ok(plan.placements.browser.rank > plan.placements["chat:a"].rank);
});

test("snapping, resizing and releasing", () => {
  const area = workArea(DESK, INSETS);
  assert.deepEqual([snapAt({ x: 4, y: 400 }, DESK, area)?.form, snapAt({ x: 4, y: 400 }, DESK, area)?.edge], ["split", "left"]);
  assert.equal(snapAt({ x: 700, y: 4 }, DESK, area)?.form, "expanded");
  assert.equal(snapAt({ x: 700, y: 400 }, DESK, area), null);
  const base = { x: 200, y: 100, width: 600, height: 400 };
  const west = resizeRect(base, "w", 5000, 0, floatArea(DESK));
  assert.equal(west.x + west.width, 800, "the far side never moves");
  assert.equal(west.width, 280);
  assert.equal(sheetRelease(20, 0, 800), "stay");
  assert.equal(sheetRelease(300, 0, 800), "half");
  assert.equal(sheetRelease(700, 0, 800), "minimize");
  assert.equal(dockRelease(0.95, 0, "bottom"), "sheet");
  assert.equal(dockRelease(0.1, 0, "bottom"), "minimize");
  assert.deepEqual(dockRelease(0.52, 0, "bottom"), { form: "docked", share: 0.5 });
  assert.equal(shareAt("right", { x: area.x + area.width / 2, y: 0 }, area), 0.5);
});

/* One state, whoever asks. */
function host(ids: string[]) {
  const modules: Record<string, any> = Object.fromEntries(ids.map((id, i) => [id, { presentation: "inline", status: "idle", updatedAt: i, zIndex: i }]));
  const h: StewardHost = {
    modules: () => modules,
    openModule: (id) => void (modules[id] = { presentation: "inline", status: "idle", updatedAt: 9, zIndex: 9 }),
    setModulePresentation: (id, p) => void (modules[id].presentation = p),
    raiseModule: () => undefined,
    closeModule: (id) => void delete modules[id],
    activeConversationId: () => null,
  };
  return { h, modules };
}

test("one change goes to the one layout store and survives a reload", () => {
  const store = ModuleLayoutStore.getInstance();
  const { h } = host(["browser", "memory"]);
  assert.equal(transformWindow(h, "browser", { form: "docked", edge: "left", share: 0.3, look: "glass" }, "user").ok, true);
  const back = readLayout(JSON.parse(JSON.stringify(store.getState())), DESK).layout.entries.find((e) => e.moduleId === "browser")!;
  assert.deepEqual([back.form, back.edge, back.share, back.look], ["docked", "left", 0.3, "glass"]);
  transformWindow(h, "memory", { tabWith: "browser" }, "lelu");
  assert.equal(store.entry("memory")!.group, store.entry("browser")!.group);
  assert.equal(store.entry("memory")!.form, "docked");
  transformWindow(h, "memory", { tabWith: null }, "user");
  assert.equal(store.entry("browser")!.group, undefined, "a frame of one is not a tab group");
});

test("arranging everything clears forms but never a pin", () => {
  const store = ModuleLayoutStore.getInstance();
  const { h } = host(["browser", "memory"]);
  transformWindow(h, "browser", { form: "compact" }, "user");
  transformWindow(h, "memory", { form: "docked", pinned: true }, "user");
  arrangeWorkspace(h, "tile", [], "user");
  assert.equal(store.entry("browser")!.form, undefined);
  assert.equal(store.entry("memory")!.form, "docked");
  store.pin("memory", false);
  WorkspaceStewardStore.setMode("auto", null, []);
});

test("LÉLU changes a window through the same path, for free, and unknown requests are refused", async () => {
  assert.equal(INTERFACE_TOOLS.find((t) => t.id === "workspace.window")?.estimatedCostUSD ?? 0, 0);
  const asked: unknown[] = [];
  const off = UIActionBus.getInstance().registerHandlers({
    supportedPanels: ["browser"], openPanel: () => undefined,
    setWindow: (id: string, change: unknown, by: string) => { asked.push([id, change, by]); return { ok: true, detail: "ok" }; },
  } as never);
  try {
    const run = INTERFACE_EXECUTORS.find((e) => e.id === "workspace.window")!.run;
    assert.equal((await run({ window: "browser:2", form: "docked", edge: "right" }, {} as never)).ok, true);
    assert.deepEqual(asked, [["browser:2", { form: "docked", edge: "right" }, "lelu"]]);
    assert.equal((await run({ window: "browser", form: "sideways" }, {} as never)).ok, false);
    assert.equal((await run({ window: "nope", form: "docked" }, {} as never)).ok, false);
  } finally {
    if (typeof off === "function") (off as () => void)();
  }
  assert.ok(readWindowChange({}).problem);
});

test("plain requests about one window are understood without a model; talk about chats still is not hijacked", () => {
  assert.deepEqual(parseWorkspaceCommand("dock the browser on the left")?.window, { id: "browser", form: "docked", edge: "left" });
  assert.equal(workspacePlan("dock the browser on the right")?.steps[0].tool, "workspace.window");
  assert.equal(parseWorkspaceCommand("why is the browser docked?"), null);
});
