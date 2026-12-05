/**
 * ==========================================================
 * LÉLU
 * SOURCE-ACCESS REPOSITORY — the existing door, reused
 *
 * The cognition never reads files on its own. It goes through
 * SourceAccess, the one module that already knows whether the
 * answer comes from a real development runtime (live files) or
 * a build-time snapshot, and reports which. The adapter adds
 * only what SourceAccess does not express: a flat list of files
 * under a prefix, and the runtime command the cognition uses as
 * its behaviour probe.
 *
 * THREE RUNGS, IN ORDER, AND THE ANSWER SAYS WHICH ONE RAN:
 *
 *   1. SERVED ENGINEERING RUNTIME — unchanged. When `/api/engineer/*`
 *      answers, it is the authority: it carries identity, an autonomy
 *      level and a workspace boundary.
 *   2. INSTALLED NODE FILESYSTEM — when no server is reachable but the
 *      process holds the project on disk (`installWorkspace()`). This is
 *      the rung H1.20 was missing: headless, the old code fell through to
 *      the build-time snapshot, which is EMPTY outside Vite, so her
 *      inspection read 0 files and reported "no findings".
 *   3. BUILD-TIME SNAPSHOT — unchanged, for a static host with neither.
 *
 * Rung 2 is never assumed to exist: nothing registers it in a browser, so
 * rungs 1 and 3 behave exactly as before.
 * ==========================================================
 */

import SourceAccess from "./SourceAccess";
import { headlessRepository, headlessRuntime } from "./HeadlessPorts";
import type {
  EngineeringRepositoryPort,
  EngineeringRuntimePort,
  RuntimeProbeRun,
} from "./EngineeringCognitionTypes";

const SKIP_DIRECTORIES = /(^|\/)(node_modules|assets|_deferred|\.git|dist|build)(\/|$)/;
const MAX_DEPTH = 12;

export class SourceAccessRepository implements EngineeringRepositoryPort {
  private readonly access = SourceAccess.getInstance();

  public async list(prefix: string): Promise<string[]> {
    const normalized = prefix.replace(/^\/+|\/+$/g, "");
    const status = await this.access.status();
    if (status.reachable) {
      const files: string[] = [];
      await this.walk(normalized, 0, files);
      return files.sort();
    }
    const headless = headlessRepository();
    if (headless) {
      return headless.list(normalized);
    }
    return this.access
      .snapshotPaths(`/${normalized}/`)
      .map((path) => path.replace(/^\/+/, ""))
      .sort();
  }

  private async walk(directory: string, depth: number, acc: string[]): Promise<void> {
    if (depth > MAX_DEPTH) return;
    const listing = await this.access.list(directory);
    for (const entry of listing.entries) {
      const path = entry.path.replace(/^\.?\/+/, "");
      if (SKIP_DIRECTORIES.test(path)) continue;
      if (entry.type === "dir") {
        await this.walk(path, depth + 1, acc);
      } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith(".d.ts")) {
        acc.push(path);
      }
    }
  }

  public async read(path: string): Promise<string | null> {
    const status = await this.access.status();
    if (status.reachable) {
      const read = await this.access.read(path);
      if (read.content !== null) return read.content;
    }
    const headless = headlessRepository();
    if (headless) {
      // A missing file is reported as missing by the port; it is never
      // answered from a stale snapshot once a real tree is installed.
      return headless.read(path);
    }
    return (await this.access.read(path)).content;
  }

  public async describe(): Promise<string> {
    const status = await this.access.status();
    if (status.reachable) {
      return this.access.describe(status);
    }
    const headless = headlessRepository();
    if (headless) {
      return `NODE FILESYSTEM — the served engineering runtime is unreachable${
        status.error ? ` (${status.error})` : ""
      }, so her source is being read from the real workspace instead.\n${await headless.describe()}`;
    }
    return this.access.describe(status);
  }
}

export class SourceAccessRuntime implements EngineeringRuntimePort {
  public async typecheck(): Promise<RuntimeProbeRun> {
    const access = SourceAccess.getInstance();
    const status = await access.status();
    if (!status.reachable) {
      const headless = headlessRuntime();
      if (headless) {
        return headless.typecheck();
      }
    }
    const outcome = await access.command("typecheck");
    const unavailable = outcome.origin === "static-snapshot";
    return {
      available: !unavailable,
      command: "typecheck",
      exitCode: outcome.exitCode ?? (outcome.ok ? 0 : null),
      durationMs: outcome.durationMs,
      summary: outcome.ok
        ? "Workspace typecheck passed."
        : (outcome.error ??
          outcome.stderr.split("\n").find((line) => line.trim().length > 0) ??
          "Workspace typecheck did not pass."),
    };
  }
}
