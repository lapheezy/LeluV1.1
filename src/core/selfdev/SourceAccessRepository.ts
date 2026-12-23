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
 * ==========================================================
 */

import SourceAccess from "./SourceAccess";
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
    const read = await this.access.read(path);
    return read.content;
  }

  public async describe(): Promise<string> {
    const status = await this.access.status();
    return this.access.describe(status);
  }
}

export class SourceAccessRuntime implements EngineeringRuntimePort {
  public async typecheck(): Promise<RuntimeProbeRun> {
    const access = SourceAccess.getInstance();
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
