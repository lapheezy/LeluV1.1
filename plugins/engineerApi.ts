/**
 * ==========================================================
 * LÉLU — ENGINEERING RUNTIME API (shared middleware)
 *
 * ONE implementation of the engineering endpoints, mounted by
 * every runtime that actually serves the app:
 *
 *   • Vite dev/preview server  (vite.config.ts)
 *   • standalone Node/Bun runtime server (server.ts)
 *   • Deno production entry    (main.ts)
 *
 * Endpoints:
 *   GET  /api/engineer/status   → runtime capability report
 *   POST /api/engineer/command  → { operation, workspace? } (whitelisted)
 *   POST /api/engineer/read     → { path, workspace? }      (bounded)
 *   POST /api/engineer/write    → { path, content, workspace? } (bounded)
 *   POST /api/engineer/list     → { path, workspace? }      (bounded)
 *   POST /api/engineer/delete   → { path, workspace }  (COPY ONLY)
 *   POST /api/engineer/workspace→ { action, ... }      (isolated copies)
 *   POST /api/engineer/git      → { action, ... }      (authorized VCS)
 *
 * WORKSPACE COPIES — the isolation boundary.
 *
 * Without a `workspace` field every operation targets the live project,
 * which is the right behaviour for inspection but means an edit would
 * change the running source. A workspace is a REAL directory holding a
 * REAL copy of the project, created by `workspace:create`; when a
 * request names one, every path resolves inside that copy and commands
 * run with it as their working directory.
 *
 * Two rules keep the source project safe:
 *   • write and delete REQUIRE a workspace. The live project is never
 *     modified by an ordinary edit — only by an explicit apply.
 *   • apply requires `confirm: true` AND a grant nonce this server
 *     issued for that exact workspace, so a change reaches the real
 *     project only through a deliberate, separately authorized step.
 *
 * IMPORTANT: connect-style servers (Vite's middleware stack) rewrite
 * `req.url` to the mount-point remainder before invoking a handler,
 * so each route is bound at mount time — handlers never re-derive
 * their route from req.url.
 *
 * Safety model — this is deliberately NOT an open code-execution
 * endpoint:
 *   • command whitelist — the client names an operation and the
 *     server maps it to an exact command. A raw command string is
 *     accepted only when it matches a whitelist entry exactly.
 *   • workspace boundary — read/write paths must resolve inside
 *     the workspace root (path traversal is rejected).
 *   • origin guard — state-changing POSTs from a different origin
 *     are rejected (CSRF).
 *   • access token — when LELU_ENGINEER_TOKEN is configured it is
 *     REQUIRED on every route, status included, and enforced in
 *     constant time by plugins/engineerAuth.ts.
 *   • identity — when no token is configured, a VERIFIED identity whose
 *     role holds `engineering` (core/engineering/EngineeringAccess) is
 *     required instead. With NEITHER configured every route answers 503:
 *     this reads source, runs commands and spawns servers, so a host that
 *     cannot say who is asking must expose none of it rather than all of it.
 * ==========================================================
 */

import path from "node:path";
import { editWorkspaceFiles } from "./projectEditFs.ts";
// One grant store (plugins/applyGrants). The local name is kept because the
// permission contract asserts that this handler consumes the single-use grant.
import {
  consumeApplyGrant as consumeGrant,
  issueApplyGrant,
  revokeApplyGrant,
} from "./applyGrants.ts";
import type { ProjectEditOperation } from "../src/core/engineering/ProjectEdit.ts";
import {
  identityConfigured,
  localDevelopmentIdentityStatus,
  reverifyPassword,
  verifyRequestIdentity,
} from "./engineerIdentity.ts";
import { mayDriveEngineeringRuntime } from "../src/core/engineering/EngineeringAccess.ts";
import { engineerAccessToken, engineerAuthVerdict, sendEngineerAuthFailure } from "./engineerAuth.ts";
import { createServerAutonomyStore, SERVER_APPLY_LEVEL, type ServerAutonomyStore } from "./serverAutonomy.ts";

export interface EngineerCommandResult {
  ok: boolean;
  status: number;
  stdout: string;
  stderr: string;
  durationMs: number;
}

/** Thrown by adapters when a path resolves outside the workspace root. */
export class WorkspaceBoundaryError extends Error {
  constructor(message = "Engineering path escapes workspace root.") {
    super(message);
    this.name = "WorkspaceBoundaryError";
  }
}

/**
 * Runtime-agnostic adapter. Node/Bun and Deno each supply their
 * own implementation so the request handling stays identical.
 */
export interface EngineerAdapter {
  /** Label reported in /status (e.g. "vite-dev", "node-server", "deno"). */
  runtime: string;
  workspaceRoot: string;
  /** Resolve a workspace-relative path to an absolute path; throw on escape. */
  resolve: (targetPath: string) => string;
  readFile: (absolutePath: string) => Promise<string> | string;
  writeFile: (absolutePath: string, content: string) => Promise<void> | void;
  /** Directory listing, workspace-bounded — how LÉLU discovers real files. */
  listDir: (absolutePath: string) => Promise<EngineerDirEntry[]> | EngineerDirEntry[];
  /** Live runtime facts (engine + versions + cwd) reported by /status. */
  runtimeInfo: () => EngineerRuntimeInfo;
  runCommand: (
    command: string,
    timeoutMs: number,
    /** Working directory; defaults to the workspace root. */
    cwd?: string,
  ) => Promise<EngineerCommandResult>;

