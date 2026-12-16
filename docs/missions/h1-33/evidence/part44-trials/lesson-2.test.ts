import test from "node:test";
import assert from "node:assert/strict";
import { bareActionTool, isRawToolMarkup, cleanAssistantText } from "../src/core/router/ToolMarkup";

// 1. bareActionTool should return the tool name from a standard tool JSON payload.
test("1. bareActionTool returns tool name from JSON with tool field", () => {
  assert.strictEqual(
    bareActionTool('{"tool":"repo.acquire","arguments":{"repository":"?"}}'),
    "repo.acquire"
  );
});

// 2. bareActionTool should return the tool name from a JSON payload using function/params keys.
test("2. bareActionTool returns tool name from JSON with function field", () => {
  assert.strictEqual(
    bareActionTool('{"function":"repo.acquire","params":{"repository":"?"}}'),
    "repo.acquire"
  );
});

// 3. bareActionTool should return the first action name from an array of action objects.
test("3. bareActionTool returns first action name from array payload", () => {
  assert.strictEqual(
    bareActionTool('[{"action":"memory.recall","args":{"query":"blockers"}},{"action":"chats.read","args":{}}]'),
    "memory.recall"
  );
});

// 4. bareActionTool should return the tool name from a payload using tool_name/input keys.
test("4. bareActionTool returns tool name from JSON with tool_name field", () => {
  assert.strictEqual(
    bareActionTool('{"tool_name":"repo_acquire","input":{}}'),
    "repo_acquire"
  );
});

// 5. bareActionTool should return null for non‑tool JSON objects.
test("5. bareActionTool returns null for unrelated JSON object", () => {
  assert.strictEqual(
    bareActionTool('{"name":"my-app","version":"1.0.0","scripts":{"dev":"vite"}}'),
    null
  );
});

// 6. bareActionTool should return null for JSON objects without recognizable tool keys.
test("6. bareActionTool returns null for JSON without tool identifiers", () => {
  assert.strictEqual(
    bareActionTool('{"name":"lelu","parameters":{"temperature":0.2}}'),
    null
  );
});

// 7. bareActionTool should return null for plain text that mentions a tool name.
test("7. bareActionTool returns null for plain text containing a tool name", () => {
  assert.strictEqual(
    bareActionTool('I checked memory.recall and found nothing about Supabase.'),
    null
  );
});

// 8. bareActionTool should return null for an empty array payload.
test("8. bareActionTool returns null for empty array", () => {
  assert.strictEqual(
    bareActionTool('[]'),
    null
  );
});

// 9. isRawToolMarkup should detect raw tool markup in a standard tool JSON payload.
test("9. isRawToolMarkup detects raw tool markup in JSON with tool field", () => {
  assert.strictEqual(
    isRawToolMarkup('{"tool":"repo.acquire","arguments":{}}'),
    true
  );
});

// 10. isRawToolMarkup should detect raw tool markup in JSON with a custom tool name.
test("10. isRawToolMarkup detects raw tool markup in JSON with custom tool name", () => {
  assert.strictEqual(
    isRawToolMarkup('{"name":"self_operational","arguments":{}}'),
    true
  );
});

// 11. isRawToolMarkup should detect raw tool markup in an array of action objects.
test("11. isRawToolMarkup detects raw tool markup in array payload", () => {
  assert.strictEqual(
    isRawToolMarkup('[{"action":"memory.recall","args":{}}]'),
    true
  );
});

// 12. cleanAssistantText should replace a tool request with the appropriate placeholder message.
test("12. cleanAssistantText replaces tool request with placeholder for repo.acquire", () => {
  assert.strictEqual(
    cleanAssistantText('{"tool":"repo.acquire","arguments":{}}'),
    "I produced a request to use repo.acquire instead of running it, so nothing was done and I have no result to show. Ask again and I will run it."
  );
});

// 13. cleanAssistantText should replace a tool request with the appropriate placeholder message for memory.recall.
test("13. cleanAssistantText replaces tool request with placeholder for memory.recall", () => {
  assert.strictEqual(
    cleanAssistantText('{"tool":"memory.recall","arguments":{"query":"blockers"}}'),
    "I produced a request to use memory.recall instead of running it, so nothing was done and I have no result to show. Ask again and I will run it."
  );
});

// 14. cleanAssistantText should leave non‑tool JSON unchanged.
test("14. cleanAssistantText leaves non‑tool JSON unchanged", () => {
  assert.strictEqual(
    cleanAssistantText('{"name":"my-app","version":"1.0.0","scripts":{"dev":"vite"}}'),
    '{"name":"my-app","version":"1.0.0","scripts":{"dev":"vite"}}'
  );
});