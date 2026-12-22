/**
 * ==========================================================
 * LÉLU — APP BACKUP AND RESTORE
 *
 * One backup is the whole device state, written whole and verified
 * before anything is restored:
 *
 *   - every `lelu.*` key in localStorage (KvStore: conversations, projects,
 *     creative and Cosmos objects, agents, settings, studio, journals …),
 *     kept as its exact stored string, so snapshot envelopes keep matching
 *     their checksums;
 *   - every record in the local memory store (IndexedDB `lelu-memory`,
 *     store `memories`), with its id and values unchanged.
 *
 * The file carries a format id, a version and a checksum over its whole
 * content (canonical JSON, same helper as SnapshotStore). Restore reads and
 * verifies the WHOLE file first. Only then does it touch storage. If a
 * write fails part-way, the previous state captured before the first write
 * is put back, and the caller gets an error — never a half-restored app.
 *
 * A bad, truncated, edited or missing file is refused with a clear reason
 * and zero writes.
 * ==========================================================
 */

import { canonicalJson, fnv1a } from "./integrity.ts";

export const APP_BACKUP_FORMAT = "lelu.app.backup";
export const APP_BACKUP_VERSION = 1;
export const LOCAL_KEY_PREFIX = "lelu.";
const MEMORY_DB = "lelu-memory";
const MEMORY_STORE = "memories";

/** The local key/value surface a backup reads and writes. */
export interface BackupLocalStore {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function allKeys(local: BackupLocalStore): string[] {
  const keys: string[] = [];
  for (let index = 0; index < local.length; index += 1) {
    const key = local.key(index);
    if (typeof key === "string") keys.push(key);
  }
  return keys;
}

/** The memory surface a backup reads and replaces. */
export interface BackupMemoryStore {
  read(): Promise<unknown[]>;
  replace(records: unknown[]): Promise<void>;
}

export interface AppBackupFile {
  format: typeof APP_BACKUP_FORMAT;
  version: number;
  createdAt: number;
  counts: { localKeys: number; memories: number };
  /** Full localStorage key (`lelu.*`) → the exact stored string. */
  local: Record<string, string>;
  /** Raw records from `lelu-memory` / `memories`, untouched. */
  memories: unknown[];
  checksum: string;
}

export type BackupOutcome<T> = ({ ok: true } & T) | { ok: false; error: string };

function checksumOf(input: Omit<AppBackupFile, "checksum">): string {
  return fnv1a(
    canonicalJson({
      format: input.format,
      version: input.version,
      createdAt: input.createdAt,
      local: input.local,
      memories: input.memories,
    }),
  );
}

function browserLocal(): BackupLocalStore {
  let storage: Storage | undefined;
  try {
    storage = (globalThis as unknown as { localStorage?: Storage }).localStorage;
  } catch {
    storage = undefined;
  }
  if (!storage || typeof storage.getItem !== "function" || typeof storage.key !== "function") {
    throw new Error("This device has no local storage, so there is nothing to back up here.");
  }
  return storage;
}

/** IndexedDB memories. A database that does not exist yet is an empty list. */
export function browserMemories(): BackupMemoryStore {
  const open = (): Promise<IDBDatabase> =>
    new Promise((resolve, reject) => {
      const factory = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
      if (!factory) {
        reject(new Error("This device has no IndexedDB, so local memories cannot be read."));
        return;
      }
      let created = false;
      const request = factory.open(MEMORY_DB, 1);
      request.onupgradeneeded = () => {
        created = true;
        const db = request.result;
        if (!db.objectStoreNames.contains(MEMORY_STORE)) db.createObjectStore(MEMORY_STORE, { keyPath: "id" });
      };
      request.onsuccess = () => {
        const db = request.result;
        if (created) {
          // The app never created this database, so there were no memories.
          db.close();
          const del = factory.deleteDatabase(MEMORY_DB);
          del.onsuccess = () => resolve({} as IDBDatabase);
          del.onerror = () => resolve({} as IDBDatabase);
          return;
        }
        resolve(db);
      };
      request.onerror = () => reject(request.error ?? new Error("The memory database could not be opened."));
      request.onblocked = () => reject(new Error("The memory database is blocked by another tab."));
    });

  return {
    async read() {
      const db = await open();
      if (!db.objectStoreNames || !db.objectStoreNames.contains(MEMORY_STORE)) {
        (db as IDBDatabase).close?.();
        return [];
      }
      try {
        return await new Promise<unknown[]>((resolve, reject) => {
          const tx = db.transaction(MEMORY_STORE, "readonly");
          const request = tx.objectStore(MEMORY_STORE).getAll();
          request.onsuccess = () => resolve(Array.from((request.result ?? []) as unknown[]));
          request.onerror = () => reject(request.error ?? new Error("Memories could not be read."));
          tx.onabort = () => reject(tx.error ?? new Error("The memory read was aborted."));
        });
      } finally {
        db.close();
      }
    },
    async replace(records) {
      const db = await open();
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(MEMORY_STORE, "readwrite");
          const store = tx.objectStore(MEMORY_STORE);
          store.clear();
          for (const record of records) store.put(record);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error ?? new Error("Memories could not be written."));
          tx.onabort = () => reject(tx.error ?? new Error("The memory write was aborted."));
        });
      } finally {
        db.close();
      }
    },
  };
}

