import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { describe as describePersistence } from "../src/core/persistence/PersistenceState";

describe("PersistenceState.describe — signed_out reports cloud configured", () => {
  it("cloud is true when status is signed_out (cloud is configured, just not authenticated)", () => {
    const snapshot = describePersistence("signed_out", true);
    assert.equal(
      snapshot.cloud,
      true,
      "cloud should be true: persistence is configured, the user just needs to sign in",
    );
  });

  it("cloud is false when status is disabled (cloud is NOT configured)", () => {
    const snapshot = describePersistence("disabled", true);
    assert.equal(
      snapshot.cloud,
      false,
      "cloud should be false: no persistence is configured at all",
    );
  });
});