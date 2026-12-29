import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as os from 'os';
import * as path from 'path';
import { promises as fs } from 'fs';
import { replaceExact, applyEdits } from '../src/core/engineering/ProjectEdit';

// Helper to create a temporary file for each test
async function withTempFile(content: string, fn: (filePath: string) => Promise<void>) {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'proj-edit-'));
  const filePath = path.join(tmpDir, 'test.txt');
  await fs.writeFile(filePath, content, 'utf8');
  try {
    await fn(filePath);
  } finally {
    // Cleanup
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

test('applyEdits performs a successful exact replacement', async () => {
  const original = 'Hello world\nGoodbye world';
  await withTempFile(original, async (file) => {
    const result = await applyEdits(file, [
      { find: 'Hello world', replace: 'Hi universe' },
    ]);
    const after = await fs.readFile(file, 'utf8');
    assert.equal(after, 'Hi universe\nGoodbye world');
    assert.notEqual(result.beforeHash, result.afterHash);
    assert.ok(result.diff.includes('-Hello world'));
    assert.ok(result.diff.includes('+Hi universe'));
    // Rollback should restore original content
    await result.rollback();
    const rolledBack = await fs.readFile(file, 'utf8');
    assert.equal(rolledBack, original);
  });
});

test('replaceExact throws when no match is found', async () => {
  const content = 'Only one line';
  await withTempFile(content, async (file) => {
    await assert.rejects(
      () => replaceExact(file, 'non‑existent', 'whatever'),
      /No match found/,
    );
  });
});

test('replaceExact throws when multiple matches are found', async () => {
  const content = 'dup\nmiddle\ndup';
  await withTempFile(content, async (file) => {
    await assert.rejects(
      () => replaceExact(file, 'dup', 'replaced'),
      /Multiple matches found/,
    );
  });
});
