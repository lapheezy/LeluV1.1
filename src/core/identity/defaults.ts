/**
 * LÉLU — DEFAULT IDENTITY PROVIDERS
 *
 * The providers an installed build starts with. Registration is idempotent
 * and additive: a deployment (or a test) may register another provider and
 * removing Supabase from this list would not remove the identity layer.
 *
 * Kept separate from IdentityContext so the context itself has no import
 * path to a vendor — the dependency points inward, once.
 */

import IdentityContext from "./IdentityContext.ts";
import { registerSupabaseIdentityProvider } from "./SupabaseIdentityProvider.ts";

let installed = false;

export function installDefaultIdentityProviders(): void {
  if (installed) return;
  installed = true;
  registerSupabaseIdentityProvider();
}

/** Test seam: allow defaults to be installed again after a reset. */
export function resetDefaultIdentityProvidersForTests(): void {
  installed = false;
  IdentityContext.getInstance().reset();
}
