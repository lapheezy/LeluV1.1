/** The phone board: the browser beside several others, whole pages, and one manager that keeps the places. */
import "./support/browserStorage";
import test from "node:test";
import assert from "node:assert/strict";

import WidgetStore from "../src/core/widgets/WidgetStore";
import ModuleLayoutStore from "../src/app/scene/genesis/layout/ModuleLayoutStore";
import { boardInsets, createWidget, dropOnPhone, layoutWidgets, phonePageStep } from "../src/core/widgets/model";
import { readParagraphs } from "../plugins/pageHeadings";
import type { WidgetInstance } from "../src/core/widgets/types";

const KINDS = ["news", "browser", "notifications", "calendar", "system", "memory"];
const cards = (kinds: string[]) => kinds.map((kind, order) => createWidget(kind as never, { id: kind, order, z: order + 1 }));
/** The iPhone 16e: full screen from the home screen, and Safari with its bars showing. */
const FULL = { width: 390, height: 844 };
const SAFARI = { width: 390, height: 651 };
const byOrder = (all: WidgetInstance[]) => [...all].sort((a, b) => a.order - b.order).map((item) => item.id);

function wholeOnPages(all: WidgetInstance[], viewport: typeof FULL, insets = boardInsets(viewport)) {
  const step = phonePageStep(viewport, insets);
  const room = step - 6;
  const pageOf = (item: WidgetInstance) => Math.floor((item.y - insets.top) / step);
  for (const item of all) assert.ok(item.y - insets.top - pageOf(item) * step + item.height <= room, `${item.id} ends on the page it starts on`);
  const sorted = [...all].sort((a, b) => a.y - b.y);
  for (let at = 1; at < sorted.length; at += 1) assert.ok(sorted[at].y >= sorted[at - 1].y + sorted[at - 1].height, `${sorted[at].id} is clear of ${sorted[at - 1].id}`);
  return all.map(pageOf);
}

test("iPhone 16e: the browser and five other widgets are on one screen", () => {
  const laid = layoutWidgets(cards(KINDS), FULL);
  assert.deepEqual(new Set(wholeOnPages(laid, FULL)), new Set([0]));
  const browser = laid.find((item) => item.id === "browser")!;
  assert.ok(browser.height >= 138, `the page is large enough to recognise: ${browser.height}`);
  // Her three-line answer is above the chat box: they still all fit.
  const answered = boardInsets(FULL, 664 - 84);
  assert.deepEqual(new Set(wholeOnPages(layoutWidgets(cards(KINDS), FULL, answered), FULL, answered)), new Set([0]));
});

test("iPhone 16e in Safari with its bars: the browser and three others first, the rest on the next whole page", () => {
  assert.deepEqual(wholeOnPages(layoutWidgets(cards(KINDS), SAFARI), SAFARI), [0, 0, 0, 0, 1, 1]);
});

test("twenty cards and folded bars: no card is ever cut by the edge of a page", () => {
  const many = [...cards([...KINDS, ...KINDS, "tasks", "brain"]).map((item, at) => ({ ...item, id: `${item.id}-${at}` }))];
  const folded = cards(["voice", "usage", "briefings"]).map((item, at) => ({ ...item, order: 40 + at, minimized: true }));
  for (const viewport of [FULL, SAFARI, { width: 360, height: 600 }]) {
    const laid = layoutWidgets([...many, ...folded], viewport);
    wholeOnPages(laid, viewport);
    const lowestOpen = Math.max(...laid.filter((item) => !item.minimized).map((item) => item.y));
    for (const bar of laid.filter((item) => item.minimized)) assert.ok(bar.y > lowestOpen, `${bar.id} is below the open cards`);
  }
});

