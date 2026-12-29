import test from "node:test";
import assert from "node:assert/strict";
import { Color } from "three";
import { LiteColor, blendCoreStateColorInto, CORE_STATE_PALETTE } from "../src/app/scene/genesis/materials/coreStateColor";

// LiteColor replaced three's Color on the first-paint path (it kept the whole renderer in the boot bundle).
// It must be the same arithmetic, so the Core's colour does not change.
test("LiteColor matches three Color for hex, lerp, add, multiplyScalar and getStyle", () => {
  for (const hex of ["#009CFF", "#4BD9FF", "#29d6c6", "#ff7a1a", "#bfefff", "#c9b8ff", "#4ade80", "#000000", "#ffffff"]) {
    const a = new Color(hex);
    const b = new LiteColor(hex);
    assert.ok(Math.abs(a.r - b.r) < 1e-9 && Math.abs(a.g - b.g) < 1e-9 && Math.abs(a.b - b.b) < 1e-9, hex);
    assert.equal(b.getStyle(), a.getStyle(), hex);
    const wa = a.clone().lerp(new Color(1, 1, 1), 0.35);
    const wb = b.clone().lerp(new LiteColor(1, 1, 1), 0.35);
    assert.equal(wb.getStyle(), wa.getStyle(), "lerp " + hex);
  }
});

test("the blended Core colour equals the one three's Color produced", () => {
  const w = { ocean: 0.3, plasma: 0.9, electric: 0.2, crystal: 0.1, halo: 0.7, bio: 0.4 };
  const lite = new LiteColor();
  blendCoreStateColorInto(lite, w);
  const total = Object.values(w).reduce((s, v) => s + v, 0);
  const ref = new Color(0, 0, 0);
  for (const k of Object.keys(w) as (keyof typeof w)[]) ref.add(new Color(CORE_STATE_PALETTE[k].r, CORE_STATE_PALETTE[k].g, CORE_STATE_PALETTE[k].b).multiplyScalar(w[k] / total));
  assert.ok(Math.abs(ref.r - lite.r) < 1e-9 && Math.abs(ref.g - lite.g) < 1e-9 && Math.abs(ref.b - lite.b) < 1e-9);
  assert.equal(new Color().copy(lite as unknown as Color).getStyle(), lite.getStyle());
});
