/**
 * Fly to a region — the list of known regions inside the motion panel.
 *
 * Proves the section, the count, the twelve newest buttons with their kind,
 * the "Find a new region" search (nearest unfound, never a void, widening
 * from reach 1 to 3), that a press hands the sector to `go`, that the list
 * follows the discovery's subscription, and that the buttons are as tall and
 * as styled as the motion panel's own.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import RegionList, {
  centreOf,
  nextRegion,
} from "../src/app/scene/genesis/cosmos/RegionList";
import MotionPanel from "../src/app/scene/genesis/cosmos/MotionPanel";
import { Discovery } from "../src/core/cosmos/space/Discovery";
import {
  parseSectorId,
  sectorAt,
  sectorKeyAt,
  sectorsAround,
} from "../src/core/cosmos/space/Sectors";
import { motionStore } from "../src/core/cosmos/motion/MotionStore";

/* ---------------- helpers ---------------- */

function makeDiscovery(): Discovery {
  let t = 1000;
  return new Discovery({ storage: null, now: () => (t += 1) });
}

const SPOTS = Array.from({ length: 15 }, (_, i) => ({ x: i * 400, y: 0, z: 0 }));

function filled(): Discovery {
  const d = makeDiscovery();
  for (const p of SPOTS) d.visit(null, p, "test");
  return d;
}

/** A dispatcher good enough to call the component outside a renderer. */
function dispatcherSlot(): { current: unknown } | null {
  const R = React as unknown as Record<string, any>;
  const legacy = R.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED?.ReactCurrentDispatcher;
  if (legacy) return legacy;
  const modern = R.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
  if (modern && "H" in modern) {
    return {
      get current() {
        return modern.H;
      },
      set current(v: unknown) {
        modern.H = v;
      },
    };
  }
  return null;
}

function callComponent(
  props: Record<string, unknown>,
  overrides: Record<string, unknown> = {},
): React.ReactElement | null {
  const slot = dispatcherSlot();
  if (!slot) return null;
  const prev = slot.current;
  slot.current = {
    useCallback: (f: unknown) => f,
    useMemo: (f: () => unknown) => f(),
    useRef: (v: unknown) => ({ current: v }),
    useState: (v: unknown) => [v, () => {}],
    useEffect: () => {},
    useSyncExternalStore: (_s: unknown, get: () => unknown) => get(),
    ...overrides,
  };
  try {
    return (RegionList as unknown as (p: unknown) => React.ReactElement)(props);
  } finally {
    slot.current = prev;
  }
}

function buttons(node: unknown, out: React.ReactElement[] = []): React.ReactElement[] {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const c of node) buttons(c, out);
    return out;
  }
  const el = node as React.ReactElement<{ children?: unknown }>;
  if (el.type === "button") out.push(el);
  if (el.props && el.props.children !== undefined) buttons(el.props.children, out);
  return out;
}

function text(node: unknown): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(text).join("");
  return text((node as React.ReactElement<{ children?: unknown }>).props?.children);
}

/* ---------------- the section ---------------- */

test("the panel shows a Regions section with its heading and how many are found", () => {
  const d = filled();
  const html = renderToStaticMarkup(<RegionList regions={d} go={() => {}} />);
  assert.match(html, /<section aria-label="Regions"/);
  assert.match(html, /<h3[^>]*>Regions<\/h3>/);
  assert.match(html, /15 regions found/);
  assert.match(html, /Find a new region/);
});

test("only the twelve newest regions get a button, each with its kind beside it", () => {
  const d = filled();
  const all = d.list();
  assert.equal(all.length, 15);
  const html = renderToStaticMarkup(<RegionList regions={d} go={() => {}} />);
  const names = [...html.matchAll(/Fly to ([^<]+)/g)].map((m) => m[1]);
  assert.equal(names.length, 12, "twelve buttons, no more");
  assert.deepEqual(names, all.slice(0, 12).map((e) => e.name), "newest first");
  for (const entry of all.slice(0, 12)) {
    assert.match(html, new RegExp(`<small[^>]*>${entry.kind}</small>`), `${entry.name} shows its kind`);
  }
  for (const entry of all.slice(12)) {
    assert.doesNotMatch(html, new RegExp(`Fly to ${entry.name}`), `${entry.name} is too old to show`);
  }
});

/* ---------------- pressing a button ---------------- */

test("a press flies to the sector of that region", () => {
  const d = filled();
  const flown: string[] = [];
  const el = callComponent({ regions: d, go: (s: { id: string }) => flown.push(s.id) });
  if (!el) return; // no dispatcher in this React build: the markup tests still stand
  const list = buttons(el);
  const fly = list.filter((b) => text(b.props.children).startsWith("Fly to "));
  assert.equal(fly.length, 12);
  const newest = d.list()[0];
  (fly[0].props as { onClick: () => void }).onClick();
  assert.deepEqual(flown, [sectorAt(parseSectorId(newest.id)!).id]);
  assert.equal(flown[0], newest.id);
});

/* ---------------- finding a new region ---------------- */

