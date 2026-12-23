/**
 * ==========================================================
 * LÉLU — SUPABASE AS A PERSISTENCE PROVIDER
 *
 * The adapter that turns the existing SupabasePersistence
 * client into one provider behind the persistence contract.
 *
 * It reports status; it does not authenticate LÉLU and it
 * does not define identity. Removing this adapter leaves local
 * persistence and the identity model untouched.
 *
 * STATUS IS NOT SYNCHRONY. `connected` means the client has a
 * session; it does not mean every store reconciled, so health
 * leaves `remote` false until the persistence layer itself can
 * prove writes — which is the same honesty PersistenceState
 * already enforces.
 * ==========================================================
 */

import SupabasePersistence, { type SupabasePersistenceStatus } from "./SupabasePersistence.ts";
import type { PersistenceHealth, PersistenceProvider } from "./PersistenceProvider.ts";

export class SupabasePersistenceProvider implements PersistenceProvider {
  public readonly id = "supabase";
  public readonly label = "Supabase (cloud)";
  public readonly kind = "cloud" as const;

  /** The existing client's status enum, for the status surfaces. */
  public status(): SupabasePersistenceStatus {
    try {
      return SupabasePersistence.getInstance().getStatus();
    } catch {
      return "degraded";
    }
  }

  public health(): PersistenceHealth {
    switch (this.status()) {
      case "disabled":
        return {
          state: "unconfigured",
          local: true,
          remote: false,
          authenticated: false,
          durable: false,
          detail: "No Supabase project is configured; this domain is local-only.",
        };
      case "connecting":
        return {
          state: "degraded",
          local: true,
          remote: false,
          authenticated: false,
          durable: false,
          detail: "Supabase is connecting; local copies remain authoritative until it answers.",
        };
      case "signed_out":
        return {
          state: "degraded",
          local: true,
          remote: false,
          authenticated: false,
          durable: false,
          detail: "Supabase is configured but no session is signed in.",
        };
      case "degraded":
        return {
          state: "degraded",
          local: true,
          remote: false,
          authenticated: true,
          durable: false,
          detail: "Supabase is signed in but some cloud writes are failing; local copies are authoritative.",
        };
      case "connected":
        return {
          state: "available",
          local: true,
          remote: true,
          authenticated: true,
          durable: true,
          detail:
            "Supabase is connected for its configured stores. Connectivity alone does not prove every store reconciled.",
        };
      default:
        return {
          state: "unavailable",
          local: true,
          remote: false,
          authenticated: false,
          durable: false,
          detail: "Supabase reported an unrecognised status.",
        };
    }
  }
}
