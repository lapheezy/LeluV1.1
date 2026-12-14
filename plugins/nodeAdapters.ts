/**
 * ==========================================================
 * LÉLU — ENGINEERING RUNTIME ADAPTERS (Node / Bun)
 *
 * Node-compatible implementations of the EngineerAdapter used by
 * the Vite dev/preview server and the standalone runtime server
 * (server.ts). Deno has its own adapter (denoAdapters.ts).
 * ==========================================================
 */

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { lineChangeCounts, unifiedPatch } from "./lineDiff.ts";
import { assertSafeShellCommand } from "./commandSafety.ts";
import { BASELINE_FILE, classifyChanges, isBinary, parseBaseline, serializeBaseline } from "./workspaceBaseline.ts";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import {
  WorkspaceBoundaryError,
  type EngineerAdapter,
  type EngineerCommandResult,
  type EngineerDiffEntry,
  type EngineerDirEntry,
  type EngineerWorkspace,
} from "./engineerApi.ts";

/** Directories never worth listing back to the client. */
// .lelu-runtime holds server state (autonomy levels): never copied, diffed or applied.
const SKIPPED_DIRS = new Set([".git", "node_modules", "dist", ".cache", ".vite", ".lelu-runtime", SANDBOX_DIR_NAME()]);

/** Where isolated project copies live, relative to the project root. */
function SANDBOX_DIR_NAME(): string {
  return ".lelu-sandbox";
}

/**
 * Never copied into a workspace.
 *
 * node_modules is excluded and then SYMLINKED instead: copying it would
 * take minutes and gigabytes, while a symlink makes `bun test` and
 * `tsc` inside the copy resolve exactly the dependencies the real
 * project uses. .git is excluded so a workspace can never rewrite
 * repository history, and the sandbox directory itself is excluded so
 * a copy cannot contain copies.
 */
const NEVER_COPIED = new Set([
  "node_modules",
  ".git",
  "dist",
  ".cache",
  ".vite",
  ".lelu-sandbox",
  // The copy's own record of what it was copied from (workspaceBaseline.ts).
  BASELINE_FILE,
]);

/** Build the adapter bound to the current working directory. */

/** Variable names that carry credentials. Matched case-insensitively. */
const SECRET_ENV = /(KEY|TOKEN|SECRET|PASSWORD|PASSPHRASE|CREDENTIAL|COOKIE|_PAT|PRIVATE)/i;

/** The process environment minus every credential-bearing variable. */
export function withoutSecrets(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {};
  for (const [name, value] of Object.entries(env)) if (!SECRET_ENV.test(name)) out[name] = value;
  return out;
}

