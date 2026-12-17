/**
 * P7 — WorkspaceBar visibility fix (P3 fault).
 *
 * The bar must stay visible when the only open window is minimized: minimized
 * modules are still-running windows and their tabs are how they come back.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { workspaceBarVisibility } from "../src/app/scene/genesis/layout/workspaceBarVisibility";

test("desktop with a sole minimized window keeps the workspace bar visible", () => {
  const v = workspaceBarVisibility({ compact: false, layout: "free", floatingCount: 0, minimizedCount: 1 });
  assert.equal(v.render, true, "the sole minimized window must not hide the bar");
  assert.equal(v.position, "desktop-fixed");
  assert.equal(v.desktopFixed, true);
  assert.equal(v.compactFixed, false);
  assert.equal(v.totalWindows, 1);
  assert.match(v.reason, /minimized/i);
});

test("desktop with no windows stays clean and renders no bar", () => {
  const v = workspaceBarVisibility({ compact: false, layout: "free", floatingCount: 0, minimizedCount: 0 });
  assert.equal(v.render, false);
  assert.equal(v.position, "none");
  assert.equal(v.desktopFixed, false);
});

test("desktop with open windows renders the floating bar", () => {
  const v = workspaceBarVisibility({ compact: false, layout: "free", floatingCount: 1, minimizedCount: 0 });
  assert.equal(v.render, true);
  assert.equal(v.position, "desktop-fixed");
  assert.equal(v.desktopFixed, true);
});

test("phone with a sole minimized window renders the fixed top bar (no sheet exists to carry it)", () => {
  const v = workspaceBarVisibility({ compact: true, layout: "free", floatingCount: 0, minimizedCount: 1 });
  assert.equal(v.render, true);
  assert.equal(v.position, "compact-fixed");
  assert.equal(v.compactFixed, true);
  assert.equal(v.sheetCarried, false);
});

test("phone with one inline window carries the compact bar in its sheet", () => {
  const v = workspaceBarVisibility({ compact: true, layout: "focus", floatingCount: 1, minimizedCount: 2 });
  assert.equal(v.render, true);
  assert.equal(v.position, "compact-sheet");
  assert.equal(v.sheetCarried, true);
  assert.equal(v.compactFixed, false);
});

test("phone split/tile with several windows uses the fixed top bar; other layouts stay sheet-carried", () => {
  for (const layout of ["split", "tile"]) {
    const v = workspaceBarVisibility({ compact: true, layout, floatingCount: 2, minimizedCount: 0 });
    assert.equal(v.position, "compact-fixed", `${layout} must place the bar fixed at the top`);
    assert.equal(v.compactFixed, true);
  }
  const focus = workspaceBarVisibility({ compact: true, layout: "focus", floatingCount: 2, minimizedCount: 0 });
  assert.equal(focus.position, "compact-sheet");
  assert.equal(focus.sheetCarried, true);
});
