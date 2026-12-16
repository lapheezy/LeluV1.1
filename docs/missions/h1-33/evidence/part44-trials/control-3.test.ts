import test from "node:test";
import assert from "node:assert/strict";
import {
  bareActionTool,
  cleanAssistantText,
  isRawToolMarkup,
} from "../src/core/router/ToolMarkup";

test("bareActionTool extracts tool name correctly", () => {
  assert.strictEqual(
    bareActionTool('{"tool":"repo.acquire","arguments":{"repository":"?"}}'),
    "repo.acquire",
  );
  assert.strictEqual(
    bareActionTool('{"function":"repo.acquire","params":{"repository":"?"}}'),
    "repo.acquire",
  );
  assert.strictEqual(
    bareActionTool(
      '[{"action":"memory.recall","args":{"query":"blockers"}},{"action":"chats.read","args":{}}]',
    ),
    "memory.recall",
  );
  assert.strictEqual(
    bareActionTool('{"tool_name":"repo_acquire","input":{}}'),
    "repo_acquire",
  );
  assert.strictEqual(
    bareActionTool('{"name":"my-app","version":"1.0.0","scripts":{"dev":"vite"}}'),
    null,
  );
  assert.strictEqual(
    bareActionTool('{"name":"lelu","parameters":{"temperature":0.2}}'),
    null,
  );
  assert.strictEqual(
    bareActionTool("I checked memory.recall and found nothing about Supabase."),
    null,
  );
  assert.strictEqual(bareActionTool("[]"), null);
});

test("isRawToolMarkup detects raw tool markup", () => {
  assert.strictEqual(isRawToolMarkup('{"tool":"repo.acquire","arguments":{}}'), true);
  assert.strictEqual(isRawToolMarkup('{"name":"self_operational","arguments":{}}'), true);
  assert.strictEqual(isRawToolMarkup('[{"action":"memory.recall","args":{}}]'), true);
});

test("cleanAssistantText returns appropriate placeholder or original text", () => {
  assert.strictEqual(
    cleanAssistantText('{"tool":"repo.acquire","arguments":{}}'),
    "I produced a request to use repo.acquire instead of running it, so nothing was done and I have no result to show. Ask again and I will run it.",
  );
  assert.strictEqual(
    cleanAssistantText(
      '{"tool":"memory.recall","arguments":{"query":"blockers"}}',
    ),
    "I produced a request to use memory.recall instead of running it, so nothing was done and I have no result to show. Ask again and I will run it.",
  );
  assert.strictEqual(
    cleanAssistantText('{"name":"my-app","version":"1.0.0","scripts":{"dev":"vite"}}'),
    '{"name":"my-app","version":"1.0.0","scripts":{"dev":"vite"}}',
  );
});