test("a phone card dropped somewhere takes that place, and a height given by hand is kept", () => {
  const laid = layoutWidgets(cards(KINDS), FULL);
  const target = laid.find((item) => item.id === "browser")!;
  const dropped = dropOnPhone(laid.map((item) => (item.id === "memory" ? { ...item, y: target.y - 20, manual: true } : item)), "memory");
  assert.deepEqual(byOrder(dropped), ["news", "memory", "browser", "notifications", "calendar", "system"]);
  assert.equal(dropped.find((item) => item.id === "memory")!.manual, false);
  const tall = layoutWidgets(dropped.map((item) => (item.id === "memory" ? { ...item, phoneHeight: 170 } : item)), FULL);
  assert.equal(tall.find((item) => item.id === "memory")!.height, 170);
  wholeOnPages(tall, FULL);
});

test("cards are kept by the one workspace manager, apart from the windows", () => {
  localStorage.clear();
  ModuleLayoutStore.resetForTests();
  WidgetStore.resetForTests();
  const manager = ModuleLayoutStore.getInstance();
  manager.ensure("gallery");
  const windowBefore = JSON.stringify(manager.rectFor("gallery"));
  const store = WidgetStore.getInstance();
  const memory = store.find("memory")!;
  store.move(memory.id, 420, 210);
  store.resize(memory.id, 333, 144);
  store.minimize("calendar", true);
  const kept = manager.entries("widgets");
  assert.equal(kept.length, store.getState().widgets.length);
  assert.deepEqual(manager.rectFor(`widget:${memory.id}`), { x: 420, y: 210, width: 333, height: 144 });
  assert.equal(JSON.stringify(manager.rectFor("gallery")), windowBefore, "the windows did not move");
  assert.deepEqual(manager.order(), ["gallery"], "cards are not windows in the dock");

  // Arranging the windows leaves the cards alone.
  manager.arrange({ width: 1440, height: 900 });
  manager.restore({ width: 1440, height: 900 });
  assert.deepEqual(manager.rectFor(`widget:${memory.id}`), { x: 420, y: 210, width: 333, height: 144 });

  // After a reload the places come from the manager; the widget record does not hold a second copy.
  const saved = JSON.parse(localStorage.getItem("lelu.lelu.widgets.v1")!) as { widgets: Array<Record<string, unknown>> };
  assert.ok(saved.widgets.every((item) => !("x" in item) && !("width" in item) && !("minimized" in item)));
  ModuleLayoutStore.resetForTests();
  WidgetStore.resetForTests();
  const again = WidgetStore.getInstance();
  const back = again.find(memory.id)!;
  assert.deepEqual([back.x, back.y, back.width, back.height, back.manual], [420, 210, 333, 144, true]);
  assert.equal(again.find("calendar")!.minimized, true);
});

test("nothing is saved while a card is under the finger, and its place is saved when it is let go", () => {
  localStorage.clear();
  ModuleLayoutStore.resetForTests();
  WidgetStore.resetForTests();
  const store = WidgetStore.getInstance();
  const { id } = store.find("memory")!;
  const before = JSON.stringify(ModuleLayoutStore.getInstance().rectFor(`widget:${id}`));
  store.hold(id);
  for (let x = 200; x < 300; x += 10) store.move(id, x, 200);
  assert.equal(JSON.stringify(ModuleLayoutStore.getInstance().rectFor(`widget:${id}`)), before);
  store.letGo({ moved: true });
  assert.equal(ModuleLayoutStore.getInstance().rectFor(`widget:${id}`)!.x, 290);
});

test("the reading view gets the page's own paragraphs, not its menus", () => {
  const html = `<nav><p>Skip to main content and every other thing in the menu of this site</p></nav>
    <h2>World</h2><h2>Storm closes the coast road for a second day</h2>
    <p>The road between the two towns stayed closed on Friday &amp; no date was given<sup>[1]</sup>.</p><p>Short.</p>
    <script>var p = "<p>this is a script and never a paragraph of the page itself</p>"</script>
    <footer><p>All rights reserved by the owners of this site since the year 1999</p></footer>`;
  assert.deepEqual(readParagraphs(html), [
    { heading: true, text: "Storm closes the coast road for a second day" },
    { heading: false, text: "The road between the two towns stayed closed on Friday & no date was given." },
  ]);
});
