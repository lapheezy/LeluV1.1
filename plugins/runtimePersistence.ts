/**
 * ==========================================================
 * LÉLU — RUNTIME PERSISTENCE (server / Node)
 *
 * THE SECOND HALF OF THE H1.3 GATE A BLOCKER.
 *
 * `LocalPersistenceProvider` resolves `window.localStorage` and
 * `KvStore` reads `window`. In the browser that is correct and
 * durable. In the process where LÉLU's autonomy actually runs
 * without a tab open — the runtime server — there is no window,
 * so every mediated write fell through to an in-process map and
 * every read started empty. Internal autonomy could not reach
 * its own domains because there was nothing to reach: the
 * architecture assumed a human's browser tab was the process.
 *
 * This provider is the missing local authority for that process:
 *
 *   • one file, written whole, replaced atomically (temp file +
 *     rename), mode 0600;
 *   • the SAME `PersistenceStore` contract and the SAME key
 *     space as the browser local provider (`persistence.<key>`),
 *     so nothing about the eight domains changes;
 *   • a corrupt file is QUARANTINED beside the original and the
 *     store reports degraded — it is never silently discarded
 *     and never reported as healthy;
 *   • it is installed ONLY when an operator sets
 *     LELU_RUNTIME_STORE to a path. Absent that, the runtime
 *     keeps the browser provider's behaviour and stores nothing
 *     durable — which is what it did before, not a new claim.
 *
 * It registers under the id `local` because it *is* the local
 * authority for this process; the id is what `MediatedStore`
 * resolves, and a second id would create a second authority.
 * The label and file path make the substitution visible.
 * ==========================================================
 */

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import PersistenceRegistry, {
  type PersistenceHealth,
  type PersistenceProvider,
  type PersistenceStore,
} from "../src/core/persistence/PersistenceProvider.ts";

const SCHEMA = "lelu.runtime-store.v1";
const STORE_ID = "runtime-file";

interface StoreFile {
  schema: typeof SCHEMA;
  values: Record<string, string>;
}

export class RuntimeFileStore implements PersistenceProvider, PersistenceStore {
  public readonly id = STORE_ID;
  public readonly label = "Runtime file store";
  public readonly kind = "local" as const;
  /**
   * Outrank the browser local provider in this process. Registration order
   * alone would leave `localStorage`'s provider first, and in a runtime with no
   * window that provider stores in memory only.
   */
  public readonly preferred = true as const;

  private readonly file: string;
  private values = new Map<string, string>();
  private loaded = false;
  private failure: string | null = null;
  /** Where an unreadable file was preserved, when that happened. */
  private quarantinedFile: string | null = null;

  constructor(file: string) {
    const resolved = path.resolve(file);
    if (!resolved || resolved === path.parse(resolved).root) {
      throw new Error("A runtime store needs a file path, not a filesystem root.");
    }
    this.file = resolved;
  }

  public filePath(): string {
    return this.file;
  }

  /** Where an unreadable store was preserved, for diagnostics. Never a value. */
  public quarantinedPath(): string | null {
    return this.quarantinedFile;
  }

  /** Load once, lazily. A corrupt store is preserved, not overwritten. */
  private load(): void {
    if (this.loaded) return;
    this.loaded = true;
    if (!existsSync(this.file)) return;
    let raw: string;
    try {
      raw = readFileSync(this.file, "utf8");
    } catch (error) {
      this.failure = `The runtime store could not be read: ${error instanceof Error ? error.message : String(error)}`;
      return;
    }
    if (raw.trim() === "") return;
    try {
      const parsed = JSON.parse(raw) as Partial<StoreFile>;
      if (parsed.schema !== SCHEMA || typeof parsed.values !== "object" || parsed.values === null) {
        throw new Error(`unexpected schema ${String(parsed.schema)}`);
      }
      for (const [key, value] of Object.entries(parsed.values)) {
        if (typeof value === "string") this.values.set(key, value);
      }
    } catch (error) {
      // Preserve the bytes for a human to inspect. Never delete them to make
      // the store load.
      const doomed = `${this.file}.corrupt-${Date.now()}`;
      try {
        renameSync(this.file, doomed);
        this.quarantinedFile = doomed;
        this.failure =
          `The runtime store was unreadable (${error instanceof Error ? error.message : String(error)}); ` +
          `it was preserved as ${path.basename(doomed)} and this process started empty.`;
      } catch (renameError) {
        this.failure =
          `The runtime store was unreadable and could not be quarantined: ` +
          `${renameError instanceof Error ? renameError.message : String(renameError)}`;
      }
    }
  }