  /* ---- isolated project copies ---- */

  /** Absolute path of the directory holding all workspace copies. */
  sandboxRoot: string;
  /** Resolve a path INSIDE a named workspace copy; throw on escape. */
  resolveInWorkspace: (workspaceId: string, targetPath: string) => string;
  /** Real recursive copy of the project into a new workspace. */
  createWorkspace: (workspaceId: string) => Promise<EngineerWorkspace>;
  listWorkspaces: () => EngineerWorkspace[];
  removeWorkspace: (workspaceId: string) => void;
  deleteFile: (absolutePath: string) => void;
  /** Compare a workspace against the source project, file by file. */
  diffWorkspace: (workspaceId: string, includePatch?: boolean) => Promise<EngineerDiffEntry[]>;
  /** Copy the named changed files from the workspace back to the source. */
  applyWorkspace: (workspaceId: string, paths: string[]) => Promise<string[]>;
  /** Restore what the last applyWorkspace overwrote. Optional: adapters without it answer 501. */
  rollbackApply?: (workspaceId: string) => Promise<string[]>;

  /* ---- version control on the REAL project ---- */

  /** Run a git subcommand with fixed, non-interpolated arguments. */
  git: (args: string[], timeoutMs?: number) => Promise<EngineerCommandResult>;
}

/** One entry of a workspace-bounded directory listing. */
export interface EngineerDirEntry {
  name: string;
  /** Workspace-relative path, always forward-slashed. */
  path: string;
  type: "file" | "dir";
  size?: number;
}

/** Live facts about the runtime actually serving this API. */
export interface EngineerRuntimeInfo {
  engine: string;
  version: string;
  platform: string;
  cwd: string;
  startedAt: number;
}

/** One isolated copy of the project that LÉLU may modify. */
export interface EngineerWorkspace {
  id: string;
  /** Absolute path of the copy. */
  root: string;
  createdAt: number;
  /** Files copied when it was created. */
  fileCount: number;
}

/** One changed file, as a real comparison against the source project. */
export interface EngineerDiffEntry {
  path: string;
  status: "added" | "modified" | "deleted";
  /** Line counts, computed from the real contents. */
  addedLines: number;
  removedLines: number;
  /**
   * The actual changed lines, unified-diff style.
   *
   * Counts alone are not a diff: "+13/-0" tells a reviewer nothing
   * about what the change DOES, and a model asked to show its work
   * could only restate what it believed it had written rather than
   * what is on disk. Present when the diff was requested with
   * `includePatch`, and bounded so a large file cannot flood a reply.
   */
  patch?: string;
  /** Binary on either side: counted, never inlined as text. */
  binary?: boolean;
  /** Changed in the copy AND in the real project since the copy was made: apply refuses it. */
  realChangedSince?: boolean;
}

/**
 * Operations the runtime is allowed to run, expressed so they execute on the
 * host that is actually serving.
 *
 * These were `bun tsc -b --noEmit` / `bun run build` / `... && bun --version`.
 * Bun is not installed on a Node/npm deployment, so the whitelisted typecheck
 * and build exited 127 — which LÉLU then read as "the change failed". The check
 * that decides whether an improvement is verified must be able to run.
 *
 * `tsc -b` also rejects `--noEmit`; `--force` is the correct build-mode flag.
 *
 * Verified in experiment lelu-lab/exp-engineer-ops: the whitelisted typecheck
 * executed there and exited 0 (commit 374284a).
 */
/* Whitelisted operations — the only commands the server will ever run. */
export const ENGINEER_OPERATIONS: Record<string, string> = {
  typecheck: "npx tsc -b --force",
  build: "npm run build",
  // The project's OWN suite — `npm test` is what package.json defines and
  // what passes (953/953). This was `bun test`: a different runner over a
  // different file set, which on the unmodified project reported 20
  // failures from Bun's node:test compatibility and the excluded
  // autonomy-end-to-end suite. Validation that disagrees with the
  // project's own suite cannot tell LÉLU whether her change broke it.
  test: "npm test",
  // READ-ONLY RUNTIME FACTS. This was `node --version && bun --version && pwd`,
  // which commandSafety refuses on sight (`&&` is a metacharacter), so the one
  // level-2 operation could never run — the interface could not prove the
  // runtime executed anything. The guard is unchanged; the command is now a
  // single metacharacter-free script that prints the same facts.
  inspect: "node scripts/inspect-runtime.mjs",
};

/**
 * Whitelisted commands over caller-named files: a syntax-only parse of
 * changed sources (TypeScript parser, syntax diagnostics only) and
 * the relevant test files, instead of the whole 15-minute suite.
 */
export const TARGETED_OPERATIONS: Record<string, { command: string; pattern: RegExp }> = {
  "syntax-files": {
    command: "node scripts/syntax-check.mjs",
    pattern: /^(src|plugins|tests)\/[A-Za-z0-9_./-]+\.(ts|tsx|js|mjs)$/,
  },
  "test-files": {
    command: "npx tsx --tsconfig tsconfig.app.json --test --test-concurrency=1",
    pattern: /^tests\/[A-Za-z0-9_.-]+\.test\.tsx?$/,
  },
};