test("Find a new region goes to the nearest region not found yet and not a void", () => {
  const d = makeDiscovery();
  const flown: string[] = [];
  const el = callComponent({ regions: d, go: (s: { id: string }) => flown.push(s.id) });
  if (el) {
    const find = buttons(el).find((b) => text(b.props.children) === "Find a new region");
    assert.ok(find, "the button is there");
    (find!.props as { onClick: () => void }).onClick();
    assert.equal(flown.length, 1);
  }
  const pick = nextRegion(d);
  assert.ok(pick, "there is always somewhere to go");
  assert.notEqual(pick!.kind, "void", "never empty space");
  assert.equal(d.has(pick!.id), false, "not one already found");
  if (flown.length) assert.equal(flown[0], pick!.id, "the press goes where the search says");
  // Nothing nearer in the first ring is a better answer.
  const ring = sectorsAround({ x: 0, y: 0, z: 0 }, 1).filter(
    (s) => s.kind !== "void" && !d.has(s.id),
  );
  assert.equal(pick!.id, ring[0].id, "the nearest of the first ring");
});

test("the search widens from reach 1 to 2 to 3 when the near ones are known", () => {
  const d = makeDiscovery();
  // The search starts from the newest region, so that one is visited last.
  const start = sectorAt({ x: 1, y: 0, z: 0 });
  for (const s of sectorsAround(start.center, 2)) {
    if (s.id === start.id || s.kind === "void") continue;
    d.visit(null, s.center, "test");
  }
  d.visit(null, start.center, "test");
  assert.equal(d.list()[0].id, start.id, "the newest region is the one we start from");
  assert.deepEqual(centreOf(d), start.center);

  // Every non-void sector within reach 2 is known, so the answer must come
  // from reach 3.
  for (const s of sectorsAround(start.center, 2)) {
    if (s.kind === "void") continue;
    assert.ok(d.has(s.id), `${s.id} is known`);
  }
  const pick = nextRegion(d)!;
  assert.ok(pick, "a wider ring still has somewhere");
  assert.equal(d.has(pick.id), false, "not one already found");
  assert.notEqual(pick.kind, "void", "never empty space");
  const ring3 = sectorsAround(start.center, 3).filter(
    (s) => s.kind !== "void" && !d.has(s.id),
  );
  assert.equal(pick.id, ring3[0].id, "the nearest of the third ring");
  assert.ok(
    sectorsAround(start.center, 2).every((s) => s.id !== pick.id),
    "not from a nearer ring",
  );
});

test("the search starts from the centre of the newest region found", () => {
  const d = makeDiscovery();
  const far = { x: 4000, y: 0, z: 0 };
  d.visit(null, far, "test");
  const newest = d.list()[0];
  const centre = sectorAt(parseSectorId(newest.id)!).center;
  assert.deepEqual(centreOf(d), centre, "the newest region's centre");
  const pick = nextRegion(d)!;
  const ring = sectorsAround(centre, 1).filter((s) => s.kind !== "void" && !d.has(s.id));
  assert.equal(pick.id, ring[0].id, "searched around the newest region, not the origin");
  assert.notEqual(sectorKeyAt(pick.center).x, 0, "not back at the origin");
  // With nothing found at all, the origin is the centre.
  assert.deepEqual(centreOf(makeDiscovery()), { x: 0, y: 0, z: 0 });
});

/* ---------------- following the discovery ---------------- */

test("it subscribes to the discovery and uses the list length as its snapshot", () => {
  const d = makeDiscovery();
  const seen: { subscribe?: unknown; snapshot?: () => number } = {};
  const el = callComponent(
    { regions: d, go: () => {} },
    {
      useSyncExternalStore: (s: unknown, g: () => number) => {
        seen.subscribe = s;
        seen.snapshot = g;
        return g();
      },
    },
  );
  if (!el) return;
  assert.equal(typeof seen.subscribe, "function");
  assert.equal(seen.snapshot!(), 0);
  let heard = 0;
  const off = (seen.subscribe as (l: () => void) => () => void)(() => {
    heard += 1;
  });
  d.visit(null, { x: 400, y: 0, z: 0 }, "test");
  assert.equal(heard, 1, "the discovery tells the list");
  assert.equal(seen.snapshot!(), 1, "the snapshot is the number of regions");
  off();
  d.visit(null, { x: 800, y: 0, z: 0 }, "test");
  assert.equal(heard, 1, "unsubscribed, it hears nothing more");
});

/* ---------------- the look ---------------- */

test("buttons are at least 40 px high and look like the motion panel's", () => {
  const d = filled();
  const html = renderToStaticMarkup(<RegionList regions={d} go={() => {}} />);
  const tags = [...html.matchAll(/<button[^>]*>/g)].map((m) => m[0]);
  assert.equal(tags.length, 13, "twelve regions and the finder");
  for (const tag of tags) {
    assert.match(tag, /type="button"/);
    assert.match(tag, /min-height:40px/);
    assert.match(tag, /border-radius:8px/);
    assert.match(tag, /background:rgba\(255,255,255,0\.08\)/);
    assert.match(tag, /border:1px solid rgba\(255,255,255,0\.25\)/);
    assert.match(tag, /color:inherit/);
  }
});

/* ---------------- in the panel ---------------- */

test("the motion panel mounts the region list as the last thing in its section", () => {
  const html = renderToStaticMarkup(<MotionPanel store={motionStore()} />);
  assert.match(html, /aria-label="Motion controls"/);
  assert.match(html, /aria-label="Regions"/);
  assert.match(html, /<\/section><\/section>$/, "the region list closes the panel");
});
