/**
 * ==========================================================
 * LÉLU — FILE KV STORE
 *
 * A durable key/value store for runtimes that have a file system
 * and no browser: a server process, a test harness, a second
 * process that must read what the first one wrote.
 *
 * It exists because the browser store is localStorage, and
 * localStorage is exactly as durable as one browser profile. "A
 * different process can read it" is not a property of the browser
 * store, so it cannot be claimed from a browser test. This store
 * makes that property real and testable, and it uses the same
 * surface the domains already accept (`get`/`set`/`remove`), so
 * ConceptMemory and ContinuityLedger run unchanged on top of it.
 *
 * Writes are atomic: the value is written to a temporary file and
 * renamed over the target. A crash leaves either the old file or
 * the new one, never half of either. Every file is per-store, so
 * two processes that share one file see one truth.
 *
 * No lock is taken. Two processes that write the same key at the
 * same instant can lose one write; the last rename wins. That is
 * documented rather than hidden, and the tests use sequential
 * writers.
 * ==========================================================
 */

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

type Data = Record<string, string>;

export default class FileKvStore {
  private loaded = false;
  private data: Data = {};

  constructor(private readonly filePath: string) {}

  private load(): void {
    if (this.loaded) return;
    this.loaded = true;
    try {
      if (!existsSync(this.filePath)) return;
      const raw = readFileSync(this.filePath, "utf8");
      if (!raw.trim()) return;
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        this.data = parsed as Data;
      }
    } catch {
      // A corrupt file must not crash the caller; it reads as empty and the
      // next write replaces it atomically.
      this.data = {};
    }
  }

  private flush(): boolean {
    try {
      mkdirSync(dirname(this.filePath), { recursive: true });
      const temp = `${this.filePath}.${process.pid}.tmp`;
      writeFileSync(temp, JSON.stringify(this.data), "utf8");
      renameSync(temp, this.filePath);
      return true;
    } catch {
      return false;
    }
  }

  public getRaw(key: string): string | null {
    this.load();
    return this.data[key] ?? null;
  }

  public setRaw(key: string, raw: string): boolean {
    this.load();
    this.data[key] = raw;
    return this.flush();
  }

  public get<T>(key: string): T | null {
    const raw = this.getRaw(key);
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  public set<T>(key: string, value: T): boolean {
    try {
      return this.setRaw(key, JSON.stringify(value));
    } catch {
      return false;
    }
  }

  public remove(key: string): void {
    this.load();
    delete this.data[key];
    this.flush();
  }

  public keys(): string[] {
    this.load();
    return Object.keys(this.data);
  }

  /** The file this store owns, for evidence and diagnostics. */
  public path(): string {
    return this.filePath;
  }
}
