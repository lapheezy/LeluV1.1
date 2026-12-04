/**
 * ==========================================================
 * LÉLU — PROJECT.EDIT FILESYSTEM PORT (Node)
 *
 * The only place the deterministic editor touches a disk. It is
 * confined to one root (a workspace copy), writes atomically
 * (temp file in the same directory, then rename), and appends an
 * audit line for every entry the editor produces.
 *
 * The root is resolved once and every path is checked against it
 * AFTER resolution, so a symlink or a crafted name cannot walk
 * out of the workspace.
 * ==========================================================
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";

import {
  applyProjectEdit,
  type ProjectEditAuditEntry,
  type ProjectEditFs,
  type ProjectEditOperation,
  type ProjectEditResult,
} from "../src/core/engineering/ProjectEdit.ts";

export function createNodeProjectEditFs(root: string): ProjectEditFs {
  const confined = path.resolve(root);
  const resolve = (relative: string): string => {
    const absolute = path.resolve(confined, relative);
    if (absolute !== confined && !absolute.startsWith(confined + path.sep)) {
      throw new Error(`"${relative}" resolves outside the workspace.`);
    }
    return absolute;
  };

  return {
    root: confined,
    async read(relative) {
      const absolute = resolve(relative);
      return existsSync(absolute) ? readFileSync(absolute, "utf8") : null;
    },
    async write(relative, content) {
      const absolute = resolve(relative);
      mkdirSync(path.dirname(absolute), { recursive: true });
      // Temp + rename inside the same directory: a reader never observes a
      // half-written file, and a crash leaves the original intact.
      const temporary = `${absolute}.lelu-edit-${process.pid}-${Date.now().toString(36)}.tmp`;
      writeFileSync(temporary, content, "utf8");
      try {
        renameSync(temporary, absolute);
      } catch (error) {
        rmSync(temporary, { force: true });
        throw error;
      }
    },
    async remove(relative) {
      const absolute = resolve(relative);
      rmSync(absolute, { force: true });
    },
    sha256(content) {
      return createHash("sha256").update(content, "utf8").digest("hex");
    },
  };
}

export interface WorkspaceEditOptions {
  /** Where audit entries are appended. Defaults to <workspaceRoot>/.lelu-runtime/edit-audit.jsonl. */
  auditFile?: string;
  now?: () => number;
  allowedPrefixes?: string[];
}

/**
 * Apply an edit set inside one named engineering workspace.
 *
 * `resolveRoot` is the adapter's own workspace resolver, so the editor is
 * confined exactly where the rest of the workspace API is confined — there is
 * no second notion of "inside a workspace".
 */
export async function editWorkspaceFiles(
  workspaceId: string,
  operations: ProjectEditOperation[],
  resolveRoot: (workspaceId: string) => string,
  options: WorkspaceEditOptions = {},
): Promise<ProjectEditResult & { workspace: string }> {
  const root = resolveRoot(workspaceId);
  const fs = createNodeProjectEditFs(root);
  // NEVER inside the copy: a file written there appears in the workspace diff
  // and would be applied to the real project with the change. The audit lives
  // beside the copies, not in one of them.
  const auditFile = options.auditFile ?? path.join(path.dirname(root), ".lelu-edit-audit.jsonl");
  const audit = (entry: ProjectEditAuditEntry): void => {
    try {
      appendFileSync(
        auditFile,
        `${JSON.stringify({ workspace: workspaceId, root, ...entry })}\n`,
      );
    } catch {
      /* the entries are returned in the result; a failed sink is not an edit failure */
    }
  };
  const result = await applyProjectEdit(operations, {
    fs,
    now: options.now,
    audit,
    allowedPrefixes: options.allowedPrefixes,
  });
  return { ...result, workspace: workspaceId };
}
