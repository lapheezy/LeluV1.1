import test from "node:test";
import assert from "node:assert/strict";
import SandboxFS from "../src/core/engineering/SandboxFS";

test('SandboxFS.analyze counts TODO/FIXME via shared utility', () => {
  const sandbox = new SandboxFS();
  const content = "first line\n// TODO: something\n// FIXME: another";
  sandbox.write('file.txt', content);
  const result = sandbox.analyze('file.txt');
  assert.ok(result, 'analysis result should not be null');
  assert.equal(result?.todoCount, 2, 'should detect two technical debt markers');
  assert.ok(typeof result?.sizeKB === 'number', 'sizeKB should be a number');
});