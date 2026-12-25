/**
 * ==========================================================
 * LÉLU — INTERNAL ENGINEERING API (H1.4)
 *
 * The HTTP surface through which LÉLU's own runtime receives an
 * engineering objective, reasons about her source, proposes and
 * verifies a change in an isolated copy, and asks the owner to
 * decide. It is mounted by the same two runtimes that mount the
 * engineering runtime (Vite dev server and the Node/Bun server),
 * so the pathway exists wherever LÉLU actually runs.
 *
 *   GET  /api/self/engineering/status   → what LÉLU can do here
 *   POST /api/self/engineering/run      → { objective } → run result
 *   POST /api/self/engineering/approve  → { runId, decision, note }
 *
 * AUTHORIZATION IS THE EXISTING CHAIN, EXTENDED BY ONE PROVIDER
 *
 *   • LELU_ENGINEER_TOKEN configured → the token authority, unchanged.
 *   • otherwise a VERIFIED identity (LÉLU session, Supabase, or — only
 *     when explicitly enabled — the loopback development identity).
 *   • neither → 503, exactly as the engineering runtime already does.
 *
 * The loopback development identity may run the workflow. It may NOT
 * approve: `approve` requires a real owner session, so LÉLU cannot
 * approve her own change by using the machine she is running on.
 * Nothing here can apply a change to the real project — there is no
 * code path in this module that writes outside .lelu-runtime/.
 *
 * ATTRIBUTION
 *
 * Every run returns and persists an attribution trail whose entries
 * name WHICH component acted (lelu-reasoning, lelu-tool-execution,
 * automated-validation, human-approval, external-harness), the
 * provider/model that answered, and the command exit codes. Work done
 * by an external coding agent is never inferable from — and never
 * written into — this trail.
 * ==========================================================
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import {
  identityConfigured,
  localDevelopmentIdentityStatus,
  verifyRequestIdentity,
} from "./engineerIdentity.ts";
import {
  engineerAccessToken,
  engineerAuthVerdict,
  sendEngineerAuthFailure,
} from "./engineerAuth.ts";
import { mayDriveEngineeringRuntime } from "../src/core/engineering/EngineeringAccess.ts";
import { normalizeLeluRole } from "../src/core/identity/LeluRoles.ts";
import { resolveProviderCredentials } from "../src/core/model/ProviderCredentials.ts";
import { resolveModel } from "../src/core/ProviderModels.ts";
import {
  runInternalEngineering,
  type InternalRunResult,
} from "../src/core/engineering/InternalEngineeringWorkflow.ts";
import { groqReasoner, type ReasonFn } from "../src/core/engineering/InternalEngineeringReasoner.ts";
import { createReasoningRouter } from "../src/core/engineering/ReasoningRouter.ts";
import type { EngineerAdapter } from "./engineerApi.ts";
import { createIsolatedCopyFactory } from "./isolatedCopy.ts";
import { loadEnvFilesIntoProcess } from "./loadEnvFiles.ts";
import {
  applyLaneUse,
  chooseLane,
  emptyLaneDay,
  LANE_CANDIDATES,
  refreshExpiredLimits,
  renderLaneNote,
  type LaneDay,
  type LaneUse,
} from "../src/core/engineering/LaneLedger.ts";

interface Req {
  method?: string;
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string | null };
  on?: (event: "data" | "end" | "error", fn: (chunk?: unknown) => void) => void;
}

interface Res {
  statusCode?: number;
  setHeader: (name: string, value: string) => void;
  end: (body: string) => void;
}

type Next = () => void;

const ROUTES = [
  "/api/self/engineering/status",
  "/api/self/engineering/run",
  "/api/self/engineering/approve",
] as const;

const MAX_BODY_BYTES = 8_192;
const MAX_OBJECTIVE_CHARS = 2_000;

function send(res: Res, payload: unknown, status = 200): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

function readBody(req: Req): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    if (typeof req.on !== "function") {
      resolve({});
      return;
    }
    let body = "";
    req.on("data", (chunk) => {
      body += String(chunk ?? "");
      if (body.length > MAX_BODY_BYTES) reject(new Error("Request body is too large."));
    });
    req.on("end", () => {
      try {
        resolve(body ? (JSON.parse(body) as Record<string, unknown>) : {});
      } catch {
        reject(new Error("Request body is not valid JSON."));
      }
    });
    req.on("error", reject);
  });
}

function hostOf(req: Req): string {
  const raw = req.headers?.host;
  return typeof raw === "string" ? raw : "";
}

/** Same CSRF rule as the engineering runtime: same-origin only. */
function isCrossOrigin(req: Req): boolean {
  const origin = typeof req.headers?.origin === "string" ? req.headers.origin : "";
  const host = hostOf(req);
  if (!origin || !host) return false;
  try {
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

type Authority =
  | { mode: "token" }
  | { mode: "identity" }
  | { mode: "disabled" };

export interface SelfEngineeringApiOptions {
  adapter: EngineerAdapter;
  /** Test seam. Defaults to the real identity verification. */
  verifyIdentity?: typeof verifyRequestIdentity;
  /**
   * Test seam. Defaults to the provider-independent reasoning router: local
   * first, then the cloud accounts. H1.8 finished this seam on Groq alone, so a
   * daily quota ended her ability to reason through her own API too.
   */
  reason?: ReasonFn;
  persistRoot?: string;
  now?: () => number;
}

export function createSelfEngineeringApi(options: SelfEngineeringApiOptions) {
  const { adapter } = options;
  const verifyIdentity = options.verifyIdentity ?? verifyRequestIdentity;
  const reason = options.reason ?? createReasoningRouter().reason;
  void groqReasoner;
  const now = options.now ?? (() => Date.now());
  const persistRoot = path.resolve(
    options.persistRoot ?? path.join(adapter.workspaceRoot, ".lelu-runtime", "self-engineering"),
  );
  const copyFactory = createIsolatedCopyFactory({ adapter });

  // WHY THIS IS HERE: the Node server loads .env.local into process.env at
  // startup, but the Vite dev server parses it into its own `env` object and
  // leaves process.env untouched — so the same reasoning provider would look
  // unconfigured on the runtime LÉLU is usually started with. This fills only
  // names the process does not already have (never a value, never a log of
  // one) and reuses the project's existing loader, so both runtimes reason.
  loadEnvFilesIntoProcess(["GROQ_API_KEY", "GROQ_API_KEY_1"]);

  const authority = (): Authority => {
    if (engineerAccessToken().length > 0) return { mode: "token" };
    if (options.verifyIdentity || identityConfigured()) return { mode: "identity" };
    return { mode: "disabled" };
  };

  /*
   * THE DAY'S LANE LEDGER, KEYED BY MODEL (H1.21H parts 13 and 15).
   *
   * One provider is not one budget: one Groq model can be spent while another
   * has its own day. The ledger is a JSON file per day and a note beside it,
   * written under .lelu-runtime/ like every other record here. The workflow
   * reports each lane use through a callback; the status route reads the day
   * so the page can say which lane has room. Recording never stops a run.
   */
  const laneRoot = path.join(persistRoot, "lanes");
  const laneFile = (day: string): string => path.join(laneRoot, `${day}.json`);
  const today = (): string => new Date(now()).toISOString().slice(0, 10);
  const readLaneDay = (day = today()): LaneDay => {
    try {
      const parsed = JSON.parse(readFileSync(laneFile(day), "utf8")) as LaneDay;
      return parsed.day === day && parsed.lanes ? parsed : emptyLaneDay(day);
    } catch {
      return emptyLaneDay(day);
    }
  };
  const writeLaneUse = (use: LaneUse): void => {
    try {
      const day = applyLaneUse(readLaneDay(use.day), use);
      mkdirSync(laneRoot, { recursive: true });
      writeFileSync(laneFile(use.day), `${JSON.stringify(day, null, 1)}\n`);
      writeFileSync(path.join(laneRoot, `${use.day}.md`), renderLaneNote(day));
    } catch {
      /* A ledger fault is not a reason to lose her change. */
    }
  };

  function persistRun(run: InternalRunResult): string {
    mkdirSync(path.join(persistRoot, "runs"), { recursive: true });
    const file = path.join(persistRoot, "runs", `${run.runId}.json`);
    writeFileSync(file, JSON.stringify(run, null, 1));
    mkdirSync(persistRoot, { recursive: true });
    appendFileSync(
      path.join(persistRoot, "attribution.jsonl"),
      `${JSON.stringify({
        runId: run.runId,
        objective: run.objective.slice(0, 300),
        status: run.status,
        provider: run.provider,
        model: run.model,
        entries: run.attribution,
      })}\n`,
    );
    return file;
  }

  /** The workflow is serialised: one internal run at a time per process. */
  let queue: Promise<unknown> = Promise.resolve();

  function handle(route: (typeof ROUTES)[number]) {
    return (req: Req, res: Res, next: Next): void => {
      const method = req.method ?? "GET";

      if (route === "/api/self/engineering/status" && method === "GET") {
        const mode = authority();
        if (mode.mode === "disabled") {
          sendEngineerAuthFailure(res, {
            ok: false,
            status: 503,
            disabled: true,
            error:
              "The internal engineering workflow is disabled: no engineering token and no identity authority is configured.",
          });
          return;
        }
        // Status is identity-gated exactly like the routes it reports on.
        void (async () => {
          try {
            if (mode.mode === "token") {
              const verdict = engineerAuthVerdict(req);
              if (!verdict.ok) {
                sendEngineerAuthFailure(res, verdict);
                return;
              }
            } else {
              const who = await verifyIdentity(req, adapter.runtime);
              if (!who.ok || !who.identity) {
                send(res, { ok: false, error: who.reason }, who.status || 401);
                return;
              }
              if (!mayDriveEngineeringRuntime(who.identity.role)) {
                send(res, { ok: false, error: "This identity does not hold the engineering capability." }, 403);
                return;
              }
            }
            const groq = resolveProviderCredentials("groq");
            /* Read-only: which lane the ledger says has room today. */
            const laneDay = refreshExpiredLimits(readLaneDay(), now());
            const laneChoice = chooseLane(laneDay, LANE_CANDIDATES, now());
            send(res, {
              ok: true,
              runtime: adapter.runtime,
              authority: mode.mode,
              developmentIdentity: localDevelopmentIdentityStatus(),
              lane: laneChoice.ok
                ? { ok: true, provider: laneChoice.provider, model: laneChoice.model, waitSeconds: 0 }
                : { ok: false, provider: null, model: null, waitSeconds: laneChoice.waitSeconds },
              reasoning: {
                provider: "groq",
                // Names only: never the value, never its length.
                configured: groq.state === "configured",
                credentials: groq.credentials.length,
                model: resolveModel("groq"),
                paidProvidersUsed: [],
              },
              workflow: {
                steps: ["receive", "inspect", "analyse", "propose", "stage", "syntax", "test", "typecheck", "revise", "diff", "request-approval"],
                appliesChanges: false,
                approvesChanges: false,
                approvalRequires: "an owner session (lelu-session or supabase); the local development identity is refused",
              },
            });
          } catch (error) {
            send(res, { ok: false, error: error instanceof Error ? error.message : String(error) }, 503);
          }
        })();
        return;
      }

      if (method !== "POST") {
        next();
        return;
      }
      if (isCrossOrigin(req)) {
        send(res, { ok: false, error: "Cross-origin internal engineering requests are not permitted." }, 403);
        return;
      }

      const mode = authority();
      if (mode.mode === "disabled") {
        sendEngineerAuthFailure(res, {
          ok: false,
          status: 503,
          disabled: true,
          error:
            "The internal engineering workflow is disabled: no engineering token and no identity authority is configured.",
        });
        return;
      }

      void (async () => {
        try {
          if (mode.mode === "token") {
            const verdict = engineerAuthVerdict(req);
            if (!verdict.ok) {
              sendEngineerAuthFailure(res, verdict);
              return;
            }
          }
          const who = mode.mode === "identity" ? await verifyIdentity(req, adapter.runtime) : null;
          if (mode.mode === "identity" && (!who || !who.ok || !who.identity)) {
            send(res, { ok: false, error: who?.reason ?? "Identity verification failed." }, who?.status || 401);
            return;
          }
          if (who?.identity && !mayDriveEngineeringRuntime(who.identity.role)) {
            send(res, { ok: false, error: "This identity does not hold the engineering capability. Nothing was run." }, 403);
            return;
          }

          const payload = await readBody(req);

          if (route === "/api/self/engineering/run") {
            const objective = String(payload.objective ?? "").trim();
            if (objective.length < 12) {
              send(res, { ok: false, error: "An engineering objective of at least 12 characters is required." }, 400);
              return;
            }
            if (objective.length > MAX_OBJECTIVE_CHARS) {
              send(res, { ok: false, error: `The objective must be at most ${MAX_OBJECTIVE_CHARS} characters.` }, 400);
              return;
            }
            const run = async (): Promise<InternalRunResult> =>
              runInternalEngineering(objective, { copyFactory, reason, now, lane: writeLaneUse });
            const result = queue.then(run, run);
            queue = result.catch(() => undefined);
            const finished = await result;
            const file = persistRun(finished);
            send(
              res,
              {
                ok: finished.status === "awaiting-approval",
                run: finished,
                persisted: path.relative(adapter.workspaceRoot, file).split(path.sep).join("/"),
                requestedBy: who?.identity ? who.identity.provider : "token",
                // Stated in the payload the caller can check, not just in a doc.
                appliedToRealProject: false,
                awaitingOwnerApproval: finished.status === "awaiting-approval",
              },
              finished.status === "awaiting-approval" ? 200 : 409,
            );
            return;
          }

          if (route === "/api/self/engineering/approve") {
            if (!who?.identity) {
              send(
                res,
                {
                  ok: false,
                  error:
                    "Approval requires an owner session. A shared engineering token can run checks but cannot " +
                    "approve a change to the real project.",
                },
                403,
              );
              return;
            }
            if (who.identity.provider === "local-development" || who.identity.localDevelopment) {
              send(
                res,
                {
                  ok: false,
                  error:
                    "The local development identity may request approval but never decide it. Sign in as the owner " +
                    "to approve this change.",
                  selfApprovalRefused: true,
                },
                403,
              );
              return;
            }
            const role = normalizeLeluRole(who.identity.role);
            if (role !== "owner") {
              send(
                res,
                { ok: false, error: "Only an owner identity may approve a change to LÉLU's own source." },
                403,
              );
              return;
            }
            const runId = String(payload.runId ?? "").trim();
            if (!/^internal-[A-Za-z0-9-]{4,80}$/.test(runId)) {
              send(res, { ok: false, error: "A valid runId is required." }, 400);
              return;
            }
            const decision = String(payload.decision ?? "");
            if (decision !== "approve" && decision !== "reject") {
              send(res, { ok: false, error: 'decision must be "approve" or "reject".' }, 400);
              return;
            }
            const runFile = path.join(persistRoot, "runs", `${runId}.json`);
            if (!existsSync(runFile)) {
              send(res, { ok: false, error: `Unknown run: ${runId}` }, 404);
              return;
            }
            const stored = JSON.parse(readFileSync(runFile, "utf8")) as InternalRunResult;
            if (stored.status !== "awaiting-approval") {
              send(res, { ok: false, error: `Run ${runId} is ${stored.status}, not awaiting approval.` }, 409);
              return;
            }
            mkdirSync(path.join(persistRoot, "approvals"), { recursive: true });
            const record = {
              runId,
              decision,
              note: String(payload.note ?? "").slice(0, 1_000),
              by: who.identity.email ?? who.identity.userId,
              provider: who.identity.provider,
              at: now(),
              // Bound to the exact patch that was reviewed.
              patchSha256: createHash("sha256").update(stored.patch ?? "").digest("hex"),
              applied: false,
              reason:
                "This record is the owner's decision. Applying the change is a separate, explicit operation on " +
                "the owner's authenticated engineering path; nothing was written to the real project here.",
            };
            const approvalFile = path.join(persistRoot, "approvals", `${runId}.json`);
            writeFileSync(approvalFile, JSON.stringify(record, null, 1));
            appendFileSync(
              path.join(persistRoot, "attribution.jsonl"),
              `${JSON.stringify({
                runId,
                entries: [
                  {
                    at: record.at,
                    actor: "human-approval",
                    action: decision === "approve" ? "change.approved" : "change.rejected",
                    detail: `${record.by} (${record.provider}) decided "${decision}" for ${stored.filesChanged.length} file(s).`,
                  },
                ],
              })}\n`,
            );
            send(res, {
              ok: true,
              runId,
              decision,
              recorded: path.relative(adapter.workspaceRoot, approvalFile).split(path.sep).join("/"),
              applied: false,
              patchSha256: record.patchSha256,
              next:
                decision === "approve"
                  ? "Apply through the owner's L5 engineering path; this endpoint never writes to the real project."
                  : "Nothing will be applied. The isolated copy remains for inspection.",
            });
            return;
          }

          next();
        } catch (error) {
          send(res, { ok: false, error: error instanceof Error ? error.message : String(error) }, 500);
        }
      })();
    };
  }

  return {
    attach(middlewares: { use: (path: string, handler: (req: Req, res: Res, next: Next) => void) => void }) {
      for (const route of ROUTES) middlewares.use(route, handle(route));
    },
  };
}

/** Vite plugin wrapper, mirroring engineerApiPlugin. */
export function selfEngineeringApiPlugin(adapter: EngineerAdapter) {
  const api = createSelfEngineeringApi({ adapter });
  return {
    name: "self-engineering-api",
    configureServer(server: { middlewares: { use: (path: string, handler: (req: Req, res: Res, next: Next) => void) => void } }) {
      api.attach(server.middlewares);
    },
    configurePreviewServer(server: { middlewares: { use: (path: string, handler: (req: Req, res: Res, next: Next) => void) => void } }) {
      api.attach(server.middlewares);
    },
  };
}

/** Exposed for tests: the id shape this API accepts. */
export const SELF_ENGINEERING_RUN_ID = /^internal-[A-Za-z0-9-]{4,80}$/;
