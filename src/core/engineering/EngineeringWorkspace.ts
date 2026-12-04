/**
 * ==========================================================
 * LÉLU
 * ENGINEERING WORKSPACE — isolated copies of the real project
 *
 * The client half of the workspace endpoints on the engineering
 * runtime. Every method here performs a real operation against a
 * real directory on disk; none of them reports an outcome it did
 * not receive from the server.
 *
 * The lifecycle state is DERIVED from what the backend actually
 * returned — a copy exists because the server said it created one
 * and listing it finds files, validation passed because a command
 * exited zero. Nothing here infers state from conversation.
 *
 * Credentials are not handled a second time: the base URL and the
 * runtime token come from SourceAccess, which already owns them.
 * ==========================================================
 */

import SourceAccess from "../selfdev/SourceAccess";
import AgentEventBus from "../agent/AgentEvents";
import EngineeringAuthorization from "./EngineeringAuthorization";
import SupabasePersistence from "../persistence/SupabasePersistence";
import type { ProjectEditOperation, ProjectEditResult } from "./ProjectEdit";

export type WorkspacePhase =
  | "no-runtime"
  | "not-copied"
  | "copied"
  | "inspected"
  | "modified"
  | "validating"
  | "validation-failed"
  | "validation-passed"
  | "awaiting-authorization"
  | "authorized"
  | "applied"
  | "post-apply-failed"
  | "rolled-back"
  | "committed"
  | "failed";

export interface WorkspaceChange {
  path: string;
  status: "added" | "modified" | "deleted";
  addedLines: number;
  removedLines: number;
  /** The actual changed lines, when the diff was asked for with a patch. */
  patch?: string;
  /** Binary: counted, never shown as text. */
  binary?: boolean;
  /** Also changed in the real project since the copy was made: applying it is refused. */
  realChangedSince?: boolean;
}

export interface WorkspaceRecord {
  id: string;
  root: string;
  createdAt: number;
  fileCount: number;
}

/** What her context says when this session has not made a copy itself. */
export function describeEarlierCopies(copies: readonly WorkspaceRecord[]): string {
  if (copies.length === 0) return "No project copy exists in the engineering sandbox.";
  const listed = [...copies]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 8)
    .map((copy) => `"${copy.id}" (${copy.fileCount} files)`)
    .join(", ");
  return (
    `No copy has been made in this session, but the sandbox already holds ${copies.length} from earlier: ${listed}. ` +
    "They are still on disk with any edits made in them; use one by passing its id to the project tools. " +
    "project_copy with an existing id replaces that copy's contents with the real project."
  );
}

export interface WorkspaceState {
  phase: WorkspacePhase;
  workspaceId: string | null;
  fileCount: number;
  filesRead: number;
  filesChanged: number;
  changes: WorkspaceChange[];
  lastValidation: {
    operation: string;
    ok: boolean;
    exitCode: number;
    durationMs: number;
    /** Trimmed output — never a summary written by the model. */
    output: string;
  } | null;
  appliedPaths: string[];
  /** Validation of the REAL project after an apply, never assumed. */
  postApply: { ok: boolean; exitCode: number; output: string } | null;
  /** Real git result, read from git itself. */
  lastCommit: { sha: string; authorizedBy: string } | null;
  lastError: string | null;
  updatedAt: number;
}

type Listener = (state: WorkspaceState) => void;

const MAX_OUTPUT_CHARS = 6000;

export default class EngineeringWorkspace {
  private static instance: EngineeringWorkspace | null = null;

  private readonly source = SourceAccess.getInstance();
  private readonly events = AgentEventBus.getInstance();
  private listeners = new Set<Listener>();

  private state: WorkspaceState = {
    phase: "not-copied",
    workspaceId: null,
    fileCount: 0,
    filesRead: 0,
    filesChanged: 0,
    changes: [],
    lastValidation: null,
    appliedPaths: [],
    postApply: null,
    lastCommit: null,
    lastError: null,
    updatedAt: 0,
  };

