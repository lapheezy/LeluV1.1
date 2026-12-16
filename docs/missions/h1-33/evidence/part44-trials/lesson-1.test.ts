import test from "node:test";
import assert from "node:assert/strict";
import { bareActionTool, isRawToolMarkup, cleanAssistantText } from "../src/core/router/ToolMarkup";

test("1. bareActionTool('{\"tool\":\"repo.acquire\",\"arguments\":{\"repository\":\"?\"}}') returns \"repo.acquire\"", () => {
  const result = bareActionTool('{"tool":"repo.acquire","arguments":{"repository":"?"}}');
  assert.strictEqual(result, "repo.acquire");
});

test("2. bareActionTool('{\"function\":\"repo.acquire\",\"params\":{\"repository\":\"?\"}}') returns \"repo.acquire\"", () => {
  const result = bareActionTool('{"function":"repo.acquire","params":{"repository":"?"}}');
  assert.strictEqual(result, "repo.acquire");
});

test("3. bareActionTool('[{\"action\":\"memory.recall\",\"args\":{\"query\":\"blockers\"}},{\"action\":\"chats.read\",\"args\":{}}]') returns \"memory.recall\"", () => {
  const result = bareActionTool('[{"action":"memory.recall","args":{"query":"blockers"}},{"action":"chats.read","args":{}}]');
  assert.strictEqual(result, "memory.recall");
});

test("4. bareActionTool('{\"tool_name\":\"repo_acquire\",\"input\":{}}') returns \"repo_acquire\"", () => {
  const result = bareActionTool('{"tool_name":"repo_acquire","input":{}}');
  assert.strictEqual(result, "repo_acquire");
});

test("5. bareActionTool('{\"name\":\"my-app\",\"version\":\"1.0.0\",\"scripts\":{\"dev\":\"vite\"}}') returns null", () => {
  const result = bareActionTool('{"name":"my-app","version":"1.0.0","scripts":{"dev":"vite"}}');
  assert.strictEqual(result, null);
});

test("6. bareActionTool('{\"name\":\"lelu\",\"parameters\":{\"temperature\":0.2}}') returns null", () => {
  const result = bareActionTool('{"name":"lelu","parameters":{"temperature":0.2}}');
  assert.strictEqual(result, null);
});

test("7. bareActionTool('I checked memory.recall and found nothing about Supabase.') returns null", () => {
  const result = bareActionTool('I checked memory.recall and found nothing about Supabase.');
  assert.strictEqual(result, null);
});

test("8. bareActionTool('[]') returns null", () => {
  const result = bareActionTool('[]');
  assert.strictEqual(result, null);
});

test("9. isRawToolMarkup('{\"tool\":\"repo.acquire\",\"arguments\":{}}') returns true", () => {
  const result = isRawToolMarkup('{"tool":"repo.acquire","arguments":{}}');
  assert.strictEqual(result, true);
});

test("10. isRawToolMarkup('{\"name\":\"self_operational\",\"arguments\":{}}') returns true", () => {
  const result = isRawToolMarkup('{"name":"self_operational","arguments":{}}');
  assert.strictEqual(result, true);
});

test("11. isRawToolMarkup('[{\"action\":\"memory.recall\",\"args\":{}}]') returns true", () => {
  const result = isRawToolMarkup('[{"action":"memory.recall","args":{}}]');
  assert.strictEqual(result, true);
});

test("12. cleanAssistantText('{\"tool\":\"repo.acquire\",\"arguments\":{}}') returns appropriate message", () => {
  const result = cleanAssistantText('{"tool":"repo.acquire","arguments":{}}');
  assert.strictEqual(
    result,
    "I produced a request to use repo.acquire instead of running it, so nothing was done and I have no result to show. Ask again and I will run it."
  );
});

test("13. cleanAssistantText('{\"tool\":\"memory.recall\",\"arguments\":{\"query\":\"blockers\"}}') returns appropriate message", () => {
  const result = cleanAssistantText('{"tool":"memory.recall","arguments":{"query":"blockers"}}');
  assert.strictEqual(
    result,
    "I produced a request to use memory.recall instead of running it, so nothing was done and I have no result to show. Ask again and I will run it."
  );
});

test("14. cleanAssistantText('{\"name\":\"my-app\",\"version\":\"1.0.0\",\"scripts\":{\"dev\":\"vite\"}}') returns original JSON string", () => {
  const result = cleanAssistantText('{"name":"my-app","version":"1.0.0","scripts":{"dev":"vite"}}');
  assert.strictEqual(result, '{"name":"my-app","version":"1.0.0","scripts":{"dev":"vite"}}');
});