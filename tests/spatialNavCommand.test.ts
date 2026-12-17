import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseSpatialNavCommand } from "../src/core/router/spatialNavCommand";

describe("parseSpatialNavCommand", () => {
  it("recognises 'Please, show the spatial bar' as a show command", () => {
    assert.equal(parseSpatialNavCommand("Please, show the spatial bar"), true);
  });

  it("still recognises 'Please show the spatial bar' without a comma", () => {
    assert.equal(parseSpatialNavCommand("Please show the spatial bar"), true);
  });

  it("recognises 'Please, hide the spatial bar' as a hide command", () => {
    assert.equal(parseSpatialNavCommand("Please, hide the spatial bar"), false);
  });
});
