/**
 * The infinite strip (Infinite Scroll / Infinite Chat on phones): the pure
 * model — page order, pairs, the divider, saved state — and the layouts
 * that turn it on. scripts/verify-infinite-strip.mjs proves the rest with
 * real touch input on Android profiles.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EXPAND_LEFT_AT,
  EXPAND_RIGHT_AT,
  MAX_RATIO,
  MIN_RATIO,
  dragDivider,
  idsOf,
  pageIndexOf,
  pagesOf,
  pairWithNeighbour,
  readPager,
  stripOrder,
  unpair,
  type PagerState,
} from "../src/app/scene/genesis/layout/infinitePagerStore";
import { TEMPLATES, readLayout, cloneLayout } from "../src/app/scene/genesis/home/homeComposition";

test("the strip keeps her saved order, adds new windows at the end, and drops closed ones", () => {
  assert.deepEqual(stripOrder(["b", "a", "gone"], ["a", "b", "c"]), ["b", "a", "c"]);
  assert.deepEqual(stripOrder([], ["x", "y"]), ["x", "y"]);
});

test("her conversation is always page one in the chat variant", () => {
  assert.deepEqual(stripOrder(["a", "chat:1", "b"], ["a", "b", "chat:1"], "chat:1"), ["chat:1", "a", "b"]);
  // …but only while it is open.
  assert.deepEqual(stripOrder(["a"], ["a"], "chat:1"), ["a"]);
});

test("as many pages as there are windows; a pair is one page", () => {
  const many = Array.from({ length: 40 }, (_, i) => `w${i}`);
  assert.equal(pagesOf(many, []).length, 40);
  const pages = pagesOf(["a", "b", "c", "d"], [{ a: "b", b: "c", ratio: 0.5 }]);
  assert.deepEqual(pages.map((p) => idsOf(p)), [["a"], ["b", "c"], ["d"]]);
  assert.equal(pageIndexOf(pages, "c"), 1);
  // A pair whose window closed is just a page again.
  assert.deepEqual(pagesOf(["a", "b"], [{ a: "b", b: "zzz", ratio: 0.5 }]).map((p) => p.kind), ["single", "single"]);
});

test("pairing puts a window beside its next neighbour (or the previous one at the end)", () => {
  const s: PagerState = { order: ["a", "b", "c"], current: "a", pairs: [] };
  assert.deepEqual(pairWithNeighbour(s, ["a", "b", "c"], "a").pairs, [{ a: "a", b: "b", ratio: 0.5 }]);
  assert.deepEqual(pairWithNeighbour(s, ["a", "b", "c"], "c").pairs, [{ a: "b", b: "c", ratio: 0.5 }]);
  // A page that is already a pair is not paired again; one window alone cannot pair.
  const paired = pairWithNeighbour(s, ["a", "b", "c"], "a");
  assert.equal(pairWithNeighbour(paired, ["a", "b", "c"], "b"), paired);
  assert.deepEqual(pairWithNeighbour({ order: ["a"], current: "a", pairs: [] }, ["a"], "a").pairs, []);
});

test("the divider resizes inside its limits; over an edge, that side takes the page", () => {
  const s: PagerState = { order: ["a", "b"], current: "a", pairs: [{ a: "a", b: "b", ratio: 0.5 }] };
  assert.equal(dragDivider(s, "a", 0.7).pairs[0].ratio, 0.7);
  assert.equal(dragDivider(s, "a", 0.86).pairs[0].ratio, MAX_RATIO);
  assert.equal(dragDivider(s, "a", 0.14).pairs[0].ratio, MIN_RATIO);
  const left = dragDivider(s, "a", EXPAND_LEFT_AT + 0.01);
  assert.deepEqual([left.pairs.length, left.current], [0, "a"]);
  const right = dragDivider(s, "a", EXPAND_RIGHT_AT - 0.01);
  assert.deepEqual([right.pairs.length, right.current], [0, "b"]);
  assert.deepEqual(unpair(s, "b", "b").pairs, []);
});

test("saved strips are read defensively", () => {
  assert.deepEqual(readPager(null), { order: [], current: null, pairs: [] });
  const r = readPager({ order: ["a", "a", 3, "", "b"], current: 7, pairs: [{ a: "a", b: "a", ratio: 0.5 }, { a: "a", b: "b", ratio: 9 }, "junk"] });
  assert.deepEqual(r.order, ["a", "b"]);
  assert.equal(r.current, null);
  assert.deepEqual(r.pairs, [{ a: "a", b: "b", ratio: MAX_RATIO }]);
});

test("Infinite Scroll and Infinite Chat turn the strip on; the flags survive a saved layout", () => {
  const scroll = TEMPLATES.find((t) => t.id === "infinite-scroll");
  const chat = TEMPLATES.find((t) => t.id === "infinite-chat");
  assert.equal(scroll?.params?.pager, true);
  assert.equal(chat?.params?.pager, true);
  assert.equal(chat?.params?.pagerChat, true);
  assert.equal(scroll?.kind.phone, "deck");
  const saved = readLayout({ ...cloneLayout(chat!), id: "mine", custom: true });
  assert.equal(saved?.params?.pager, true);
  assert.equal(saved?.params?.pagerChat, true);
  assert.equal(readLayout({ ...cloneLayout(chat!), id: "x", params: { pager: "yes" } })?.params?.pager, undefined);
});
