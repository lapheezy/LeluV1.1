/**
 * LÉLU — DEFAULT PERSISTENCE PROVIDERS
 *
 * Local persistence is always registered. Supabase is registered as one
 * cloud provider. Nothing here authenticates anybody, and nothing here
 * requires Supabase to exist: with no project configured, the registry still
 * has a usable local provider and reports the cloud half as unconfigured.
 */

import PersistenceRegistry from "./PersistenceProvider.ts";
import { LocalPersistenceProvider } from "./LocalPersistenceProvider.ts";
import { SupabasePersistenceProvider } from "./SupabasePersistenceProvider.ts";
import type { SupabasePersistenceStatus } from "./SupabasePersistence.ts";

let installed = false;

export function installDefaultPersistenceProviders(): void {
  if (installed) return;
  installed = true;
  const registry = PersistenceRegistry.getInstance();
  registry.register(new LocalPersistenceProvider());
  registry.register(new SupabasePersistenceProvider());
}

/**
 * The cloud provider's status, through the registry rather than a direct
 * import. PersistenceState reads this so a substitute or additional cloud
 * provider needs no change there.
 */
export function cloudPersistenceStatus(): SupabasePersistenceStatus {
  installDefaultPersistenceProviders();
  const provider = PersistenceRegistry.getInstance().primaryCloud();
  return provider instanceof SupabasePersistenceProvider ? provider.status() : "disabled";
}

/** Per-provider health, for diagnostics and tests. */
export function persistenceProviderHealth(): ReturnType<PersistenceRegistry["health"]> {
  installDefaultPersistenceProviders();
  return PersistenceRegistry.getInstance().health();
}

/** Test seam. */
export function resetDefaultPersistenceProvidersForTests(): void {
  installed = false;
  PersistenceRegistry.getInstance().reset();
}
