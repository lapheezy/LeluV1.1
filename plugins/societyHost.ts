/**
 * ==========================================================
 * LÉLU SOCIETY — HOST AND API (server)
 *
 * Starts the agent society inside the runtime server and serves what
 * the interface needs. The society runs because this process runs: no
 * tab, phone or development session is involved.
 *
 *   LELU_SOCIETY       "off" leaves it out entirely (default: on)
 *   LELU_SOCIETY_DIR   where it is saved (default: `society/` beside the
 *                      runtime store, .lelu-runtime/)
 *   LELU_SOCIETY_PACE  multiplies every waiting time (default 1)
 *   LELU_SOCIETY_MODEL_CALLS_PER_DAY  cap on free-provider calls
 *                      (default 24, 0 = rules only)
 *   LELU_GAUNTLET      "off" leaves engineering challenges alone
 *   LELU_GAUNTLET_CALLS_PER_DAY  their cap on free-provider calls (default 60)
 *   LELU_SOCIETY_ENGINEERING  "off" keeps agents out of the source
 *
 * READING is open to whoever may open the app (the access gate stands in
 * front of every route). Source patches need a signed-in user. Every
 * CONTROL needs the owner's role or the engineering token.
 * ==========================================================
 */

import { randomBytes } from "node:crypto";
import { statfsSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import os from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { engineerAuthVerdict } from "./engineerAuth.ts";
import { createGuard, sendRefusal, type Guard, type Requirement } from "./requestGuard.ts";
import { defaultRuntimeStoreFile } from "./runtimePersistence.ts";
import { createSocietyEngineering } from "./societyEngineering.ts";
import { createSocietyGauntlet } from "./societyGauntlet.ts";
import { createSocietyStorage } from "./societyStorage.ts";

/** Non-literal: a literal would pull the whole application graph into the server's type program. */
const SOCIETY_MODULE = "../src/core/society/boot.ts";

type Result = { ok: boolean; reason: string; workId?: string };
interface Runtime {
  snapshot(): { mode: string; degraded: string | null };
  control(action: Record<string, unknown>): Result;
  request(regionId: string): Result;
  review(id: string, decision: Record<string, unknown>): Result;
}
interface Society {
  runtime: Runtime;
  views: {
    societyView(r: Runtime): Record<string, unknown> | null;
    agentProfile(r: Runtime, key: string): unknown;
    relationshipDetail(r: Runtime, id: string): unknown;
    workDetail(r: Runtime, id: string): unknown;
    regionDetail(r: Runtime, id: string): unknown;
    challengeDetail(r: Runtime, id: string): { attempt: number } | null;
  };
  syncAgents(raw: unknown[]): unknown;
  stop(): void;
}

let society: Society | null = null;
let gauntlet: ReturnType<typeof createSocietyGauntlet> | null = null;
let storage: ReturnType<typeof createSocietyStorage> | null = null;
let reason = "The society has not been started.";

const env = (name: string): string => (process.env[name] ?? "").trim();
const isOff = (value: string): boolean => /^(off|0|false|no|disabled)$/i.test(value);
const number = (name: string, fallback: number, min: number, max: number): number => {
  const raw = env(name);
  const value = Number(raw);
  return raw && Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
};

export interface SocietyBootStatus {
  running: boolean;
  reason: string;
}

export async function installSociety(options: { root?: string } = {}): Promise<SocietyBootStatus> {
  if (society) return { running: true, reason };
  if (isOff(env("LELU_SOCIETY"))) {
    reason = "The agent society is switched off (LELU_SOCIETY).";
    return { running: false, reason };
  }
  const root = options.root ?? process.cwd();
  const directory = env("LELU_SOCIETY_DIR") || path.join(path.dirname(defaultRuntimeStoreFile()), "society");
  try {
    storage = createSocietyStorage(directory);
    const { startSociety } = (await import(SOCIETY_MODULE)) as { startSociety: (o: Record<string, unknown>) => Society };
    const instance = `${os.hostname()}-${process.pid}-${randomBytes(3).toString("hex")}`;
    society = startSociety({
      storage,
      instance,
      ...(isOff(env("LELU_SOCIETY_ENGINEERING")) ? {} : { engineering: createSocietyEngineering({ root, workspaces: path.join(directory, "workspaces") }) }),
      ...(isOff(env("LELU_GAUNTLET")) ? {} : { gauntlet: (gauntlet = createSocietyGauntlet({ root, directory: path.join(directory, "gauntlet") })) }),
      metrics: () => {
        let freeDiskMb: number | null = null;
        try {
          const fs = statfsSync(directory);
          freeDiskMb = Math.round((fs.bavail * fs.bsize) / 1048576);
        } catch {
          /* not every filesystem reports it */
        }
        return { rssMb: Math.round(process.memoryUsage().rss / 1048576), freeDiskMb, loadPerCore: Math.round((os.loadavg()[0] / Math.max(1, os.cpus().length)) * 100) / 100, uptimeSeconds: Math.round(process.uptime()) };
      },
      pace: number("LELU_SOCIETY_PACE", 1, 0.01, 20),
      tickMs: number("LELU_SOCIETY_TICK_MS", 2000, 100, 60_000),
      simEveryMs: number("LELU_SOCIETY_SIM_MS", 10_000, 250, 600_000),
      limits: { modelCallsPerDay: number("LELU_SOCIETY_MODEL_CALLS_PER_DAY", 24, 0, 1000), challengeCallsPerDay: number("LELU_GAUNTLET_CALLS_PER_DAY", 60, 0, 2000) },
    });
    const { mode } = society.runtime.snapshot();
    reason = mode === "leader" ? `The agent society is running, saved in ${directory}.` : "Another process is running the society; this one is standing by.";
    // The last chance to leave cleanly, whichever way the process ends.
    process.once("exit", stopSociety);
    return { running: true, reason };
  } catch (error) {
    society = null;
    reason = `The agent society could not start: ${error instanceof Error ? error.message : String(error)}`;
    return { running: false, reason };
  }
}

export function stopSociety(): void {
  const current = society;
  society = null;
  if (!current) return;
  reason = "The society was stopped.";
  try {
    current.stop();
  } catch (error) {
    console.warn("[LÉLU society] stop:", error instanceof Error ? error.message : error);
  }
}

async function readJson(req: IncomingMessage, max = 512 * 1024): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > max) throw new Error("The request is too large.");
    chunks.push(chunk as Buffer);
  }
  const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("A JSON object is expected.");
  return parsed as Record<string, unknown>;
}

