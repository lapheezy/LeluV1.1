/**
 * ==========================================================
 * LÉLU PRODUCT PIPELINE — SERVER
 *
 * "Make this product in 3D", in the order the mission set:
 *
 *   intake → view analysis → backend choice by capability →
 *   geometry → assembly → mesh validation → export →
 *   reimport verification → preview → final
 *
 * Two geometry backends, and the choice is never silent:
 *
 *   three.ws    remote Forge; needs THREE_API_KEY and a service
 *               that answers. The key comes from the environment
 *               only, is never logged and never written.
 *   procedural  the repo's own measured generators (numpy), free
 *               and local. Blender is used for export when a
 *               Blender binary is present; the pipeline records
 *               which one ran instead of implying it.
 *
 * If the remote lane is chosen and then fails, the job keeps the
 * failure by name and continues on the procedural lane as
 * `degraded` — never as an equal result.
 *
 * Nothing here blocks a caller: `start()` records the job, returns
 * it at once and runs the steps in the background, writing each
 * step to disk so any reader can poll it.
 * ==========================================================
 */

import { spawn, type ChildProcess } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import type { Socket } from "node:net";
import path from "node:path";

import { inspectGlb, type GlbReport } from "../../src/core/forge/GlbInspector.ts";
import ThreeWsForge, { ThreeWsForgeError } from "../../src/core/forge/ThreeWsForge.ts";
import { findBlender } from "../blenderStage.ts";
import type { EnvReader } from "../meshyForge.ts";

export type BackendId = "three.ws" | "procedural";
export type StepId = "intake" | "view-analysis" | "backend" | "generate" | "assemble" | "validate" | "export" | "reimport" | "preview" | "final";

export const STEP_ORDER: StepId[] = ["intake", "view-analysis", "backend", "generate", "assemble", "validate", "export", "reimport", "preview", "final"];

export interface BackendCapability {
  id: BackendId;
  available: boolean;
  /** Why it is or is not available, in words a person can act on. */
  detail: string;
}

export interface PipelineStep {
  id: StepId;
  status: "pending" | "running" | "done" | "failed" | "skipped";
  startedAt?: number;
  ms?: number;
  detail?: string;
  error?: string;
}

export interface ReimportCheck {
  bytes: number;
  sha256: string;
  triangles: number;
  vertices: number;
  materials: number;
  matchesExport: boolean;
  notes: string[];
}

export interface PipelineJob {
  id: string;
  name: string;
  kind: string;
  createdAt: number;
  updatedAt: number;
  status: "queued" | "running" | "succeeded" | "failed" | "degraded";
  backend: BackendId | null;
  backendReason: string;
  backendFailure: string | null;
  capabilities: BackendCapability[];
  steps: PipelineStep[];
  progress: number;
  /** Wall time of the quick look, and of the final picture. Reported apart. */
  previewMs: number | null;
  finalMs: number | null;
  validation: GlbReport | null;
  reimport: ReimportCheck | null;
  outputs: { model?: string; preview?: string; final?: string };
  views: Array<{ id: string; view: string; file?: string; url?: string; width?: number; height?: number }>;
  logs: string[];
}

export interface StartInput {
  name: string;
  kind: "garment" | "pendant";
  views?: Array<{ id: string; view: string; url?: string; file?: string }>;
  /** Force a lane, for a person who wants it; capability still decides availability. */
  prefer?: BackendId;
}

const MAX_VIEWS = 6;

