import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const layer = readFileSync("src/app/scene/genesis/cosmos/CosmosLayer.tsx", "utf8");
const shell = layer.match(/<AroundCamera>[\s\S]*?<\/AroundCamera>/)?.[0] ?? "";
const far = Number(readFileSync("src/app/scene/genesis/GenesisV2Scene3D.tsx", "utf8").match(/far:\s*(\d+)/)![1]);

test("the shell lies behind all that can be seen, and is still seen itself", () => {
  assert.equal(far, 1400, "the camera stays as it is");
  const list = (text?: string) => (text ?? "1").split(",").map(Number);
  const scale = list(shell.match(/<mesh[^>]*scale=\{\[?([\d., ]+)\]?\}/)?.[1]);
  assert.ok(scale.every((n) => n === scale[0]), "a sphere stays round");
  const [size, across, up] = list(shell.match(/<sphereGeometry args=\{\[([\d., ]+)\]\}/)?.[1]);
  const radius = scale[0] * size;
  assert.ok(radius < far, `radius ${radius} is beyond the far plane`);
  // A sphere of few faces is nearer in the middle of a face than at its corners.
  const nearest = radius * Math.cos(Math.PI / across) * Math.cos(Math.PI / up / 2);
  assert.ok(nearest > far * 0.8, `things beyond ${nearest.toFixed(0)} are darkened`);
});
test("the shell is otherwise the same", () => {
  for (const part of ["#07051a", "opacity={0.88}", "BackSide", "transparent", "depthWrite={false}", "renderOrder={-100}"]) assert.ok(shell.includes(part), part);
  assert.equal(shell.match(/<mesh[\s>]/g)?.length, 1); assert.doesNotMatch(shell, /depthTest/);
});
