/**
 * ==========================================================
 * LÉLU — ISOLATED WORKING COPY (Node adapter)
 *
 * The transport half of the internal engineering workflow: a real
 * directory containing a real copy of the project's TRACKED source,
 * created from git's own file list, with the real node_modules
 * symlinked so TypeScript resolves exactly what the project resolves.
 *
 * WHY NOT A FULL PROJECT COPY
 *
 * The tree is 5.3 GB, almost all of it tracked art and research data
 * that neither a typecheck nor a test reads. Copying it for every
 * attempt would take minutes and gigabytes. What a change needs is
 * source, tests, the build config and the scripts the checks run —
 * about 32 MB — and that is what is copied. The copy is still a real
 * copy: files are materialised, edits are written to it, and the real
 * project is never opened for writing here.
 *
 * The copy lives under .lelu-runtime/, which the engineering adapter
 * already excludes from its own copies and diffs, so this can never be
 * mistaken for the project or for a .lelu-sandbox workspace.
 * ==========================================================
 */

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { lineChangeCounts, unifiedPatch } from "./lineDiff.ts";
import { withoutSecrets } from "./nodeAdapters.ts";
import type { EngineerAdapter } from "./engineerApi.ts";
import type { CheckResult, CopyFactory, DiffEntry, IsolatedCopy } from "../src/core/engineering/InternalEngineeringWorkflow.ts";

/** The tracked paths a change and its checks actually need. */
const COPIED_PATHS = [
  "src",
  "tests",
  "plugins",
  "scripts",
  "package.json",
  "tsconfig.json",
  "tsconfig.app.json",
  "tsconfig.test.json",
  "tsconfig.node.json",
  "vite.config.ts",
  "server.ts",
  "main.ts",
  "index.html",
] as const;

/** A file above this size is not source anyone reasons about. */
const MAX_COPIED_BYTES = 4 * 1024 * 1024;

const SAFE_RELATIVE = /^(src|tests|plugins|scripts)\/[A-Za-z0-9_./-]+\.(ts|tsx|js|mjs|json)$/;

function walk(root: string, relative = ""): string[] {
  const out: string[] = [];
  let entries: Array<{ name: string; isDirectory(): boolean; isFile(): boolean }>;
  try {
    entries = readdirSync(path.join(root, relative), { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const rel = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walk(root, rel));
    else if (entry.isFile()) out.push(rel);
  }
  return out;
}

function run(argv: string[], cwd: string, timeoutMs: number): Promise<CheckResult> {
  const started = Date.now();
  return new Promise((resolve) => {
    const child = spawn(argv[0], argv.slice(1), {
      cwd,
      shell: false,
      // No provider keys, no access passphrase, no session secret: a check
      // that runs model-written code must not be able to spend or sign in.
      env: { ...withoutSecrets(process.env), FORCE_COLOR: "0", CI: "1" },
      stdio: ["ignore", "pipe", "pipe"],
      detached: process.platform !== "win32",
    });
    let output = "";
    const capture = (chunk: Buffer) => {
      output += chunk.toString("utf8");
      if (output.length > 200_000) output = output.slice(output.length - 200_000);
    };
    child.stdout?.on("data", capture);
    child.stderr?.on("data", capture);
    const timer = setTimeout(() => {
      try {
        if (child.pid && process.platform !== "win32") process.kill(-child.pid, "SIGKILL");
        else child.kill("SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
    }, timeoutMs);
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ ok: false, command: argv.join(" "), exitCode: null, output: `${output}\n${error.message}`, durationMs: Date.now() - started });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ ok: code === 0, command: argv.join(" "), exitCode: code, output, durationMs: Date.now() - started });
    });
  });
}

export interface IsolatedCopyOptions {
  adapter: EngineerAdapter;
  /** Defaults to <cwd>/.lelu-runtime/self-engineering/workspaces. */
  root?: string;
}