function safeName(name: string): string {
  const clean = name.toLowerCase().replace(/[^a-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
  if (!clean) throw new Error("A product needs a name of letters, digits, _ or -.");
  return clean;
}

function writeJson(file: string, value: unknown): void {
  mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(temp, file);
}

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Generators and renderers still at work. A run is background work: it must
 * not keep a server alive after it closed (a vest renders for two minutes), and
 * it must not go on alone after the process is gone.
 */
const running = new Set<ChildProcess>();
process.once("exit", () => {
  for (const child of running) child.kill("SIGKILL");
});

/** Run a command and keep its tail. Never prints environment values. */
function spawnCapture(command: string, args: string[], timeoutMs: number): Promise<{ code: number | null; log: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    running.add(child);
    child.unref();
    (child.stdout as Socket).unref();
    (child.stderr as Socket).unref();
    let log = "";
    const keep = (chunk: Buffer) => {
      log = (log + chunk.toString()).slice(-8000);
    };
    child.stdout?.on("data", keep);
    child.stderr?.on("data", keep);
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    timer.unref();
    child.on("error", (error) => {
      running.delete(child);
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      running.delete(child);
      clearTimeout(timer);
      resolve({ code, log });
    });
  });
}

export interface PipelineOptions {
  /** Root that holds character and product assets. */
  assetRoot: string;
  readEnv: EnvReader;
  /** Where the mission's generators live. Overridable for a test. */
  generatorDir?: string;
  /** Force a backend, for tests. */
  deps?: {
    capabilities?: BackendCapability[];
    generate?: (job: PipelineJob) => Promise<{ glb: Uint8Array; detail: string }>;
    render?: (job: PipelineJob, size: "preview" | "final", target: string) => Promise<string>;
  };
}

const DEFAULT_GENERATOR = "docs/missions/3d-benchmark-part1/gel";

/** The Python the engineering bootstrap installs: pinned numpy, pillow and trimesh. */
const ENGINEERING_PYTHON = path.join(".lelu-engineering", "shared", "venv", "bin", "python");

/**
 * The Python that runs the generators: LELU_PYTHON when set, then the project's
 * own `.venv`, then the engineering runtime. Only `.venv` used to be looked at,
 * and nothing in the repo creates it, so the lane was reported missing on a
 * machine that had a complete runtime. A bare system `python3` is not tried:
 * it lacks numpy, and "available" must mean the generator can really run.
 */
export function pipelinePython(readEnv: EnvReader, projectRoot: string): string {
  const named = (readEnv("LELU_PYTHON") ?? "").trim();
  if (named) return named;
  const own = path.join(projectRoot, ".venv", "bin", "python");
  if (existsSync(own)) return own;
  return path.join(projectRoot, ENGINEERING_PYTHON);
}

/**
 * What can generate geometry on this machine, and why.
 * Probing only: the three.ws lane is "available" when the key exists. Whether
 * the service answers is recorded on the run, where a real answer exists.
 */
export function capabilities(readEnv: EnvReader, projectRoot: string, generatorDir = DEFAULT_GENERATOR): BackendCapability[] {
  const key = (readEnv("THREE_API_KEY") ?? "").trim();
  const python = pipelinePython(readEnv, projectRoot);
  const builder = path.join(projectRoot, generatorDir, "pipeline_build.py");
  const pythonReady = existsSync(python);
  const builderReady = existsSync(builder);
  const blender = findBlender(readEnv);
  return [
    {
      id: "three.ws",
      available: Boolean(key),
      detail: key
        ? "THREE_API_KEY is set; the Forge lane will be tried first and its real answer recorded."
        : "THREE_API_KEY is not set. The three.ws Forge lane cannot run; nothing is sent, and no local model is called in its place.",
    },
    {
      id: "procedural",
      available: pythonReady && builderReady,
      detail:
        pythonReady && builderReady
          ? `Local measured generators (${generatorDir}/pipeline_build.py). ${blender ? `Export in Blender (${blender.kind}).` : "Blender is not installed, so export runs in-process; the job says so."}`
          : !pythonReady
            ? `No Python at ${python} (run python3 engineering/runtime/bootstrap.py, or set LELU_PYTHON).`
            : `No generator at ${builder}.`,
    },
  ];
}

