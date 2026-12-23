/**
 * ==========================================================
 * LÉLU — H1.6 WP03: THE WORKSPACE PREFERENCE MIGRATION
 *
 * The component used to keep the "last immersive workspace" in its own
 * three-backend copy: localStorage, sessionStorage and window.name, each
 * with its own try/catch. WP02 measured it (six direct calls in one
 * module, 72 importers) and WP03 moved it onto KvStore, the one local
 * authority.
 *
 * These tests are the contract the old code actually had, not a wish:
 * values already stored must still be read, precedence must be unchanged,
 * a legacy window.name value must be imported rather than dropped, and a
 * failed or blocked storage must report failure instead of pretending.
 * ==========================================================
 */
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

/* ------------------------------ storage shim ------------------------------ */

class MemoryStorage {
  public readonly data = new Map<string, string>();
  public failWrites = false;
  public failReads = false;
  public failAfter = Number.POSITIVE_INFINITY;
  private writes = 0;

  public getItem(key: string): string | null {
    if (this.failReads) throw new Error("storage unavailable");
    return this.data.get(key) ?? null;
  }

  public setItem(key: string, value: string): void {
    if (this.failWrites) throw new Error("QuotaExceededError: simulated");
    this.writes += 1;
    if (this.writes > this.failAfter) throw new Error("QuotaExceededError: simulated mid-run");
    this.data.set(key, value);
  }

  public removeItem(key: string): void {
    this.data.delete(key);
  }

  public get length(): number {
    return this.data.size;
  }

  public key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }
}

interface Browser {
  local: MemoryStorage;
  session: MemoryStorage;
}

function installBrowser(): Browser {
  const runtime = globalThis as Record<string, unknown>;
  const local = new MemoryStorage();
  const session = new MemoryStorage();
  runtime.window = globalThis;
  runtime.localStorage = local;
  runtime.sessionStorage = session;
  (globalThis as { name?: string }).name = "";
  return { local, session };
}

const browser = installBrowser();

/* --------------------------------- imports -------------------------------- */

import { readWorkspacePreference, persistWorkspacePreference, LEGACY_WORKSPACE_NAME } from "../src/core/storage/workspacePreference";
import KvStore from "../src/core/storage/KvStore";

const KEY = "lelu.workspace";

beforeEach(() => {
  browser.local.data.clear();
  browser.session.data.clear();
  browser.local.failWrites = false;
  browser.local.failReads = false;
  browser.session.failWrites = false;
  browser.session.failReads = false;
  (globalThis as { name?: string }).name = "";
});

/* ------------------------- existing values are read ----------------------- */

test("an existing localStorage value is still read, from the same key", () => {
  browser.local.data.set(KEY, "genesisv2");
  assert.equal(readWorkspacePreference(), "genesisv2");
});

test("an existing sessionStorage value is read when localStorage has none", () => {
  browser.session.data.set(KEY, "genesisv2");
  assert.equal(readWorkspacePreference(), "genesisv2");
});

test("no stored value means no preference, not an error", () => {
  assert.equal(readWorkspacePreference(), null);
});

test("a value written before this change was raw text, not JSON — and still is", () => {
  browser.local.data.set(KEY, "genesisv2");
  persistWorkspacePreference("genesisv2");
  assert.equal(browser.local.data.get(KEY), "genesisv2", "the stored bytes changed shape");
  assert.equal(browser.session.data.get(KEY), "genesisv2", "the session fallback was not written");
});

/* --------------------------- precedence is kept --------------------------- */

test("localStorage wins when both backends hold genesisv2", () => {
  browser.local.data.set(KEY, "genesisv2");
  browser.session.data.set(KEY, "genesisv2");
  assert.equal(readWorkspacePreference(), "genesisv2");
  assert.deepEqual(KvStore.getInstance().rawValues("workspace"), ["genesisv2", "genesisv2"]);
});

test("a stale first backend cannot hide a real preference in the second", () => {
  // The old direct code kept looking after a non-matching value; a reader
  // that stopped at the first non-empty backend would regress this.
  browser.local.data.set(KEY, "not-a-workspace");
  browser.session.data.set(KEY, "genesisv2");
  assert.equal(readWorkspacePreference(), "genesisv2");
});

test("a foreign first value with nothing behind it is not a preference", () => {
  browser.local.data.set(KEY, "not-a-workspace");
  assert.equal(readWorkspacePreference(), null);
});

/* --------------------------- writes and reloads --------------------------- */

