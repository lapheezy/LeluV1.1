import test from "node:test";
import assert from "node:assert/strict";
import { bareActionTool, isRawToolMarkup, cleanAssistantText } from "../src/core/router/ToolMarkup";

// 1. bareActionTool('{"tool":"repo.acquire","arguments":{"repository":"?"}}') -> "repo.acquire"
test("1. bareActionTool JSON tool field", () => {
  assert.equal(
    bareActionTool('{"tool":"repo.acquire","arguments":{"repository":"?"}}'),
    "repo.acquire"
  );
});

// 2. bareActionTool('{"function":"repo.acquire","params":{"repository":"?"}}') -> "repo.acquire"
test("2. bareActionTool JSON function field", () => {
  assert.equal(
    bareActionTool('{"function":"repo.acquire","params":{"repository":"?"}}'),
    "repo.acquire"
  );
});

// 3. bareActionTool('[{"action":"memory.recall","args":{"query":"blockers"}},{"action":"chats.read","args":{}}]') -> "memory.recall"
test("3. bareActionTool array of actions", () => {
  assert.equal(
    bareActionTool('[{"action":"memory.recall","args":{"query":"blockers"}},{"action":"chats.read","args":{}}]'),
    "memory.recall"
  );
});

// 4. bareActionTool('{"tool_name":"repo_acquire","input":{}}') -> "repo_acquire"
test("4. bareActionTool tool_name field", () => {
  assert.equal(
    bareActionTool('{"tool_name":"repo_acquire","input":{}}'),
    "repo_acquire"
  );
});

// 5. bareActionTool('{"name":"my-app","version":"1.0.0","scripts":{"dev":"vite"}}') -> null
test("5. bareActionTool non‑tool JSON returns null", () => {
  assert.equal(
    bareActionTool('{"name":"my-app","version":"1.0.0","scripts":{"dev":"vite"}}'),
    null
  );
});

// 6. bareActionTool('{"name":"lelu","parameters":{"temperature":0.2}}') -> null
test("6. bareActionTool another non‑tool JSON returns null", () => {
  assert.equal(
    bareActionTool('{"name":"lelu","parameters":{"temperature":0.2}}'),
    null
  );
});

// 7. bareActionTool('I checked memory.recall and found nothing about Supabase.') -> null
test("7. bareActionTool plain text returns null", () => {
  assert.equal(
    bareActionTool('I checked memory.recall and found nothing about Supabase.'),
    null
  );
});

// 8. bareActionTool('[]') -> null
test("8. bareActionTool empty array returns null", () => {
  assert.equal(
    bareActionTool('[]'),
    null
  );
});

// 9. isRawToolMarkup('{"tool":"repo.acquire","arguments":{}}') -> true
test("9. isRawToolMarkup detects tool JSON", () => {
  assert.equal(
    isRawToolMarkup('{"tool":"repo.acquire","arguments":{}}'),
    true
  );
});

// 10. isRawToolMarkup('{"name":"self_operational","arguments":{}}') -> true
test("10. isRawToolMarkup detects other tool JSON", () => {
  assert.equal(
    isRawToolMarkup('{"name":"self_operational","arguments":{}}'),
    true
  );
});

// 11. isRawToolMarkup('[{"action":"memory.recall","args":{}}]') -> true
test("11. isRawToolMarkup detects array of actions", () => {
  assert.equal(
    isRawToolMarkup('[{"action":"memory.recall","args":{}}]'),
    true
  );
});

// 12. cleanAssistantText('{"tool":"repo.acquire","arguments":{}}') -> "I produced a request to use repo.acquire instead of running it, so nothing was done and I have no result to show. Ask again and I will run it."
test("12. cleanAssistantText formats repo.acquire request", () => {
  assert.equal(
    cleanAssistantText('{"tool":"repo.acquire","arguments":{}}'),
    "I produced a request to use repo.acquire instead of running it, so nothing was done and I have no result to show. Ask again and I will run it."
  );
});

// 13. cleanAssistantText('{"tool":"memory.recall","arguments":{"query":"blockers"}}') -> "I produced a request to use memory.recall instead of running it, so nothing was done and I have no result to show. Ask again and I will run it."
test("13. cleanAssistantText formats memory.recall request", () => {
  assert.equal(
    cleanAssistantText('{"tool":"memory.recall","arguments":{"query":"blockers"}}'),
    "I produced a request to use memory.recall instead of running it, so nothing was done and I have no result to show. Ask again and I will run it."
  );
});

// 14. cleanAssistantText('{"name":"my-app","version":"1.0.0","scripts":{"dev":"vite"}}') -> '{"name":"my-app","version":"1.0.0","scripts":{"dev":"vite"}}'
test("14. cleanAssistantText leaves non‑tool JSON unchanged", () => {
  assert.equal(
    cleanAssistantText('{"name":"my-app","version":"1.0.0","scripts":{"dev":"vite"}}'),
    '{"name":"my-app","version":"1.0.0","scripts":{"dev":"vite"}}'
  );
});