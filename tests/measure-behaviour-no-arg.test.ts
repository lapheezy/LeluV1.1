import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";

const ROOT = process.cwd();
const TSX = path.join(ROOT, "node_modules", ".bin", "tsx");
const SCRIPT = path.join(ROOT, "scripts/measure-behaviour.ts");

test("measure-behaviour exits with code 1 and prints error when no file argument provided", () => {
  const result = spawnSync(TSX, [SCRIPT], { cwd: ROOT, encoding: "utf8", timeout: 30000 });
  assert.equal(result.status, 1, `exit ${result.status}\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`);
  assert.ok(result.stderr.includes("Missing file argument"), `stderr:\n${result.stderr}\nstdout:\n${result.stdout}`);
});