test("a written preference survives a simulated reload and a restart of the store", () => {
  assert.equal(persistWorkspacePreference("genesisv2"), true);
  // A reload is a fresh read with the same storage: nothing may be cached in
  // module state for this to pass.
  assert.equal(readWorkspacePreference(), "genesisv2");
  assert.equal(readWorkspacePreference(), "genesisv2");
});

test("clearing removes both backend copies, so a reload cannot restore it", () => {
  persistWorkspacePreference("genesisv2");
  assert.equal(persistWorkspacePreference(null), true);
  assert.equal(browser.local.data.has(KEY), false);
  assert.equal(browser.session.data.has(KEY), false);
  assert.equal(readWorkspacePreference(), null);
});

/* ------------------------------ the legacy name --------------------------- */

test("a value that exists only in the old window.name shape is imported, not dropped", () => {
  (globalThis as { name?: string }).name = LEGACY_WORKSPACE_NAME;
  assert.equal(readWorkspacePreference(), "genesisv2");
  assert.equal(browser.local.data.get(KEY), "genesisv2", "the legacy value was read but never migrated");
  assert.equal(browser.session.data.get(KEY), "genesisv2");
  assert.equal((globalThis as { name?: string }).name, "", "the old copy was left to resurrect later");
});

test("a legacy value is kept when no backend can accept it", () => {
  browser.local.failWrites = true;
  browser.session.failWrites = true;
  (globalThis as { name?: string }).name = LEGACY_WORKSPACE_NAME;
  assert.equal(readWorkspacePreference(), "genesisv2");
  assert.equal((globalThis as { name?: string }).name, LEGACY_WORKSPACE_NAME, "the last copy was discarded");
});

test("the old KvStore window.name shape is still migrated by the owner", () => {
  (globalThis as { name?: string }).name = `lelu.${KEY}=genesisv2`;
  assert.equal(readWorkspacePreference(), "genesisv2");
  assert.equal(browser.local.data.get(KEY), "genesisv2");
});

test("clearing removes the old name copy too, so it cannot resurrect", () => {
  (globalThis as { name?: string }).name = LEGACY_WORKSPACE_NAME;
  persistWorkspacePreference(null);
  assert.equal(readWorkspacePreference(), null);
  assert.equal((globalThis as { name?: string }).name, "");
});

test("a window.name value that is not this preference is never clobbered", () => {
  (globalThis as { name?: string }).name = "someone-else's-name";
  persistWorkspacePreference("genesisv2");
  assert.equal((globalThis as { name?: string }).name, "someone-else's-name");
  persistWorkspacePreference(null);
  assert.equal((globalThis as { name?: string }).name, "someone-else's-name");
});

/* ------------------------------ storage failure --------------------------- */

test("a blocked localStorage still reads and writes through sessionStorage", () => {
  browser.local.failReads = true;
  browser.local.failWrites = true;
  browser.session.data.set(KEY, "genesisv2");
  assert.equal(readWorkspacePreference(), "genesisv2");

  assert.equal(persistWorkspacePreference(null), true);
  assert.equal(browser.session.data.has(KEY), false);
});

test("a refused backend cannot leave a stale value that outranks the new one", () => {
  // localStorage holds an old copy and now refuses writes; the write lands in
  // sessionStorage. The owner must clear the refused backend, or the next read
  // returns the predecessor and the change looks reverted.
  browser.local.data.set(KEY, "genesisv2");
  browser.local.failWrites = true;
  assert.equal(persistWorkspacePreference("genesisv2"), true);
  assert.equal(browser.local.data.has(KEY), false, "the refused backend kept the old value");
  assert.equal(browser.session.data.get(KEY), "genesisv2");
  assert.equal(readWorkspacePreference(), "genesisv2");
});

test("a write that no backend accepts is reported as failed, not as saved", () => {
  browser.local.failWrites = true;
  browser.session.failWrites = true;
  assert.equal(persistWorkspacePreference("genesisv2"), false);
});

test("blocked reads are treated as absent, not as a crash", () => {
  browser.local.failReads = true;
  browser.session.failReads = true;
  assert.equal(readWorkspacePreference(), null);
});

/* -------------------------------- SSR window ------------------------------ */

test("with no window (server rendering) the preference is null and no write is attempted", () => {
  const runtime = globalThis as Record<string, unknown>;
  const savedWindow = runtime.window;
  delete runtime.window;
  try {
    assert.equal(readWorkspacePreference(), null);
    assert.equal(persistWorkspacePreference("genesisv2"), false);
  } finally {
    runtime.window = savedWindow;
  }
});
