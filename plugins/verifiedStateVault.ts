/**
 * ==========================================================
 * LÉLU — THE VERIFIED-STATE VAULT ON DISK (H1.28)
 *
 * The Node half of `src/core/selfdev/VerifiedState.ts`.
 *
 * A candidate is a content-addressed file:
 *
 *   <root>/candidates/<sha256>.json   written once, mode 0444
 *   <root>/lkg.json                   the pointer, replaced atomically
 *
 * `put` never replaces a different payload. If the object is already there
 * with different bytes, that is a digest collision or a tampered store, and
 * the honest answer is to throw rather than to overwrite proven state. Files
 * are also chmod-read-only, so an accidental `writeFileSync` from elsewhere
 * fails loudly instead of silently rewriting what passed.
 *
 * The pointer is the only mutable thing, and it is written with
 * temp-file + rename so a crash mid-promotion leaves the previous pointer.
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

import type { Vault } from "../src/core/selfdev/VerifiedState.ts";

export function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export interface FileVaultOptions {
  root: string;
}

export interface FileVault extends Vault {
  root: string;
  /** Every candidate object on disk, oldest name first. */
  objects(): string[];
}

export function createFileVault(options: FileVaultOptions): FileVault {
  const root = path.resolve(options.root);
  const objectDir = path.join(root, "candidates");
  const pointerFile = path.join(root, "lkg.json");
  mkdirSync(objectDir, { recursive: true });

  const resolveObject = (key: string): string => {
    const relative = key.replace(/^candidates\//, "");
    if (relative.includes("..") || relative.includes("/") || relative.includes("\\")) {
      throw new Error(`Invalid candidate object key: ${JSON.stringify(key)}`);
    }
    return path.join(objectDir, relative.endsWith(".json") ? relative : `${relative}.json`);
  };

  return {
    root,
    put(key, payload) {
      const file = resolveObject(key);
      if (existsSync(file)) {
        const existing = readFileSync(file, "utf8");
        if (existing !== payload) {
          throw new Error(`the store already holds different content at ${path.relative(root, file)}; refusing to replace proven state`);
        }
        // Idempotent re-promotion of the same bytes is not a write at all.
        return;
      }
      const temp = `${file}.${process.pid}.tmp`;
      writeFileSync(temp, payload, { encoding: "utf8", mode: 0o444 });
      renameSync(temp, file);
      try {
        chmodSync(file, 0o444);
      } catch {
        // A filesystem without chmod still has the rename-once guarantee.
      }
    },
    get(key) {
      const file = resolveObject(key);
      return existsSync(file) ? readFileSync(file, "utf8") : null;
    },
    pointer() {
      return existsSync(pointerFile) ? readFileSync(pointerFile, "utf8") : null;
    },
    setPointer(value) {
      const temp = `${pointerFile}.${process.pid}.tmp`;
      writeFileSync(temp, value, "utf8");
      renameSync(temp, pointerFile);
    },
    objects() {
      try {
        return readdirSync(objectDir).filter((name) => name.endsWith(".json")).sort();
      } catch {
        return [];
      }
    },
  };
}
