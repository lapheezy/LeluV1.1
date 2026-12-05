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
 *   • it is the runtime's DEFAULT local authority when the process
 *     has a durable location for it (see DURABLE BY DEFAULT below).
 *
 * DURABLE BY DEFAULT (H1.19)
 * --------------------------
 * This provider used to be installed only when an operator set
 * `LELU_RUNTIME_STORE`. H1.18 then measured the consequence without
 * knowing the cause: a journal entry written in one process was gone in
 * the next, because the process never installed this store and the
 * browser provider has nowhere to write without a window. The journal
 * was not broken; it was writing to an in-process Map.
 *
 * Continuity cannot depend on an operator remembering an environment
 * variable, so the store is now installed by default at
 * `<cwd>/.lelu-runtime/runtime-store.json` — but only after this module
 * PROVES the location is usable (create, write, rename, remove a probe
 * file). If the probe fails, nothing is installed and the reason says
 * so; the old in-memory behaviour remains and health reports it. The
 * environment variable still wins, and `LELU_RUNTIME_STORE=memory`
 * states deliberately that this process wants no durable store.
 *
 * It registers under the id `local` because it *is* the local
 * authority for this process; the id is what `MediatedStore`
 * resolves, and a second id would create a second authority.
 * The label and file path make the substitution visible.
 * ==========================================================
 */

import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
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

  public keys(): string[] {
    this.load();
    return Array.from(this.values.keys()).sort();
  }

  public health(): PersistenceHealth {
    this.load();
    return {
      state: this.failure ? "degraded" : "available",
      local: true,
      remote: false,
      authenticated: false,
      // The whole point of this provider: the bytes are in a file, so a value
      // survives the process. A failed write makes that false, not "degraded
      // but still durable".
      durable: this.failure === null,
      detail: this.failure ?? `Durable local file store at ${this.file}.`,
    };
  }
}

/**
 * How this process got its local authority.
 *
 *   explicit-file  a caller passed a path (tests, mission harnesses)
 *   environment    LELU_RUNTIME_STORE named a path
 *   default        no one named one; the default location was proved usable
 *   declined       LELU_RUNTIME_STORE asked for memory-only storage
 *   unavailable    nothing was named and no durable location could be proved
 */
export type RuntimePersistenceSource = "explicit-file" | "environment" | "default" | "declined" | "unavailable";

export interface RuntimePersistenceInstallation {
  installed: boolean;
  providerId: string | null;
  file: string | null;
  source: RuntimePersistenceSource;
  /** True when this runtime chose the location instead of an operator. */
  implicit: boolean;
  reason: string;
}

let installed: RuntimePersistenceInstallation | null = null;
let active: RuntimeFileStore | null = null;

/** Values of LELU_RUNTIME_STORE that mean "do not persist to disk here". */
const DECLINED = /^(memory|none|off|0|false|disabled|no)$/i;

/** Where a runtime that was told nothing puts its state. */
export function defaultRuntimeStoreFile(): string {
  return path.join(process.cwd(), ".lelu-runtime", "runtime-store.json");
}

/**
 * Prove that a location can actually hold a store before claiming it will.
 *
 * A container with a read-only workspace, a full disk or a bad mount would
 * otherwise be reported as durable at boot and lose everything at exit — the
 * exact class of silent claim H1.18 was measuring. The probe is one small
 * file written, renamed and removed in the target directory, which is the
 * same sequence `persist()` relies on.
 */
function durableLocation(file: string): { ok: boolean; detail: string } {
  const directory = path.dirname(file);
  const probe = path.join(directory, `.lelu-probe-${process.pid}-${randomBytes(4).toString("hex")}`);
  try {
    mkdirSync(directory, { recursive: true });
    writeFileSync(probe, "probe", { mode: 0o600 });
    renameSync(probe, `${probe}.renamed`);
    unlinkSync(`${probe}.renamed`);
    return { ok: true, detail: `wrote, renamed and removed a probe file in ${directory}` };
  } catch (error) {
    try {
      unlinkSync(probe);
    } catch {
      /* the probe may never have been created */
    }
    return { ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

/**
 * Make the runtime's local authority durable.
 *
 * Resolution order, highest first:
 *   1. `options.file` — a caller that knows its own path (tests, harnesses).
 *   2. `LELU_RUNTIME_STORE` — a path, or `memory` to decline durability.
 *   3. the default location, if and only if the durability probe passes.
 *
 * Idempotent. Nothing is installed unless a store was constructed, and a
 * declined or unprovable location is reported rather than hidden.
 */
export function installRuntimePersistence(options: { file?: string } = {}): RuntimePersistenceInstallation {
  if (installed && !options.file) return installed;

  const raw = process.env.LELU_RUNTIME_STORE?.trim() ?? "";
  const declined = !options.file && raw.length > 0 && DECLINED.test(raw);

  if (declined) {
    installed = {
      installed: false,
      providerId: null,
      file: null,
      source: "declined",
      implicit: false,
      reason:
        `LELU_RUNTIME_STORE=${raw} asks for memory-only storage, so no durable local authority was ` +
        "installed and this process keeps the registry's default local provider. State will not survive " +
        "the process; that is the request, not a failure.",
    };
    return installed;
  }

  let file: string | null = null;
  let source: RuntimePersistenceSource = "explicit-file";
  let implicit = false;
  let probeDetail: string | null = null;

  if (options.file) {
    file = options.file;
    source = "explicit-file";
  } else if (raw.length > 0) {
    file = raw;
    source = "environment";
  } else {
    const candidate = defaultRuntimeStoreFile();
    const probe = durableLocation(candidate);
    probeDetail = probe.detail;
    if (!probe.ok) {
      installed = {
        installed: false,
        providerId: null,
        file: null,
        source: "unavailable",
        implicit: false,
        reason:
          "No LELU_RUNTIME_STORE was set and this process has no durable location for one " +
          `(${probe.detail}). Local persistence stays in memory for this process and health reports ` +
          "that honestly.",
      };
      return installed;
    }
    file = candidate;
    source = "default";
    implicit = true;
  }

  const store = new RuntimeFileStore(file);
  PersistenceRegistry.getInstance().register(store);
  active = store;
  installed = {
    installed: true,
    providerId: store.id,
    file: store.filePath(),
    source,
    implicit,
    reason:
      source === "default"
        ? `Runtime persistence defaults to the file store at ${store.filePath()} ` +
          `(probed: ${probeDetail}). Set LELU_RUNTIME_STORE to choose another file, or to ` +
          "`memory` to decline durability in this process."
        : `Runtime persistence is the file store at ${store.filePath()} (registered as the local authority, source: ${source}).`,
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
      source: "unavailable",
      implicit: false,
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
