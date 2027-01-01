import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
const load = () => JSON.parse(readFileSync("docs/cosmos/proposals.json", "utf8")).proposals as Array<Record<string, unknown>>;
test("three complete proposals", () => {
  const all = load(); assert.equal(all.length, 3); assert.equal(new Set(all.map((p) => p.id)).size, 3);
  for (const p of all) {
    for (const k of ["id", "title", "now", "objective", "outcome", "why", "cost"]) assert.ok(typeof p[k] === "string" && (p[k] as string).length > 2, `${p.id}: "${k}" is missing`);
    assert.match(p.id as string, /^[a-z0-9-]{3,40}$/); assert.ok((p.title as string).length <= 80); assert.ok((p.objective as string).length >= 400, `${p.id}: the objective has ${(p.objective as string).length} characters`); assert.match(p.cost as string, /^(low|medium|high)/i);
    const files = p.files as string[]; assert.ok(Array.isArray(files) && files.length >= 2 && files.length <= 5, `${p.id}: files`); assert.ok(files.every((f) => /^(src\/core\/cosmos|src\/app\/scene\/genesis\/cosmos|tests)\/[\w./-]+\.tsx?$/.test(f)), `${p.id}: ${files.join(", ")}`); assert.ok(files.some((f) => /^tests\/.+\.test\.tsx?$/.test(f)), `${p.id}: no test file`);
    const named = (p.now as string).match(/src\/[\w./-]+\.tsx?/g) ?? []; assert.ok(named.length, `${p.id}: "now" names no file`); assert.deepEqual(named.filter((f) => !existsSync(f)), [], `${p.id}: files that do not exist`);
    for (const k of ["constraints", "visual"]) assert.ok(Array.isArray(p[k]) && (p[k] as unknown[]).length, `${p.id}: "${k}" must be a list`);
  }
});
test("one builds on motion or sectors", () => assert.ok(load().some((p) => /MotionStore|MotionEngine|Sectors|sectorAt|motionStore/.test(JSON.stringify(p)))));
test("every idea reaches the visitor, and its test is run", () => {
  for (const p of load()) {
    const files = p.files as string[];
    assert.deepEqual(files.filter((f) => /^tests\/.+\//.test(f)), [], `${p.id}: npm test only runs files that lie directly in tests/`);
    assert.ok(files.some((f) => f.startsWith("src/app/scene/") && existsSync(f)), `${p.id}: no existing scene file uses it, so a visitor would never meet it`);
  }
});