  private persist(): boolean {
    const payload: StoreFile = { schema: SCHEMA, values: Object.fromEntries(this.values) };
    const directory = path.dirname(this.file);
    const temporary = `${this.file}.tmp-${process.pid}-${randomBytes(4).toString("hex")}`;
    try {
      mkdirSync(directory, { recursive: true });
      writeFileSync(temporary, JSON.stringify(payload), { mode: 0o600 });
      renameSync(temporary, this.file);
      this.failure = null;
      return true;
    } catch (error) {
      this.failure = error instanceof Error ? error.message : String(error);
      return false;
    }
  }

  public read<T>(key: string): T | null {
    const raw = this.readRaw(key);
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      this.failure = `A stored value at "${key}" could not be parsed.`;
      return null;
    }
  }

  public write<T>(key: string, value: T): boolean {
    let raw: string;
    try {
      raw = JSON.stringify(value);
    } catch (error) {
      this.failure = `The value could not be serialized: ${error instanceof Error ? error.message : String(error)}`;
      return false;
    }
    return this.writeRaw(key, raw);
  }

  public readRaw(key: string): string | null {
    this.load();
    return this.values.get(key) ?? null;
  }

  public writeRaw(key: string, raw: string): boolean {
    this.load();
    this.values.set(key, raw);
    return this.persist();
  }

  public remove(key: string): void {
    this.load();
    if (!this.values.delete(key)) return;
    this.persist();
  }

  public health(): PersistenceHealth {
    this.load();
    return {
      state: this.failure ? "degraded" : "available",
      local: true,
      remote: false,
      authenticated: false,
      detail: this.failure ?? `Durable local file store at ${this.file}.`,
    };
  }
}

export interface RuntimePersistenceInstallation {
  installed: boolean;
  providerId: string | null;
  file: string | null;
  reason: string;
}

let installed: RuntimePersistenceInstallation | null = null;
let active: RuntimeFileStore | null = null;

function configuredFile(): string | undefined {
  const raw = process.env.LELU_RUNTIME_STORE?.trim();
  return raw ? raw : undefined;
}

/**
 * Make the runtime's local authority durable, when an operator asked for it.
 * Idempotent. Without LELU_RUNTIME_STORE nothing is installed and the reason
 * says so — a runtime quietly claiming durability would be worse than this.
 */
export function installRuntimePersistence(options: { file?: string } = {}): RuntimePersistenceInstallation {
  if (installed && !options.file) return installed;
  const file = options.file ?? configuredFile();
  if (!file) {
    installed = {
      installed: false,
      providerId: null,
      file: null,
      reason:
        "LELU_RUNTIME_STORE is not set, so the runtime keeps the registry's default local provider. " +
        "Set it to a file path to give LÉLU a durable local store without a browser tab.",
    };
    return installed;
  }
  const store = new RuntimeFileStore(file);
  PersistenceRegistry.getInstance().register(store);
  active = store;
  installed = {
    installed: true,
    providerId: store.id,
    file: store.filePath(),
    reason: `Runtime persistence is the file store at ${store.filePath()} (registered as the local authority).`,
  };
  return installed;
}

/** What the runtime installed, for the boot log and evidence. */
export function runtimePersistenceStatus(): RuntimePersistenceInstallation {
  return (
    installed ?? {
      installed: false,
      providerId: null,
      file: null,
      reason: "Runtime persistence has not been installed.",
    }
  );
}

/** The provider itself, when installed (evidence reads the file through it). */
export function activeRuntimeStore(): RuntimeFileStore | null {
  return active;
}

/** Test seam. */
export function resetRuntimePersistenceForTests(): void {
  installed = null;
  active = null;
}
