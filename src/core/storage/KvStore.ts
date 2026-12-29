/**
 * ==========================================================
 * LÉLU
 * KV STORE — persistent key/value storage
 *
 * The single persistence layer for the V1 creative expansion
 * (agents, projects, sketches, renders, videos, avatar). Each
 * backend is independently try/caught so a blocked storage
 * (private mode, sandboxed iframe) can never take the app
 * down — exactly like the workspace persistence in GenesisCore.
 *
 * Backends, in order of durability:
 *   1. localStorage   — survives reload and tab close/reopen
 *   2. sessionStorage — survives reload in the same tab
 *   3. window.name    — survives reload even when both storages
 *      are blocked (WebContainer preview iframes)
 *
 * Values are JSON-serialized; reads are always fresh (never
 * captured at module load). Offline by design — no network.
 * ==========================================================
 */

const PREFIX = "lelu.";

interface KvBackend {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

const backends: KvBackend[] = [
  {
    get: (key) => window.localStorage.getItem(key),
    set: (key, value) => window.localStorage.setItem(key, value),
    remove: (key) => window.localStorage.removeItem(key),
  },
  {
    get: (key) => window.sessionStorage.getItem(key),
    set: (key, value) => window.sessionStorage.setItem(key, value),
    remove: (key) => window.sessionStorage.removeItem(key),
  },
];

/**
 * `window.name` is READ ONLY now, for migration, and is never written.
 *
 * It was a third write target beside localStorage and sessionStorage,
 * and it was the worst of the three on every count. Measured on a 422KB
 * conversation payload: stringify 1.9ms, localStorage 4.6ms,
 * sessionStorage 3.4ms, window.name 7.9ms — the slowest write, for the
 * least durable store. It is a single string on the window object: it
 * does not survive a new tab, it is readable by and travels to the next
 * document on a cross-origin navigation, and it holds exactly one key
 * at a time, so every write silently evicted whatever other key was
 * there. It was never a durable backend; it was a fourth copy of one
 * key.
 *
 * Anything that is still only there is read back once, below, and
 * written to the real backends. Nothing is discarded.
 */
const legacyWindowNameBackend: KvBackend = {
  get: (key) => {
    const raw = window.name;
    return raw.startsWith(`${PREFIX}${key}=`) ? raw.slice(PREFIX.length + key.length + 1) : null;
  },
  set: () => {
    /* deliberately never written — see above */
  },
  remove: () => {
    /* nothing is removed from it; it is read-only legacy */
  },
};

function fullKey(key: string): string {
  return `${PREFIX}${key}`;
}

export default class KvStore {
  private static instance: KvStore | null = null;

  private constructor() {}

  public static getInstance(): KvStore {
    if (!KvStore.instance) {
      KvStore.instance = new KvStore();
    }
    return KvStore.instance;
  }

  /**
   * Read the stored TEXT, not a parsed value.
   *
   * Snapshot integrity needs the exact bytes that were written: a checksum
   * over a re-serialized object cannot tell a torn write from a reordered
   * one. Reading text is also the only way to preserve a corrupt value for
   * quarantine instead of losing it to a failed JSON.parse.
   */
  public getRaw(key: string): string | null {
    if (typeof window === "undefined") {
      return null;
    }
    const prefixed = fullKey(key);
    for (const backend of backends) {
      try {
        const raw = backend.get(prefixed);
        if (raw !== null && raw !== "") {
          return raw;
        }
      } catch {
        // backend blocked or corrupt — try the next one
      }
    }

    // MIGRATION, not a fallback. A value that exists only in
    // window.name was written by a previous version; it is returned AND
    // copied into the real backends so this is the last time it is read
    // from there. Never written back.
    try {
      const legacy = legacyWindowNameBackend.get(prefixed);
      if (legacy !== null && legacy !== "") {
        this.writeToBackends(prefixed, legacy);
        return legacy;
      }
    } catch {
      // unparsable legacy data is not data
    }

    return null;
  }