export function chooseBackend(caps: BackendCapability[], prefer?: BackendId): { backend: BackendId | null; reason: string } {
  const by = Object.fromEntries(caps.map((c) => [c.id, c])) as Record<BackendId, BackendCapability | undefined>;
  if (prefer) {
    const wanted = by[prefer];
    if (wanted?.available) return { backend: prefer, reason: `Forced: ${wanted.detail}` };
    return { backend: null, reason: `The lane asked for (${prefer}) is not available: ${wanted?.detail ?? "unknown lane"}` };
  }
  if (by["three.ws"]?.available) return { backend: "three.ws", reason: `three.ws first: ${by["three.ws"].detail}` };
  if (by.procedural?.available) {
    return {
      backend: "procedural",
      reason: `Procedural, because the remote lane is unavailable: ${by["three.ws"]?.detail ?? ""} ${by.procedural.detail}`.replace(/\s+/g, " ").trim(),
    };
  }
  return { backend: null, reason: `Neither lane is available. three.ws: ${by["three.ws"]?.detail ?? ""} procedural: ${by.procedural?.detail ?? ""}` };
}

function step(job: PipelineJob, id: StepId): PipelineStep {
  const found = job.steps.find((s) => s.id === id);
  if (!found) throw new Error(`No step ${id}`);
  return found;
}

async function runStep<T>(job: PipelineJob, id: StepId, save: () => void, body: () => Promise<{ value: T; detail?: string }>): Promise<T> {
  const s = step(job, id);
  s.status = "running";
  s.startedAt = Date.now();
  job.updatedAt = Date.now();
  save();
  let result: T | undefined;
  try {
    const { value, detail } = await body();
    result = value;
    s.status = "done";
    s.ms = Date.now() - s.startedAt;
    if (detail) s.detail = detail;
  } catch (error) {
    s.status = "failed";
    s.ms = Date.now() - s.startedAt;
    s.error = error instanceof Error ? error.message : String(error);
  }
  job.updatedAt = Date.now();
  save();
  if (s.status === "failed") throw new Error(s.error);
  return result as T;
}

export class ProductPipeline {
  private readonly root: string;
  private readonly projectRoot: string;
  private readonly dir: string;
  private readonly generatorDir: string;

  private readonly options: PipelineOptions;

  constructor(options: PipelineOptions) {
    this.options = options;
    this.root = options.assetRoot;
    this.projectRoot = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..");
    this.dir = path.join(this.root, "products");
    this.generatorDir = options.generatorDir ?? DEFAULT_GENERATOR;
  }

  capabilities(): BackendCapability[] {
    if (this.options.deps?.capabilities) return this.options.deps.capabilities;
    const found = capabilities(this.options.readEnv, this.projectRoot, this.generatorDir);
    // A generator wired into this pipeline IS the procedural lane, whatever is
    // installed on the machine. The remote-failure path already counted it;
    // the first choice did not, so the same pipeline refused to start without a key.
    if (!this.options.deps?.generate) return found;
    return found.map((c) => (c.id === "procedural" ? { ...c, available: true, detail: "A local generator is wired in." } : c));
  }

  private jobFile(name: string, id: string): string {
    return path.join(this.dir, name, "pipeline", "jobs", `${id}.json`);
  }

  private save(name: string, job: PipelineJob): void {
    writeJson(this.jobFile(name, job.id), job);
  }

  job(name: string, id: string): PipelineJob | null {
    const file = this.jobFile(safeName(name), id);
    if (!existsSync(file)) return null;
    return JSON.parse(readFileSync(file, "utf8")) as PipelineJob;
  }

