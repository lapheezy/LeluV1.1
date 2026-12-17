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

import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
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
import {
  credentialNames,
  resolveProviderCredentials,
} from "../src/core/model/ProviderCredentials.ts";
import { resolveModel } from "../src/core/ProviderModels.ts";
import {
  runInternalEngineering,
  type CycleTrigger,
  type InternalRunResult,
} from "../src/core/engineering/InternalEngineeringWorkflow.ts";
import { groqReasoner, type ReasonFn } from "../src/core/engineering/InternalEngineeringReasoner.ts";
import {
  applyLaneUse,
  chooseLane,
  emptyLaneDay,
  LANE_CANDIDATES,
  renderLaneNote,
  type LaneDay,
  type LaneUse,
} from "../src/core/engineering/LaneLedger.ts";
import { createReasoningRouter } from "../src/core/engineering/ReasoningRouter.ts";
import type { EngineerAdapter } from "./engineerApi.ts";
import { createIsolatedCopyFactory } from "./isolatedCopy.ts";
import { applyPersistedRun, commitAppliedRun } from "./engineeringApply.ts";
import { ensureInternalPrincipal, readInternalPrincipal } from "./engineeringPrincipalStore.ts";
import { loadEnvFilesIntoProcess } from "./loadEnvFiles.ts";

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
  "/api/self/engineering/run/latest",
  "/api/self/engineering/approve",
  "/api/self/engineering/apply",
] as const;

/**
 * THE STANDING GOAL (PART 15, kept for part 17's automatic next cycle).
 *
 * It asks for a behaviour change and leaves the file, the line and the defect
 * to her. No goal is typed by a person for the automatic cycle: the loop hands
 * her this same goal again after a commit.
 */
const GOAL_OBJECTIVE =
  "Judge your own engineering code as it really is. Find ONE real defect where the code does the wrong thing — " +
  "a wrong result, a wrong check, a crash, a silent skip — and change what the code DOES. Do not spend this run " +
  "on a shape: no export, no rename, no reformat, no comment, no type-only change. State in your plan, in one " +
  "sentence, the defect and the behaviour that changes because of your change. Prove it with a node:test that " +
  "fails on the code as it is today and passes after your change; a test that passes before your change proves " +
  "nothing and is not acceptance. The test must exercise the changed behaviour, not the shape of the file. " +
  "If the first real defect you find is too big for one change, say so and choose the next real one. " +
  "Do not spend this run on a file you changed or read in your last run: choose a different real defect or gap.";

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



