/**
 * H1.21F — a floating element sits where nothing else is.
 *
 * The failure this replaces was a constant: `bottom: 150px; right: 12px`.
 * These tests give placeFloating the layouts the mission names — a phone
 * with the composer, a sign-in card, a window, another floating panel — and
 * assert what the constant could not promise: no covered control, no
 * horizontal overflow.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  AVOID_REGIONS,
  collisionReport,
  outOfViewport,
  overlapArea,
  placeFloating,
  totalOverlap,
  type Rect,
} from "../src/app/scene/genesis/interfacePlacement";

const PHONE = { width: 390, height: 844 };
const SMALL_PHONE = { width: 375, height: 812 };
const DESKTOP = { width: 1440, height: 900 };

function composer(viewport: { width: number; height: number }): Rect {
  return { left: 8, top: viewport.height - 120, width: viewport.width - 16, height: 56 };
}

function dial(viewport: { width: number; height: number }): Rect {
  return { left: viewport.width / 2 - 20, top: viewport.height - 52, width: 40, height: 40 };
}

const BOX = { width: 340, height: 150 };

describe("H1.21F placeFloating", () => {
  it("takes the preferred bottom-right slot when the screen is empty", () => {
    const placed = placeFloating({ box: BOX, viewport: DESKTOP, obstacles: [] });
    assert.equal(placed.fits, true);
    assert.equal(placed.overlapArea, 0);
    assert.equal(placed.anchor, "right-bottom");
    assert.equal(placed.left, DESKTOP.width - BOX.width - 8);
    assert.equal(placed.top, DESKTOP.height - BOX.height - 8);
  });

  it("never covers the composer on a 390×844 phone", () => {
    const obstacles = [composer(PHONE), dial(PHONE)];
    const placed = placeFloating({ box: BOX, viewport: PHONE, obstacles });
    assert.equal(placed.fits, true);
    assert.equal(totalOverlap(placed, obstacles), 0);
  });

  it("moves out of the sign-in card's way instead of covering it", () => {
    const signIn = { left: 20, top: PHONE.height - 96 - 300, width: 350, height: 300 };
    const obstacles = [composer(PHONE), signIn, dial(PHONE)];
    const placed = placeFloating({ box: BOX, viewport: PHONE, obstacles });
    assert.equal(totalOverlap(placed, obstacles), 0);
    assert.equal(placed.fits, true);
  });

  it("keeps the full panel inside a 375×812 phone with composer and card", () => {
    const signIn = { left: 12, top: 300, width: 351, height: 300 };
    const obstacles = [composer(SMALL_PHONE), signIn, dial(SMALL_PHONE)];
    const placed = placeFloating({ box: BOX, viewport: SMALL_PHONE, obstacles });
    assert.equal(placed.fits, true);
    assert.ok(placed.left >= 0);
    assert.ok(placed.left + placed.width <= SMALL_PHONE.width);
    assert.ok(placed.top + placed.height <= SMALL_PHONE.height);
    assert.equal(totalOverlap(placed, obstacles), 0);
  });

  it("reports the least covering slot when a full-screen window leaves no space", () => {
    const windowRect = { left: 0, top: 0, width: PHONE.width, height: PHONE.height };
    const placed = placeFloating({ box: BOX, viewport: PHONE, obstacles: [windowRect] });
    assert.equal(placed.fits, false);
    assert.match(placed.reason, /least covering/);
  });

  it("shrinks the panel instead of overflowing a narrow viewport", () => {
    const viewport = { width: 320, height: 640 };
    const placed = placeFloating({ box: BOX, viewport, obstacles: [composer(viewport)] });
    assert.ok(placed.width <= viewport.width - 16);
    assert.equal(outOfViewport(placed, viewport, { top: 0, right: 0, bottom: 0, left: 0 }), 0);
  });

  it("avoids a second floating panel", () => {
    const other = { left: 24, top: 300, width: 320, height: 160 };
    const placed = placeFloating({ box: BOX, viewport: DESKTOP, obstacles: [other] });
    assert.equal(overlapArea(placed, other), 0);
    assert.equal(placed.fits, true);
  });

  it("prefers the left side when the person's layout says so", () => {
    const placed = placeFloating({ box: BOX, viewport: DESKTOP, obstacles: [], preferred: "top-left" });
    assert.equal(placed.left, 8);
    assert.equal(placed.top, 8);
    assert.equal(placed.anchor, "left-top");
  });
});

describe("H1.21F geometry", () => {
  it("touching boxes do not overlap", () => {
    const a = { left: 0, top: 0, width: 10, height: 10 };
    const b = { left: 10, top: 0, width: 10, height: 10 };
    assert.equal(overlapArea(a, b), 0);
  });

  it("collisionReport names only real overlaps", () => {
    const report = collisionReport([
      { id: "offer", rect: { left: 0, top: 0, width: 100, height: 100 } },
      { id: "avatar", rect: { left: 50, top: 50, width: 100, height: 100 } },
      { id: "composer", rect: { left: 0, top: 400, width: 100, height: 100 } },
    ]);
    assert.equal(report.length, 1);
    assert.equal(report[0]!.a, "offer");
    assert.equal(report[0]!.b, "avatar");
    assert.equal(report[0]!.area, 2500);
  });

  it("marks the composer, the sign-in card and floating panels as regions to avoid", () => {
    const selectors = AVOID_REGIONS.map((region) => region.selector);
    assert.ok(selectors.includes("[data-lelu-composer]"));
    // The whole window, not only its title bar: its content is what the person reads.
    assert.ok(selectors.includes("[data-lelu-module-window]"));
    assert.ok(selectors.includes("[data-lelu-signin]"));
    assert.ok(selectors.includes("[data-h121f-offer]"));
    assert.ok(selectors.includes("[data-lelu-floating]"));
  });

  it("measures how far outside the usable viewport a box is", () => {
    const outside = outOfViewport(
      { left: -10, top: 0, width: 100, height: 100 },
      { width: 100, height: 100 },
      { top: 0, right: 0, bottom: 0, left: 0 },
    );
    assert.equal(outside, 10);
  });
});