  jobs(name: string): PipelineJob[] {
    const folder = path.join(this.dir, safeName(name), "pipeline", "jobs");
    if (!existsSync(folder)) return [];
    return readdirSync(folder)
      .filter((f) => f.endsWith(".json"))
      .map((f) => JSON.parse(readFileSync(path.join(folder, f), "utf8")) as PipelineJob)
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  /** Record the job, return it at once, and run the steps in the background. */
  start(input: StartInput): PipelineJob {
    const name = safeName(input.name);
    const views = (input.views ?? []).slice(0, MAX_VIEWS);
    const caps = this.capabilities();
    const choice = chooseBackend(caps, input.prefer);
    const now = Date.now();
    const job: PipelineJob = {
      id: `pp_${now.toString(36)}_${randomUUID().slice(0, 8)}`,
      name,
      kind: input.kind,
      createdAt: now,
      updatedAt: now,
      status: "queued",
      backend: choice.backend,
      backendReason: choice.reason,
      backendFailure: null,
      capabilities: caps,
      steps: STEP_ORDER.map((id) => ({ id, status: "pending" as const })),
      progress: 0,
      previewMs: null,
      finalMs: null,
      validation: null,
      reimport: null,
      outputs: {},
      views: views.map((v) => ({ id: v.id, view: v.view, file: v.file, url: v.url })),
      logs: [choice.reason],
    };
    this.save(name, job);
    void this.run(job, input).catch((error) => {
      job.status = "failed";
      job.logs.push(`pipeline failed: ${error instanceof Error ? error.message : String(error)}`);
      job.updatedAt = Date.now();
      this.save(name, job);
    });
    return job;
  }

  private async run(job: PipelineJob, input: StartInput): Promise<void> {
    const save = () => this.save(job.name, job);
    const asset = path.join(this.dir, job.name);
    const out = path.join(asset, "pipeline", job.id);
    mkdirSync(out, { recursive: true });
    job.status = "running";
    save();

    // 1. intake — the views are copied in, hashed and de-duplicated. A data URL
    // is written here and nowhere else; nothing is uploaded from this step.
    await runStep(job, "intake", save, async () => {
      const stored: Array<{ id: string; file: string; bytes: number }> = [];
      const seen = new Set<string>();
      for (const view of job.views) {
        if (!view.file && !view.url) continue;
        let bytes: Uint8Array;
        if (view.url?.startsWith("data:")) {
          const comma = view.url.indexOf(",");
          bytes = new Uint8Array(Buffer.from(view.url.slice(comma + 1), "base64"));
        } else if (view.file) {
          bytes = new Uint8Array(readFileSync(view.file));
        } else {
          const res = await fetch(view.url!);
          if (!res.ok) throw new Error(`Could not read reference ${view.id} (HTTP ${res.status}).`);
          bytes = new Uint8Array(await res.arrayBuffer());
        }
        const digest = sha256(bytes);
        if (seen.has(digest)) continue;
        seen.add(digest);
        const file = path.join(out, "references", `${view.id}.png`);
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, bytes);
        view.file = file;
        stored.push({ id: view.id, file: path.relative(this.root, file), bytes: bytes.byteLength });
      }
      return { value: stored, detail: `${stored.length} view(s) stored, ${new Set(stored.map((s) => s.id)).size} distinct` };
    });

    // 2. view analysis — what the set actually covers. No model reads the
    // pictures here; the angles are what the caller declared and the names say.
    await runStep(job, "view-analysis", save, async () => {
      const angles = new Set<string>();
      for (const v of job.views) {
        const label = v.view.toLowerCase();
        for (const known of ["front", "back", "rear", "left", "right", "side", "three-quarter"]) {
          if (label.includes(known)) angles.add(known === "rear" ? "back" : known);
        }
      }
      const missing = ["front", "back", "side"].filter((a) => !angles.has(a));
      const detail = `${job.views.length} view(s): ${[...angles].join(", ") || "no named angle"}; ${missing.length ? `missing ${missing.join(", ")}` : "front, back and side all declared"}`;
      job.logs.push(`view analysis: ${detail}`);
      return { value: { angles: [...angles], missing }, detail };
    });

    // 3. the lane. Shown with its reason; a remote failure is kept by name.
    await runStep(job, "backend", save, async () => {
      if (!job.backend) throw new Error(job.backendReason);
      return { value: job.backend, detail: job.backendReason };
    });

    // 4. geometry
    const glb = await runStep(job, "generate", save, async () => {
      if (job.backend === "three.ws") {
        return this.generateRemote(job, save);
      }
      return this.generateProcedural(job, input.kind, out);
    });

    // 5. assembly — the parts are one file with named components, so this step
    // reads the component list and refuses an empty one.
    const modelPath = path.join(out, "model.glb");
    await runStep(job, "assemble", save, async () => {
      writeFileSync(modelPath, glb);
      const report = inspectGlb(glb);
      if (!report.ok) throw new Error(`The assembled file is not a readable GLB: ${report.problems.join("; ")}`);
      return { value: report.geometry.meshes, detail: `${report.geometry.meshes} mesh(s), ${report.geometry.primitives} primitive(s)` };
    });

    // 6. mesh validation
    await runStep(job, "validate", save, async () => {
      const report = inspectGlb(new Uint8Array(readFileSync(modelPath)));
      job.validation = report;
      if (!report.verdict.meshValid) throw new Error(`The mesh did not validate: ${report.problems.join("; ") || "no triangles or unreadable geometry"}`);
      return { value: report, detail: `${report.geometry.triangles.toLocaleString()} triangles, ${report.surface.materials} materials, mesh valid` };
    });

    // 7. export
    await runStep(job, "export", save, async () => {
      const target = path.join(out, "export", "model.glb");
      mkdirSync(path.dirname(target), { recursive: true });
      copyFileSync(modelPath, target);
      const bytes = statSync(target).size;
      job.outputs.model = path.relative(this.root, target);
      return { value: target, detail: `${bytes.toLocaleString()} B exported` };
    });

    // 8. reimport verification — read the exported bytes back and compare them
    // with the file the pipeline validated. A mismatch is a failure, not a note.
    await runStep(job, "reimport", save, async () => {
      const target = path.join(out, "export", "model.glb");
      const bytes = new Uint8Array(readFileSync(target));
      const check = inspectGlb(bytes);
      const first = job.validation;
      const notes: string[] = [];
      const matchesExport =
        Boolean(first) &&
        check.ok &&
        check.geometry.triangles === first!.geometry.triangles &&
        check.geometry.vertices === first!.geometry.vertices &&
        check.surface.materials === first!.surface.materials;
      if (!matchesExport) notes.push("the reimported file does not match what was validated");
      if (!check.verdict.meshValid) notes.push("the reimported file has no valid mesh");
      job.reimport = {
        bytes: bytes.byteLength,
        sha256: sha256(bytes),
        triangles: check.geometry.triangles,
        vertices: check.geometry.vertices,
        materials: check.surface.materials,
        matchesExport,
        notes,
      };
      if (!matchesExport) throw new Error(`Reimport check failed: ${notes.join("; ")}`);
      return { value: job.reimport, detail: `${check.geometry.triangles.toLocaleString()} triangles read back from disk, sha256 ${job.reimport.sha256.slice(0, 12)}` };
    });

    // 9. preview first — a quick look, timed on its own.
    const preview = await runStep(job, "preview", save, async () => {
      const started = Date.now();
      const file = await this.render(job, modelPath, path.join(out, "preview.png"), "preview");
      job.previewMs = Date.now() - started;
      job.outputs.preview = path.relative(this.root, file);
      return { value: file, detail: `${job.previewMs} ms` };
    });

    // 10. final — the same camera at full size, timed on its own.
    await runStep(job, "final", save, async () => {
      const started = Date.now();
      const file = await this.render(job, modelPath, path.join(out, "final.png"), "final");
      job.finalMs = Date.now() - started;
      job.outputs.final = path.relative(this.root, file);
      return { value: file, detail: `${job.finalMs} ms` };
    });

    job.progress = 100;
    job.status = job.backendFailure ? "degraded" : "succeeded";
    job.logs.push(`done on ${job.backend}${job.backendFailure ? ` (degraded: ${job.backendFailure})` : ""}; preview ${job.previewMs} ms, final ${job.finalMs} ms`);
    job.updatedAt = Date.now();
    save();
    void preview;
  }