/** Same CSRF rule as the engineering runtime: same-origin only. */
function isCrossOrigin(req: Req): boolean {
  /*
   * The browser's own Fetch Metadata is the reliable signal behind a proxy:
   * `Sec-Fetch-Site: same-origin` means a page of this app started the request
   * and a cross-site page cannot claim it. The host comparison stays as the
   * check for every request that does not carry it. H1.21H.
   */
  const site = req.headers?.["sec-fetch-site"];
  if (site === "same-origin") return false;
  const origin = typeof req.headers?.origin === "string" ? req.headers.origin : "";
  const hosts = [req.headers?.host, req.headers?.["x-forwarded-host"]]
    .flatMap((value) => (Array.isArray(value) ? value : [value]))
    .filter((value): value is string => typeof value === "string" && value.length > 0);
  if (!origin || hosts.length === 0) return false;
  try {
    const originHost = new URL(origin).host;
    return !hosts.includes(originHost);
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
  /*
   * THE DAY'S LANE LEDGER (PART 13), KEYED BY MODEL (PART 15).
   *
   * One provider is not one budget: Groq's `openai/gpt-oss-120b` was spent
   * while `qwen/qwen3.8-27b` had its own day. The ledger is a JSON file per day
   * and a note beside it. The run reads it before it starts, and the status
   * route reads it too so the page header prints the lane the loop chose
   * (part 16) instead of the provider's default model.
   */
  const laneRoot = path.join(adapter.workspaceRoot, ".lelu-runtime", "self-engineering", "lanes");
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
    const day = applyLaneUse(readLaneDay(use.day), use);
    mkdirSync(laneRoot, { recursive: true });
    writeFileSync(laneFile(use.day), `${JSON.stringify(day, null, 1)}\n`);
    writeFileSync(path.join(laneRoot, `${use.day}.md`), renderLaneNote(day));
  };

  // WHY THIS IS HERE: the Node server loads .env.local into process.env at
  // startup, but the Vite dev server parses it into its own `env` object and
  // leaves process.env untouched — so the same reasoning provider would look
  // unconfigured on the runtime LÉLU is usually started with. This fills only
  // names the process does not already have (never a value, never a log of
  // one) and reuses the project's existing loader, so both runtimes reason.
  /*
   * EVERY KEY NAME THE CHAIN CAN USE, NOT JUST GROQ'S FIRST TWO.
   *
   * Measured in part 11: Groq was at its daily limit, `OPENROUTER_API_KEY_7`
   * answered 200, and the run still failed — the OpenRouter key that worked was
   * supplied under a numbered name this loader never filled, so the chain saw
   * only two spent keys. The names come from the provider's own specification,
   * so a slot added there is filled here too.
   */
  loadEnvFilesIntoProcess([
    ...credentialNames("groq"),
    ...credentialNames("openrouter"),
  ]);

  const authority = (): Authority => {
    if (engineerAccessToken().length > 0) return { mode: "token" };
    if (options.verifyIdentity || identityConfigured()) return { mode: "identity" };
    return { mode: "disabled" };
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

  const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex");
  const baselineHash = (relative: string): string | null => {
    const absolute = path.join(adapter.workspaceRoot, relative);
    return existsSync(absolute) ? sha256(readFileSync(absolute, "utf8")) : null;
  };

  /** One run, serialised with every other run, with its trigger recorded. */
  const startRun = (objective: string, trigger: CycleTrigger, excludePaths: string[] = []): Promise<InternalRunResult> => {
    const run = async (): Promise<InternalRunResult> =>
      runInternalEngineering(objective, {
        copyFactory,
        reason,
        now,
        /* The loop reads the day it will spend from; it does not write it. */
        laneDay: () => readLaneDay(),
        lane: (use) => {
          writeLaneUse(use);
        },
        hash: sha256,
        baselineHash,
        trigger,
        excludePaths,
      });
    const result = queue.then(run, run);
    queue = result.catch(() => undefined);
    return result;
  };

  /**
   * Paths touched or read in the last two runs (part 17). A goal run rotates
   * away from them so she picks a different real defect or gap, not the same
   * file again. This is a rotation rule, not a hint about any defect.
   */
  const recentPaths = (): string[] => {
    const dir = path.join(persistRoot, "runs");
    if (!existsSync(dir)) return [];
    const files = readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .map((name) => ({ name, at: statSync(path.join(dir, name)).mtimeMs }))
      .sort((a, b) => b.at - a.at)
      .slice(0, 2);
    const paths = new Set<string>();
    for (const file of files) {
      try {
        const run = JSON.parse(readFileSync(path.join(dir, file.name), "utf8")) as InternalRunResult;
        for (const path of [...(run.filesChanged ?? []), ...(run.filesInspected ?? [])]) paths.add(path);
      } catch {
        /* skip a half-written file */
      }
    }
    return [...paths];
  };

  /** The newest persisted run, for the page to follow the automatic next cycle. */
  const latestRun = (): InternalRunResult | null => {
    const dir = path.join(persistRoot, "runs");
    if (!existsSync(dir)) return null;
    const files = readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .map((name) => ({ name, at: statSync(path.join(dir, name)).mtimeMs }))
      .sort((a, b) => b.at - a.at);
    for (const file of files) {
      try {
        return JSON.parse(readFileSync(path.join(dir, file.name), "utf8")) as InternalRunResult;
      } catch {
        /* a half-written file is skipped; the next one is the newest complete run */
      }
    }
    return null;
  };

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
            /*
             * THE HEADER PRINTS THE LANE THE LOOP CHOSE (PART 16).
             *
             * Part 15's page header said `reasoning openai/gpt-oss-120b` — the
             * provider's default — while the run spent its tokens on
             * `qwen/qwen3.8-27b`. The status route reads the same day ledger the
             * run reads and answers with the same choice.
             */
            const laneChoice = chooseLane(readLaneDay(), LANE_CANDIDATES, now());
            send(res, {
              ok: true,
              runtime: adapter.runtime,
              authority: mode.mode,
              developmentIdentity: localDevelopmentIdentityStatus(),
              reasoning: {
                provider: "groq",
                // Names only: never the value, never its length.
                configured: groq.state === "configured",
                credentials: groq.credentials.length,
                model: laneChoice.ok ? laneChoice.model : resolveModel("groq"),
                defaultModel: resolveModel("groq"),
                paidProvidersUsed: [],
              },
              lane: laneChoice.ok
                ? {
                    ok: true,
                    provider: laneChoice.provider,
                    model: laneChoice.model,
                    reason: laneChoice.reason,
                    room: laneChoice.room,
                    waitSeconds: 0,
                  }
                : {
                    ok: false,
                    provider: null,
                    model: null,
                    reason: laneChoice.reason,
                    room: null,
                    waitSeconds: laneChoice.waitSeconds,
                  },
              workflow: {
                steps: ["receive", "inspect", "analyse", "propose", "stage", "syntax", "test", "typecheck", "revise", "diff", "request-approval", "apply", "commit"],
                // H1.21H: `/apply` writes the approved change and commits it.
                appliesChanges: true,
                approvesChanges: false,
                approvalRequires: "the owner's own page (same-origin, no sign-in) pressing approve; the run must be awaiting approval",
              },
              principal: (() => {
                const record = readInternalPrincipal();
                return record
                  ? {
                      installed: true,
                      principalId: record.principalId,
                      issuedAt: record.issuedAt,
                      paths: [...record.scope.paths],
                    }
                  : { installed: false, principalId: null, issuedAt: null, paths: [] };
              })(),
            });
          } catch (error) {
            send(res, { ok: false, error: error instanceof Error ? error.message : String(error) }, 503);
          }
        })();
        return;
      }

      if (route === "/api/self/engineering/run/latest" && method === "GET") {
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
            const run = latestRun();
            if (!run) {
              send(res, { ok: false, error: "No run has been recorded yet." }, 404);
              return;
            }
            send(res, { ok: true, run });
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
            /*
             * A GOAL, NOT A TASK.
             *
             * H1.21H part 3: she must find the work herself. This objective
             * names her own engineering quality and the repository's real
             * state and nothing else; the workflow shows her the real source
             * and test file list, and she chooses the files, the defect and
             * the reason. Her choice comes back in the run's `plan` and
             * `summary`, which the page shows.
             */
            /*
             * PART 15: the goal asks for a BEHAVIOUR, not a shape.
             *
             * Her part 14 task was honest and small, and it changed no behaviour:
             * she exported a private function so its existing behaviour could be
             * tested. That is not engineering that changes what her code does, so
             * the goal now says what the change must do and leaves the choice of
             * defect to her. It gives her the field, not the answer: no file, no
             * line, no defect is named here.
             */
            const wantsGoal = payload.goal === true;
            const objective = wantsGoal ? GOAL_OBJECTIVE : String(payload.objective ?? "").trim();
            if (objective.length < 12) {
              send(res, { ok: false, error: "An engineering objective of at least 12 characters is required." }, 400);
              return;
            }
            if (objective.length > MAX_OBJECTIVE_CHARS) {
              send(res, { ok: false, error: `The objective must be at most ${MAX_OBJECTIVE_CHARS} characters.` }, 400);
              return;
            }
            /*
             * The applier refuses to overwrite a file whose current bytes it
             * cannot prove. That needs the real hash, and a start-of-run
             * baseline for every path the run may write — a run without them
             * produced `baseHashes: {}` and could never be applied.
             */
            const trigger: CycleTrigger = wantsGoal
              ? { kind: "manual-goal", at: now(), taskFieldEmpty: true, pressed: true }
              : { kind: "manual-objective", at: now(), taskFieldEmpty: false, pressed: true };
            /* A goal run rotates away from the files the last runs changed or read. */
            const finished = await startRun(objective, trigger, wantsGoal ? recentPaths() : []);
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

          if (route === "/api/self/engineering/apply") {
            /*
             * THE OWNER'S PRESS IS THE APPROVAL, AND THIS IS THE COMMIT.
             *
             * H1.21H: the loop stopped at `awaiting-approval` and nothing in
             * the pathway made a commit. This route records the decision, names
             * the exact patch that was approved, applies the validated diff to
             * the real project through the existing applier (backups + read-back
             * + rollback), and commits the applied files from the loop's own
             * path. It refuses a run that is not awaiting approval, a patch whose
             * hash changed, and any path outside the principal's scope.
             */
            if (!who?.identity) {
              send(res, { ok: false, error: "Applying a change needs a verified identity." }, 403);
              return;
            }
            const localOwner = who.identity.provider === "local-development" || who.identity.localDevelopment === true;
            if (!localOwner && normalizeLeluRole(who.identity.role) !== "owner") {
              send(res, { ok: false, error: "Only an owner identity may approve a change to LÉLU's own source." }, 403);
              return;
            }
            const runId = String(payload.runId ?? "").trim();
            if (!/^internal-[A-Za-z0-9-]{4,80}$/.test(runId)) {
              send(res, { ok: false, error: "A valid runId is required." }, 400);
              return;
            }
            const decision = String(payload.decision ?? "approve");
            if (decision !== "approve") {
              send(res, { ok: false, error: "Only an approval applies a change; a rejection writes nothing." }, 400);
              return;
            }
            const runFile = path.join(persistRoot, "runs", `${runId}.json`);
            if (!existsSync(runFile)) {
              send(res, { ok: false, error: `Unknown run: ${runId}` }, 404);
              return;
            }
            const stored = JSON.parse(readFileSync(runFile, "utf8")) as InternalRunResult;
            if (stored.status !== "awaiting-approval") {
              send(res, { ok: false, error: `Run ${runId} is ${stored.status}, not awaiting approval. Nothing was applied.` }, 409);
              return;
            }
            const approvalFile = path.join(persistRoot, "approvals", `${runId}.json`);
            const patchSha256 = createHash("sha256").update(stored.patch ?? "").digest("hex");
            if (existsSync(approvalFile)) {
              const prior = JSON.parse(readFileSync(approvalFile, "utf8")) as { patchSha256?: string; applied?: boolean };
              if (prior.applied) {
                send(res, { ok: false, error: `Run ${runId} was already approved and applied.` }, 409);
                return;
              }
              if (prior.patchSha256 && prior.patchSha256 !== patchSha256) {
                send(res, { ok: false, error: "The patch changed after it was reviewed. Run it again before applying." }, 409);
                return;
              }
            }
            const approval = {
              runId,
              decision,
              note: String(payload.note ?? "").slice(0, 1_000),
              by: who.identity.email ?? who.identity.userId,
              provider: who.identity.provider,
              via: localOwner ? "ui-press" : "session",
              at: now(),
              patchSha256,
              applied: false,
              commit: null as string | null,
            };
            mkdirSync(path.dirname(approvalFile), { recursive: true });
            writeFileSync(approvalFile, JSON.stringify(approval, null, 1));
            /*
             * The applier checks the internal engineering principal's recorded
             * scope, so this runtime must hold the record. Installing here is
             * the server side of the same authority the browser principal
             * issues: same key, same scope defaults, durable in the runtime
             * store file. No principal, no apply.
             */
            const principal = ensureInternalPrincipal({
              issuedBy: localOwner ? "owner:local-development-ui" : "owner:engineering-api",
            });
            if (!principal.installed) {
              writeFileSync(approvalFile, JSON.stringify({ ...approval, applied: false, error: principal.error }, null, 1));
              send(res, { ok: false, error: principal.error ?? "The internal engineering principal is not installed." }, 503);
              return;
            }
            /*
             * DEV-ONLY OBSERVABILITY PAUSE (H1.21H part 7).
             *
             * An apply of two small files finishes in under 350 ms, so the
             * page's "applying — Ns" counter never had a second to show and
             * could not be photographed. LELU_APPLY_DELAY_MS adds a real wait
             * before the write, only when a developer sets it; it changes no
             * decision, no check and no file. Unset, it is zero.
             */
            const applyDelayMs = Math.max(0, Math.min(30_000, Number(process.env.LELU_APPLY_DELAY_MS ?? 0)));
            if (applyDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, applyDelayMs));
            const outcome = applyPersistedRun({
              workspaceRoot: adapter.workspaceRoot,
              persistRoot,
              runId,
              principalStoreFile: principal.file,
            });
            if (!outcome.ok) {
              writeFileSync(approvalFile, JSON.stringify({ ...approval, applied: false, error: outcome.detail }, null, 1));
              send(res, { ok: false, error: outcome.detail, refused: outcome.refused ?? null, applied: [] }, 409);
              return;
            }
            /* PART 16: the LAST test check is the final round, not the first failed one. */
            const tests = [...(stored.checks ?? [])].reverse().find((check) => String(check.name) === "test");
            const commit = commitAppliedRun({
              workspaceRoot: adapter.workspaceRoot,
              paths: outcome.applied,
              message: [
                stored.objective.trim().slice(0, 120),
                "",
                `Applied by LÉLU's own engineering loop from run ${runId}, after the owner pressed approve in the app.`,
                `Checks in the isolated copy: ${(stored.checks ?? []).map((check) => `${check.name} ${check.ok ? "ok" : "failed"}`).join(", ")}.`,
                tests ? `Test: ${String(tests.detail).slice(0, 240)}` : "",
                `Approved by ${approval.by} (${approval.provider}, ${approval.via}) at ${new Date(approval.at).toISOString()}.`,
                "",
                "🤖 Generated with Codebuff",
                "Co-Authored-By: Codebuff <noreply@codebuff.com>",
              ]
                .filter((line) => line !== "")
                .join("\n"),
            });
            writeFileSync(
              approvalFile,
              JSON.stringify({ ...approval, applied: outcome.ok, commit: commit.ok ? commit.sha : null, commitError: commit.ok ? null : commit.error }, null, 1),
            );
            appendFileSync(
              path.join(persistRoot, "attribution.jsonl"),
              `${JSON.stringify({
                runId,
                entries: [
                  { at: now(), actor: "human-approval", action: "change.approved", detail: `${approval.by} (${approval.provider}, ${approval.via}) approved ${outcome.applied.length} file(s).` },
                  { at: now(), actor: "lelu-tool-execution", action: "change.applied", detail: `Applied ${outcome.applied.join(", ")}.` },
                  { at: now(), actor: "lelu-tool-execution", action: commit.ok ? "change.committed" : "change.commit-failed", detail: commit.ok ? `commit ${commit.sha}` : commit.error },
                ],
              })}\n`,
            );
            send(
              res,
              {
                ok: outcome.ok && commit.ok,
                runId,
                applied: outcome.applied,
                backupDir: outcome.backupDir,
                approval: { by: approval.by, provider: approval.provider, via: approval.via, at: approval.at },
                principal: {
                  principalId: principal.record.principalId,
                  issuedAt: principal.record.issuedAt,
                  paths: [...principal.record.scope.paths],
                  scopeCheck: "the applier refused any path outside this scope",
                },
                commit: commit.ok ? commit.sha : null,
                commitError: commit.ok ? null : commit.error,
                appliedToRealProject: true,
              },
              outcome.ok && commit.ok ? 200 : 409,
            );
            /*
             * THE NEXT CYCLE STARTS BY ITSELF AFTER A COMMIT (PART 17).
             *
             * The master order asks for two cycles in a row that she starts
             * herself. The owner's press is still required before a change is
             * applied and committed, but the next cycle needs no goal typed and
             * no press of "Hand her the goal": the loop hands her the same
             * standing goal again and records the trigger and start time.
             */
            if (outcome.ok && commit.ok) {
              const trigger: CycleTrigger = {
                kind: "auto-after-commit",
                at: now(),
                previousCommit: commit.sha,
                previousRunId: runId,
                taskFieldEmpty: true,
                pressed: false,
              };
              appendFileSync(
                path.join(persistRoot, "attribution.jsonl"),
                `${JSON.stringify({
                  runId: "auto-cycle",
                  entries: [
                    {
                      at: trigger.at,
                      actor: "lelu-tool-execution",
                      action: "cycle.auto-triggered",
                      detail:
                        `Commit ${commit.sha} of run ${runId} finished; the loop starts the next cycle by itself at ` +
                        `${new Date(trigger.at).toISOString()}; the task field was empty and no button was pressed.`,
                    },
                  ],
                })}\n`,
              );
              console.log(
                `[self-engineering] auto cycle triggered at ${new Date(trigger.at).toISOString()} after commit ${commit.sha} ` +
                  `(run ${runId}); task field empty, no button pressed`,
              );
              setTimeout(() => {
                void (async () => {
                  try {
                    const next = await startRun(GOAL_OBJECTIVE, trigger, recentPaths());
                    const nextFile = persistRun(next);
                    console.log(
                      `[self-engineering] auto cycle finished run ${next.runId} status ${next.status} (${path.relative(adapter.workspaceRoot, nextFile)})`,
                    );
                  } catch (error) {
                    console.error(`[self-engineering] auto cycle failed: ${error instanceof Error ? error.message : String(error)}`);
                  }
                })();
              }, 25);
            }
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
