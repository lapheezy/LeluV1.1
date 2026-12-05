/**
 * ==========================================================
 * LÉLU — FILE PERSISTENCE PROVIDER (headless processes)
 *
 * `LocalPersistenceProvider` is durable only where a window exists: KvStore
 * returns nothing without one, so a cognition process that restarted had no
 * memory however carefully the store above it was written. This provider
 * implements the same two contracts (`PersistenceProvider` +
 * `PersistenceStore`) over one JSON file and registers as `preferred`, so
 * `MediatedStore` resolves it ahead of the browser default.
 *
 * It is installed explicitly — see `installHeadlessMemory()` — by headless
 * entry points only. Application code never imports it, so the browser keeps
 * one local authority.
 *
 * HONESTY RULES
 *  - `write()` returns true only after the file was replaced. A failed write
 *    is rolled back in memory, so a later read cannot return a value that was
 *    never stored.
 *  - A missing or corrupt file reads as null, never as empty data, and
 *    `health()` names the file and the failure.
 *  - `durable()` is false until the file has been loaded or written, so a
 *    caller can tell "held for this process" from "held on disk".
 * ==========================================================
 */

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { PersistenceHealth, PersistenceProvider, PersistenceStore } from "./PersistenceProvider";

interface MemoryFileShape {
  version: 1;
  /** Raw JSON text per key, exactly as the caller supplied it. */
  values: Record<string, string>;
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class FilePersistenceProvider implements PersistenceProvider, PersistenceStore {
  public readonly id = "file";
  public readonly label = "Headless memory file";
  public readonly kind = "local" as const;
  /** Outranks the browser default, which cannot store anything here. */
  public readonly preferred = true;

  private values: Record<string, string> = {};
  private failure: string | null = null;
  private loaded = false;
  private readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = filePath;
    this.load();
  }

  /** True when this process can point at a file it successfully read or wrote. */
  public durable(): boolean {
    return this.loaded && this.failure === null;
  }

  private load(): void {
    try {
      if (existsSync(this.filePath)) {
        const parsed = JSON.parse(readFileSync(this.filePath, "utf8")) as Partial<MemoryFileShape> | null;
        const values = parsed?.values;
        if (values && typeof values === "object" && !Array.isArray(values)) {
          this.values = { ...values };
        } else {
          this.failure = "The memory file did not contain a value map; its contents were not trusted.";
        }
      }
      this.loaded = this.failure === null;
    } catch (error) {
      this.failure = `The memory file could not be read: ${describe(error)}`;
      this.loaded = false;
    }
  }

  private persist(): boolean {
    const temporary = `${this.filePath}.tmp-${process.pid}`;
    try {
      mkdirSync(dirname(this.filePath), { recursive: true });
      const file: MemoryFileShape = { version: 1, values: this.values };
      writeFileSync(temporary, JSON.stringify(file), "utf8");
      // Replace, never write in place: a reader never sees a half file.
      renameSync(temporary, this.filePath);
      this.failure = null;
      this.loaded = true;
      return true;
    } catch (error) {
      this.failure = `The memory file could not be written: ${describe(error)}`;
      return false;
    }
  }

  private parse<T>(raw: string | undefined): T | null {
    if (raw === undefined) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      this.failure = "A stored value in the memory file could not be parsed.";
      return null;
    }
  }

  public read<T>(key: string): T | null {
    return this.parse<T>(this.values[key]);
  }

  public readRaw(key: string): string | null {
    return this.values[key] ?? null;
  }

  public write<T>(key: string, value: T): boolean {
    let raw: string;
    try {
      raw = JSON.stringify(value);
    } catch (error) {
      this.failure = `A value could not be serialized: ${describe(error)}`;
      return false;
    }
    return this.writeRaw(key, raw);
  }

  public writeRaw(key: string, raw: string): boolean {
    const previous = this.values[key];
    this.values[key] = raw;
    if (this.persist()) {
      return true;
    }
    if (previous === undefined) {
      delete this.values[key];
    } else {
      this.values[key] = previous;
    }
    return false;
  }

  public remove(key: string): void {
    delete this.values[key];
    this.persist();
  }

  public health(): PersistenceHealth {
    if (this.failure) {
      return {
        state: "degraded",
        local: true,
        remote: false,
        authenticated: false,
        detail: `${this.failure} (${this.filePath})`,
      };
    }
    return {
      state: this.durable() ? "available" : "unconfigured",
      local: this.durable(),
      remote: false,
      authenticated: false,
      detail: this.durable()
        ? `Headless memory is stored in ${this.filePath}.`
        : `No memory file has been read or written yet (${this.filePath}).`,
    };
  }
}