  /**
   * Copies already in the sandbox on the server — from earlier sessions of
   * the app, which this object (it starts empty on every page load) never
   * made. Measured in self-improvement run 26: her copy with three edits was
   * on disk, her context said "No project copy exists", and, told not to
   * replace it, she could not continue. Refreshed with each runtime probe.
   */
  private knownCopies: WorkspaceRecord[] = [];

  private constructor() {}

  public static getInstance(): EngineeringWorkspace {
    if (!EngineeringWorkspace.instance) {
      EngineeringWorkspace.instance = new EngineeringWorkspace();
    }
    return EngineeringWorkspace.instance;
  }

  public getState(): WorkspaceState {
    return { ...this.state, changes: [...this.state.changes] };
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => this.listeners.delete(listener);
  }

  private update(patch: Partial<WorkspaceState>): void {
    this.state = { ...this.state, ...patch, updatedAt: Date.now() };
    for (const listener of this.listeners) {
      try {
        listener(this.getState());
      } catch {
        /* a listener must never break the workspace */
      }
    }
  }

  /* ---------------------------- transport ---------------------------- */

  /**
   * The current Supabase access token, or "".
   *
   * Sent as a bearer credential ONLY on the two routes that reach the
   * real project, so the server can establish identity itself. It is
   * never logged, never put in a prompt, and never included in a tool
   * result — the model sees the outcome of an apply, not the token that
   * authorized it.
   */
  private accessToken(): string {
    try {
      const auth = SupabasePersistence.getInstance().getAuthState();
      return auth.session?.access_token ?? "";
    } catch {
      return "";
    }
  }

  /**
   * Record a milestone against the authenticated user.
   *
   * Fire-and-forget and contained: engineering must never stall or fail
   * because cloud persistence is unavailable. With no session there is
   * no identity to attribute the row to and nothing is written — the
   * work still happens, it is just not durable.
   */
  private record(eventType: string, payload: Record<string, unknown>): void {
    void SupabasePersistence.getInstance()
      .persistEngineeringEvent(eventType, this.state.workspaceId ?? "unassigned", payload)
      .catch(() => false);
  }

