/**
 * ==========================================================
 * LÉLU — FINISHING HER OWN CHANGE
 *
 * The workflow used to stop at `awaiting-approval`. A verified
 * change then needed a person to run an apply script and make a
 * commit by hand, so a change she started could never be finished
 * by the same loop.
 *
 * This is the missing transport. It is injected into
 * `runInternalEngineering` and is called ONLY when the owner's
 * single decision is present. It:
 *
 *   1. persists the run record the applier reads (from the run's
 *      own diff, hashes and checks — never re-typed);
 *   2. installs the internal engineering principal with the scope
 *      of this exact change;
 *   3. applies the verified bytes with the EXISTING applier, which
 *      re-checks scope, paths and the base hashes;
 *   4. runs the SAME test in the real tree;
 *   5. commits those paths with LÉLU Engineering as author and
 *      committer;
 *   6. on any failure after the write, restores the backups and
 *      reports the real output.
 *
 * It does not push. It does not approve. It does not decide that
 * a change is good: the checks in the copy already did, and the
 * owner's decision is the only thing that starts this file.
 * ==========================================================
 */

import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { applyPersistedRun, revertAppliedRun } from "./engineeringApply.ts";
import { installRuntimePersistence } from "./runtimePersistence.ts";
import InternalEngineeringPrincipal from "../src/core/engineering/InternalEngineeringPrincipal.ts";
import type {
  CheckResult,
  FinishFn,
  FinishRequest,
  FinishResult,
} from "../src/core/engineering/InternalEngineeringWorkflow.ts";

/** The name her commits carry. The owner's name is never used. */
export const LELU_COMMIT_NAME = "LÉLU Engineering";
export const LELU_COMMIT_EMAIL = "lelu-engineering@lelu.local";

const SAFE_TEST = /^tests\/[A-Za-z0-9_.-]+\.test\.tsx?$/;
const MAX_OUTPUT = 40_000;

interface CommandOutcome {
  ok: boolean;
  exitCode: number | null;
  output: string;
  command: string;
  durationMs: number;
}

function run(argv: string[], cwd: string, timeoutMs: number, env?: NodeJS.ProcessEnv): Promise<CommandOutcome> {
  const started = Date.now();
  return new Promise((resolve) => {
    const child = spawn(argv[0], argv.slice(1), {
      cwd,
      shell: false,
      env: { ...process.env, ...env, FORCE_COLOR: "0", GIT_TERMINAL_PROMPT: "0" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    const capture = (chunk: Buffer) => {
      output += chunk.toString("utf8");
      if (output.length > MAX_OUTPUT) output = output.slice(output.length - MAX_OUTPUT);
    };
    child.stdout?.on("data", capture);
    child.stderr?.on("data", capture);
    const timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        /* the close handler reports the outcome */
      }
    }, timeoutMs);
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ ok: false, exitCode: null, output: `${output}\n${error.message}`, command: argv.join(" "), durationMs: Date.now() - started });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ ok: code === 0, exitCode: code, output, command: argv.join(" "), durationMs: Date.now() - started });
    });
  });
}

function firstLines(text: string, count = 20): string {
  return text.split("\n").map((line) => line.trim()).filter(Boolean).slice(0, count).join(" | ").slice(0, 1_500);
}

/** The commit body: why, from the run's own words and checks. */
export function commitMessage(request: FinishRequest): string {
  const objective = request.objective.split("\n").map((line) => line.trim()).filter(Boolean)[0] ?? "engineering change";
  const checks = request.checks.map((check) => `${check.name}=${check.ok === true ? "pass" : "not green"}`).join(", ");
  return [
    `LÉLU Engineering: ${objective.slice(0, 90)}`,
    "",
    "Applied and committed by LÉLU's own engineering loop, under one owner decision.",
    "",
    `Run: ${request.runId}`,
    `Decision: ${request.decision.decidedBy} — ${request.decision.reason}`,
    `Checks in the isolated copy: ${checks || "(none recorded)"}`,
    `Files: ${request.filesChanged.join(", ")}`,
    "",
  ].join("\n");
}

