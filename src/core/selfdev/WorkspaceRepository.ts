/**
 * ==========================================================
 * LÉLU
 * WORKSPACE REPOSITORY — her real files, when no server is serving them
 *
 * The engineering API (`plugins/engineerApi.ts`) is the right door when it
 * is running: it enforces identity, an autonomy level and a workspace
 * boundary. When it is NOT running, a process that still has the project on
 * disk has a better answer than an empty build-time snapshot — the actual
 * bytes. This module is that answer, behind the SAME
 * `EngineeringRepositoryPort` the cognition already uses, so nothing above
 * it changes and both paths stay interchangeable.
 *
 * WHAT IT REFUSES TO DO
 *
 *   • It never leaves the workspace root. `..`, an absolute path outside the
 *     root, and a symlink that resolves outside it are all refused, and the
 *     refusal is reported as `null` / an empty listing rather than a guess.
 *   • It never invents a path. A missing file reads as `null`; a missing
 *     directory lists as empty; `describe()` names the root it actually used.
 *   • It never writes. The port has no write method, and the class has none
 *     either: a change reaches her source through the authorized apply path,
 *     not through inspection.
 *
 * `search()` is the one addition beyond the port. A grep whose hits are
 * ordered by the filesystem walk returns `.agents/` skill notes first and
 * hides the module that matters — which is exactly how her H1.20
 * investigation drowned. Hits here are ranked by where they live (her own
 * source first, documentation last) and capped per file, with the true
 * total reported so a truncated answer says it was truncated.
 *
 * Node-only: imported by `headlessWorkspace.ts`, never by application code.
 * ==========================================================
 */

import { execFile } from "node:child_process";
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import type { EngineeringRepositoryPort, EngineeringRuntimePort, RuntimeProbeRun } from "./EngineeringCognitionTypes";

/**
 * Directories that are never her source. Kept deliberately wider than the
 * served walk's list: a headless read of `android/` or a 4 GiB `.mission/`
 * log is cost without evidence.
 */
const SKIP_DIRECTORIES = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  "out",
  "coverage",
  ".lelu-runtime",
  ".lelu-sandbox",
  ".mission",
  "android",
  "ios",
  "assets",
  "_deferred",
]);

/** The same file classes the served runtime lists. */
const SOURCE_FILE = /\.(ts|tsx)$/;
const MAX_DEPTH = 16;
const MAX_FILES = 20_000;
const MAX_READ_BYTES = 2_000_000;

/** Where a hit lives, best first. This is the ranking that fixes her grep. */
const RANK_PREFIXES: Array<{ prefix: string; rank: number }> = [
  { prefix: "src/", rank: 0 },
  { prefix: "tests/", rank: 1 },
  { prefix: "plugins/", rank: 2 },
  { prefix: "scripts/", rank: 3 },
];

/** Text files a search may open. Anything else is skipped, not parsed. */
const SEARCHABLE = /\.(ts|tsx|js|mjs|cjs|json|md)$/;

function rankOf(relative: string): number {
  for (const entry of RANK_PREFIXES) {
    if (relative.startsWith(entry.prefix)) return entry.rank;
  }
  return 9;
}

export interface SearchHit {
  path: string;
  /** 1-based, the file's own numbering. */
  line: number;
  text: string;
}

export interface SearchResult {
  /** Ranked hits, capped. */
  hits: SearchHit[];
  /** Every match found, even when `hits` was capped. */
  total: number;
  /** Files that contained at least one match. */
  files: number;
  truncated: boolean;
}

export interface SearchOptions {
  /** Restrict to a workspace-relative directory (e.g. "src/core/selfdev"). */
  under?: string;
  /** Restrict to one file, or a comma-separated list of files. */
  files?: string[];
  /** Case-insensitive by default; set true to respect case. */
  caseSensitive?: boolean;
  /** Maximum hits returned (default 40). */
  limit?: number;
  /** Maximum hits kept per file (default 8), so one file cannot fill the answer. */
  perFile?: number;
}

export class WorkspaceRepository implements EngineeringRepositoryPort {
  private readonly root: string;
  private readonly available: boolean;

  constructor(root: string = process.cwd()) {
    this.root = path.resolve(root);
    this.available = existsSync(this.root);
  }

  public rootPath(): string {
    return this.root;
  }

