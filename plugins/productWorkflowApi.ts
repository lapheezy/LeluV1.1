/**
 * ==========================================================
 * LÉLU — PRODUCT VARIANT FILE BRIDGE (dev / standalone runtime)
 * ==========================================================
 *
 * Product variation engines run in the browser too. They compute the files
 * locally, then ask this small route to read a parent variant or write the
 * five real artefact files inside `<workspace>/artifacts/`. Nothing outside
 * `artifacts/` is readable or writable, and every path is checked before the
 * first write.
 * ==========================================================
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";

type Next = () => void;

function sendJson(res: ServerResponse, body: Record<string, unknown>, status = 200): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > 8 * 1024 * 1024) {
        reject(new Error("Request body is too large."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as Record<string, unknown>);
      } catch {
        reject(new Error("Request body is not valid JSON."));
      }
    });
    req.on("error", reject);
  });
}

function inside(root: string, target: string): boolean {
  return target === root || target.startsWith(root + path.sep);
}

export interface ProductWorkflowEngineModule {
  runProductWorkflow?: (input: Record<string, unknown>) => Promise<{
    ok: boolean;
    record: unknown;
    runDir: string;
    manifestPath: string | null;
    recordPath: string;
    files: unknown[];
  }>;
  runVestProductWorkflow?: (input: Record<string, unknown>) => Promise<{
    ok: boolean;
    record: unknown;
    runDir: string;
    manifestPath: string | null;
    recordPath: string;
    files: unknown[];
  }>;
  runPendantProductWorkflow?: (input: Record<string, unknown>) => Promise<{
    ok: boolean;
    record: unknown;
    runDir: string;
    manifestPath: string | null;
    recordPath: string;
    files: unknown[];
  }>;
}

export function createProductWorkflowApi(options: {
  workspaceRoot?: string;
  loadEngine?: () => Promise<ProductWorkflowEngineModule>;
} = {}) {
  const workspaceRoot = path.resolve(options.workspaceRoot ?? process.cwd());
  const artifactsRoot = path.join(workspaceRoot, "artifacts");
  const p7EvidenceRoot = path.join(workspaceRoot, "docs/missions/universal-creative-engineering-autonomy/evidence/p7");
  const p8EvidenceRoot = path.join(workspaceRoot, "docs/missions/universal-creative-engineering-autonomy/evidence/p8");


  const resolveArtifactPath = (raw: unknown): string => {
    if (typeof raw !== "string" || !raw.trim()) throw new Error("A path is required.");
    const absolute = path.resolve(workspaceRoot, raw);
    if (!inside(artifactsRoot, absolute)) {
      throw new Error("Product variant files must stay inside the workspace artifacts directory.");
    }
    return absolute;
  };

  const handler = (req: IncomingMessage, res: ServerResponse, next: Next): void => {
    const url = (req.url ?? "").split("?")[0];
    const isRunRoute = url === "/api/product-workflow/run";
    if (url !== "/api/product-variants/files" && !isRunRoute) {
      next();
      return;
    }
    if ((req.method ?? "GET").toUpperCase() !== "POST") {
      sendJson(res, { ok: false, error: "POST is required." }, 405);
      return;
    }
    void (async () => {
      try {
        const body = await readBody(req);
        if (isRunRoute) {
          const rawProjectId = body.projectId;
          const rawProjectName = body.projectName;
          const rawOutputRoot = body.outputRoot;
          const rawProduct = body.product;
          if (rawProjectId !== undefined && typeof rawProjectId !== "string") throw new Error("projectId must be a string when provided.");
          if (rawProjectName !== undefined && typeof rawProjectName !== "string") throw new Error("projectName must be a string when provided.");
          if (rawOutputRoot !== undefined && typeof rawOutputRoot !== "string") throw new Error("outputRoot must be a string when provided.");
          if (rawProduct !== undefined && rawProduct !== "vest" && rawProduct !== "pendant") {
            throw new Error("product must be \"vest\" or \"pendant\" when provided.");
          }
          const product: "vest" | "pendant" = rawProduct === "pendant" ? "pendant" : "vest";
          let outputRoot: string | undefined;
          if (typeof rawOutputRoot === "string" && rawOutputRoot.trim()) {
            const resolved = path.resolve(workspaceRoot, rawOutputRoot.trim());
            const insideP7 = inside(p7EvidenceRoot, resolved) || resolved === p7EvidenceRoot;
            const insideP8 = inside(p8EvidenceRoot, resolved) || resolved === p8EvidenceRoot;
            if (!inside(workspaceRoot, resolved) || (!insideP7 && !insideP8)) {
              throw new Error("outputRoot must stay inside docs/missions/universal-creative-engineering-autonomy/evidence/p7 or evidence/p8.");
            }
            outputRoot = resolved;
          }
          if (!options.loadEngine) throw new Error("The product workflow engine is not wired into this server.");
          const engine = await options.loadEngine();
          const input = {
            workspaceRoot,
            product,
            ...(typeof rawProjectId === "string" && rawProjectId.trim() ? { projectId: rawProjectId.trim() } : {}),
            ...(typeof rawProjectName === "string" && rawProjectName.trim() ? { projectName: rawProjectName.trim() } : {}),
            ...(outputRoot ? { outputRoot } : {}),
          };
          const result = engine.runProductWorkflow
            ? await engine.runProductWorkflow(input)
            : product === "pendant"
              ? await engine.runPendantProductWorkflow!(input)
              : await engine.runVestProductWorkflow!(input);
          sendJson(res, {
            ok: result.ok,
            record: result.record,
            runDir: path.isAbsolute(result.runDir) ? path.relative(workspaceRoot, result.runDir).split(path.sep).join("/") : result.runDir,
            manifestPath: result.manifestPath,
            recordPath: result.recordPath,
            files: result.files,
          });
          return;
        }
        const op = String(body.op ?? "");
        if (op === "exists" || op === "read") {
          const target = resolveArtifactPath(body.path);
          if (op === "exists") {
            sendJson(res, { ok: true, exists: existsSync(target) });
            return;
          }
          if (!existsSync(target)) throw new Error("File does not exist.");
          sendJson(res, { ok: true, content: readFileSync(target, "utf8") });
          return;
        }
        if (op === "write") {
          const root = resolveArtifactPath(body.root);
          const rawFiles = Array.isArray(body.files) ? body.files : [];
          if (rawFiles.length === 0 || rawFiles.length > 20) {
            throw new Error("A write needs between 1 and 20 files.");
          }
          const planned = rawFiles.map((entry) => {
            if (!entry || typeof entry !== "object") throw new Error("Each file needs path and content.");
            const file = entry as { path?: unknown; content?: unknown };
            const target = resolveArtifactPath(file.path);
            if (!inside(root, target)) throw new Error("Every file must stay inside its output root.");
            if (typeof file.content !== "string") throw new Error("Each file needs string content.");
            if (file.content.length > 5 * 1024 * 1024) throw new Error("A variant file is too large.");
            return { target, content: file.content };
          });
          mkdirSync(root, { recursive: true });
          for (const file of planned) {
            mkdirSync(path.dirname(file.target), { recursive: true });
            writeFileSync(file.target, file.content, "utf8");
          }
          sendJson(res, { ok: true, written: planned.length });
          return;
        }
        throw new Error(`Unknown file operation "${op}".`);
      } catch (error) {
        sendJson(res, { ok: false, error: error instanceof Error ? error.message : String(error) }, isRunRoute ? 500 : 400);
      }
    })();
  };

  return {
    attach(middlewares: { use: (handler: (req: IncomingMessage, res: ServerResponse, next: Next) => void) => void }) {
      middlewares.use(handler);
    },
  };
}