export function createEngineeringFinisher(options: { workspaceRoot: string; runtimeRoot: string }): FinishFn {
  const { workspaceRoot } = options;
  const runtimeRoot = path.resolve(options.runtimeRoot);

  return async (request: FinishRequest): Promise<FinishResult> => {
    const refuse = (detail: string): FinishResult => ({ ok: false, applied: [], postApply: null, commit: null, detail });

    if (request.filesChanged.length === 0) return refuse("The approved run has no changed file to finish.");
    const tests = request.tests.filter((file) => SAFE_TEST.test(file));
    if (tests.length === 0) return refuse("The approved run has no test file, so the same test cannot be re-run in the real tree.");

    // The applier reads this record. It is written from the run, not retyped.
    mkdirSync(path.join(runtimeRoot, "runs"), { recursive: true });
    writeFileSync(
      path.join(runtimeRoot, "runs", `${request.runId}.json`),
      JSON.stringify(
        {
          runId: request.runId,
          status: "awaiting-approval",
          filesChanged: request.filesChanged,
          diff: request.diff,
          baseHashes: request.baseHashes,
          workspace: request.workspace,
          checks: request.checks,
        },
        null,
        1,
      ),
      "utf8",
    );

    const storage = installRuntimePersistence({ file: path.join(runtimeRoot, "runtime-store.json") });
    const principalStore = InternalEngineeringPrincipal.getInstance();
    // The scope is this change, nothing wider. A stored, wider record from an
    // earlier run is revoked first so this finish cannot inherit it.
    principalStore.revoke();
    const principal = principalStore.install({
      issuedBy: `owner:${request.decision.decidedBy}`,
      paths: [...new Set(request.filesChanged)],
    });

    const applied = applyPersistedRun({ workspaceRoot, persistRoot: runtimeRoot, runId: request.runId });
    if (!applied.ok) {
      return refuse(
        `The existing applier refused this run, so nothing was written: ${applied.detail} ` +
          `(backups: ${applied.backupDir ?? "none"}; rolled back: ${applied.rolledBack}; ` +
          `storage: ${JSON.stringify(storage)}; scope: ${principal.scope.paths.join(", ")}).`,
      );
    }

    // The same test, in the real tree, on the bytes that were just written.
    const check = await run(
      ["npx", "tsx", "--tsconfig", "tsconfig.app.json", "--test", "--test-concurrency=1", ...tests],
      workspaceRoot,
      300_000,
    );
    const postApply: CheckResult = {
      ok: check.ok,
      command: check.command,
      exitCode: check.exitCode,
      output: check.output.slice(0, 20_000),
      durationMs: check.durationMs,
    };
    if (!check.ok) {
      const reverted = revertAppliedRun({ workspaceRoot, persistRoot: runtimeRoot, runId: request.runId });
      return {
        ok: false,
        applied: applied.applied,
        postApply,
        commit: null,
        detail:
          `The same test failed in the real tree after the write (exit ${check.exitCode}): ${firstLines(check.output)} ` +
          `The apply was reverted (${reverted.detail}).`,
      };
    }

    const message = commitMessage(request);
    const messageFile = path.join(runtimeRoot, "runs", `${request.runId}.commit.txt`);
    writeFileSync(messageFile, message, "utf8");

    const env = {
      GIT_AUTHOR_NAME: LELU_COMMIT_NAME,
      GIT_AUTHOR_EMAIL: LELU_COMMIT_EMAIL,
      GIT_COMMITTER_NAME: LELU_COMMIT_NAME,
      GIT_COMMITTER_EMAIL: LELU_COMMIT_EMAIL,
    };
    const staged = await run(["git", "add", "--", ...request.filesChanged], workspaceRoot, 60_000, env);
    if (!staged.ok) {
      return refuse(`The change was applied but could not be staged: ${firstLines(staged.output)} Nothing was committed.`);
    }
    const commit = await run(
      ["git", "commit", "-F", messageFile, "--", ...request.filesChanged],
      workspaceRoot,
      120_000,
      env,
    );
    if (!commit.ok) {
      // Leave the tree as it was: unstage only these paths, then restore.
      await run(["git", "reset", "--", ...request.filesChanged], workspaceRoot, 60_000);
      const reverted = revertAppliedRun({ workspaceRoot, persistRoot: runtimeRoot, runId: request.runId });
      return {
        ok: false,
        applied: applied.applied,
        postApply,
        commit: null,
        detail: `The commit failed (exit ${commit.exitCode}): ${firstLines(commit.output)} ${reverted.detail}`,
      };
    }
    const sha = await run(["git", "rev-parse", "HEAD"], workspaceRoot, 30_000);
    const log = await run(["git", "log", "-1", "--format=%H%n%an <%ae>%n%s%n%b"], workspaceRoot, 30_000);
    const author = log.output.split("\n")[1]?.trim() ?? "";

    return {
      ok: true,
      applied: applied.applied,
      postApply,
      commit: {
        sha: sha.output.trim(),
        author,
        message,
        log: log.output.trim(),
      },
      detail:
        `Applied ${applied.applied.join(", ")}, re-ran ${tests.join(", ")} in the real tree (exit ${check.exitCode}), ` +
        `and committed ${sha.output.trim()} as ${author}.`,
    };
  };
}