const DEFAULT_TIMEOUT_MS = 180_000;
/** Operations that legitimately run longer than the default. Measured: `npm test` ≈ 6.5 min. */
export const ENGINEER_OPERATION_TIMEOUT_MS: Record<string, number> = { test: 900_000 };

const ROUTES = [
  "/api/engineer/status",
  "/api/engineer/command",
  "/api/engineer/read",
  "/api/engineer/write",
  "/api/engineer/list",
  "/api/engineer/delete",
  "/api/engineer/workspace",
  "/api/engineer/git",
  "/api/engineer/autonomy",
] as const;

/**
 * Apply grants issued by this server, keyed by workspace id.
 *
 * A grant is a single-use nonce handed out by `workspace:request-apply`
 * and consumed by `workspace:apply`. It is BOUND TO THE VERIFIED USER
 * who requested it: a nonce alone proves nothing, because the server
 * used to hand one to anybody who asked and a plain unauthenticated
 * request could then write to the real project.
 *
 * The nonce still does the job it was added for — making apply a
 * distinct second call that cannot happen as a side effect of an edit,
 * against a change set the caller has already been shown. Identity is
 * what makes it an authorization.
 */
/** Grants live in one server-side store (plugins/applyGrants), digest-aware. */
function issueGrant(workspaceId: string, userId: string): string {
  return issueApplyGrant(workspaceId, userId);
}

/** Workspace ids are ours to choose — keep them boring and safe. */
function safeWorkspaceId(raw: unknown): string {
  const value = String(raw ?? "").trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(value)) {
    throw new WorkspaceBoundaryError(`Invalid workspace id: ${JSON.stringify(value)}`);
  }
  return value;
}

/* ------------------------------------------------------------------ */
/* request helpers                                                     */
/* ------------------------------------------------------------------ */

interface ConnectLikeRes {
  statusCode?: number;
  setHeader: (name: string, value: string) => void;
  end: (body: string) => void;
}

interface ConnectLikeReq {
  method?: string;
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
  /** Present on every real connect/Node request; read by the local identity policy. */
  socket?: { remoteAddress?: string | null };
  on?: (event: "data" | "end" | "error", fn: (chunk?: unknown) => void) => void;
}

type Handler = (req: ConnectLikeReq, res: ConnectLikeRes, next: () => void) => void;

function sendJson(res: ConnectLikeRes, payload: unknown, status = 200): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