  private async post(
    route: string,
    body: Record<string, unknown>,
    options: { withIdentity?: boolean } = {},
  ): Promise<Record<string, unknown>> {
    const headers = { ...this.source.headers() } as Record<string, string>;
    if (options.withIdentity) {
      const token = this.accessToken();
      if (token) headers["authorization"] = `Bearer ${token}`;
    }
    const response = await fetch(this.source.url(route), {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    const text = await response.text();
    let data: Record<string, unknown> = {};
    try {
      data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      data = { ok: false, error: text.slice(0, 400) || `HTTP ${response.status}` };
    }
    if (!response.ok && data.ok !== false) {
      data.ok = false;
      data.error = data.error ?? `HTTP ${response.status}`;
    }
    return data;
  }

  /**
   * One call to an engineering-runtime route — same runtime source and
   * token as every operation below (search, preview, capture use it).
   */
  public async callRuntime(route: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.post(route, body);
  }

  /**
   * The signed-in user's SERVER-stored autonomy (plugins/serverAutonomy.ts),
   * sent with the session token. Used by AutonomyGate; never by a tool.
   */
  public async autonomyRequest(body: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.post("/api/engineer/autonomy", body, { withIdentity: true });
  }

  /* ---------------------------- operations ---------------------------- */

  /** Create a REAL copy of the project. Returns the server's own record. */
  public async createCopy(workspaceId?: string): Promise<
    { ok: true; workspace: WorkspaceRecord } | { ok: false; error: string }
  > {
    const id = workspaceId ?? `ws-${Date.now().toString(36)}`;
    const data = await this.post("/api/engineer/workspace", { action: "create", workspace: id });
    if (data.ok !== true) {
      const error = String(data.error ?? "The runtime did not create a workspace.");
      this.update({ phase: "failed", lastError: error });
      return { ok: false, error };
    }
    const workspace = data.workspace as WorkspaceRecord;
    this.record("workspace_created", { workspaceId: workspace.id, fileCount: workspace.fileCount });
    this.update({
      phase: "copied",
      workspaceId: workspace.id,
      fileCount: workspace.fileCount,
      filesRead: 0,
      filesChanged: 0,
      changes: [],
      lastValidation: null,
      appliedPaths: [],
      postApply: null,
      lastCommit: null,
      lastError: null,
    });
    return { ok: true, workspace };
  }

  public async listWorkspaces(): Promise<WorkspaceRecord[]> {
    const data = await this.post("/api/engineer/workspace", { action: "list" });
    return Array.isArray(data.workspaces) ? (data.workspaces as WorkspaceRecord[]) : [];
  }

  public async remove(workspaceId: string): Promise<boolean> {
    const data = await this.post("/api/engineer/workspace", { action: "remove", workspace: workspaceId });
    if (data.ok === true && this.state.workspaceId === workspaceId) {
      this.update({ phase: "not-copied", workspaceId: null, fileCount: 0, changes: [] });
    }
    return data.ok === true;
  }

  public async listDir(workspaceId: string, path = "."): Promise<
    { ok: true; entries: Array<{ name: string; path: string; type: string; size?: number }> }
    | { ok: false; error: string }
  > {
    const data = await this.post("/api/engineer/list", { workspace: workspaceId, path });
    if (data.ok !== true) return { ok: false, error: String(data.error ?? "list failed") };
    if (this.state.phase === "copied") this.update({ phase: "inspected" });
    return { ok: true, entries: (data.entries ?? []) as Array<{ name: string; path: string; type: string; size?: number }> };
  }

  public async readFile(workspaceId: string, path: string): Promise<
    { ok: true; content: string } | { ok: false; error: string }
  > {
    const data = await this.post("/api/engineer/read", { workspace: workspaceId, path });
    if (data.ok !== true) return { ok: false, error: String(data.error ?? "read failed") };
    this.update({
      filesRead: this.state.filesRead + 1,
      ...(this.state.phase === "copied" ? { phase: "inspected" as const } : {}),
    });
    return { ok: true, content: String(data.content ?? "") };
  }

  public async writeFile(workspaceId: string, path: string, content: string): Promise<
    { ok: true } | { ok: false; error: string }
  > {
    const data = await this.post("/api/engineer/write", { workspace: workspaceId, path, content });
    if (data.ok !== true) return { ok: false, error: String(data.error ?? "write failed") };
    // filesChanged comes from the real diff, not from counting writes:
    // writing a file back to its original content changes nothing.
    await this.refreshChanges(workspaceId);
    this.update({ phase: "modified" });
    return { ok: true };
  }

  public async deleteFile(workspaceId: string, path: string): Promise<
    { ok: true } | { ok: false; error: string }
  > {
    const data = await this.post("/api/engineer/delete", { workspace: workspaceId, path });
    if (data.ok !== true) return { ok: false, error: String(data.error ?? "delete failed") };
    await this.refreshChanges(workspaceId);
    this.update({ phase: "modified" });
    return { ok: true };
  }

  /**
   * Apply a typed edit set through the deterministic editor (H1.6).
   *
   * The server validates, matches, hashes, writes atomically and reads back;
   * this method reports exactly what it returned. Nothing is applied to the
   * real project, and the state's changes come from the real diff afterwards.
   */
  public async edit(
    workspaceId: string,
    operations: ProjectEditOperation[],
  ): Promise<ProjectEditResult & { workspace: string }> {
    const data = (await this.post("/api/engineer/workspace", {
      action: "edit",
      workspace: workspaceId,
      edits: operations,
    })) as unknown as ProjectEditResult & { workspace?: string; error?: string };

    if (data.ok === true) {
      await this.refreshChanges(workspaceId);
      this.update({ phase: "modified", lastError: null });
    } else if (data.ok === false) {
      this.update({ lastError: String(data.error ?? "The edit was refused.") });
    }
    return { ...data, workspace: data.workspace ?? workspaceId };
  }

  /** Run a whitelisted validation command INSIDE the copy. */
  public async validate(
    workspaceId: string,
    operation: "typecheck" | "test" | "build" | "inspect",
  ): Promise<
    { ok: boolean; exitCode: number; output: string; durationMs: number } | { ok: false; error: string }
  > {
    this.update({ phase: "validating" });
    // No timeout from here: the runtime knows how long each operation
    // needs (the test suite takes minutes; a fixed 3 minutes cut it off).
    const data = await this.post("/api/engineer/command", {
      workspace: workspaceId,
      operation,
    });

    if (typeof data.status !== "number") {
      const error = String(data.error ?? "The runtime did not run the command.");
      this.update({ phase: "failed", lastError: error });
      return { ok: false, error };
    }

    const stdout = String(data.stdout ?? "");
    const stderr = String(data.stderr ?? "");
    const combined = `${stdout}\n${stderr}`.trim();
    const output = combined.length > MAX_OUTPUT_CHARS
      ? `${combined.slice(0, MAX_OUTPUT_CHARS)}\n…[truncated]`
      : combined;
    const ok = data.ok === true;

    this.record("validated", {
      workspaceId,
      operation,
      ok,
      exitCode: Number(data.status),
      durationMs: Number(data.durationMs ?? 0),
    });
    this.update({
      phase: ok ? "validation-passed" : "validation-failed",
      lastValidation: {
        operation,
        ok,
        exitCode: Number(data.status),
        durationMs: Number(data.durationMs ?? 0),
        output,
      },
      lastError: ok ? null : `${operation} exited ${Number(data.status)}`,
    });

    return { ok, exitCode: Number(data.status), output, durationMs: Number(data.durationMs ?? 0) };
  }

  /**
   * A whitelisted check over named files: "syntax-files" parses changed
   * sources, "test-files" runs the relevant test files. Inside the copy
   * when a workspace is given, against the real project otherwise.
   */
  public async checkFiles(
    workspaceId: string | null,
    operation: "syntax-files" | "test-files",
    files: string[],
  ): Promise<{ ok: boolean; exitCode: number; output: string; durationMs: number } | { ok: false; error: string }> {
    const data = await this.post("/api/engineer/command", {
      ...(workspaceId ? { workspace: workspaceId } : {}),
      operation,
      files,
      timeoutMs: 240_000,
    });
    if (typeof data.status !== "number") {
      return { ok: false, error: String(data.error ?? `The runtime did not run ${operation}.`) };
    }
    const combined = `${String(data.stdout ?? "")}\n${String(data.stderr ?? "")}`.trim();
    return {
      ok: data.ok === true,
      exitCode: Number(data.status),
      // Keep the END: node:test and the parser print their summary last.
      output: combined.length > MAX_OUTPUT_CHARS ? `…[truncated]\n${combined.slice(-MAX_OUTPUT_CHARS)}` : combined,
      durationMs: Number(data.durationMs ?? 0),
    };
  }

  /** Put back what the last apply of this workspace overwrote in the real project. */
  public async rollbackApply(workspaceId: string): Promise<
    { ok: true; restored: string[] } | { ok: false; error: string }
  > {
    const data = await this.post(
      "/api/engineer/workspace",
      { action: "rollback-apply", workspace: workspaceId },
      { withIdentity: true },
    );
    if (data.ok !== true) return { ok: false, error: String(data.error ?? "rollback failed") };
    const restored = (data.restored ?? []) as string[];
    this.record("rolled_back", { workspaceId, restored });
    this.update({ phase: "rolled-back", appliedPaths: [] });
    return { ok: true, restored };
  }

  /** The REAL difference between the copy and the source project. */
  public async diff(workspaceId: string, includePatch = false): Promise<WorkspaceChange[]> {
    return this.refreshChanges(workspaceId, includePatch);
  }

  private async refreshChanges(
    workspaceId: string,
    includePatch = false,
  ): Promise<WorkspaceChange[]> {
    const data = await this.post("/api/engineer/workspace", {
      action: "diff",
      workspace: workspaceId,
      includePatch,
    });
    const changes = Array.isArray(data.changes) ? (data.changes as WorkspaceChange[]) : [];
    this.update({ changes, filesChanged: changes.length });
    return changes;
  }

  /**
   * Prepare an apply: report exactly what would change and take the
   * server's single-use grant. This does NOT change the real project,
   * and holding the grant is not authorization — see apply().
   */
  public async requestApply(workspaceId: string): Promise<
    { ok: true; changes: WorkspaceChange[]; grant: string } | { ok: false; error: string }
  > {
    const data = await this.post(
      "/api/engineer/workspace",
      { action: "request-apply", workspace: workspaceId },
      { withIdentity: true },
    );
    if (data.ok !== true) return { ok: false, error: String(data.error ?? "request-apply failed") };
    const changes = (data.changes ?? []) as WorkspaceChange[];
    this.update({ phase: "awaiting-authorization", changes, filesChanged: changes.length });
    return { ok: true, changes, grant: String(data.grant ?? "") };
  }

  /**
   * Apply the change set to the REAL project.
   *
   * Requires a live human authorization for this workspace. The check
   * happens here as well as in the tool layer, because a grant can
   * lapse (sign-out, lowered autonomy) between being offered and being
   * used, and the last moment before writing is the one that matters.
   */
  public async apply(workspaceId: string): Promise<
    | { ok: true; applied: string[]; authorizedBy: string }
    | { ok: false; error: string; rolledBack?: boolean; applied?: string[] }
  > {
    const authorization = EngineeringAuthorization.getInstance();
    const grantHeld = authorization.authorizationFor(workspaceId);
    if (!grantHeld) {
      const error =
        `Not applied: no live authorization for workspace "${workspaceId}". ` +
        authorization.preflight().reason;
      this.update({ phase: "awaiting-authorization", lastError: error });
      return { ok: false, error };
    }

    const prepared = await this.requestApply(workspaceId);
    if (!prepared.ok) return prepared;

    const data = await this.post(
      "/api/engineer/workspace",
      {
        action: "apply",
        workspace: workspaceId,
        confirm: true,
        grant: prepared.grant,
        paths: grantHeld.paths,
      },
      { withIdentity: true },
    );

    if (data.ok !== true) {
      const error = String(data.error ?? "apply failed");
      this.update({ phase: "failed", lastError: error });
      return { ok: false, error };
    }

    const applied = (data.applied ?? []) as string[];
    // The audit record of a change reaching the real project: who
    // authorized it, and exactly which files were written.
    this.record("applied", {
      workspaceId,
      applied,
      authorizedBy: grantHeld.grantedBy,
      appliedBy: String(data.appliedBy ?? grantHeld.grantedBy),
    });
    authorization.consume(workspaceId);
    this.update({ phase: "applied", appliedPaths: applied, postApply: null, lastError: null });

    // VERIFY THE REAL PROJECT, do not assume it.
    //
    // A change validated in the copy is not the same claim as a project
    // that is still sound after the change landed: the copy could have
    // drifted from the source, or the apply could have written a subset.
    // So the real project is typechecked here, and the measured result
    // is what the phase reflects.
    const verified = await this.post("/api/engineer/command", {
      operation: "typecheck",
      timeoutMs: 180_000,
    });
    if (typeof verified.status === "number") {
      const output = `${String(verified.stdout ?? "")}\n${String(verified.stderr ?? "")}`.trim();
      const postApply = {
        ok: verified.ok === true,
        exitCode: Number(verified.status),
        output: output.length > MAX_OUTPUT_CHARS ? `${output.slice(0, MAX_OUTPUT_CHARS)}…[truncated]` : output,
      };
      this.record("post_apply_validated", { workspaceId, ...postApply, output: undefined });
      this.update({
        postApply,
        phase: postApply.ok ? "applied" : "post-apply-failed",
        lastError: postApply.ok ? null : `Post-apply typecheck exited ${postApply.exitCode}`,
      });
      // A project that no longer typechecks is not left that way: the
      // files this apply wrote are restored from the server's backup.
      if (!postApply.ok) {
        const rolledBack = await this.rollbackApply(workspaceId);
        return {
          ok: false,
          error:
            `Applied, but the real project failed its typecheck (exit ${postApply.exitCode}); ` +
            (rolledBack.ok
              ? `rolled back ${rolledBack.restored.length} file(s): ${rolledBack.restored.join(", ")}.`
              : `ROLLBACK FAILED: ${rolledBack.error}`),
          rolledBack: rolledBack.ok,
          applied,
        };
      }
    }

    // An audit record on the existing event bus: who authorized it, and
    // exactly which files reach the real project.
    this.events.emit({
      type: "tool_result",
      taskId: `engineering-apply-${Date.now()}`,
      tool: "workspace.apply",
      result:
        `Applied ${applied.length} file(s) to the real project, authorized by ` +
        `${grantHeld.grantedBy}: ${applied.join(", ")}`,
      results: [],
      status: "complete",
    });

    return { ok: true, applied, authorizedBy: grantHeld.grantedBy };
  }

  /**
   * Mark the project.* tools available or unavailable from the REAL
   * runtime probe.
   *
   * They are registered as unavailable, because they only work where a
   * development runtime is actually serving /api/engineer. A static
   * deployment has no such runtime, and offering the model tools that
   * cannot run is exactly what produces a claimed action that never
   * happened — so availability is a measured fact, refreshed here.
   */
  /**
   * Is a development runtime actually serving /api/engineer right now?
   *
   * This used to write the project.* availability flags into
   * ToolRegistry itself, which made two independent writers of the same
   * facts: ToolRegistry.refreshAvailability() owned workspace.* and
   * github.*, this owned project.*, and neither knew about the other. So
   * the registry's answer depended on which had run last, and a tool
   * could be offered that the runtime could not execute — or be
   * executable and never offered.
   *
   * It is a probe now. ToolRegistry.refreshAvailability() asks it and is
   * the single writer. The workspace phase is still updated here,
   * because that is this object's own state.
   */
  public async runtimeReachable(): Promise<boolean> {
    let reachable = false;
    try {
      const status = await this.source.status();
      reachable = status.reachable === true;
    } catch {
      reachable = false;
    }
    if (!reachable && this.state.phase !== "no-runtime") {
      this.update({ phase: "no-runtime" });
    } else if (reachable && this.state.phase === "no-runtime") {
      this.update({ phase: "not-copied" });
    }
    if (reachable) {
      this.knownCopies = await this.listWorkspaces().catch(() => this.knownCopies);
    }
    return reachable;
  }

  /**
   * Kept for the existing callers, and now one line: availability is the
   * registry's to decide, from the probe above.
   */
  public async syncToolAvailability(): Promise<boolean> {
    const { default: ToolRegistry } = await import("../tools/ToolRegistry");
    await ToolRegistry.getInstance().refreshAvailability();
    return this.state.phase !== "no-runtime";
  }

  /* ------------------------------ git ------------------------------ */

  /** Real `git status` of the actual project. */
  public async gitStatus(): Promise<{ ok: boolean; branch: string; status: string; error?: string }> {
    const data = await this.post("/api/engineer/git", { action: "status" });
    return {
      ok: data.ok === true,
      branch: String(data.branch ?? ""),
      status: String(data.status ?? ""),
      error: data.error ? String(data.error) : undefined,
    };
  }

  public async gitDiff(full = false): Promise<string> {
    const data = await this.post("/api/engineer/git", { action: "diff", full });
    return String(data.diff ?? "");
  }

  public async gitLog(count = 5): Promise<string> {
    const data = await this.post("/api/engineer/git", { action: "log", count });
    return String(data.log ?? "");
  }

  /**
   * Commit the applied files.
   *
   * Only the paths an apply actually wrote are staged, and the server
   * refuses to stage anything else — so an unrelated working-tree
   * change can never be swept into LÉLU's commit. Identity is verified
   * server-side, exactly as for apply.
   */
  public async gitCommit(message: string): Promise<
    { ok: true; sha: string; show: string; authorizedBy: string } | { ok: false; error: string }
  > {
    const paths = this.state.appliedPaths;
    if (paths.length === 0) {
      return { ok: false, error: "Nothing to commit: no files have been applied to the real project." };
    }
    if (this.state.postApply && !this.state.postApply.ok) {
      // Committing a change whose own post-apply validation failed is
      // how a broken commit reaches a branch.
      return {
        ok: false,
        error:
          `Not committing: post-apply validation failed (exit ${this.state.postApply.exitCode}). ` +
          `Fix the project first.`,
      };
    }

    const data = await this.post(
      "/api/engineer/git",
      { action: "commit", confirm: true, message, paths },
      { withIdentity: true },
    );

    if (data.ok !== true || !data.commit) {
      const error = String(data.error ?? data.output ?? "git commit failed");
      this.update({ lastError: error });
      return { ok: false, error };
    }

    const sha = String(data.commit);
    const authorizedBy = String(data.authorizedBy ?? "");
    this.record("committed", { sha, paths, authorizedBy });
    this.update({ phase: "committed", lastCommit: { sha, authorizedBy }, lastError: null });
    return { ok: true, sha, show: String(data.show ?? ""), authorizedBy };
  }

  /** Push, only where the runtime is configured to allow publishing. */
  public async gitPush(): Promise<{ ok: boolean; output: string; error?: string }> {
    const data = await this.post(
      "/api/engineer/git",
      { action: "push", confirm: true },
      { withIdentity: true },
    );
    const ok = data.ok === true;
    this.record("pushed", { ok, branch: String(data.branch ?? "") });
    return { ok, output: String(data.output ?? ""), error: data.error ? String(data.error) : undefined };
  }

  /**
   * Why the runtime is not reachable, in the runtime's own words.
   *
   * "No development runtime is serving /api/engineer here" was printed for
   * two different facts: nothing is serving the route, and the route IS
   * served but refuses to work (the fail-closed 503 when
   * LELU_ENGINEER_TOKEN is unset). The status carries the server's own
   * explanation now, so a caller can say which one it is instead of sending
   * the operator to start a server that is already running.
   */
  public async runtimeReason(): Promise<string | null> {
    try {
      const status = await this.source.status();
      if (status.reachable) return null;
      return status.error ?? "the engineering runtime did not answer";
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  }

  /** A short, factual description of the real state, for cognition. */
  public describe(): string {
    const state = this.state;
    if (state.phase === "no-runtime") {
      const reason = this.source.cached()?.error;
      return reason
        ? `No engineering runtime is reachable (${reason}) — the project.* tools are unavailable.`
        : "No engineering runtime is reachable — the project.* tools are unavailable.";
    }
    if (!state.workspaceId) return describeEarlierCopies(this.knownCopies);
    const parts = [
      `Workspace "${state.workspaceId}" holds a copy of ${state.fileCount} file(s).`,
      `Phase: ${state.phase}.`,
      `${state.filesRead} file(s) read, ${state.filesChanged} changed.`,
    ];
    if (state.lastValidation) {
      parts.push(
        `Last validation: ${state.lastValidation.operation} exited ` +
          `${state.lastValidation.exitCode} (${state.lastValidation.ok ? "passed" : "FAILED"}).`,
      );
    }
    if (state.appliedPaths.length > 0) {
      parts.push(`Applied to the real project: ${state.appliedPaths.join(", ")}.`);
    }
    if (state.postApply) {
      parts.push(
        `Post-apply validation of the real project: exit ${state.postApply.exitCode} ` +
          `(${state.postApply.ok ? "passed" : "FAILED"}).`,
      );
    }
    if (state.lastCommit) {
      parts.push(
        `Committed ${state.lastCommit.sha.slice(0, 8)}, authorized by ${state.lastCommit.authorizedBy}.`,
      );
    }
    if (state.lastError) parts.push(`Last error: ${state.lastError}`);
    return parts.join(" ");
  }
}