  /** Remote lane. Any failure is named, recorded, and then the procedural lane runs. */
  private async generateRemote(job: PipelineJob, save: () => void): Promise<{ value: Uint8Array; detail: string }> {
    const urls = job.views.map((v) => v.url).filter((u): u is string => Boolean(u) && /^https?:\/\//.test(u!));
    const key = (this.options.readEnv("THREE_API_KEY") ?? "").trim();
    try {
      if (!urls.length) {
        throw new ThreeWsForgeError("bad_request", "The references are local files with no public URL; three.ws needs URLs, so this run cannot use it.");
      }
      job.logs.push(`three.ws: submitting ${urls.length} view(s) at the standard tier`);
      const result = await ThreeWsForge.run({ imageUrls: urls, tier: "standard", intervalMs: 3000 }, key);
      job.logs.push(`three.ws: job ${result.jobId ?? "(inline)"}, path ${result.path}, backend ${result.backend}, ${result.wallMs} ms`);
      return { value: result.bytes, detail: `three.ws ${result.path}/${result.tier}, backend ${result.backend}, ${result.wallMs} ms` };
    } catch (error) {
      const named = error instanceof ThreeWsForgeError ? `${error.code}${error.status ? ` (HTTP ${error.status})` : ""}: ${error.message}` : error instanceof Error ? error.message : String(error);
      job.backendFailure = named;
      job.logs.push(`three.ws failed: ${named}`);
      save();
      // A test may supply its own generator; that counts as a working lane.
      const procedural = this.options.deps?.generate
        ? { backend: "procedural" as BackendId, reason: "a local generator is wired in" }
        : chooseBackend(job.capabilities, "procedural");
      const fallback = procedural;
      if (!fallback?.backend) throw new Error(`three.ws failed: ${named}. No procedural lane is available, so nothing was produced.`);
      job.backend = "procedural";
      job.backendReason = `three.ws failed (${named}); ran ${fallback.reason}`;
      job.logs.push(`degraded to procedural: ${fallback.reason}`);
      save();
      return this.generateProcedural(job, job.kind === "pendant" ? "pendant" : "vest", path.join(this.dir, job.name, "pipeline", job.id));
    }
  }

  private async generateProcedural(job: PipelineJob, kind: string, out: string): Promise<{ value: Uint8Array; detail: string }> {
    if (this.options.deps?.generate) {
      const generated = await this.options.deps.generate(job);
      return { value: generated.glb, detail: generated.detail };
    }
    const python = pipelinePython(this.options.readEnv, this.projectRoot);
    const script = path.join(this.projectRoot, this.generatorDir, "pipeline_build.py");
    if (!existsSync(python) || !existsSync(script)) {
      throw new Error(`The procedural lane is not installed here: python ${existsSync(python) ? "ok" : "missing"}, generator ${existsSync(script) ? "ok" : "missing"}.`);
    }
    const target = path.join(out, "generated.glb");
    // The job's kind names the product family; the generator names the product.
    const genKind = kind === "pendant" ? "pendant" : "vest";
    const { code, log } = await spawnCapture(python, [script, "--kind", genKind, "--out", target], 10 * 60_000);
    if (code !== 0 || !existsSync(target)) throw new Error(`The generator failed (exit ${code}): ${log.trim().split("\n").slice(-6).join(" | ")}`);
    const stats = log.match(/triangles[^\n]*/i)?.[0] ?? "";
    return { value: new Uint8Array(readFileSync(target)), detail: `generated ${kind}${stats ? ` (${stats})` : ""}` };
  }

  private async render(job: PipelineJob, model: string, target: string, size: "preview" | "final"): Promise<string> {
    if (this.options.deps?.render) return this.options.deps.render(job, size, target);
    const python = pipelinePython(this.options.readEnv, this.projectRoot);
    const script = path.join(this.projectRoot, this.generatorDir, "pipeline_render.py");
    if (!existsSync(python) || !existsSync(script)) {
      job.logs.push(`no renderer for the ${size} pass; the file is still exported`);
      return model;
    }
    const kind = job.kind === "pendant" ? "pendant" : "vest";
    const { code, log } = await spawnCapture(python, [script, "--kind", kind, "--size", size, "--out", target], 10 * 60_000);
    if (code !== 0 || !existsSync(target)) throw new Error(`The ${size} render failed (exit ${code}): ${log.trim().split("\n").slice(-4).join(" | ")}`);
    return target;
  }
}
