import assert from "node:assert/strict";
import test from "node:test";
import OpenCodeBackend from "../src/core/engineering/OpenCodeBackend";

test("OpenCodeBackend health reports contacted true on successful response", async () => {
  const originalFetch = (global as any).fetch;
  try {
    (global as any).fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({}),
    });
    const backend = new OpenCodeBackend();
    const health = await backend.health();
    assert.equal(health.contacted, true);
  } finally {
    (global as any).fetch = originalFetch;
  }
});