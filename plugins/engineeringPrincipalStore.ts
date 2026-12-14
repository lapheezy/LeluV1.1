/**
 * ==========================================================
 * LÉLU — INTERNAL ENGINEERING PRINCIPAL, SERVER SIDE (H1.21H)
 *
 * WHERE THE RECORD LIVES
 *
 * The principal writes its record through `MediatedStore` under the key
 * `lelu.engineering.principal.v1`. In a browser that reaches `localStorage`.
 * In the runtime process there is no window, so the runtime installs its own
 * durable local authority (`plugins/runtimePersistence.ts`): one file,
 * `<cwd>/.lelu-runtime/runtime-store.json` by default, or the path in
 * `LELU_RUNTIME_STORE`. That file holds the same record, as JSON, under the
 * same key.
 *
 * WHY THIS MODULE EXISTS
 *
 * The apply path runs in that process. It must check the REAL principal — the
 * record with its scope — and not a scope of its own. Importing the browser
 * principal module here pulls `KvStore`, which reads `window`, into a program
 * with no DOM. So this module reads the same record from the same durable
 * store, validates it with the same predicate, and applies the same rule. The
 * rule itself is in `InternalEngineeringScope.ts`; it is imported, not copied.
 * ==========================================================
 */

import { RuntimeFileStore, activeRuntimeStore, defaultRuntimeStoreFile, installRuntimePersistence } from "./runtimePersistence.ts";
import {
  createInternalEngineeringPrincipalRecord,
  INTERNAL_ENGINEERING_PRINCIPAL_KEY,
  isInternalEngineeringPrincipalRecord,
  type InternalEngineeringPrincipalRecord,
} from "../src/core/engineering/InternalEngineeringScope.ts";

/** The file the record is read from: the runtime's active store, or the default. */
export function principalStoreFile(file?: string): string {
  if (file) return file;
  return activeRuntimeStore()?.filePath() ?? defaultRuntimeStoreFile();
}

/**
 * The stored record, or null. Nothing is invented: an absent, unreadable or
 * malformed record reads as "no principal", which the applier refuses.
 */
export function readInternalPrincipal(file?: string): InternalEngineeringPrincipalRecord | null {
  const store = new RuntimeFileStore(principalStoreFile(file));
  const stored = store.read<unknown>(INTERNAL_ENGINEERING_PRINCIPAL_KEY);
  return isInternalEngineeringPrincipalRecord(stored) ? stored : null;
}

export interface PrincipalInstallation {
  installed: boolean;
  created: boolean;
  file: string;
  record: InternalEngineeringPrincipalRecord;
  error: string | null;
}

/**
 * Make sure the runtime has a durable principal record.
 *
 * Idempotent: an existing valid record is kept as it is, `issuedAt` and all,
 * so a restart cannot rewrite when this authority began. A write that the
 * store refuses is reported, never claimed.
 */
export function ensureInternalPrincipal(options: { file?: string; issuedBy?: string; paths?: string[] } = {}): PrincipalInstallation {
  installRuntimePersistence(options.file ? { file: options.file } : {});
  const file = principalStoreFile(options.file);
  const existing = readInternalPrincipal(file);
  if (existing) return { installed: true, created: false, file, record: existing, error: null };

  const record = createInternalEngineeringPrincipalRecord({
    ...(options.issuedBy ? { issuedBy: options.issuedBy } : {}),
    ...(options.paths ? { paths: options.paths } : {}),
  });
  const store = new RuntimeFileStore(file);
  const wrote = store.write(INTERNAL_ENGINEERING_PRINCIPAL_KEY, record);
  if (!wrote) {
    const health = store.health();
    return {
      installed: false,
      created: false,
      file,
      record,
      error: `The internal engineering principal could not be written to ${file}: ${health.detail}`,
    };
  }
  const readBack = readInternalPrincipal(file);
  if (!readBack) {
    return {
      installed: false,
      created: false,
      file,
      record,
      error: `The principal was written to ${file} but could not be read back, so it is not counted as installed.`,
    };
  }
  return { installed: true, created: true, file, record: readBack, error: null };
}
