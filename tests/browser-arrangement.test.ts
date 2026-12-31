/** Browser forms, operations and tab structures (Mission 47.1): pages are only ever moved, never lost. */
import assert from "node:assert/strict";
import test from "node:test";
import { arrange, emptyArrangement, pageLayout, tabLayout, validateArrangement, type Arrangement } from "../src/core/browser/BrowserArrangement";
import { BROWSER_FORMS, TAB_FORMS } from "../src/core/environment/EnvironmentSchema";

const ids = ["a", "b", "c", "d", "e"];
const lay = (form: (typeof BROWSER_FORMS)[number], a: Arrangement = emptyArrangement(), W = 390, H = 560, active = "b") => pageLayout({ ids, active, w: W, h: H, form, a, shape: "petal" });

test("every form keeps every page, in the same order, and exactly one takes touches, on a phone and a desk", () => {
  for (const [W, H] of [[390, 560], [1100, 640]]) for (const form of BROWSER_FORMS) {
    const { panes } = lay(form, undefined, W, H);
    assert.deepEqual(panes.map((p) => p.id), ids, `${form}: element order must not change or pages reload`);
    assert.deepEqual(panes.filter((p) => p.live).map((p) => p.id), ["b"], form);
    const b = panes[1];
    assert.ok(b.shown && b.w > 150 && b.h > 120, `${form} ${W}: the page being read is ${b.w}x${b.h}`);
    assert.ok(b.x > -20 && b.x + b.w * 0.6 < W && b.y >= 0, `${form} ${W}: on screen`);
  }
});

test("the forms are different arrangements, not one arrangement with nine names", () => {
  const seen = new Set(BROWSER_FORMS.map((f) => JSON.stringify(lay(f, undefined, 1100, 640).panes)));
  // Immersive differs from conventional in its chrome, not in where the page is.
  assert.equal(seen.size, BROWSER_FORMS.length - 1);
});

test("move, resize, minimise, maximise, dock, undock, split, group, reorder", () => {
  let a = emptyArrangement();
  a = arrange(a, { op: "place", id: "b", x: 0.3, y: 0.2, w: 0.5, h: 0.5 });
  let b = lay("documents", a, 1000, 600).panes[1];
  assert.deepEqual([b.x, b.y, b.w, b.h], [300, 120, 500, 300]);
  a = arrange(a, { op: "minimize", id: "c" });
  assert.deepEqual(lay("documents", a).tray, ["c"]);
  assert.equal(lay("documents", a).panes[2].shown, false);
  a = arrange(a, { op: "maximize", id: "b" });
  b = lay("documents", a, 1000, 600).panes[1];
  assert.deepEqual([b.w, b.h], [1000, 600]);
  a = arrange(arrange(a, { op: "restore", id: "b" }), { op: "restore", id: "c" });
  assert.equal(lay("documents", a).tray.length, 0);
  a = arrange(a, { op: "dock", id: "c", side: "left" });
  const docked = lay("documents", a, 1000, 600);
  assert.deepEqual([docked.panes[2].x, docked.panes[2].h], [0, 600]);
  assert.ok(docked.panes[1].x >= docked.panes[2].w, "the rest is laid out beside the dock");
  a = arrange(a, { op: "undock", id: "c" });
  assert.notEqual(lay("documents", a, 1000, 600).panes[2].h, 600);
  const s = arrange(a, { op: "split", ids: ["b", "d"], ratio: 0.6 });
  const split = lay("split", s, 1010, 600);
  assert.equal(split.panes.filter((p) => p.shown).length, 2);
  assert.equal(split.panes[1].w, 600);
  assert.ok(split.divider?.vertical);
  assert.equal(lay("split", s, 390, 560).divider?.vertical, false, "a phone splits top and bottom");
  let g = arrange(emptyArrangement(), { op: "group", ids: ["c", "d"], name: "Trip" });
  g = arrange(g, { op: "collapse", id: g.groups[0].id, collapsed: true });
  assert.deepEqual(lay("documents", g).panes.filter((p) => !p.shown).map((p) => p.id), ["c", "d"]);
  g = arrange(g, { op: "group", ids: ["d"], name: "Other" });
  assert.deepEqual(g.groups.map((x) => x.tabs), [["c"], ["d"]], "a page is in one group at a time");
  assert.deepEqual(arrange({ ...emptyArrangement(), order: ids }, { op: "reorder", id: "e", to: 0 }).order[0], "e");
});

test("an arrangement can be saved and restored, also for pages that had to be reopened", () => {
  let a = arrange(arrange(emptyArrangement(), { op: "form", form: "documents" }), { op: "place", id: "b", x: 0.4, y: 0.1 });
  a = arrange(a, { op: "save", name: "Reading", at: 1, pages: ids.map((id) => ({ id, url: `https://${id}.test`, title: id })) });
  a = arrange(a, { op: "reset" });
  assert.equal(a.form, null);
  a = arrange(a, { op: "load", name: "Reading", ids: { b: "b2" } });
  assert.equal(a.form, "documents");
  assert.equal(a.places.b2.x, 0.4);
  assert.equal(validateArrangement(JSON.parse(JSON.stringify(a))).saved[0].name, "Reading");
  assert.deepEqual(validateArrangement({ form: "nonsense", places: null, ratio: 99 }).ratio, 0.8);
  assert.equal(arrange(a, { op: "forget", id: "b2" }).places.b2, undefined);
});

test("tabs are seven structures: every tab present, big enough to press, not on top of each other", () => {
  const seen = new Set<string>();
  for (const form of TAB_FORMS) {
    const t = tabLayout(form, ids, "b", 390, { c: "b" });
    assert.equal(t.nodes.length, ids.length, form);
    seen.add(JSON.stringify(t.nodes.map((n) => [n.x, n.y])));
    for (const n of t.nodes) {
      assert.ok(n.w >= 40 && n.h >= 28 && n.x >= 0 && n.y >= -2 && n.x + n.w <= t.width && n.y + n.h <= t.height + 6, `${form} ${JSON.stringify(n)} in ${t.width}x${t.height}`);
      for (const m of t.nodes) if (m.id > n.id) { const ox = Math.min(n.x + n.w, m.x + m.w) - Math.max(n.x, m.x), oy = Math.min(n.y + n.h, m.y + m.h) - Math.max(n.y, m.y); assert.ok(ox <= 0 || oy <= 0 || ox * oy < 0.4 * Math.min(n.w * n.h, m.w * m.h), `${form}: ${n.id} covers ${m.id}`); }
    }
  }
  assert.equal(seen.size, TAB_FORMS.length);
});
