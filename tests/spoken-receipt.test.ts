import test from "node:test";
import assert from "node:assert/strict";
import { toSpokenText } from "../src/core/voice/spokenText";

test("a direct receipt is spoken as its result, not its bookkeeping", () => {
  const receipt = "Done, directly (no model involved).\n\n✓ thread style (thread.variant)\n  Switched the thread to Freestyle (it was Liquid workspace).\n\nEverything above ran and was verified.";
  assert.equal(toSpokenText(receipt), "Switched the thread to Freestyle, it was Liquid workspace.");
});

test("a failed step is said as such", () => {
  const receipt = "Not changed: this device cannot do what was asked; the reason is below (no model involved).\n\n✗ theme (theme.set)\n  There is no theme called lava.\n\n0 of 1 steps succeeded; the failures are shown with their reasons.";
  const spoken = toSpokenText(receipt);
  assert.match(spoken, /Couldn't:/);
  assert.match(spoken, /no theme called lava/);
  assert.doesNotMatch(spoken, /theme\.set|✗/);
});

test("ordinary replies are unchanged by the receipt rule", () => {
  assert.equal(toSpokenText("Here they are."), "Here they are.");
});

test("the layout receipt is spoken without its bookkeeping", () => {
  const receipt = 'Split the workspace side by side. Done on this device — 0 model calls, nothing sent anywhere.\n\n✓ Split the workspace side by side (workspace.arrange)\n  Workspace arranged as "split" — 1 window(s). Done locally, no model call.\n\nEverything above ran and was verified.';
  assert.equal(toSpokenText(receipt), "Split the workspace side by side. Workspace arranged as split.");
});