function readJsonBody(req: ConnectLikeReq): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    if (typeof req.on !== "function") {
      resolve({});
      return;
    }
    let body = "";
    req.on("data", (chunk) => {
      body += String(chunk ?? "");
    });
    req.on("end", () => {
      try {
        resolve(body ? (JSON.parse(body) as Record<string, unknown>) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

/**
 * Origins explicitly allowed to reach this runtime from a different
 * host, read from LELU_ENGINEER_ALLOWED_ORIGINS (comma-separated exact
 * origins, or "*"). Empty by default — same-origin only, exactly as
 * before. This is the switch that lets a deployed LÉLU front-end reach
 * a REAL development runtime instead of silently degrading to the
 * build-time snapshot.
 */
function allowedOrigins(): string[] {
  if (typeof process === "undefined") return [];
  return (process.env.LELU_ENGINEER_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function requestOrigin(req: ConnectLikeReq): string {
  const headers = req.headers ?? {};
  return typeof headers.origin === "string" ? headers.origin : "";
}

/** Reject state-changing requests whose Origin is neither the Host nor allowlisted. */
function isCrossOrigin(req: ConnectLikeReq): boolean {
  const headers = req.headers ?? {};
  const origin = requestOrigin(req);
  const host = typeof headers.host === "string" ? headers.host : "";
  if (!origin || !host) return false; // curl / non-browser clients — allowed
  try {
    if (new URL(origin).host === host) return false;
  } catch {
    return true;
  }
  // A different host is permitted only when explicitly allowlisted.
  const allowed = allowedOrigins();
  return !(allowed.includes("*") || allowed.includes(origin));
}

/** Echo CORS headers for an allowlisted cross-origin caller. */
function applyCors(req: ConnectLikeReq, res: ConnectLikeRes): void {
  const origin = requestOrigin(req);
  if (!origin) return;
  const allowed = allowedOrigins();
  if (!allowed.includes("*") && !allowed.includes(origin)) return;
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Headers", "content-type, x-lelu-token, x-lelu-engineer-token");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Max-Age", "600");
}

/* ------------------------------------------------------------------ */
/* the API                                                             */
/* ------------------------------------------------------------------ */

export interface EngineerApiOptions {
  /** Server-side autonomy store (default: .lelu-runtime/autonomy.json). */
  autonomy?: ServerAutonomyStore;
  /** Identity verification (default: Supabase). Injected only by tests. */
  verifyIdentity?: typeof verifyRequestIdentity;
  /** Password re-verification for RAISING autonomy (default: Supabase). */
  reverifyPassword?: typeof reverifyPassword;
}

export function createEngineerApi(adapter: EngineerAdapter, options: EngineerApiOptions = {}): {
  attach: (middlewares: { use: (path: string, handler: Handler) => void }) => void;
} {
  const autonomy = options.autonomy ?? createServerAutonomyStore();
  const verifyIdentity = options.verifyIdentity ?? verifyRequestIdentity;
  const checkPassword = options.reverifyPassword ?? reverifyPassword;
  /**
   * The SERVER's answer to "may this verified user change the real project
   * now?", read at execution time from the server-stored level — never from
   * anything the page sends.
   */
  const autonomyAllowsApply = (userId: string): { ok: true } | { ok: false; reason: string } => {
    const record = autonomy.get(userId);
    return record.level >= SERVER_APPLY_LEVEL
      ? { ok: true }
      : {
          ok: false,
          reason:
            `Your server-side autonomy level is L${record.level}; changing the real project needs ` +
            `L${SERVER_APPLY_LEVEL}. Raise it in Settings (your password is required), then retry.`,
        };
  };
  /**
   * WHICH authority decides who is asking.
   *
   * Mission 44.6 found GET /api/engineer/status answering 503 in
   * identity-only mode while authorized POST routes worked. The cause was
   * that the status route consulted ONLY `engineerAuthVerdict`, whose answer
   * when no token is configured is "disabled" — correct for the token
   * authority, wrong for the deployment. The POST gate had the correct rule
   * written inline, so the two routes disagreed about the same host.
   *
   * One function now answers it for both. The distinction it preserves is the
   * one an operator needs: `disabled` means there is no way to establish who
   * is asking (unavailable infrastructure, 503); `token`/`identity` mean the
   * runtime IS available and a refusal is an authorization failure (401/403).
   */
  type EngineeringAuthority = { mode: "token" } | { mode: "identity" } | { mode: "disabled" };
  const engineeringAuthority = (): EngineeringAuthority => {
    if (engineerAccessToken().length > 0) return { mode: "token" };
    if (options.verifyIdentity || identityConfigured()) return { mode: "identity" };
    return { mode: "disabled" };
  };

  function handleRoute(route: (typeof ROUTES)[number]) {
    return (req: ConnectLikeReq, res: ConnectLikeRes, next: () => void): void => {
      const method = req.method ?? "GET";
      applyCors(req, res);

      /* ---- CORS preflight for an allowlisted cross-origin caller ---- */
      if (method === "OPTIONS") {
        res.statusCode = 204;
        res.end("");
        return;
      }

      /* ---- GET /api/engineer/status — runtime capability report ----

         Token-gated like everything else. This endpoint used to stay
         open on the theory that a client must learn whether a token is
         needed before it can present one — but it also disclosed the
         absolute workspace path, the engine and version, and the
         operation list, which is a map of the host handed to anyone who
         could reach the port.

         The refusal body still answers the one question a client
         legitimately needs (`tokenRequired`), and nothing more: no
         paths, no operations, no versions. */
      if (route === "/api/engineer/status") {
        if (method === "GET") {
          const authority = engineeringAuthority();

          // No authority at all: the runtime is genuinely unavailable. This is
          // infrastructure, not permission, and it is the only 503 here.
          if (authority.mode === "disabled") {
            sendEngineerAuthFailure(res, {
              ok: false,
              status: 503,
              disabled: true,
              error:
                "The engineering runtime is disabled on this deployment: neither LELU_ENGINEER_TOKEN nor " +
                "any identity authority (LÉLU session or Supabase) is configured, so there is no way to tell who is asking.",
            });
            return;
          }

          const sendStatus = (role: string | null): void => {
            sendJson(res, {
              ok: true,
              runtime: adapter.runtime,
              available: true,
              // What actually decides access, not what the gate used to assume.
              authority: authority.mode,
              tokenRequired: authority.mode === "token",
              identityRequired: authority.mode === "identity",
              identityRole: role,
              operations: Object.keys(ENGINEER_OPERATIONS),
              workspace: adapter.workspaceRoot.split(/[\\/]/).pop() ?? "",
              // Whether this runtime can establish WHO is asking. When
              // false, apply is refused outright — the client shows that
              // as a real limitation rather than discovering it on use.
              identityVerification: identityConfigured(),
              // H1.4: whether a loopback-only development identity exists here.
              // Booleans, capabilities and the flag name only — no secret, no
              // passphrase, nothing a caller could replay.
              developmentIdentity: localDevelopmentIdentityStatus(),
              workspaceRoot: adapter.workspaceRoot,
              // Live runtime facts, so the client can report REAL
              // DEVELOPMENT RUNTIME rather than assuming one exists.
              runtimeInfo: adapter.runtimeInfo(),
            });
          };

          if (authority.mode === "token") {
            const verdict = engineerAuthVerdict(req);
            if (!verdict.ok) {
              sendEngineerAuthFailure(res, verdict);
              return;
            }
            sendStatus(null);
            return;
          }

          // Identity-only: the same verification and capability check POST
          // performs, so status cannot be a softer door than the routes it
          // reports on.
          void (async () => {
            try {
              const who = await verifyIdentity(req, adapter.runtime);
              if (!who.ok || !who.identity) {
                sendJson(
                  res,
                  {
                    ok: false,
                    disabled: false,
                    tokenRequired: false,
                    identityRequired: true,
                    error: who.reason,
                  },
                  who.status || 401,
                );
                return;
              }
              if (!mayDriveEngineeringRuntime(who.identity.role)) {
                sendJson(
                  res,
                  {
                    ok: false,
                    disabled: false,
                    tokenRequired: false,
                    identityRequired: true,
                    error: "This identity does not hold the engineering capability. Nothing was read.",
                  },
                  403,
                );
                return;
              }
              sendStatus(who.identity.role ?? null);
            } catch (error) {
              sendJson(
                res,
                {
                  ok: false,
                  disabled: false,
                  tokenRequired: false,
                  identityRequired: true,
                  error: `Identity verification failed: ${error instanceof Error ? error.message : String(error)}`,
                },
                503,
              );
            }
          })();
          return;
        }
        next();
        return;
      }

      if (method !== "POST") {
        next();
        return;
      }

      /* ---- origin guard (CSRF) ---- */
      if (isCrossOrigin(req)) {
        sendJson(
          res,
          { ok: false, error: "Cross-origin engineering requests are not permitted." },
          403,
        );
        return;
      }

      /* ---- authorization gate — FAIL CLOSED, never anonymous ----
         Two authorities, and no third:
           • LELU_ENGINEER_TOKEN configured → that token is required on every
             route (status included), compared in constant time;
           • not configured, identity available (Supabase, or injected by a
             test/adapter) → a VERIFIED identity is required before any route
             runs, and the routes that act on a project re-check it;
           • neither configured → 503: there is no way to tell who is asking,
             so the runtime must expose nothing.
         There is no loopback exemption: behind a reverse proxy every request
         arrives from 127.0.0.1, so one would be a total bypass. */
      const postAuthority = engineeringAuthority();
      const tokenAuthority = postAuthority.mode === "token";
      if (tokenAuthority) {
        const authVerdict = engineerAuthVerdict(req);
        if (!authVerdict.ok) {
          sendEngineerAuthFailure(res, authVerdict);
          return;
        }
      } else if (postAuthority.mode === "disabled") {
        sendEngineerAuthFailure(res, {
          ok: false,
          status: 503,
          disabled: true,
          error:
            "The engineering runtime is disabled on this deployment: neither LELU_ENGINEER_TOKEN nor " +
            "Supabase identity is configured, so there is no way to tell who is asking.",
        });
        return;
      }

      void (async () => {
        try {
          /* No static token configured: the verified identity IS the access
             credential. Without this check an identity-capable host would
             expose command execution, source reads and apply to anyone. */
          if (!tokenAuthority) {
            const who = await verifyIdentity(req, adapter.runtime);
            if (!who.ok || !who.identity) {
              sendJson(res, { ok: false, error: who.reason }, who.status || 401);
              return;
            }
            // Verification says WHO; the role table says whether this
            // principal holds `engineering` at all. An explicit guest (or
            // an unrecognised claim) is refused here; an absent claim is a
            // member, exactly as it is everywhere else.
            if (!mayDriveEngineeringRuntime(who.identity.role)) {
              sendJson(
                res,
                { ok: false, error: "This identity does not hold the engineering capability. Nothing was run." },
                403,
              );
              return;
            }
          }
          const payload = await readJsonBody(req);

          /* ---- POST /api/engineer/autonomy — the authoritative level ----
             { action: "get" } → the verified user's server-stored level.
             { action: "set", level, confirm: true, password? } → change it;
             raising needs the password re-verified by Supabase here. */
          if (route === "/api/engineer/autonomy") {
            const who = await verifyIdentity(req, adapter.runtime);
            if (!who.ok || !who.identity) {
              sendJson(res, { ok: false, error: who.reason }, who.status);
              return;
            }
            if (!mayDriveEngineeringRuntime(who.identity.role)) {
              sendJson(res, { ok: false, error: "This identity does not hold the engineering capability." }, 403);
              return;
            }
            const action = String(payload.action ?? "get");
            if (action === "get") {
              sendJson(res, { ok: true, source: "server", ...autonomy.get(who.identity.userId), applyLevel: SERVER_APPLY_LEVEL });
              return;
            }
            if (action === "set") {
              const current = autonomy.get(who.identity.userId).level;
              const raising = Number(payload.level) > current;
              const passwordVerified = raising ? await checkPassword(who.identity.email, payload.password) : false;
              const decision = await autonomy.change({
                userId: who.identity.userId,
                by: who.identity.email ?? who.identity.userId,
                level: payload.level,
                confirm: payload.confirm,
                passwordVerified,
              });
              if (!decision.ok) {
                sendJson(res, { ok: false, error: decision.reason }, decision.status);
                return;
              }
              sendJson(res, { ok: true, source: "server", ...decision.record, applyLevel: SERVER_APPLY_LEVEL });
              return;
            }
            sendJson(res, { ok: false, error: `Unknown autonomy action: ${action}` }, 400);
            return;
          }

          /* ---- POST /api/engineer/command (whitelisted) ---- */
          if (route === "/api/engineer/command") {
            const operation = String(payload.operation ?? "");
            const rawCommand = String(payload.command ?? "");
            let command = "";
            if (operation && ENGINEER_OPERATIONS[operation]) {
              command = ENGINEER_OPERATIONS[operation];
            } else if (operation && TARGETED_OPERATIONS[operation]) {
              // A fixed command over files the caller names, each checked
              // against a strict pattern so nothing but a project-relative
              // source or test path can reach the command line.
              const files = Array.isArray(payload.files) ? (payload.files as unknown[]).map(String) : [];
              const spec = TARGETED_OPERATIONS[operation];
              const bad = files.filter((file) => !spec.pattern.test(file) || file.split("/").includes(".."));
              if (files.length === 0 || files.length > 20 || bad.length > 0) {
                sendJson(
                  res,
                  {
                    ok: false,
                    error:
                      `${operation} needs 1–20 files matching ${spec.pattern}` +
                      (bad.length ? `; refused: ${bad.join(", ")}` : "."),
                  },
                  400,
                );
                return;
              }
              command = `${spec.command} ${files.join(" ")}`;
            } else if (rawCommand && Object.values(ENGINEER_OPERATIONS).includes(rawCommand)) {
              command = rawCommand; // backward compat: exact whitelist match only
            } else {
              sendJson(
                res,
                {
                  ok: false,
                  error: `Operation not permitted. Allowed: ${Object.keys(ENGINEER_OPERATIONS).join(", ")}.`,
                },
                403,
              );
              return;
            }
            const timeoutMs = Number.isFinite(Number(payload.timeoutMs))
              ? Number(payload.timeoutMs)
              : (ENGINEER_OPERATION_TIMEOUT_MS[operation] ?? DEFAULT_TIMEOUT_MS);
            // Validation runs INSIDE the copy when one is named, so a
            // typecheck/test/build reports on the changed code rather
            // than on the untouched source project.
            const cwd = payload.workspace
              ? adapter.resolveInWorkspace(safeWorkspaceId(payload.workspace), ".")
              : undefined;
            const result = await adapter.runCommand(command, timeoutMs, cwd);
            sendJson(res, { ok: result.ok, status: result.status, stdout: result.stdout, stderr: result.stderr, durationMs: result.durationMs });
            return;
          }

          /* ---- POST /api/engineer/read (workspace-bounded) ---- */
          if (route === "/api/engineer/read") {
            const filePath = String(payload.path ?? "");
            const absolutePath = payload.workspace
              ? adapter.resolveInWorkspace(safeWorkspaceId(payload.workspace), filePath)
              : adapter.resolve(filePath);
            const content = await adapter.readFile(absolutePath);
            sendJson(res, { ok: true, path: filePath, content });
            return;
          }

          /* ---- POST /api/engineer/list (workspace-bounded) ---- */
          if (route === "/api/engineer/list") {
            const dirPath = String(payload.path ?? "");
            const absolutePath = payload.workspace
              ? adapter.resolveInWorkspace(safeWorkspaceId(payload.workspace), dirPath)
              : adapter.resolve(dirPath);
            const entries = await adapter.listDir(absolutePath);
            sendJson(res, { ok: true, path: dirPath, entries });
            return;
          }

          /* ---- POST /api/engineer/write (COPY ONLY) ---- */
          if (route === "/api/engineer/write") {
            const filePath = String(payload.path ?? "");
            const content = String(payload.content ?? "");

            // An edit NEVER touches the live project.
            //
            // Before workspaces existed this wrote straight into
            // process.cwd(), so any edit changed the running source with
            // no copy, no diff and no authorization step. Reaching the
            // real project is now exclusively the job of workspace:apply.
            if (!payload.workspace) {
              sendJson(
                res,
                {
                  ok: false,
                  error:
                    "Writes require a workspace copy. Create one with " +
                    "POST /api/engineer/workspace {action:'create'} and pass its id. " +
                    "The source project is only changed by workspace:apply.",
                },
                403,
              );
              return;
            }

            const absolutePath = adapter.resolveInWorkspace(
              safeWorkspaceId(payload.workspace),
              filePath,
            );
            await adapter.writeFile(absolutePath, content);
            sendJson(res, { ok: true, path: filePath, workspace: payload.workspace });
            return;
          }

          /* ---- POST /api/engineer/delete (COPY ONLY) ---- */
          if (route === "/api/engineer/delete") {
            if (!payload.workspace) {
              sendJson(
                res,
                { ok: false, error: "Deletes require a workspace copy; the source project is never deleted from." },
                403,
              );
              return;
            }
            const filePath = String(payload.path ?? "");
            const absolutePath = adapter.resolveInWorkspace(
              safeWorkspaceId(payload.workspace),
              filePath,
            );
            adapter.deleteFile(absolutePath);
            sendJson(res, { ok: true, path: filePath, workspace: payload.workspace });
            return;
          }

          /* ---- POST /api/engineer/workspace ---- */
          if (route === "/api/engineer/workspace") {
            const action = String(payload.action ?? "");

            if (action === "list") {
              sendJson(res, { ok: true, workspaces: adapter.listWorkspaces() });
              return;
            }

            if (action === "create") {
              const id = safeWorkspaceId(payload.workspace ?? `ws-${Date.now().toString(36)}`);
              const workspace = await adapter.createWorkspace(id);
              sendJson(res, { ok: true, workspace });
              return;
            }

            if (action === "remove") {
              const id = safeWorkspaceId(payload.workspace);
              adapter.removeWorkspace(id);
              revokeApplyGrant(id);
              sendJson(res, { ok: true, workspace: id, removed: true });
              return;
            }

            if (action === "diff") {
              const id = safeWorkspaceId(payload.workspace);
              const changes = await adapter.diffWorkspace(id, payload.includePatch === true);
              sendJson(res, { ok: true, workspace: id, changes });
              return;
            }

            if (action === "edit") {
              // H1.6: the deterministic editor. Every operation is validated,
              // matched uniquely, hashed and written atomically inside the
              // workspace; nothing here can reach the real project.
              const id = safeWorkspaceId(payload.workspace);
              const operations = Array.isArray(payload.edits) ? (payload.edits as ProjectEditOperation[]) : [];
              if (operations.length === 0) {
                sendJson(res, { ok: false, code: "empty-edit-set", error: "No edits were supplied, so nothing was changed." }, 400);
                return;
              }
              const edited = await editWorkspaceFiles(
                id,
                operations,
                (workspaceId) => path.join(adapter.sandboxRoot, workspaceId),
                // Beside the copies, never inside one: an audit file in the copy
                // would be part of the change set and could be applied.
                { auditFile: path.join(adapter.sandboxRoot, ".lelu-edit-audit.jsonl") },
              );
              sendJson(res, { ...edited }, edited.ok ? 200 : 422);
              return;
            }

            if (action === "request-apply") {
              const id = safeWorkspaceId(payload.workspace);
              // Identity FIRST: a grant is only meaningful once we know
              // who it belongs to.
              const who = await verifyIdentity(req, adapter.runtime);
              if (!who.ok || !who.identity) {
                sendJson(res, { ok: false, error: who.reason }, who.status);
                return;
              }
              const allowed = autonomyAllowsApply(who.identity.userId);
              if (!allowed.ok) {
                sendJson(res, { ok: false, error: allowed.reason, blocked: "autonomy" }, 403);
                return;
              }
              const changes = await adapter.diffWorkspace(id);
              if (changes.length === 0) {
                sendJson(res, { ok: false, error: "Nothing to apply: the workspace matches the source project." }, 400);
                return;
              }
              sendJson(res, {
                ok: true,
                workspace: id,
                changes,
                grant: issueGrant(id, who.identity.userId),
                identity: who.identity.email ?? who.identity.userId,
              });
              return;
            }

            if (action === "apply") {
              const id = safeWorkspaceId(payload.workspace);

              // THREE independent conditions, all required, all checked
              // here on the server. A client-side "authorized: true" is
              // not one of them and never reaches this code.
              const who = await verifyIdentity(req, adapter.runtime);
              if (!who.ok || !who.identity) {
                sendJson(res, { ok: false, error: who.reason }, who.status);
                return;
              }
              if (payload.confirm !== true) {
                sendJson(res, { ok: false, error: "Apply requires confirm:true." }, 403);
                return;
              }
              // Re-checked at execution time: lowering the level between
              // request-apply and apply revokes the pending grant's use.
              const allowedNow = autonomyAllowsApply(who.identity.userId);
              if (!allowedNow.ok) {
                revokeApplyGrant(id);
                sendJson(res, { ok: false, error: allowedNow.reason, blocked: "autonomy" }, 403);
                return;
              }
              const consumed = consumeGrant(
                id,
                String(payload.grant ?? ""),
                who.identity.userId,
                typeof payload.changeSetDigest === "string" ? payload.changeSetDigest : undefined,
              );
              if (!consumed.ok) {
                sendJson(
                  res,
                  {
                    ok: false,
                    error: `Apply requires a valid, unused grant from workspace:request-apply. ${consumed.reason}`,
                  },
                  403,
                );
                return;
              }
              const requested = Array.isArray(payload.paths)
                ? (payload.paths as unknown[]).map((entry) => String(entry))
                : [];
              const applied = await adapter.applyWorkspace(id, requested);
              sendJson(res, {
                ok: true,
                workspace: id,
                applied,
                appliedBy: who.identity.email ?? who.identity.userId,
              });
              return;
            }

            if (action === "rollback-apply") {
              const id = safeWorkspaceId(payload.workspace);
              // Restoring the real project is still a write to it, so it
              // carries the same identity requirement as apply itself.
              const who = await verifyIdentity(req, adapter.runtime);
              if (!who.ok || !who.identity) {
                sendJson(res, { ok: false, error: who.reason }, who.status);
                return;
              }
              if (!adapter.rollbackApply) {
                sendJson(res, { ok: false, error: "This runtime cannot roll back an apply." }, 501);
                return;
              }
              const restored = await adapter.rollbackApply(id);
              sendJson(res, {
                ok: true,
                workspace: id,
                restored,
                rolledBackBy: who.identity.email ?? who.identity.userId,
              });
              return;
            }

            sendJson(res, { ok: false, error: `Unknown workspace action: ${action}` }, 400);
            return;
          }

          /* ---- POST /api/engineer/git ----
             Read actions describe the real repository. Write actions
             (commit, push) reach the outside world and therefore carry
             the same identity requirement as apply. */
          if (route === "/api/engineer/git") {
            const action = String(payload.action ?? "");

            if (action === "status") {
              const porcelain = await adapter.git(["status", "--porcelain=v1", "--branch"]);
              const head = await adapter.git(["rev-parse", "--abbrev-ref", "HEAD"]);
              sendJson(res, {
                ok: porcelain.ok,
                branch: head.stdout.trim(),
                status: porcelain.stdout,
                error: porcelain.ok ? undefined : porcelain.stderr,
              });
              return;
            }

            if (action === "diff") {
              // --stat by default; the full patch on request. Staged and
              // unstaged both, so nothing already added is invisible.
              const staged = payload.staged === true;
              const args = ["diff", ...(staged ? ["--cached"] : []), ...(payload.full === true ? [] : ["--stat"])];
              const result = await adapter.git(args);
              sendJson(res, { ok: result.ok, diff: result.stdout, error: result.ok ? undefined : result.stderr });
              return;
            }

            if (action === "log") {
              const count = Math.min(Math.max(Number(payload.count ?? 5) || 5, 1), 50);
              const result = await adapter.git(["log", `-${count}`, "--oneline", "--no-decorate"]);
              sendJson(res, { ok: result.ok, log: result.stdout, error: result.ok ? undefined : result.stderr });
              return;
            }

            if (action === "commit") {
              const who = await verifyIdentity(req, adapter.runtime);
              if (!who.ok || !who.identity) {
                sendJson(res, { ok: false, error: who.reason }, who.status);
                return;
              }
              if (payload.confirm !== true) {
                sendJson(res, { ok: false, error: "Commit requires confirm:true." }, 403);
                return;
              }
              const message = String(payload.message ?? "").trim();
              if (!message) {
                sendJson(res, { ok: false, error: "Commit requires a message." }, 400);
                return;
              }
              const paths = Array.isArray(payload.paths)
                ? (payload.paths as unknown[]).map((entry) => String(entry)).filter(Boolean)
                : [];
              if (paths.length === 0) {
                // NEVER `git add -A`. A commit stages exactly the files
                // the apply reported, so unrelated working-tree changes
                // are never swept into LÉLU's commit.
                sendJson(
                  res,
                  { ok: false, error: "Commit requires an explicit list of paths; staging everything is not permitted." },
                  400,
                );
                return;
              }

              // Reject anything that escapes the project before staging.
              for (const candidate of paths) {
                adapter.resolve(candidate);
              }

              const added = await adapter.git(["add", "--", ...paths]);
              if (!added.ok) {
                sendJson(res, { ok: false, error: `git add failed: ${added.stderr || added.stdout}` }, 500);
                return;
              }

              // Attribute the authorization in the commit itself.
              const body = `${message}\n\nAuthorized-By: ${who.identity.email ?? who.identity.userId}`;
              const committed = await adapter.git(["commit", "-m", body, "--", ...paths]);
              const head = await adapter.git(["rev-parse", "HEAD"]);
              const show = await adapter.git(["show", "--stat", "--oneline", "HEAD"]);

              sendJson(res, {
                ok: committed.ok,
                commit: committed.ok ? head.stdout.trim() : null,
                // The REAL git output, so a caller can never report a
                // commit that did not happen.
                output: `${committed.stdout}\n${committed.stderr}`.trim(),
                show: committed.ok ? show.stdout : "",
                authorizedBy: who.identity.email ?? who.identity.userId,
                error: committed.ok ? undefined : committed.stderr || committed.stdout,
              });
              return;
            }

            if (action === "push") {
              const who = await verifyIdentity(req, adapter.runtime);
              if (!who.ok || !who.identity) {
                sendJson(res, { ok: false, error: who.reason }, who.status);
                return;
              }
              // Pushing publishes work outside this machine, so it needs
              // deliberate configuration as well as authorization —
              // being signed in is not on its own a reason to publish.
              if (typeof process === "undefined" || process.env.LELU_ALLOW_PUSH !== "1") {
                sendJson(
                  res,
                  {
                    ok: false,
                    error:
                      "Pushing is not enabled on this runtime (LELU_ALLOW_PUSH is not set). " +
                      "The commit is local; nothing was published.",
                  },
                  403,
                );
                return;
              }
              if (payload.confirm !== true) {
                sendJson(res, { ok: false, error: "Push requires confirm:true." }, 403);
                return;
              }
              const branchResult = await adapter.git(["rev-parse", "--abbrev-ref", "HEAD"]);
              const branch = branchResult.stdout.trim();
              const pushed = await adapter.git(["push", "origin", branch], 120_000);
              sendJson(res, {
                ok: pushed.ok,
                branch,
                output: `${pushed.stdout}\n${pushed.stderr}`.trim(),
                pushedBy: who.identity.email ?? who.identity.userId,
                error: pushed.ok ? undefined : pushed.stderr || pushed.stdout,
              });
              return;
            }

            sendJson(res, { ok: false, error: `Unknown git action: ${action}` }, 400);
            return;
          }

          next();
        } catch (error) {
          const status = error instanceof WorkspaceBoundaryError ? 403 : 500;
          sendJson(
            res,
            { ok: false, error: error instanceof Error ? error.message : String(error) },
            status,
          );
        }
      })();
    };
  }

  return {
    attach(middlewares) {
      for (const route of ROUTES) {
        middlewares.use(route, handleRoute(route));
      }
    },
  };
}

/* ------------------------------------------------------------------ */
/* Vite plugin wrapper                                                  */
/* ------------------------------------------------------------------ */

export function engineerApiPlugin(adapter: EngineerAdapter): {
  name: string;
  configureServer: (server: { middlewares: { use: (path: string, handler: Handler) => void } }) => void;
  configurePreviewServer: (server: { middlewares: { use: (path: string, handler: Handler) => void } }) => void;
} {
  const api = createEngineerApi(adapter);
  return {
    name: "engineer-api",
    configureServer(server) {
      api.attach(server.middlewares);
    },
    configurePreviewServer(server) {
      api.attach(server.middlewares);
    },
  };
}
