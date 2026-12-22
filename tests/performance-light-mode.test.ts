import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { skyPaintCadence, skyPaintInterval } from "../src/app/scene/genesis/SceneRenderManager";

test("the light profile drops blur globally, with an unprefixed rule the CSS minifier keeps", () => {
  const css = readFileSync("src/app/scene/genesis/performance.css", "utf8");
  // The standard property must sit in its own selector list: in one block with
  // -webkit-backdrop-filter the minifier kept only the prefixed declaration,
  // which does not override an inline backdrop-filter in Chromium.
  const unprefixed = css.match(/html\[data-lelu-weight="light"\] :where\(\*\)[^{]*\{([^}]*)\}/);
  assert.ok(unprefixed, "a distinct light-mode rule carries the standard property");
  assert.match(unprefixed![1], /(^|[;\s])backdrop-filter:\s*none\s*!important/);
  const main = readFileSync("src/main.tsx", "utf8");
  assert.match(main, /import "\.\/app\/scene\/genesis\/performance\.css";/, "performance.css loads on every view, not only GenesisInterface");
});

test("software renderers repaint the sky at 1 fps; real GPUs keep the profile cadence", () => {
  assert.equal(skyPaintCadence("full", true), 1000);
  assert.equal(skyPaintCadence("light", true), 1000);
  assert.equal(skyPaintCadence("light", false), skyPaintInterval("light"));
  assert.equal(skyPaintCadence("balanced", false), skyPaintInterval("balanced"));
  assert.equal(skyPaintCadence("full", false), 0);
  assert.ok(skyPaintCadence("light", true) > skyPaintInterval("light"));
});