const CONTROLS = new Set(["suspend", "resume", "pause-all", "resume-all", "emergency-stop", "approve", "reject", "develop"]);

export function createSocietyApi(options: { guard?: Guard } = {}) {
  const guard = options.guard ?? createGuard();
  /** The state is some 100 KB of repetitive JSON, polled by phones: compress it when the browser can read that. */
  const sendCompressed = (req: IncomingMessage, res: ServerResponse, body: unknown): void => {
    if (!/\bgzip\b/.test(String(req.headers["accept-encoding"] ?? ""))) return send(res, 200, body);
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Encoding", "gzip");
    res.setHeader("Vary", "Accept-Encoding");
    res.end(gzipSync(JSON.stringify(body), { level: 4 }));
  };
  const send = (res: ServerResponse, status: number, body: unknown): void => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(body));
  };
  const allow = async (req: IncomingMessage, res: ServerResponse, who: Requirement, bucket: string, max: number): Promise<boolean> => {
    if (engineerAuthVerdict(req).ok) return true;
    const decision = await guard.check(req, who, bucket, { max, windowMs: 60_000 });
    if (!decision.ok) sendRefusal(res, decision);
    return decision.ok;
  };

  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const url = new URL(req.url ?? "/", "http://local");
    const [, area = "", id = ""] = url.pathname.replace(/^\/api\/society/, "").split("/").map(decodeURIComponent);
    if (!society || !storage) return send(res, 200, { available: false, reason });
    const { runtime, views } = society;
    if (req.method === "GET") {
      if (area === "state") return sendCompressed(req, res, views.societyView(runtime) ?? { available: false, reason: "The society has not saved anything yet." });
      if (area === "events") {
        const limit = Math.max(1, Math.min(500, Number(url.searchParams.get("limit")) || 120));
        const head = Number((storage.lastEvent() as { seq?: number } | null)?.seq ?? 0);
        const since = url.searchParams.has("since") ? Math.max(0, Number(url.searchParams.get("since")) || 0) : Math.max(0, head - limit);
        return send(res, 200, { events: storage.readEvents(since, limit), head });
      }
      if (area === "patch") {
        if (!(await allow(req, res, "user", "society-patch", 60))) return;
        const patch = storage.readPatch(id);
        return patch === null ? send(res, 404, { ok: false, error: "There is no such patch." }) : send(res, 200, { ok: true, patch });
      }
      if (area === "challenge") {
        const record = views.challengeDetail(runtime, id);
        if (!record) return send(res, 404, { ok: false, error: "There is no such challenge." });
        const attempt = Math.max(1, Number(url.searchParams.get("attempt")) || record.attempt);
        // What every turn did is public to a signed-in user; the raw answers are for whoever reviews.
        const turns = (gauntlet?.transcript(id, attempt) ?? []) as Array<Record<string, unknown>>;
        const raw = url.searchParams.has("raw") && (await allow(req, res, "admin", "society-review", 60));
        if (url.searchParams.has("raw") && !raw) return;
        return send(res, 200, { record, attempt, turns: raw ? turns : turns.map(({ at, phase, turn, agent, by, tokens, did }) => ({ at, phase, turn, agent, by, tokens, did })) });
      }
      const detail = area === "agent" ? views.agentProfile(runtime, id) : area === "relationship" ? views.relationshipDetail(runtime, id) : area === "work" ? views.workDetail(runtime, id) : area === "region" ? views.regionDetail(runtime, id) : null;
      return detail ? send(res, 200, detail) : send(res, 404, { ok: false, error: "There is nothing by that name." });
    }
    if (req.method !== "POST") return send(res, 405, { ok: false, error: "Use GET or POST." });
    if (area === "agents") {
      if (!(await allow(req, res, "user", "society-agents", 20))) return;
      const body = await readJson(req);
      return send(res, 200, { ok: true, ...(society.syncAgents(Array.isArray(body.agents) ? body.agents : []) as object) });
    }
    if (area === "review") {
      if (!(await allow(req, res, "admin", "society-review", 60))) return;
      const body = await readJson(req, 32 * 1024);
      const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
      const verdict = text(body.verdict, 20);
      if (!["accepted", "returned", "failed", "authorised"].includes(verdict)) return send(res, 400, { ok: false, error: "That is not a verdict." });
      const scores = body.scores && typeof body.scores === "object" ? Object.fromEntries(Object.entries(body.scores).slice(0, 20).map(([k, v]) => [k.slice(0, 40), Math.max(0, Math.min(3, Number(v) || 0))])) : undefined;
      const result = runtime.review(id, { verdict, by: text(body.by, 60), notes: text(body.notes, 4000), commit: text(body.commit, 60), attempts: Math.max(0, Math.min(4, Number(body.attempts) || 0)), ...(scores ? { scores } : {}) });
      return send(res, result.ok ? 200 : 409, result);
    }
    if (area === "control") {
      if (!(await allow(req, res, "admin", "society-control", 60))) return;
      const body = await readJson(req, 8 * 1024);
      const kind = String(body.kind ?? "");
      if (!CONTROLS.has(kind)) return send(res, 400, { ok: false, error: "That is not a control." });
      const text = (v: unknown) => (typeof v === "string" ? v.slice(0, 200) : "");
      const result = kind === "develop" ? runtime.request(text(body.region)) : runtime.control({ kind, agent: text(body.agent), id: text(body.id), ...(body.reason ? { reason: text(body.reason) } : {}) });
      return send(res, result.ok ? 200 : 409, { ok: result.ok, reason: result.reason, ...(result.workId ? { workId: result.workId } : {}) });
    }
    return send(res, 404, { ok: false, error: "There is nothing by that name." });
  };

  return {
    attach(m: { use: (route: string, fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void }): void {
      m.use("/api/society", (req, res) => {
        handle(req, res).catch((error: unknown) => {
          if (!res.headersSent) send(res, 400, { ok: false, error: error instanceof Error ? error.message : "The request failed." });
        });
      });
    },
  };
}