function readLocal(local: BackupLocalStore): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of allKeys(local).sort()) {
    if (!key.startsWith(LOCAL_KEY_PREFIX)) continue;
    const value = local.getItem(key);
    if (typeof value === "string") out[key] = value;
  }
  return out;
}

/** Build a complete, checksummed backup of this device. */
export async function createAppBackup(options: {
  local?: BackupLocalStore;
  memories?: BackupMemoryStore;
  now?: number;
} = {}): Promise<BackupOutcome<{ backup: AppBackupFile; text: string }>> {
  let local: BackupLocalStore;
  try {
    local = options.local ?? browserLocal();
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }

  const memoriesStore = options.memories ?? browserMemories();
  let memories: unknown[];
  try {
    memories = await memoriesStore.read();
  } catch (error) {
    return {
      ok: false,
      error: `The backup was not made: local memories could not be read (${error instanceof Error ? error.message : String(error)}).`,
    };
  }

  let localValues: Record<string, string>;
  try {
    localValues = readLocal(local);
  } catch (error) {
    return {
      ok: false,
      error: `The backup was not made: local storage could not be read (${error instanceof Error ? error.message : String(error)}).`,
    };
  }

  const unsigned: Omit<AppBackupFile, "checksum"> = {
    format: APP_BACKUP_FORMAT,
    version: APP_BACKUP_VERSION,
    createdAt: options.now ?? Date.now(),
    counts: { localKeys: Object.keys(localValues).length, memories: memories.length },
    local: localValues,
    memories,
  };
  const backup: AppBackupFile = { ...unsigned, checksum: checksumOf(unsigned) };
  let text: string;
  try {
    text = JSON.stringify(backup);
  } catch (error) {
    return {
      ok: false,
      error: `The backup was not made: a stored value is not serializable (${error instanceof Error ? error.message : String(error)}).`,
    };
  }
  return { ok: true, backup, text };
}

/** Verify a backup file completely. Nothing is written here. */
export function validateAppBackupText(text: string): BackupOutcome<{ backup: AppBackupFile }> {
  if (typeof text !== "string" || text.trim().length === 0) {
    return { ok: false, error: "The backup file is empty. Choose a backup file made by LÉLU." };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: "This is not a valid backup file: the text is not JSON (the file is truncated or was edited)." };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "This is not a LÉLU backup file: the content is not a backup object." };
  }
  const raw = parsed as Record<string, unknown>;
  if (raw.format !== APP_BACKUP_FORMAT) {
    return { ok: false, error: `This is not a LÉLU backup file (format "${String(raw.format ?? "none")}").` };
  }
  if (typeof raw.version !== "number" || !Number.isInteger(raw.version) || raw.version < 1) {
    return { ok: false, error: "This backup file has no valid version." };
  }
  if (raw.version > APP_BACKUP_VERSION) {
    return {
      ok: false,
      error: `This backup was made by a newer LÉLU (version ${raw.version}); this build reads version ${APP_BACKUP_VERSION}. Nothing was changed.`,
    };
  }
  if (!raw.local || typeof raw.local !== "object" || Array.isArray(raw.local)) {
    return { ok: false, error: "This backup file is damaged: the local state is missing." };
  }
  const local: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw.local as Record<string, unknown>)) {
    if (!key.startsWith(LOCAL_KEY_PREFIX)) {
      return { ok: false, error: `This backup file is damaged: it holds a key outside LÉLU's storage ("${key.slice(0, 40)}"). Nothing was changed.` };
    }
    if (typeof value !== "string") {
      return { ok: false, error: `This backup file is damaged: the value for "${key}" is not text. Nothing was changed.` };
    }
    local[key] = value;
  }
  if (!Array.isArray(raw.memories)) {
    return { ok: false, error: "This backup file is damaged: the memory list is missing." };
  }
  for (const record of raw.memories) {
    if (!record || typeof record !== "object" || Array.isArray(record) || typeof (record as { id?: unknown }).id !== "string") {
      return { ok: false, error: "This backup file is damaged: a memory record has no id. Nothing was changed." };
    }
  }
  if (typeof raw.createdAt !== "number" || typeof raw.checksum !== "string") {
    return { ok: false, error: "This backup file is damaged: its header or checksum is missing." };
  }
  const unsigned: Omit<AppBackupFile, "checksum"> = {
    format: APP_BACKUP_FORMAT,
    version: raw.version,
    createdAt: raw.createdAt,
    counts: { localKeys: Object.keys(local).length, memories: raw.memories.length },
    local,
    memories: raw.memories as unknown[],
  };
  if (checksumOf(unsigned) !== raw.checksum) {
    return { ok: false, error: "The backup failed its integrity check: the file is damaged or was edited. Nothing was changed." };
  }
  return { ok: true, backup: { ...unsigned, checksum: raw.checksum } };
}

