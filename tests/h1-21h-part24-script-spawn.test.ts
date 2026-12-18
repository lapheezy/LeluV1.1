import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { scriptTestGuide } from "../src/core/engineering/InternalEngineeringWorkflow.ts";

test("the script test helper uses working tsx spawn and runs an existing script", () => {
  const guide = scriptTestGuide("scripts/verify-attention-bounds.ts");
  assert.match(guide, /node_modules", "\.bin", "tsx/);
  assert.doesNotMatch(guide, /spawnSync\(process\.execPath, \["-r", "tsx\/register"/);
  assert.match(guide, /stdout/);
  assert.match(guide, /stderr/);

  const ROOT = process.cwd();
  const TSX = path.join(ROOT, "node_modules", ".bin", "tsx");
  const SCRIPT = path.join(ROOT, "scripts", "verify-attention-bounds.ts");
  const result = spawnSync(TSX, [SCRIPT], { cwd: ROOT, encoding: "utf8", timeout: 180_000 });
  assert.equal(result.status, 0, `exit ${result.status}\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`);
  assert.match(result.stdout, /Seeding 220 memories/, `stdout:\n${result.stdout}\nstderr:\n${result.stderr}`);
});
