import { promises as fs } from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';

export type Edit = { find: string; replace: string };

/**
 * Replace an exact snippet in a file. Throws if the snippet is not found or appears
 * more than once.
 */
export async function replaceExact(
  filePath: string,
  find: string,
  replace: string,
): Promise<void> {
  const before = await fs.readFile(filePath, 'utf8');
  const after = replaceExactInContent(before, find, replace);
  await atomicWrite(filePath, after);
}

/**
 * Apply a series of exact replacements atomically. Returns hashes, a simple diff
 * and a rollback function that restores the original file content.
 */
export async function applyEdits(
  filePath: string,
  edits: Edit[],
): Promise<{
  beforeHash: string;
  afterHash: string;
  diff: string;
  rollback: () => Promise<void>;
}> {
  const before = await fs.readFile(filePath, 'utf8');
  let current = before;

  for (const { find, replace } of edits) {
    current = replaceExactInContent(current, find, replace);
  }

  const beforeHash = sha256(before);
  const afterHash = sha256(current);
  const diff = simpleUnifiedDiff(before, current);

  // Write atomically; on failure we rollback to the original content.
  try {
    await atomicWrite(filePath, current);
  } catch (e) {
    await fs.writeFile(filePath, before, 'utf8');
    throw e;
  }

  const rollback = async () => {
    await atomicWrite(filePath, before);
  };

  return { beforeHash, afterHash, diff, rollback };
}

/** Helper that performs a single exact replacement on a string. */
function replaceExactInContent(content: string, find: string, replace: string): string {
  if (find === '') {
    throw new Error('Search string must not be empty');
  }
  const occurrences = countOccurrences(content, find);
  if (occurrences === 0) {
    throw new Error('No match found for the provided snippet');
  }
  if (occurrences > 1) {
    throw new Error('Multiple matches found for the provided snippet');
  }
  return content.split(find).join(replace);
}

function countOccurrences(content: string, sub: string): number {
  let count = 0;
  let idx = 0;
  while ((idx = content.indexOf(sub, idx)) !== -1) {
    count++;
    idx += sub.length;
  }
  return count;
}

function sha256(data: string): string {
  return createHash('sha256').update(data, 'utf8').digest('hex');
}

/** Simple unified‑diff style output (only showing changed lines). */
function simpleUnifiedDiff(oldStr: string, newStr: string): string {
  const oldLines = oldStr.split(/\r?\n/);
  const newLines = newStr.split(/\r?\n/);
  const max = Math.max(oldLines.length, newLines.length);
  const diff: string[] = [];
  for (let i = 0; i < max; i++) {
    const o = oldLines[i];
    const n = newLines[i];
    if (o !== n) {
      if (o !== undefined) diff.push(`-${o}`);
      if (n !== undefined) diff.push(`+${n}`);
    }
  }
  return diff.join('\n');
}

/** Write to a temporary file in the same directory and rename for atomicity. */
async function atomicWrite(targetPath: string, data: string): Promise<void> {
  const dir = path.dirname(targetPath);
  const tmpName = `.tmp-${process.pid}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2)}`;
  const tmpPath = path.join(dir, tmpName);
  await fs.writeFile(tmpPath, data, 'utf8');
  await fs.rename(tmpPath, targetPath);
}
