/**
 * ==========================================================
 * LÉLU — HEADLESS MEMORY BOOTSTRAP
 *
 * One call makes the existing memory stores durable in a process that has no
 * window: it registers the file-backed local authority and drops the store's
 * cached provider resolution. Nothing above it changes — `EngineeringMemory`,
 * `DevelopmentJournal` and every other mediated store keep writing through
 * `MediatedStore`, which now reads back from the file.
 *
 * Deliberately not imported by application code: this is for headless entry
 * points (a cognition process, a verification script) and the browser keeps
 * the single local authority it already has.
 * ==========================================================
 */

import { FilePersistenceProvider } from "./FilePersistenceProvider";
import MediatedStore from "./MediatedStore";
import PersistenceRegistry from "./PersistenceProvider";

export interface HeadlessMemory {
  store: MediatedStore;
  provider: FilePersistenceProvider;
}

export function installHeadlessMemory(filePath: string): HeadlessMemory {
  const provider = new FilePersistenceProvider(filePath);
  PersistenceRegistry.getInstance().register(provider);
  // Provider resolution is cached on the store instance; drop it so the file
  // authority is observed even if a store was constructed before installation.
  MediatedStore.resetForTests();
  return { store: MediatedStore.getInstance(), provider };
}