  public isAvailable(): boolean {
    return this.available;
  }

  /**
   * Resolve a workspace-relative path, or null when it would leave the root.
   *
   * Symlinks are followed for the CHECK only: a link inside the project that
   * points at `/etc` is not her workspace, so it is refused even though the
   * link itself is inside.
   */
  private resolveInside(relative: string): string | null {
    const cleaned = relative.replace(/^\/+/, "").replace(/\.\//g, "").trim();
    if (cleaned.split("/").includes("..")) return null;
    const absolute = path.resolve(this.root, cleaned);
    if (absolute !== this.root && !absolute.startsWith(this.root + path.sep)) return null;
    if (existsSync(absolute)) {
      try {
        const real = realpathSync(absolute);
        if (real !== this.root && !real.startsWith(this.root + path.sep)) return null;
      } catch {
        return null;
      }
    }
    return absolute;
  }

  /** Workspace-relative, forward-slashed path. */
  private relativeOf(absolute: string): string {
    return path.relative(this.root, absolute).split(path.sep).join("/");
  }

  public async list(prefix: string): Promise<string[]> {
    if (!this.available) return [];
    const base = this.resolveInside(prefix || ".");
    if (!base || !existsSync(base)) return [];
    const files: string[] = [];
    this.walk(base, 0, files);
    return files.sort();
  }

  private walk(directory: string, depth: number, acc: string[]): void {
    if (depth > MAX_DEPTH || acc.length >= MAX_FILES) return;
    let entries: Array<{ name: string; isDirectory(): boolean; isSymbolicLink(): boolean }>;
    try {
      entries = readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (acc.length >= MAX_FILES) return;
      if (SKIP_DIRECTORIES.has(entry.name)) continue;
      const absolute = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        this.walk(absolute, depth + 1, acc);
        continue;
      }
      if (SOURCE_FILE.test(entry.name) && !entry.name.endsWith(".d.ts")) {
        acc.push(this.relativeOf(absolute));
      }
    }
  }

  public async read(requested: string): Promise<string | null> {
    if (!this.available) return null;
    const absolute = this.resolveInside(requested);
    if (!absolute || !existsSync(absolute)) return null;
    try {
      if (!statSync(absolute).isFile()) return null;
      if (statSync(absolute).size > MAX_READ_BYTES) return null;
      return readFileSync(absolute, "utf8");
    } catch {
      return null;
    }
  }

  /** Whether a path exists inside the workspace. Missing is reported, not invented. */
  public async exists(requested: string): Promise<boolean> {
    const absolute = this.resolveInside(requested);
    return absolute !== null && existsSync(absolute);
  }

  /** Directory entries (names only), for traversal without a full file walk. */
  public async entries(prefix: string): Promise<{ dirs: string[]; files: string[] } | null> {
    const base = this.resolveInside(prefix || ".");
    if (!base || !existsSync(base)) return null;
    try {
      const listing = readdirSync(base, { withFileTypes: true })
        .filter((entry) => !SKIP_DIRECTORIES.has(entry.name) && !entry.isSymbolicLink())
        .sort((a, b) => a.name.localeCompare(b.name));
      return {
        dirs: listing.filter((entry) => entry.isDirectory()).map((entry) => entry.name),
        files: listing.filter((entry) => entry.isFile()).map((entry) => entry.name),
      };
    } catch {
      return null;
    }
  }