export function createNodeEngineerAdapter(runtime: string): EngineerAdapter {
  const workspaceRoot = process.cwd();
  const sandboxRoot = path.join(workspaceRoot, SANDBOX_DIR_NAME());
  const startedAt = Date.now();

  function workspaceDir(workspaceId: string): string {
    const dir = path.resolve(sandboxRoot, workspaceId);
    if (dir !== sandboxRoot && !dir.startsWith(sandboxRoot + path.sep)) {
      throw new WorkspaceBoundaryError("Workspace id escapes the sandbox root.");
    }
    return dir;
  }

  /** Where applyWorkspace records the real files it is about to overwrite. */
  function applyBackupPath(workspaceId: string): string {
    return `${workspaceDir(workspaceId)}.apply-backup.json`;
  }

  /** Resolve a path inside one workspace copy; never outside it. */
  function resolveInWorkspace(workspaceId: string, targetPath: string): string {
    const root = workspaceDir(workspaceId);
    if (!existsSync(root)) {
      throw new WorkspaceBoundaryError(
        `Workspace "${workspaceId}" does not exist. Create it before reading or writing in it.`,
      );
    }
    const absolute = path.resolve(root, targetPath);
    if (absolute !== root && !absolute.startsWith(root + path.sep)) {
      throw new WorkspaceBoundaryError("Path escapes the workspace copy.");
    }
    return absolute;
  }

  /** Every project-relative file path, honouring NEVER_COPIED. */
  function walkProject(base: string, relative = ""): string[] {
    const out: string[] = [];
    let entries: Array<{ name: string; isDirectory(): boolean; isFile(): boolean }>;
    try {
      entries = readdirSync(path.join(base, relative), { withFileTypes: true });
    } catch {
      return out;
    }
    for (const entry of entries) {
      if (NEVER_COPIED.has(entry.name)) continue;
      const rel = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        out.push(...walkProject(base, rel));
      } else if (entry.isFile()) {
        out.push(rel);
      }
    }
    return out;
  }

  function hashFile(file: string): string {
    return createHash("sha1").update(readFileSync(file)).digest("hex");
  }

  function hashTree(base: string): Map<string, string> {
    return new Map(walkProject(base).map((relative) => [relative, hashFile(path.join(base, relative))]));
  }

  /** A file's text for a patch, or null when it is binary. */
  function textOf(file: string): string | null {
    if (!existsSync(file)) return "";
    const bytes = readFileSync(file);
    return isBinary(bytes) ? null : bytes.toString("utf8");
  }

  // Real line counts and a hunked patch (plugins/lineDiff.ts). Totals
  // once hid a 192-line file cut to 57 ("+58/-0"); a prefix/suffix trim
  // later turned two small edits 500 lines apart into "+531/-523".
  const changeCounts = lineChangeCounts;
  const buildPatch = unifiedPatch;

  function resolveWithinWorkspace(targetPath: string): string {
    const absoluteTarget = path.resolve(workspaceRoot, targetPath);
    if (absoluteTarget !== workspaceRoot && !absoluteTarget.startsWith(workspaceRoot + path.sep)) {
      throw new WorkspaceBoundaryError();
    }
    return absoluteTarget;
  }

  async function runCommand(
    command: string,
    timeoutMs: number,
    cwd?: string,
  ): Promise<EngineerCommandResult> {
    const started = Date.now();
    // The operation name was already checked against the whitelist; this checks
    // the STRING that reaches bash. Without it, `shell: true` would let any
    // metacharacter smuggled through a validated-looking argument start a
    // second command. A refusal is reported as a failed command, not a crash.
    try {
      assertSafeShellCommand(command);
    } catch (error) {
      return {
        ok: false,
        status: 1,
        stdout: "",
        stderr: error instanceof Error ? error.message : "Command refused.",
        durationMs: Date.now() - started,
      };
    }
    return new Promise((resolve) => {
      const child = spawn(command, {
        // A workspace copy runs its own validation, in its own directory.
        cwd: cwd ?? workspaceRoot,
        shell: true,
        // Its own process group, so a timeout can stop the whole tree.
        detached: process.platform !== "win32",
        // Model-written code runs here (sandbox.execute). It gets the
        // environment WITHOUT secrets: no provider keys, no access-gate
        // passphrase or session secret — so it can neither read credentials
        // nor log in to this server to approve, consent or spend on the
        // user's behalf (Mission 4 security acceptance).
        env: { ...withoutSecrets(process.env), FORCE_COLOR: "0" },
        stdio: ["ignore", "pipe", "pipe"],
      });
      let stdout = "";
      let stderr = "";
      let settled = false;
      // Keep the END of a long output (where results and errors are), bounded.
      const MAX_CAPTURE = 4_000_000;
      const capture = (current: string, chunk: Buffer) => {
        const next = current + chunk.toString("utf8");
        return next.length > MAX_CAPTURE ? next.slice(next.length - MAX_CAPTURE) : next;
      };
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        // Killing only the shell left `npm test`'s tsx and node children
        // running after a timeout. The group goes, not just its leader.
        try {
          if (child.pid && process.platform !== "win32") process.kill(-child.pid, "SIGKILL");
          else child.kill("SIGKILL");
        } catch {
          child.kill("SIGKILL");
        }
        resolve({
          ok: false,
          status: 124,
          stdout,
          stderr: `${stderr}\n[timed out after ${Math.round(timeoutMs / 1000)}s]`,
          durationMs: Date.now() - started,
        });
      }, timeoutMs);

      child.stdout?.on("data", (chunk: Buffer) => {
        stdout = capture(stdout, chunk);
      });
      child.stderr?.on("data", (chunk: Buffer) => {
        stderr = capture(stderr, chunk);
      });
      child.on("error", (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({
          ok: false,
          status: 1,
          stdout,
          stderr: `${stderr}\n${error.message}`,
          durationMs: Date.now() - started,
        });
      });
      child.on("close", (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({
          ok: code === 0,
          status: code ?? 1,
          stdout,
          stderr,
          durationMs: Date.now() - started,
        });
      });
    });
  }

  function listDir(absolutePath: string): EngineerDirEntry[] {
    // Report paths relative to whichever root this listing belongs to.
    //
    // Everything was previously made relative to the project root, so a
    // listing inside a copy came back as ".lelu-sandbox/ws-1/src/..." —
    // paths that then failed to resolve when fed back in as workspace
    // paths. A listing inside a copy is relative to that copy.
    const base = absolutePath.startsWith(sandboxRoot + path.sep)
      ? path.join(sandboxRoot, path.relative(sandboxRoot, absolutePath).split(path.sep)[0] ?? "")
      : workspaceRoot;

    const entries: EngineerDirEntry[] = [];
    for (const entry of readdirSync(absolutePath, { withFileTypes: true })) {
      if (entry.isDirectory() && SKIPPED_DIRS.has(entry.name)) continue;
      const absolute = path.join(absolutePath, entry.name);
      const relative = path.relative(base, absolute).split(path.sep).join("/");
      if (entry.isDirectory()) {
        entries.push({ name: entry.name, path: relative, type: "dir" });
        continue;
      }
      if (!entry.isFile()) continue;
      let size: number | undefined;
      try {
        size = statSync(absolute).size;
      } catch {
        size = undefined;
      }
      entries.push({ name: entry.name, path: relative, type: "file", size });
    }
    return entries.sort((a, b) =>
      a.type === b.type ? a.name.localeCompare(b.name) : a.type === "dir" ? -1 : 1,
    );
  }

  return {
    runtime,
    workspaceRoot,
    resolve: resolveWithinWorkspace,
    readFile: (absolutePath) => readFileSync(absolutePath, "utf8"),
    writeFile: (absolutePath, content) => {
      mkdirSync(path.dirname(absolutePath), { recursive: true });
      writeFileSync(absolutePath, content, "utf8");
    },
    listDir,
    runtimeInfo: () => ({
      engine: typeof Bun !== "undefined" ? "bun" : "node",
      version:
        typeof Bun !== "undefined" ? Bun.version : (process.versions?.node ?? "unknown"),
      platform: process.platform,
      cwd: workspaceRoot,
      startedAt,
    }),
    runCommand,

    /* ---------------- isolated project copies ---------------- */

    sandboxRoot,
    resolveInWorkspace,

    async createWorkspace(workspaceId) {
      const root = workspaceDir(workspaceId);
      // A create over an existing id starts clean rather than merging
      // two unrelated sets of edits.
      rmSync(root, { recursive: true, force: true });
      mkdirSync(root, { recursive: true });

      const files = walkProject(workspaceRoot);
      for (const relative of files) {
        const from = path.join(workspaceRoot, relative);
        const to = path.join(root, relative);
        mkdirSync(path.dirname(to), { recursive: true });
        cpSync(from, to);
      }

      // Dependencies are shared by symlink rather than copied, so
      // validation inside the copy resolves exactly what the real
      // project resolves. If the link cannot be made the copy is still
      // valid — commands needing dependencies will simply report the
      // real failure rather than a fabricated one.
      const modules = path.join(workspaceRoot, "node_modules");
      if (existsSync(modules)) {
        try {
          symlinkSync(modules, path.join(root, "node_modules"), "dir");
        } catch {
          /* left absent on purpose; the failure surfaces honestly */
        }
      }

      // What this copy was made from, so its diff is HER changes and not
      // whatever the real project gains afterwards (workspaceBaseline.ts).
      const createdAt = Date.now();
      writeFileSync(path.join(root, BASELINE_FILE), serializeBaseline(hashTree(root), createdAt));
      return { id: workspaceId, root, createdAt, fileCount: files.length };
    },

    listWorkspaces() {
      if (!existsSync(sandboxRoot)) return [];
      const out: EngineerWorkspace[] = [];
      for (const entry of readdirSync(sandboxRoot, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const root = path.join(sandboxRoot, entry.name);
        let createdAt = 0;
        try {
          createdAt = statSync(root).birthtimeMs || statSync(root).mtimeMs;
        } catch {
          createdAt = 0;
        }
        out.push({
          id: entry.name,
          root,
          createdAt,
          fileCount: walkProject(root).length,
        });
      }
      return out;
    },

    removeWorkspace(workspaceId) {
      rmSync(workspaceDir(workspaceId), { recursive: true, force: true });
    },

    deleteFile(absolutePath) {
      rmSync(absolutePath, { recursive: false, force: true });
    },

    async diffWorkspace(workspaceId, includePatch = false) {
      const root = workspaceDir(workspaceId);
      if (!existsSync(root)) {
        throw new WorkspaceBoundaryError(`Workspace "${workspaceId}" does not exist.`);
      }

      // Real file contents on both sides — never a record of what was
      // "supposed" to have changed — measured against what the copy was
      // made from when that is recorded (workspaceBaseline.ts).
      const baselinePath = path.join(root, BASELINE_FILE);
      const baseline = existsSync(baselinePath) ? parseBaseline(readFileSync(baselinePath, "utf8")) : null;
      const classified = classifyChanges(hashTree(root), baseline, hashTree(workspaceRoot));
      const changes: EngineerDiffEntry[] = [];
      for (const change of classified) {
        // The patch is what applying would do to the real file as it is now.
        const before = change.status === "added" && !change.realChangedSince ? "" : textOf(path.join(workspaceRoot, change.path));
        const after = change.status === "deleted" ? "" : textOf(path.join(root, change.path));
        const binary = before === null || after === null;
        const counts = binary ? { added: 0, removed: 0 } : changeCounts(before, after);
        changes.push({
          path: change.path,
          status: change.status,
          addedLines: counts.added,
          removedLines: counts.removed,
          ...(binary ? { binary: true } : {}),
          ...(change.realChangedSince ? { realChangedSince: true } : {}),
          ...(includePatch ? { patch: binary ? "(binary file — contents not shown)" : buildPatch(change.path, before, after) } : {}),
        });
      }
      return changes;
    },

    async applyWorkspace(workspaceId, paths) {
      const root = workspaceDir(workspaceId);
      const changes = await this.diffWorkspace(workspaceId);

      // An empty list means "everything this workspace changed"; a non-empty
      // one is an allow-list. A path that is NOT a change used to be dropped
      // here, so the apply reported success for a smaller set than it was
      // given — and for no files at all when nothing differed. See
      // selectApplyTargets.
      const selected = selectApplyTargets(changes, paths);

      // Never overwrite work the real project gained after the copy was
      // made: a file changed on both sides is refused, and nothing is
      // written, until it is reconciled.
      const conflicts = selected.filter((change) => change.realChangedSince);
      if (conflicts.length > 0) {
        throw new Error(
          `Nothing was applied: ${conflicts.map((change) => change.path).join(", ")} changed in the real project after this copy was made. ` +
            "Make a fresh copy and redo the change there, or apply only the other paths.",
        );
      }

      // What the real project held before this apply, so a failed
      // post-apply verification can put it back (rollbackApply). A file
      // the apply creates is recorded as null and removed on rollback.
      const backup: Record<string, string | null> = {};
      for (const change of selected) {
        const target = path.join(workspaceRoot, change.path);
        backup[change.path] = existsSync(target) ? readFileSync(target, "utf8") : null;
      }
      writeFileSync(applyBackupPath(workspaceId), JSON.stringify({ createdAt: Date.now(), files: backup }));

      const applied: string[] = [];
      for (const change of selected) {
        const target = path.join(workspaceRoot, change.path);
        if (change.status === "deleted") {
          rmSync(target, { force: true });
          applied.push(change.path);
          continue;
        }
        mkdirSync(path.dirname(target), { recursive: true });
        cpSync(path.join(root, change.path), target);
        applied.push(change.path);
      }
      return applied;
    },

    /**
     * Undo the last apply of this workspace: restore every file it wrote to
     * the content recorded just before writing, and remove files it created.
     * Only files named in the backup are touched.
     */
    async rollbackApply(workspaceId) {
      const backupFile = applyBackupPath(workspaceId);
      if (!existsSync(backupFile)) {
        throw new Error(`No apply to roll back for workspace "${workspaceId}".`);
      }
      const { files } = JSON.parse(readFileSync(backupFile, "utf8")) as { files: Record<string, string | null> };
      const restored: string[] = [];
      for (const [relative, content] of Object.entries(files)) {
        const target = path.resolve(workspaceRoot, relative);
        if (!target.startsWith(workspaceRoot + path.sep)) continue;
        if (content === null) {
          rmSync(target, { force: true });
        } else {
          mkdirSync(path.dirname(target), { recursive: true });
          writeFileSync(target, content);
        }
        restored.push(relative);
      }
      rmSync(backupFile, { force: true });
      return restored;
    },

    /**
     * Run git against the real project.
     *
     * Arguments are passed as an ARRAY and spawned without a shell, so
     * a branch name, a path or a commit message can never be
     * interpolated into a command line. The caller chooses the
     * subcommand from a fixed set; nothing here builds a string.
     */
    async git(args, timeoutMs = 60_000) {
      const started = Date.now();
      return new Promise((resolve) => {
        const child = spawn("git", args, {
          cwd: workspaceRoot,
          shell: false,
          env: { ...process.env, GIT_TERMINAL_PROMPT: "0", FORCE_COLOR: "0" },
          stdio: ["ignore", "pipe", "pipe"],
        });
        let stdout = "";
        let stderr = "";
        let settled = false;
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          child.kill("SIGKILL");
          resolve({ ok: false, status: 124, stdout, stderr: `${stderr}\n[git timed out]`, durationMs: Date.now() - started });
        }, timeoutMs);
        child.stdout?.on("data", (chunk: Buffer) => { stdout += chunk.toString("utf8"); });
        child.stderr?.on("data", (chunk: Buffer) => { stderr += chunk.toString("utf8"); });
        child.on("error", (error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve({ ok: false, status: 1, stdout, stderr: `${stderr}\n${error.message}`, durationMs: Date.now() - started });
        });
        child.on("close", (code) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve({ ok: code === 0, status: code ?? 1, stdout, stderr, durationMs: Date.now() - started });
        });
      });
    },
  };
}

declare const Bun: { version: string } | undefined;

/**
 * WHICH FILES AN APPLY WILL WRITE.
 *
 * H1.21G: this used to be a bare `filter`, so a requested path that was not in
 * the workspace's diff vanished with no error. The caller then reported success
 * for the edit set it had written minus that file, and when every path was
 * unchanged it "applied" an empty set and still returned ok. A requested path
 * that is not a real change is now a refusal that names it, so an edit range can
 * never be silently discarded.
 */
export function selectApplyTargets<T extends { path: string }>(changes: readonly T[], paths: readonly string[]): T[] {
  const wanted = new Set(paths);
  const selected = changes.filter((change) => wanted.size === 0 || wanted.has(change.path));
  const missing = [...wanted].filter((path) => !changes.some((change) => change.path === path));
  if (missing.length > 0) {
    throw new Error(
      `Nothing was applied: ${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} not a change in this workspace. ` +
        "An apply never reports a file it did not write; re-read the file and re-issue the edit against its current lines.",
    );
  }
  if (selected.length === 0) {
    throw new Error(
      "Nothing was applied: this workspace holds no change. The edit set changed no bytes, so there is nothing to write.",
    );
  }
  return selected;
}