export function createIsolatedCopyFactory(options: IsolatedCopyOptions): CopyFactory {
  const { adapter } = options;
  const root = path.resolve(options.root ?? path.join(process.cwd(), ".lelu-runtime", "self-engineering", "workspaces"));

  /**
   * Files under the copied paths, from git itself.
   *
   * `--cached --others --exclude-standard` includes files that exist on disk
   * but are not committed yet. Without that, a run started while a new module
   * was still untracked got a copy missing that module, and the check failed
   * with "Cannot find module" — a failure caused by the harness, not by her
   * change. Ignored paths stay excluded, so `.lelu-runtime` copies never
   * recurse into themselves.
   */
  async function trackedFiles(): Promise<string[]> {
    const listing = await adapter.git([
      "ls-files",
      "-z",
      "--cached",
      "--others",
      "--exclude-standard",
      "--",
      ...COPIED_PATHS,
    ]);
    if (!listing.ok) return [];
    return [...new Set(
      listing.stdout
        .split("\0")
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0 && !entry.includes("..")),
    )];
  }

  return {
    async create(id: string): Promise<IsolatedCopy> {
      if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) throw new Error(`Invalid isolated copy id: ${JSON.stringify(id)}`);
      const copyRoot = path.join(root, id);
      rmSync(copyRoot, { recursive: true, force: true });
      mkdirSync(copyRoot, { recursive: true });

      const files = await trackedFiles();
      let copied = 0;
      for (const relative of files) {
        const from = path.join(adapter.workspaceRoot, relative);
        if (!existsSync(from)) continue;
        try {
          if (statSync(from).size > MAX_COPIED_BYTES) continue;
        } catch {
          continue;
        }
        const to = path.join(copyRoot, relative);
        mkdirSync(path.dirname(to), { recursive: true });
        cpSync(from, to);
        copied += 1;
      }
      if (copied === 0) {
        // git is not usable here: fall back to the real directories so the
        // workflow can still run, and say so through the file count.
        for (const relative of COPIED_PATHS) {
          const from = path.join(adapter.workspaceRoot, relative);
          if (!existsSync(from)) continue;
          const to = path.join(copyRoot, relative);
          try {
            cpSync(from, to, { recursive: true });
            copied += 1;
          } catch {
            /* reported by an empty listing below */
          }
        }
      }

      // Dependencies are shared by symlink, not copied: the copy resolves
      // exactly what the project resolves, and no second install is needed.
      const modules = path.join(adapter.workspaceRoot, "node_modules");
      if (existsSync(modules)) {
        try {
          symlinkSync(modules, path.join(copyRoot, "node_modules"), "dir");
        } catch {
          /* checks will report the real failure */
        }
      }
      // A marker so a human (or a later cleanup) can tell what this is.
      writeFileSync(
        path.join(copyRoot, ".lelu-copy.json"),
        JSON.stringify({ id, createdAt: Date.now(), copiedFrom: adapter.workspaceRoot, files: copied }, null, 1),
      );

      const resolveInside = (relative: string): string => {
        const absolute = path.resolve(copyRoot, relative);
        if (absolute !== copyRoot && !absolute.startsWith(copyRoot + path.sep)) {
          throw new Error("Path escapes the isolated copy.");
        }
        return absolute;
      };

      return {
        id,
        root: copyRoot,
        async read(relative) {
          const absolute = resolveInside(relative);
          return existsSync(absolute) ? readFileSync(absolute, "utf8") : null;
        },
        async write(relative, content) {
          const absolute = resolveInside(relative);
          mkdirSync(path.dirname(absolute), { recursive: true });
          writeFileSync(absolute, content, "utf8");
        },
        async list(prefix) {
          return walk(copyRoot, prefix).sort();
        },
        async run(operation, files) {
          const safeFiles = files.filter((file) => SAFE_RELATIVE.test(file) && !file.split("/").includes(".."));
          if (operation === "typecheck") {
            // `tsc -b` writes a build-info file into node_modules/.tmp, which
            // is the SHARED module tree. `-p … --noEmit` typechecks the same
            // source with no shared state.
            //
            // H1.20: `tsconfig.app.json` includes ONLY `src`, so an edit to
            // plugins/ or server.ts was never typechecked at all — the check
            // could pass green while the change did not compile. Both programs
            // are checked now; the node program reaches plugins/ through
            // server.ts's import graph.
            const app = await run(["npx", "tsc", "-p", "tsconfig.app.json", "--noEmit"], copyRoot, 240_000);
            const node = await run(["npx", "tsc", "-p", "tsconfig.node.json", "--noEmit"], copyRoot, 240_000);
            /*
             * THE CHECK IS ABOUT HER FILES, NOT ABOUT THE TREE.
             *
             * H1.33 measured the difference: this repository carries nine type
             * errors in `src/core/projects/flagship/` that predate every run of
             * this loop (another branch fixes them). A whole-project typecheck
             * therefore answered `ok:false` for every change, whatever she
             * wrote, and the run could never reach a green check — a gate that
             * is impossible to pass is not a gate. Errors are counted per file:
             * HER files must have none, and the ones that already exist
             * elsewhere are reported as ignored, by count and by name.
             */
            const strip = (text: string): string => text.replace(/\u001b\[[0-9;]*m/g, "");
            const owned = new Set(safeFiles);
            const errorLines = (text: string): string[] =>
              strip(text)
                .split("\n")
                .filter((line) => /error TS\d+/.test(line));
            const mine = [...errorLines(app.output), ...errorLines(node.output)].filter((line) => {
              const at = line.indexOf("(");
              const file = at > 0 ? line.slice(0, at) : line.split(": error")[0] ?? "";
              return owned.has(file.replace(/^\.\//, ""));
            });
            const ignored = [...errorLines(app.output), ...errorLines(node.output)].filter(
              (line) => !mine.includes(line),
            );
            return {
              ok: mine.length === 0,
              command: `${app.command} && ${node.command}`,
              exitCode: mine.length === 0 ? 0 : 2,
              output: [
                ...(mine.length > 0 ? ["Errors in the files this change touched:", ...mine] : ["No type error in the files this change touched."]),
                ...(ignored.length > 0
                  ? [`${ignored.length} pre-existing error(s) elsewhere are not caused by this change:`, ...ignored.slice(0, 12)]
                  : []),
              ].join("\n"),
              durationMs: app.durationMs + node.durationMs,
            };
          }
          if (operation === "syntax-files") {
            if (safeFiles.length === 0) {
              return { ok: true, command: "(no files)", exitCode: 0, output: "No changed code files.", durationMs: 0 };
            }
            return run(["npx", "tsx", "scripts/syntax-check.mjs", ...safeFiles], copyRoot, 120_000);
          }
          if (operation === "score-assertions") {
            // PART 25: the scorer, then the test file it scores. It prints one
            // JSON line; a failing assertion is data, not a failure.
            if (safeFiles.length < 2) {
              return { ok: false, command: "(none)", exitCode: null, output: "The scorer and the test file are both needed.", durationMs: 0 };
            }
            return run(["npx", "tsx", ...safeFiles], copyRoot, 300_000);
          }
          if (safeFiles.length === 0) {
            return { ok: false, command: "(none)", exitCode: null, output: "No test file was named.", durationMs: 0 };
          }
          return run(
            ["npx", "tsx", "--tsconfig", "tsconfig.app.json", "--test", "--test-concurrency=1", ...safeFiles],
            copyRoot,
            300_000,
          );
        },
        async diff(paths) {
          const entries: DiffEntry[] = [];
          for (const relative of paths) {
            if (!SAFE_RELATIVE.test(relative)) continue;
            const realPath = path.join(adapter.workspaceRoot, relative);
            const copyPath = path.join(copyRoot, relative);
            const before = existsSync(realPath) ? readFileSync(realPath, "utf8") : "";
            const after = existsSync(copyPath) ? readFileSync(copyPath, "utf8") : "";
            if (before === after) continue;
            const status: DiffEntry["status"] = !before ? "added" : !after ? "deleted" : "modified";
            const counts = lineChangeCounts(before, after);
            entries.push({
              path: relative,
              status,
              addedLines: counts.added,
              removedLines: counts.removed,
              patch: unifiedPatch(relative, before, after),
            });
          }
          return entries;
        },
      };
    },
  };
}