  /**
   * Grounded search: real paths, real 1-based line numbers, ranked so her
   * own code answers before documentation does.
   */
  public async search(pattern: string, options: SearchOptions = {}): Promise<SearchResult> {
    const empty: SearchResult = { hits: [], total: 0, files: 0, truncated: false };
    if (!this.available || pattern.length < 2) return empty;
    let regex: RegExp;
    try {
      regex = new RegExp(pattern, options.caseSensitive ? "" : "i");
    } catch {
      return empty;
    }

    const limit = Math.max(1, Math.min(200, options.limit ?? 40));
    const perFile = Math.max(1, Math.min(50, options.perFile ?? 8));

    let candidates: string[];
    if (options.files && options.files.length > 0) {
      candidates = options.files;
    } else {
      candidates = await this.list(options.under ?? ".");
      // `list` returns source only; a search should also reach scripts/config.
      const wider = await this.searchableFiles(options.under ?? ".");
      candidates = [...new Set([...candidates, ...wider])];
    }

    const ranked = candidates
      .map((relative) => ({ relative, rank: rankOf(relative) }))
      .sort((a, b) => a.rank - b.rank || a.relative.localeCompare(b.relative));

    const hits: SearchHit[] = [];
    let total = 0;
    let files = 0;
    for (const { relative } of ranked) {
      const absolute = this.resolveInside(relative);
      if (!absolute || !existsSync(absolute)) continue;
      let content: string;
      try {
        if (statSync(absolute).size > 400_000) continue;
        content = readFileSync(absolute, "utf8");
      } catch {
        continue;
      }
      const lines = content.split("\n");
      let keptHere = 0;
      let matchedHere = 0;
      for (let index = 0; index < lines.length; index += 1) {
        if (!regex.test(lines[index])) continue;
        matchedHere += 1;
        total += 1;
        if (keptHere < perFile && hits.length < limit) {
          hits.push({ path: relative, line: index + 1, text: lines[index].trim().slice(0, 200) });
          keptHere += 1;
        }
      }
      if (matchedHere > 0) files += 1;
    }

    return { hits, total, files, truncated: total > hits.length };
  }

  private async searchableFiles(prefix: string): Promise<string[]> {
    const base = this.resolveInside(prefix || ".");
    if (!base || !existsSync(base)) return [];
    const out: string[] = [];
    const visit = (directory: string, depth: number): void => {
      if (depth > MAX_DEPTH || out.length >= MAX_FILES) return;
      let listing: Array<{ name: string; isDirectory(): boolean; isSymbolicLink(): boolean }>;
      try {
        listing = readdirSync(directory, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of listing) {
        if (out.length >= MAX_FILES) return;
        if (SKIP_DIRECTORIES.has(entry.name) || entry.isSymbolicLink()) continue;
        // Agent instruction folders are not her code and were the top-ranked
        // noise in her H1.20 search results.
        if (entry.name === ".agents" || entry.name === ".claude") continue;
        const absolute = path.join(directory, entry.name);
        if (entry.isDirectory()) {
          visit(absolute, depth + 1);
        } else if (SEARCHABLE.test(entry.name)) {
          out.push(this.relativeOf(absolute));
        }
      }
    };
    visit(base, 0);
    return out;
  }

  public describe(): string {
    if (!this.available) {
      return `NODE FILESYSTEM — the workspace root "${this.root}" does not exist, so nothing can be read.`;
    }
    return `NODE FILESYSTEM — real files under "${this.root}" (no served engineering runtime is in use). Paths outside that root are refused.`;
  }
}

/**
 * The project's own typecheck, run headlessly.
 *
 * It executes the SAME command the served runtime whitelists for
 * `typecheck` (`npx tsc -b --force`, see plugins/engineerApi.ts), so a
 * headless run and a served run cannot disagree about what "typecheck
 * passed" means.
 */
export class WorkspaceRuntime implements EngineeringRuntimePort {
  private readonly root: string;

  constructor(root: string = process.cwd()) {
    this.root = path.resolve(root);
  }

  public async typecheck(): Promise<RuntimeProbeRun> {
    const started = Date.now();
    return await new Promise<RuntimeProbeRun>((resolve) => {
      execFile(
        "npx",
        ["tsc", "-b", "--force"],
        { cwd: this.root, timeout: 300_000, maxBuffer: 8 * 1024 * 1024 },
        (error, stdout, stderr) => {
          const durationMs = Date.now() - started;
          const exitCode =
            error === null
              ? 0
              : typeof (error as { code?: unknown }).code === "number"
                ? ((error as { code: number }).code)
                : null;
          const combined = `${stdout ?? ""}\n${stderr ?? ""}`.trim();
          const firstError =
            combined
              .split("\n")
              .find((line) => /error TS\d+/.test(line) || /^✖/.test(line.trim())) ??
            (combined.length > 0 ? combined.split("\n")[0] : "");
          resolve({
            available: true,
            command: "typecheck",
            exitCode,
            durationMs,
            summary:
              exitCode === 0
                ? "Workspace typecheck passed."
                : firstError || `typecheck exited ${exitCode === null ? "abnormally" : exitCode}.`,
          });
        },
      );
    });
  }
}