export interface RestoreReport {
  localKeys: number;
  removedKeys: number;
  memories: number;
  previous: { localKeys: number; memories: number };
}

/**
 * Restore a backup file over the current state.
 *
 * Order: verify the whole file → read the current state → write local keys →
 * replace memories. Any write failure rolls every changed key and the
 * memory store back to the captured previous state.
 */
export async function restoreAppBackup(
  text: string,
  options: { local?: BackupLocalStore; memories?: BackupMemoryStore } = {},
): Promise<BackupOutcome<{ report: RestoreReport }>> {
  const checked = validateAppBackupText(text);
  if (!checked.ok) return checked;
  const backup = checked.backup;

  let local: BackupLocalStore;
  try {
    local = options.local ?? browserLocal();
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  const memoriesStore = options.memories ?? browserMemories();

  let previousLocal: Record<string, string>;
  let previousMemories: unknown[];
  try {
    previousLocal = readLocal(local);
    previousMemories = await memoriesStore.read();
  } catch (error) {
    return {
      ok: false,
      error: `Restore did not start: the current state could not be read first (${error instanceof Error ? error.message : String(error)}). Nothing was changed.`,
    };
  }

  const rollback = async (): Promise<string> => {
    const failed: string[] = [];
    try {
      for (const key of allKeys(local)) {
        if (key.startsWith(LOCAL_KEY_PREFIX) && !(key in previousLocal)) local.removeItem(key);
      }
      for (const [key, value] of Object.entries(previousLocal)) local.setItem(key, value);
    } catch (error) {
      failed.push(`local storage (${error instanceof Error ? error.message : String(error)})`);
    }
    try {
      await memoriesStore.replace(previousMemories);
    } catch (error) {
      failed.push(`memories (${error instanceof Error ? error.message : String(error)})`);
    }
    return failed.length ? ` Rollback also failed for ${failed.join(" and ")}.` : " The previous state was kept.";
  };

  let failure: string | null = null;
  try {
    for (const [key, value] of Object.entries(backup.local)) local.setItem(key, value);
    for (const key of allKeys(local)) {
      if (key.startsWith(LOCAL_KEY_PREFIX) && !(key in backup.local)) local.removeItem(key);
    }
    await memoriesStore.replace(backup.memories);
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
  }

  if (failure) {
    const note = await rollback();
    return { ok: false, error: `Restore failed: ${failure}.${note}` };
  }

  return {
    ok: true,
    report: {
      localKeys: Object.keys(backup.local).length,
      removedKeys: Object.keys(previousLocal).filter((key) => !(key in backup.local)).length,
      memories: backup.memories.length,
      previous: { localKeys: Object.keys(previousLocal).length, memories: previousMemories.length },
    },
  };
}

/** A small in-memory local store, for tests without a browser. */
export function memoryBackupLocal(initial: Record<string, string> = {}): BackupLocalStore & { dump(): Record<string, string> } {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key: (index) => [...map.keys()][index] ?? null,
    getItem: (key) => (map.has(key) ? (map.get(key) as string) : null),
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    dump: () => Object.fromEntries([...map.entries()].sort(([a], [b]) => a.localeCompare(b))),
  };
}
