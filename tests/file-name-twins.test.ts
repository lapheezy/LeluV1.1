/**
 * Two modules whose names differ only in capitals are one file on a Mac or
 * Windows disk, and bun mixes them up on Linux too: `./homeComposition` looked
 * for homeComposition.tsx and 25 verification scripts could not start.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";

test("no two source modules differ only in capital letters", () => {
  const files = execFileSync("git", ["ls-files", "src", "plugins", "scripts", "tests"], { encoding: "utf8", maxBuffer: 1 << 26 }).split("\n");
  const seen = new Map<string, string>();
  const twins: string[] = [];
  for (const name of new Set(files.filter((f) => /\.(tsx?|jsx?|mjs)$/.test(f)).map((f) => f.replace(/\.[a-z]+$/, "")))) {
    const other = seen.get(name.toLowerCase());
    if (other) twins.push(`${other} and ${name}`);
    seen.set(name.toLowerCase(), name);
  }
  assert.deepEqual(twins, []);
});
