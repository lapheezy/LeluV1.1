/**
 * ==========================================================
 * LÉLU — WORKSPACE PREFERENCE
 *
 * The "last immersive workspace" (Genesis v2 or not) survives a
 * reload. It used to be a private persistence implementation
 * inside GenesisCore: three backends, three try/catch blocks,
 * six direct localStorage/sessionStorage calls and a window.name
 * write. H1.6 WP03 measured that as a defect (41 direct calls in
 * 15 modules; this was the highest-severity site) and moved it
 * onto the existing local authority.
 *
 * WHAT THIS MODULE IS
 * -------------------
 * An adapter, not a store. It owns no cache, no map, no
 * serialisation and no backend list: every read and write goes
 * to KvStore, the single local authority. What lives here is the
 * one thing KvStore cannot know — the key's old window.name
 * shape, which this component invented and which has to be read
 * once so a device whose only surviving copy is there does not
 * lose it.
 *
 * WHY KvStore AND NOT MediatedStore
 * ---------------------------------
 * MediatedStore is the right door for application domains, but its
 * local provider writes to the first storage it finds and never
 * mirrors to sessionStorage, while this preference exists
 * precisely for environments where localStorage is blocked or
 * partitioned (sandboxed preview iframes, mobile tab restore).
 * KvStore writes both backends, reads localStorage first and
 * falls back to sessionStorage — the behaviour this feature
 * needs. Mediation would also move the key from `lelu.workspace`
 * to `lelu.persistence.workspace`, and key identity is what keeps
 * existing values readable.
 *
 * KEY IDENTITY
 * ------------
 * KvStore prefixes `lelu.`, so `workspace` is stored at
 * `lelu.workspace` — the exact address GenesisCore wrote before.
 * The value stays the raw string `genesisv2`, not JSON, so old
 * bytes are read unchanged and old builds can still read new
 * writes.
 *
 * WINDOW.NAME
 * -----------
 * KvStore deliberately stopped WRITING window.name: measured at
 * 7.9 ms for a 422KB payload (localStorage 4.6, sessionStorage
 * 3.4), readable across origins, and holding one key at a time.
 * GenesisCore's own window.name write is therefore removed, not
 * ported. Reading is kept: a value only there is copied into the
 * real backends once and the old copy is cleared only after a
 * backend accepted it. If both backends refuse, the value stays
 * in window.name and is read again next load — nothing is
 * discarded.
 * ==========================================================
 */

import KvStore from "./KvStore";

/**
 * KvStore's namespace is `lelu.`, so this is stored at
 * `lelu.workspace` — the same address the component wrote before.
 */
export const WORKSPACE_STORAGE_KEY = "workspace";

/**
 * window.name as the component wrote it: `lelu:<full key>:<value>`.
 * A previous KvStore wrote `lelu.workspace=<value>` instead; that older
 * shape is read by KvStore itself during `getRaw`.
 */
export const LEGACY_WORKSPACE_NAME = "lelu:lelu.workspace:genesisv2";

export type WorkspacePreference = "genesisv2" | null;

function legacyName(): string {
  try {
    return typeof window === "undefined" ? "" : window.name;
  } catch {
    // a window that refuses its own name is a window with no legacy value
    return "";
  }
}

/** Drop the old copy only when it is ours; another feature may own window.name. */
function clearLegacyName(): void {
  try {
    if (window.name === LEGACY_WORKSPACE_NAME) window.name = "";
  } catch {
    // blocked: the copy is harmless and is read again next load
  }
}

/**
 * A value that exists only in the component's old window.name format is
 * copied into the real backends. Migration, not a fallback: once a backend
 * accepts it the old copy is cleared, so this is the last read from there.
 */
function adoptLegacyName(): WorkspacePreference {
  if (legacyName() !== LEGACY_WORKSPACE_NAME) return null;
  if (KvStore.getInstance().setRaw(WORKSPACE_STORAGE_KEY, "genesisv2")) {
    clearLegacyName();
  }
  return "genesisv2";
}

/**
 * Read the preference, fresh, every time (never captured at module load).
 *
 * Precedence is the component's own: localStorage, then sessionStorage,
 * then the legacy window.name copy. A stale or foreign value in the first
 * backend must not hide a real preference in the second, so the backends
 * are asked in order whether any holds `genesisv2` — the contract the
 * direct code had.
 */
export function readWorkspacePreference(): WorkspacePreference {
  if (typeof window === "undefined") return null;
  const kv = KvStore.getInstance();

  // getRaw also migrates KvStore's own older window.name shape.
  if (kv.getRaw(WORKSPACE_STORAGE_KEY) === "genesisv2") {
    clearLegacyName();
    return "genesisv2";
  }
  if (kv.rawValues(WORKSPACE_STORAGE_KEY).includes("genesisv2")) {
    clearLegacyName();
    return "genesisv2";
  }
  return adoptLegacyName();
}

/**
 * Store (or clear) the preference through the owner.
 *
 * Returns whether a real backend accepted the write. `false` means the
 * preference will not survive a reload — in a private mode or a blocked
 * iframe this is visible to the caller instead of being reported as saved.
 * A null preference clears both backends and the legacy copy, so a cleared
 * workspace cannot be resurrected by an old window.name value.
 */
export function persistWorkspacePreference(preference: WorkspacePreference): boolean {
  if (typeof window === "undefined") return false;
  const kv = KvStore.getInstance();
  if (preference === null) {
    kv.remove(WORKSPACE_STORAGE_KEY);
    clearLegacyName();
    return !kv.rawValues(WORKSPACE_STORAGE_KEY).includes("genesisv2");
  }
  const stored = kv.setRaw(WORKSPACE_STORAGE_KEY, preference);
  if (stored) clearLegacyName();
  return stored;
}
