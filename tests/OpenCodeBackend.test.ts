import assert from "node:assert/strict";
import test from "node:test";
import OpenCodeBackend from "../src/core/engineering/OpenCodeBackend";

test("run includes task code in request body", async () => {
  let capturedBody: string | undefined;
  // Mock global fetch
  // @ts-ignore
  global.fetch = async (_url: string, init?: any) => {
    capturedBody = init?.body;
    return {
      ok: true,
      json: async () => ({ ok: true }),
    } as any;
  };

  const backend = new OpenCodeBackend();
  const task: any = {
    objective: "test",
    workspaceId: "ws1",
    checks: [],
    allowedPaths: [],
    code: "print('hello')",
  };
  await backend.run(task, new AbortController().signal);

  assert.ok(capturedBody, "fetch body was not captured");
  const parsed = JSON.parse(capturedBody as string);
  assert.equal(parsed.code, task.code, "code field was not sent in request body");
});
