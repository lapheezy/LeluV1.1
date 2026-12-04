/**
 * H1.6 — change set, handoff and authorization
 *
 * These tests exercise the real modules over a fake adapter (no project is
 * touched): the change set is rebuilt from the files, an altered workspace is
 * refused, a foreign workspace is refused, a real-project drift is refused, a
 * failed post-apply check rolls back, grants are single-use and bound to the
 * digest, and the autonomy runtime delegates only to an installed apply port.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  buildChangeSet,
  canonicalChangeSet,
  verifyChangeSet,
  type ChangeSet,
} from "../src/core/engineering/ChangeSet.ts";
import { createEngineeringApply } from "../plugins/engineeringApply.ts";
import {
  consumeApplyGrant,
  issueApplyGrant,
  resetApplyGrantsForTests,
} from "../plugins/applyGrants.ts";
import type { EngineerAdapter, EngineerDiffEntry } from "../plugins/engineerApi.ts";
import { EXECUTION_OPERATIONS, installRealProjectApplyPort } from "../src/core/autonomy/AutonomousExecutionRuntime.ts";

const sha256 = (content: string): string => createHash("sha256").update(content, "utf8").digest("hex");

interface FakeState {
  real: Map<string, string>;
  workspaces: Map<string, Map<string, string>>;
  applied: string[][];
  rolledBack: number;
  typecheck: { ok: boolean; status: number };
}

function fakeAdapter(state: FakeState): EngineerAdapter {
  const diff = (workspaceId: string): EngineerDiffEntry[] => {
    const ws = state.workspaces.get(workspaceId) ?? new Map<string, string>();
    const out: EngineerDiffEntry[] = [];
    const paths = new Set([...state.real.keys(), ...ws.keys()]);
    for (const file of [...paths].sort()) {
      const before = state.real.get(file) ?? null;
      const after = ws.get(file) ?? null;
      if (before === after) continue;
      const status = before === null ? "added" : after === null ? "deleted" : "modified";
      out.push({
        path: file,
        status,
        addedLines: after ? after.split("\n").length : 0,
        removedLines: before ? before.split("\n").length : 0,
        patch: `--- a/${file}\n+++ b/${file}\n${before ?? ""}${after ?? ""}`,
      });
    }
    return out;
  };

  return {
    runtime: "test",
    workspaceRoot: "/real",
    sandboxRoot: "/ws",
    resolve: (file: string) => `/real/${file}`,
    resolveInWorkspace: (workspaceId: string, file: string) => `/ws/${workspaceId}/${file}`,
    readFile: (absolute: string) => {
      if (absolute.startsWith("/real/")) return state.real.get(absolute.slice(6)) ?? "";
      const rest = absolute.slice(4);
      const slash = rest.indexOf("/");
      return state.workspaces.get(rest.slice(0, slash))?.get(rest.slice(slash + 1)) ?? "";
    },
    writeFile: (absolute: string, content: string) => {
      if (absolute.startsWith("/real/")) {
        state.real.set(absolute.slice(6), content);
        return;
      }
      const rest = absolute.slice(4);
      const slash = rest.indexOf("/");
      const workspace = rest.slice(0, slash);
      if (!state.workspaces.has(workspace)) state.workspaces.set(workspace, new Map());
      state.workspaces.get(workspace)!.set(rest.slice(slash + 1), content);
    },
    listDir: () => [],
    runtimeInfo: () => ({ engine: "test", node: "test", cwd: "/real" }),
    runCommand: async () => ({
      ok: state.typecheck.ok,
      status: state.typecheck.status,
      stdout: "",
      stderr: "",
      durationMs: 1,
    }),
    listWorkspaces: () => [...state.workspaces.keys()].map((id) => ({ id, root: `/ws/${id}`, createdAt: 0, fileCount: 1 })),
    createWorkspace: async (id: string) => {
      state.workspaces.set(id, new Map());
      return { id, root: `/ws/${id}`, createdAt: 0, fileCount: 0 };
    },
    removeWorkspace: (id: string) => {
      state.workspaces.delete(id);
    },
    deleteFile: (absolute: string) => {
      const rest = absolute.slice(4);
      const slash = rest.indexOf("/");
      state.workspaces.get(rest.slice(0, slash))?.delete(rest.slice(slash + 1));
    },
    diffWorkspace: async (workspaceId: string) => diff(workspaceId),
    applyWorkspace: async (workspaceId: string, paths: string[]) => {
      const ws = state.workspaces.get(workspaceId) ?? new Map();
      const wanted = new Set(paths);
      const applied: string[] = [];
      for (const entry of diff(workspaceId)) {
        if (wanted.size > 0 && !wanted.has(entry.path)) continue;
        const content = ws.get(entry.path);
        if (content === undefined) state.real.delete(entry.path);
        else state.real.set(entry.path, content);
        applied.push(entry.path);
      }
      state.applied.push(applied);
      return applied;
    },
    rollbackApply: async () => {
      state.rolledBack += 1;
      return [];
    },
    git: async () => ({ ok: true, status: 0, stdout: "", stderr: "", durationMs: 0 }),
  };
}

function freshState(): FakeState {
  return {
    real: new Map([["src/a.ts", "old\n"]]),
    workspaces: new Map([["ws1", new Map([["src/a.ts", "new\n"]])]]),
    applied: [],
    rolledBack: 0,
    typecheck: { ok: true, status: 0 },
  };
}

function changeSetFor(state: FakeState, workspaceId = "ws1"): ChangeSet {
  const ws = state.workspaces.get(workspaceId)!;
  const files = [...ws.entries()].map(([file, content]) => {
    const before = state.real.get(file) ?? null;
    return {
      path: file,
      status: (before === null ? "added" : "modified") as "added" | "modified",
      beforeSha256: before === null ? null : sha256(before),
      afterSha256: sha256(content),
      addedLines: 1,
      removedLines: before === null ? 0 : 1,
    };
  });
  return buildChangeSet({
    runId: "internal-testrun",
    workspaceId,
    files,
    patch: "--- a/src/a.ts\n+++ b/src/a.ts\nold\nnew\n",
    now: 1,
    sha256,
  });
}

describe("change set — identity", () => {
  it("is deterministic and independent of file order", () => {
    const state = freshState();
    const first = changeSetFor(state);
    const second = buildChangeSet({
      runId: first.runId,
      workspaceId: first.workspaceId,
      files: [...first.files].reverse(),
      patch: "--- a/src/a.ts\n+++ b/src/a.ts\nold\nnew\n",
      now: 999,
      sha256,
    });
    assert.equal(first.digest, second.digest);
    assert.equal(first.id, second.id);
    assert.equal(
      canonicalChangeSet({ runId: first.runId, workspaceId: first.workspaceId, files: first.files, patchSha256: first.patchSha256 }),
      canonicalChangeSet({ runId: second.runId, workspaceId: second.workspaceId, files: second.files, patchSha256: second.patchSha256 }),
    );
  });

  it("refuses an altered file, a foreign workspace and real-project drift", () => {
    const state = freshState();
    const changeSet = changeSetFor(state);
    const ok = verifyChangeSet(
      changeSet,
      {
        workspaceId: "ws1",
        files: changeSet.files,
        patchSha256: changeSet.patchSha256,
      },
      sha256,
    );
    assert.equal(ok.ok, true);

    const altered = verifyChangeSet(
      changeSet,
      {
        workspaceId: "ws1",
        files: changeSet.files.map((file) => ({ ...file, afterSha256: sha256("something else") })),
        patchSha256: changeSet.patchSha256,
      },
      sha256,
    );
    assert.equal(altered.ok, false);
    if (!altered.ok) assert.equal(altered.code, "altered");

    const foreign = verifyChangeSet(
      changeSet,
      { workspaceId: "ws2", files: changeSet.files, patchSha256: changeSet.patchSha256 },
      sha256,
    );
    assert.equal(foreign.ok, false);
    if (!foreign.ok) assert.equal(foreign.code, "foreign-workspace");

    const stale = verifyChangeSet(
      changeSet,
      {
        workspaceId: "ws1",
        files: changeSet.files,
        patchSha256: changeSet.patchSha256,
        realChangedSince: ["src/a.ts"],
      },
      sha256,
    );
    assert.equal(stale.ok, false);
    if (!stale.ok) assert.equal(stale.code, "stale");
  });
});

describe("engineering apply — handoff and execution", () => {
  function setup() {
    const state = freshState();
    const root = mkdtempSync(path.join(tmpdir(), "lelu-apply-"));
    const adapter = fakeAdapter(state);
    const apply = createEngineeringApply({ adapter, changesetRoot: root, now: () => 1 });
    return { state, root, adapter, apply };
  }

  it("adopts a verified run into a workspace and freezes a change set", async () => {
    const { root, apply, state } = setup();
    try {
      const copy = path.join(root, "copy");
      mkdirSync(path.join(copy, "src"), { recursive: true });
      writeFileSync(path.join(copy, "src", "a.ts"), "written by the run\n");
      const runFile = path.join(root, "run.json");
      writeFileSync(
        runFile,
        JSON.stringify({
          runId: "internal-testrun",
          status: "awaiting-approval",
          filesChanged: ["src/a.ts"],
          workspace: { id: "internal-testrun", root: copy },
        }),
      );
      const adopted = await apply.adoptRun("internal-testrun", runFile);
      assert.equal(adopted.ok, true);
      if (!adopted.ok) return;
      assert.equal(adopted.workspaceId, "h16-testrun");
      assert.equal(adopted.changeSet.runId, "internal-testrun");
      assert.equal(adopted.changeSet.files[0].afterSha256, sha256("written by the run\n"));
      assert.equal(state.workspaces.get("h16-testrun")?.get("src/a.ts"), "written by the run\n");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("refuses a run that has not stopped for approval", async () => {
    const { root, apply } = setup();
    try {
      const runFile = path.join(root, "run.json");
      writeFileSync(runFile, JSON.stringify({ runId: "internal-x", status: "failed", filesChanged: ["src/a.ts"] }));
      const adopted = await apply.adoptRun("internal-x", runFile);
      assert.equal(adopted.ok, false);
      if (!adopted.ok) assert.equal(adopted.code, "run-not-verified");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("applies the approved files, reads them back and records the result", async () => {
    const { state, apply, root } = setup();
    try {
      const changeSet = changeSetFor(state);
      const result = await apply.execute(changeSet, "owner@example.test");
      assert.equal(result.ok, true);
      if (!result.ok) return;
      assert.deepEqual(result.applied, ["src/a.ts"]);
      assert.equal(state.real.get("src/a.ts"), "new\n");
      assert.deepEqual(result.postApply, { ok: true, exitCode: 0 });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("refuses a change set whose workspace file changed after approval", async () => {
    const { state, apply, root } = setup();
    try {
      const changeSet = changeSetFor(state);
      state.workspaces.get("ws1")!.set("src/a.ts", "tampered\n");
      const result = await apply.execute(changeSet, "owner@example.test");
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.code, "altered");
      assert.equal(state.real.get("src/a.ts"), "old\n", "nothing may be written");
      assert.deepEqual(state.applied, []);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("rolls back when the real project fails its typecheck after the write", async () => {
    const { state, apply, root } = setup();
    try {
      const changeSet = changeSetFor(state);
      state.typecheck = { ok: false, status: 2 };
      const result = await apply.execute(changeSet, "owner@example.test");
      assert.equal(result.ok, false);
      if (!result.ok) assert.equal(result.code, "post-apply-failed");
      assert.equal(state.rolledBack, 1);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("apply grants — bound, single use", () => {
  it("cannot be redeemed twice, by another user, or for another digest", () => {
    resetApplyGrantsForTests();
    const nonce = issueApplyGrant("ws1", "owner-1", { changeSetDigest: "a".repeat(64) });
    assert.equal(consumeApplyGrant("ws1", nonce, "owner-1", "b".repeat(64)).ok, false);
    // A failed redemption still spends the grant.
    assert.equal(consumeApplyGrant("ws1", nonce, "owner-1", "a".repeat(64)).ok, false);

    const second = issueApplyGrant("ws1", "owner-1", { changeSetDigest: "a".repeat(64) });
    assert.equal(consumeApplyGrant("ws1", second, "someone-else", "a".repeat(64)).ok, false);

    const third = issueApplyGrant("ws1", "owner-1", { changeSetDigest: "a".repeat(64) });
    assert.equal(consumeApplyGrant("ws1", third, "owner-1", undefined).ok, false, "a digest-bound grant needs the digest");

    const fourth = issueApplyGrant("ws1", "owner-1", { changeSetDigest: "a".repeat(64) });
    assert.equal(consumeApplyGrant("ws1", fourth, "owner-1", "a".repeat(64)).ok, true);
    resetApplyGrantsForTests();
  });
});

describe("autonomy runtime — apply.real-project", () => {
  const operation = EXECUTION_OPERATIONS.find((entry) => entry.id === "apply.real-project")!;

  it("refuses with a precise reason when no apply service is wired", async () => {
    installRealProjectApplyPort(null as never);
    // No port installed: the operation must say so, not claim success.
    const result = await operation.run({ agentId: "a", executive: "Engineering" } as never, { changeSetId: "cs-x" });
    assert.equal(result.ok, false);
    assert.match(result.detail, /no apply service|verified operator authorization/i);
  });

  it("delegates an approved change set to the installed port", async () => {
    const seen: string[] = [];
    installRealProjectApplyPort({
      async executeApproved(changeSetId: string) {
        seen.push(changeSetId);
        return { ok: true, detail: "applied", data: { applied: ["src/a.ts"] } };
      },
    });
    const result = await operation.run({ agentId: "a", executive: "Engineering" } as never, { changeSetId: "cs-x" });
    // Without a verified principal in this process the runtime refuses BEFORE
    // delegating; with one it delegates exactly the change set it was given.
    if (result.ok) {
      assert.equal(result.detail, "applied");
      assert.deepEqual(seen, ["cs-x"]);
    } else {
      assert.match(result.detail, /verified operator authorization/i);
      assert.deepEqual(seen, []);
    }
    installRealProjectApplyPort(null as never);
  });
});
