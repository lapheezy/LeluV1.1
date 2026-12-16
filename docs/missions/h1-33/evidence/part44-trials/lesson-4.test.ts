import test from "node:test";
import assert from "node:assert/strict";
import { bareActionTool, isRawToolMarkup, cleanAssistantText } from "../src/core/router/ToolMarkup";

// 1. bareActionTool('{"tool":"repo.acquire","arguments":{"repository":"?"}}') -> "repo.acquire"
test("1. bareActionTool returns repo.acquire for tool JSON", () => {
  const result = bareActionTool('{"tool":"repo.acquire","arguments":{"repository":"?"}}');
  assert.strictEqual(result, "repo.acquire");
});

// 2. bareActionTool('{"function":"repo.acquire","params":{"repository":"?"}}') -> "repo.acquire"
test("2. bareActionTool returns repo.acquire for function JSON", () => {
  const result = bareActionTool('{"function":"repo.acquire","params":{"repository":"?"}}');
  assert.strictEqual(result, "repo.acquire");
});

// 3. bareActionTool('[{"action":"memory.recall","args":{"query":"blockers"}},{"action":"chats.read","args":{}}]') -> "memory.recall"
test("3. bareActionTool returns memory.recall for array of actions", () => {
  const result = bareActionTool('[{"action":"memory.recall","args":{"query":"blockers"}},{"action":"chats.read","args":{}}]');
  assert.strictEqual(result, "memory.recall");
});

// 4. bareActionTool('{"tool_name":"repo_acquire","input":{}}') -> "repo_acquire"
test("4. bareActionTool returns repo_acquire for tool_name JSON", () => {
  const result = bareActionTool('{"tool_name":"repo_acquire","input":{}}');
  assert.strictEqual(result, "repo_acquire");
});

// 5. bareActionTool('{"name":"my-app","version":"1.0.0","scripts":{"dev":"vite"}}') -> null
test("5. bareActionTool returns null for non‑tool JSON object", () => {
  const result = bareActionTool('{"name":"my-app","version":"1.0.0","scripts":{"dev":"vite"}}');
  assert.strictEqual(result, null);
});

// 6. bareActionTool('{"name":"lelu","parameters":{"temperature":0.2}}') -> null
test("6. bareActionTool returns null for unrelated JSON object", () => {
  const result = bareActionTool('{"name":"lelu","parameters":{"temperature":0.2}}');
  assert.strictEqual(result, null);
});

// 7. bareActionTool('I checked memory.recall and found nothing about Supabase.') -> null
test("7. bareActionTool returns null for plain text containing a tool name", () => {
  const result = bareActionTool('I checked memory.recall and found nothing about Supabase.');
  assert.strictEqual(result, null);
});

// 8. bareActionTool('[]') -> null
test("8. bareActionTool returns null for empty array JSON", () => {
  const result = bareActionTool('[]');
  assert.strictEqual(result, null);
});

// 9. isRawToolMarkup('{"tool":"repo.acquire","arguments":{}}') -> true
test("9. isRawToolMarkup detects raw tool markup in tool JSON", () => {
  const result = isRawToolMarkup('{"tool":"repo.acquire","arguments":{}}');
  assert.strictEqual(result, true);
});

// 10. isRawToolMarkup('{"name":"self_operational","arguments":{}}') -> true
test("10. isRawToolMarkup detects raw tool markup in self_operational JSON", () => {
  const result = isRawToolMarkup('{"name":"self_operational","arguments":{}}');
  assert.strictEqual(result, true);
});

// 11. isRawToolMarkup('[{"action":"memory.recall","args":{}}]') -> true
test("11. isRawToolMarkup detects raw tool markup in array of actions", () => {
  const result = isRawToolMarkup('[{"action":"memory.recall","args":{}}]');
  assert.strictEqual(result, true);
});

// 12. cleanAssistantText('{"tool":"repo.acquire","arguments":{}}') -> "I produced a request to use repo.acquire instead of running it, so nothing was done and I have no result to show. Ask again and I will run it."
test("12. cleanAssistantText returns placeholder for repo.acquire tool JSON", () => {
  const result = cleanAssistantText('{"tool":"repo.acquire","arguments":{}}');
  assert.strictEqual(
    result,
    "I produced a request to use repo.acquire instead of running it, so nothing was done and I have no result to show. Ask again and I will run it."
  );
});

// 13. cleanAssistantText('{"tool":"memory.recall","arguments":{"query":"blockers"}}') -> "I produced a request to use memory.recall instead of running it, so nothing was done and I have no result to show. Ask again and I will run it."
test("13. cleanAssistantText returns placeholder for memory.recall tool JSON", () => {
  const result = cleanAssistantText('{"tool":"memory.recall","arguments":{"query":"blockers"}}');
  assert.strictEqual(
    result,
    "I produced a request to use memory.recall instead of running it, so nothing was done and I have no result to show. Ask again and I will run it."
  );
});

// 14. cleanAssistantText('{"name":"my-app","version":"1.0.0","scripts":{"dev":"vite"}}') -> '{"name":"my-app","version":"1.0.0","scripts":{"dev":"vite"}}'
test("14. cleanAssistantText returns original text when no tool markup is present", () => {
  const input = '{"name":"my-app","version":"1.0.0","scripts":{"dev":"vite"}}';
  const result = cleanAssistantText(input);
  assert.strictEqual(result, input);
});