  /**
   * Read every backend's TEXT for a key, in precedence order, without
   * migrating or writing anything.
   *
   * `getRaw` answers "what is the value?" and stops at the first backend
   * that has one. A caller whose contract is "the first backend that holds
   * THIS value" (a preference restored only when it matches) needs the
   * rest of the chain too: a stale or foreign value in localStorage must
   * not hide a real one in sessionStorage. That is not a second store —
   * it is the same backends, read once each.
   */
  public rawValues(key: string): Array<string | null> {
    if (typeof window === "undefined") return [];
    const prefixed = fullKey(key);
    const values: Array<string | null> = [];
    for (const backend of backends) {
      try {
        const raw = backend.get(prefixed);
        values.push(raw === null || raw === "" ? null : raw);
      } catch {
        // a blocked backend has no answer, not an empty one
        values.push(null);
      }
    }
    return values;
  }

  /** Read a JSON value from the first backend that has it. */
  public get<T>(key: string): T | null {
    const raw = this.getRaw(key);
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      // Unparsable data is not silently reported as "no data" to a caller that
      // can see the difference; getRaw() still returns the bytes.
      return null;
    }
  }

  /**
   * Write a JSON value to every backend (best-effort).
   *
   * Returns whether at least one backend actually stored it. A write that
   * failed everywhere (private mode, quota, a sandboxed iframe) must be
   * visible to the caller: without a return value a caller cannot tell
   * "saved" from "silently dropped", and reports durable success for data
   * that is gone on reload. Serialization failure is a failure too, not a
   * write of `undefined`.
   */
  public set<T>(key: string, value: T): boolean {
    let raw: string;
    try {
      raw = JSON.stringify(value);
    } catch {
      return false;
    }
    return this.setRaw(key, raw);
  }

  /**
   * Write stored TEXT as-is (the snapshot store's commit path).
   *
   * A backend that REFUSES the new value may still hold the PREVIOUS one.
   * Reads take the first backend that answers, so leaving that stale copy
   * in place would make a successful write read back as its own
   * predecessor — the classic "saved, then reverted on reload" bug. Once at
   * least one backend has the new text, the refused backends are cleared: a
   * cleared key cannot answer with old data, and the new value is still held
   * by the backend that accepted it.
   */
  public setRaw(key: string, raw: string): boolean {
    if (typeof window === "undefined") {
      return false;
    }
    return this.writeToBackends(fullKey(key), raw);
  }

  private writeToBackends(prefixed: string, raw: string): boolean {
    const refused: KvBackend[] = [];
    let wrote = false;
    for (const backend of backends) {
      try {
        backend.set(prefixed, raw);
        wrote = true;
      } catch {
        refused.push(backend);
      }
    }
    if (wrote) {
      for (const backend of refused) {
        try {
          backend.remove(prefixed);
        } catch {
          // a backend that refuses both writes and removals cannot be helped
        }
      }
    }
    return wrote;
  }

  /** Remove a key from every backend. */
  public remove(key: string): void {
    if (typeof window === "undefined") {
      return;
    }
    const prefixed = fullKey(key);
    for (const backend of backends) {
      try {
        backend.remove(prefixed);
      } catch {
        // backend blocked
      }
    }
  }

  /** List every stored key under this prefix (best-effort union). */
  public keys(prefix = ""): string[] {
    if (typeof window === "undefined") {
      return [];
    }
    const found = new Set<string>();
    try {
      for (let index = 0; index < window.localStorage.length; index += 1) {
        const key = window.localStorage.key(index);
        if (key && key.startsWith(PREFIX) && key.includes(prefix)) {
          found.add(key.slice(PREFIX.length));
        }
      }
    } catch {
      // backend blocked
    }
    try {
      for (let index = 0; index < window.sessionStorage.length; index += 1) {
        const key = window.sessionStorage.key(index);
        if (key && key.startsWith(PREFIX) && key.includes(prefix)) {
          found.add(key.slice(PREFIX.length));
        }
      }
    } catch {
      // backend blocked
    }
    return [...found];
  }
}
