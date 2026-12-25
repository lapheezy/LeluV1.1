import test from "node:test";
import assert from "node:assert/strict";
import { compileDirect } from "../src/core/creative/kit/DirectCompiler";
import { variantIn } from "../src/core/thread/ThreadVariantTools";

const tool = (s: string) => compileDirect(s)?.steps.map((x) => `${x.tool}:${String(x.args.variant ?? x.args.mode ?? x.args.layout ?? "")}`).join(",") ?? "none";

test("spoken requests switch the thread style", () => {
  const cases: Array<[string, string]> = [
    ["switch to freestyle", "freestyle"],
    ["Show this chat as a ribbon thread", "ribbon"],
    ["go to the liquid workspace view", "workspace"],
    ["use the raindrop style", "raindrop"],
    ["open the live workspace", "live"],
    ["chat and browser please", "split"],
    ["Freestyle.", "freestyle"],
  ];
  for (const [said, id] of cases) assert.equal(tool(said), `thread.variant:${id}`, said);
});

test("layouts and other requests are not mistaken for a thread style", () => {
  assert.equal(variantIn("split the windows"), null);
  assert.equal(variantIn("arrange my workspace as a bento"), null);
  assert.notEqual(tool("split the windows").split(":")[0], "thread.variant");
  assert.notEqual(tool("create a new variant called neon ribbon").split(":")[0], "thread.variant");
});

test("a long sentence that only mentions a style word is not a switch", () => {
  assert.notEqual(tool("add a satin ribbon to the hem of the dress").split(":")[0], "thread.variant");
});
