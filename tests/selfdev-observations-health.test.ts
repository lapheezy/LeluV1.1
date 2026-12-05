/**
 * ==========================================================
 * LÉLU — OBJECTIVE CYCLE OBSERVATION SOURCE INJECTION
 *
 * CATEGORY: unit. Verifies that `collectDefaultObservations` accepts
 * an injected health array and produces the expected persistence-health
 * observation without touching the live registry.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";
import { collectDefaultObservations } from "../src/core/selfdev/AutonomousObjectiveCycle";

test("collectDefaultObservations uses injected health and flags non-durable local providers", () => {
  const injectedHealth = [
    {
      id: "local-1",
      label: "Local Provider 1",
      kind: "local" as const,
      state: "available" as const,
      local: true,
      remote: false,
      authenticated: false,
      durable: false,
      detail: "Test local provider 1",
    },
    {
      id: "local-2",
      label: "Local Provider 2",
      kind: "local" as const,
      state: "available" as const,
      local: true,
      remote: false,
      authenticated: false,
      durable: false,
      detail: "Test local provider 2",
    },
  ];

  const observations = collectDefaultObservations(injectedHealth);

  const persistenceHealthObs = observations.filter(
    (obs) => obs.source === "persistence-health" && obs.severity === "high"
  );

  assert.ok(
    persistenceHealthObs.length >= 1,
    "Expected at least one high-severity persistence-health observation"
  );
});
