/**
 * ==========================================================
 * LÉLU — ORBITAL NAVIGATION (geometry + composition)
 *
 * CATEGORY: unit — pure geometry, plus the composition the
 * navigator must keep: orbs on an ellipse around the Core,
 * stable positions, touch-sized targets, no full-width bar and
 * no expanding panel of pills.
 *
 * The defect this pins: the navigation used to be a row of
 * pill-shaped tabs across the Earth, and expanding it covered
 * the world with a panel of more pills.
 *
 * RECONCILED WITH THE COSMOS THEME LINE (Mission 44.3 sync): the live
 * navigator is the radial DIAL (`RadialMenu id="spatial-hub"`) plus grouped
 * destinations, not the orbit markup this file used to pin. The geometry
 * below still describes the orbit layout the dial's destinations came from;
 * the composition tests now assert the dial's own guarantees rather than
 * regexes against a component that no longer exists.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import path from "node:path";

import {
  adjacentGap,
  orbitBounds,
  orbitRing,
  pointAt,
  satelliteOffsets,
  ORBIT_SPAN_DEG,
} from "../src/app/scene/spatial/orbitLayout";
import { dockGroups } from "../src/app/scene/spatial/capabilityGroups";

const root = process.cwd();
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

test("the categories sit on an orbit around the Core, one orb each", () => {
  const groups = dockGroups();
  assert.ok(groups.length >= 4, "the navigation has categories to place");
  const ring = orbitRing(groups.length);

  assert.equal(ring.length, groups.length, "one position per category");
  assert.equal(ring[Math.floor(groups.length / 2)].angle, 0, "one orb sits straight above the Core");
  assert.ok(Math.abs(ring[0].angle + ORBIT_SPAN_DEG / 2) < 1e-9, "the fan is symmetric");
  assert.ok(Math.abs(ring[ring.length - 1].angle - ORBIT_SPAN_DEG / 2) < 1e-9);

  const unique = new Set(ring.map((point) => `${point.x.toFixed(4)},${point.y.toFixed(4)}`));
  assert.equal(unique.size, ring.length, "every orb has its own position");
  for (const point of ring) {
    assert.ok(point.y <= 0, "no category is placed below the Core (off the bottom of the screen)");
  }
});

test("positions depend only on the category count: travelling never moves an orb", () => {
  const first = orbitRing(5);
  const again = orbitRing(5);
  assert.deepEqual(first, again);
  // The geometry takes the count and nothing else — no scene, no position,
  // no history. That is what makes the map learnable. (The live navigator is
  // the radial dial, which orders destinations by the group you are in; the
  // ORBIT geometry below stays a pure function of the category count.)
  assert.match(read("src/app/scene/spatial/orbitLayout.ts"), /export function orbitRing\(count: number, spanDeg: number = ORBIT_SPAN_DEG, tiltDeg = 0\): OrbitPoint\[\]/);
});

test("orbs do not touch, and the whole orbit fits a phone", () => {
  const ring = orbitRing(dockGroups().length);
  // The phone geometry the stylesheet uses at 375–430px.
  const rx = 117;
  const ry = 104;
  const orb = 52;
  assert.ok(adjacentGap(ring, rx, ry) > orb, `adjacent orbs must not overlap (${adjacentGap(ring, rx, ry)}px gap for ${orb}px orbs)`);

  const bounds = orbitBounds(ring, rx, ry, orb);
  assert.ok(bounds.width <= 360, `the orbit is wider than the phone band (${bounds.width}px)`);
  assert.ok(bounds.right - bounds.left <= 360);
  assert.ok(bounds.top <= 0 && bounds.bottom > 0, "the orbit is drawn above the Core");
});

test("a category's destinations orbit the category, not the whole screen", () => {
  for (const angle of [0, -42, -84, 42, 84]) {
    const offsets = satelliteOffsets(5, angle, 62);
    assert.equal(offsets.length, 5);
    assert.equal(new Set(offsets.map((offset) => `${offset.dx},${offset.dy}`)).size, 5, "each destination has its own place");
    assert.ok(Math.max(...offsets.map((offset) => offset.dy)) <= 0.5, `no destination drops below its category (${angle}°)`);
    assert.ok(
      Math.min(...offsets.map((offset) => Math.hypot(offset.dx, offset.dy))) >= 52,
      "destinations stay clear of their category orb",
    );
    for (let i = 0; i < offsets.length; i += 1) {
      for (let j = i + 1; j < offsets.length; j += 1) {
        /* 46px orbs are boxes, not circles: they clear when one axis does. */
        const dx = Math.abs(offsets[i].dx - offsets[j].dx);
        const dy = Math.abs(offsets[i].dy - offsets[j].dy);
        assert.ok(
          Math.max(dx, dy) >= 46,
          `destination orbs do not overlap one another (${dx.toFixed(1)}×${dy.toFixed(1)}px at ${angle}°)`,
        );
      }
    }
    // The cluster stays local: never a panel spanning the world.
    const extent = Math.max(...offsets.map((offset) => Math.hypot(offset.dx, offset.dy))) + 23;
    assert.ok(extent <= 134, `a satellite cluster stays small (${extent}px)`);
  }
});

test("the navigator is one dial and grouped destinations, not a row of scene tabs", () => {
  const nav = read("src/app/scene/spatial/SpatialNavigator.tsx");
  assert.match(nav, /data-spatial-nav/);
  assert.match(nav, /<RadialMenu id="spatial-hub"/, "one dial carries the destinations");
  assert.match(nav, /const hubItems: RadialItem\[\]/, "the dial is built from the same groups as the list");
  assert.match(nav, /data-spatial-group=\{group\.id\}/, "destinations stay grouped, not flattened into a strip");
  assert.match(nav, /<SavedWorlds compact=\{compact\} \/>/);
  assert.match(nav, /data-spatial-control=\{options\.testId \?\? label\}/, "every utility is the same control shape");
  assert.match(nav, /testId: "core"/, "the Core is the anchor you return to");
  assert.doesNotMatch(nav, /role="tab"/, "no tab strip");
});

test("the spatial surface floats over the world and lets it through between controls", () => {
  const css = read("src/app/scene/genesis/home/spatialNav.css");
  const shell = css.match(/\.lsn \{[\s\S]*?\n\}/)?.[0] ?? "";
  assert.ok(shell.length > 0, ".lsn has a rule");
  assert.match(shell, /position: fixed;/, "the cluster floats over the scene");
  assert.match(shell, /bottom: calc\(env\(safe-area-inset-bottom, 0px\) \+ 16px\);/, "it clears the safe area");
  assert.match(shell, /pointer-events: none;/, "the shell itself never takes a tap");
  assert.doesNotMatch(shell, /width:\s*100vw/, "not a full-width band");

  const bar = css.match(/\n\.lsn-bar \{\n  pointer-events: none;[\s\S]*?\n\}/)?.[0] ?? "";
  assert.ok(bar.length > 0, "the grid layer lets the pointer through");
  assert.match(bar, /inset: 0;/, "it is the shell's own layer, not a page-wide band");

  const slot = css.match(/\.lsn-orb-control--slot \{[^}]*\}/)?.[0] ?? "";
  assert.match(slot, /width: 44px/, "a phone-sized control is a 44px touch target");
});
