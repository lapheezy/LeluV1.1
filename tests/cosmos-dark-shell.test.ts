import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const COSMOS_LAYER = new URL(
  "../src/app/scene/genesis/cosmos/CosmosLayer.tsx",
  import.meta.url,
);
const SCENE_3D = new URL(
  "../src/app/scene/genesis/GenesisV2Scene3D.tsx",
  import.meta.url,
);

function read(url: URL): string {
  return readFileSync(url, "utf8");
}

/** The camera's far plane, read from the scene that owns the Canvas. */
function farPlane(): number {
  const text = read(SCENE_3D);
  const match = text.match(/\bfar\s*:\s*([0-9]+(?:\.[0-9]+)?)/);
  assert.ok(match, "GenesisV2Scene3D.tsx must declare a camera far plane");
  return Number(match[1]);
}

/**
 * The dark space shell's radius, read from the lean branch of CosmosLayer.tsx:
 * the mesh inside <AroundCamera>, its scale times the sphere geometry radius.
 */
function shellRadius(): number {
  const text = read(COSMOS_LAYER);
  const around = text.match(/<AroundCamera>([\s\S]*?)<\/AroundCamera>/);
  assert.ok(around, "CosmosLayer.tsx must render a shell inside <AroundCamera>");
  const block = around[1];

  const scaleMatch = block.match(/scale\s*=\s*\{\s*\[\s*([0-9]+(?:\.[0-9]+)?)/);
  assert.ok(scaleMatch, "the shell must declare a scale");
  const scale = Number(scaleMatch[1]);

  const geoMatch = block.match(/<sphereGeometry\s+args\s*=\s*\{\s*\[\s*([0-9]+(?:\.[0-9]+)?)/);
  assert.ok(geoMatch, "the shell must use a sphereGeometry with a radius");
  const geometryRadius = Number(geoMatch[1]);

  return scale * geometryRadius;
}

test("the dark shell sits inside the camera's far plane", () => {
  const far = farPlane();
  const radius = shellRadius();
  assert.ok(
    radius < far,
    `shell radius ${radius} must be smaller than the far plane ${far}`,
  );
});

test("the dark shell is not much smaller than the far plane", () => {
  const far = farPlane();
  const radius = shellRadius();
  assert.ok(
    radius > far * 0.9,
    `shell radius ${radius} must stay close to the far plane ${far} (was 80 before)`,
  );
});
