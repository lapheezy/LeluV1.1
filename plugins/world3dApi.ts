/**
 * LÉLU — 3D BACKENDS ON THE HOST (3D World Expansion)
 *
 *   GET  /api/world3d/status    processor, memory, graphics card, Blender, the 3D generation server
 *   POST /api/world3d/blender   {job: tidy|remesh|round|render, glb: base64, options}   → {file: base64}
 *   POST /api/world3d/generate  {image: base64, seed?, steps?, texture?}                → {uid}
 *   GET  /api/world3d/generate?uid=…                                                    → {status, file?}
 *
 * All of it is optional: with nothing installed, status says so and the app makes everything by itself.
 * Blender is found at LELU_BLENDER or on the PATH and runs one fixed script (scripts/world3d/blender_job.py) on one file
 * at a time. Hunyuan3D 2.1 is a server somebody runs on their own graphics card: LELU_HUNYUAN3D_URL, with HY3D_API_KEY
 * if it asks for one. The address and the key come only from this host's environment, never from a request.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { cpus, freemem, loadavg, tmpdir, totalmem } from "node:os";
import path from "node:path";

type Req = { url?: string; method?: string; headers?: Record<string, string | string[] | undefined>; on?: (event: string, cb: (chunk?: unknown) => void) => void };
type Res = { statusCode: number; setHeader: (k: string, v: string) => void; end: (body?: string) => void; on?: (event: string, cb: () => void) => void; writableEnded?: boolean };
const MAX_BODY = 90 * 1_048_576, JOBS = ["tidy", "remesh", "round", "render"];
const SCRIPT = () => path.join(process.cwd(), "scripts", "world3d", "blender_job.py");

let blenderSeen: { path: string; version: string } | null | undefined;
function blender(): { path: string; version: string } | null {
  if (blenderSeen !== undefined) return blenderSeen;
  const bin = process.env.LELU_BLENDER?.trim() || "blender";
  const r = spawnSync(bin, ["-b", "--version"], { timeout: 20_000, encoding: "utf8" }), v = /Blender\s+(\d+\.\d+(?:\.\d+)?)/.exec(r.stdout ?? "")?.[1];
  return (blenderSeen = v && existsSync(SCRIPT()) ? { path: bin, version: v } : null);
}
let gpuSeen: string | null | undefined;
function gpu(): string | null { if (gpuSeen !== undefined) return gpuSeen; const r = spawnSync("nvidia-smi", ["--query-gpu=name,memory.total", "--format=csv,noheader"], { timeout: 4000, encoding: "utf8" }); return (gpuSeen = r.status === 0 && r.stdout.trim() ? r.stdout.trim().split("\n")[0] : null); }
const generator = () => { const u = process.env.LELU_HUNYUAN3D_URL?.trim(); return u && /^https?:\/\//.test(u) ? u.replace(/\/+$/, "") : null; };
const askGenerator = (route: string, init: RequestInit = {}, ms = 30_000) => fetch(`${generator()}${route}`, { ...init, signal: AbortSignal.timeout(ms), headers: { "content-type": "application/json", ...(process.env.HY3D_API_KEY ? { authorization: `Bearer ${process.env.HY3D_API_KEY}` } : {}) } });

let busy = false;
async function runBlender(job: string, glb: Buffer, options: Record<string, unknown>, res: Res): Promise<{ file: string; mime: string; seconds: number; note: string }> {
  const b = blender(); if (!b) throw Object.assign(new Error("Blender is not installed on this host"), { code: 501 });
  if (busy) throw Object.assign(new Error("Blender is already working on something; try again in a moment"), { code: 429 });
  busy = true; const dir = await mkdtemp(path.join(tmpdir(), "lelu-blender-")), started = Date.now();
  try {
    const src = path.join(dir, "in.glb"), out = path.join(dir, job === "render" ? "out.png" : "out.glb"); await writeFile(src, glb);
    const log = await new Promise<string>((ok, no) => {
      // Only what a headless program needs: none of LÉLU's keys reach it.
      const p = spawn(b.path, ["-b", "--factory-startup", "-noaudio", "--python-exit-code", "1", "-P", SCRIPT(), "--", src, out, job, JSON.stringify(options)], { cwd: dir, env: { PATH: process.env.PATH ?? "", HOME: dir, ...(process.env.LD_LIBRARY_PATH ? { LD_LIBRARY_PATH: process.env.LD_LIBRARY_PATH } : {}) } });
      let text = ""; const add = (c: unknown) => { text = (text + String(c)).slice(-20_000); }, limit = setTimeout(() => { p.kill("SIGKILL"); no(new Error("Blender took longer than three minutes and was stopped")); }, 180_000);
      p.stdout.on("data", add); p.stderr.on("data", add); res.on?.("close", () => { if (!res.writableEnded) p.kill("SIGKILL"); });
      p.on("error", (e) => { clearTimeout(limit); no(e); }); p.on("close", (code) => { clearTimeout(limit); if (code === 0) ok(text); else no(new Error(`Blender stopped: ${text.trim().split("\n").filter((l) => /error|lelu|holds/i.test(l)).at(-1)?.slice(0, 200) ?? `code ${code}`}`)); });
    });
    const done = JSON.parse(/LELU-JOB (\{.*\})/.exec(log)?.[1] ?? "{}") as { before?: number; after?: number };
    return { file: (await readFile(out)).toString("base64"), mime: job === "render" ? "image/png" : "model/gltf-binary", seconds: Math.round((Date.now() - started) / 100) / 10, note: job === "render" ? `path-traced by Blender ${b.version}` : `${done.before} → ${done.after} faces, Blender ${b.version}` };
  } finally { busy = false; await rm(dir, { recursive: true, force: true }); }
}

export function createWorld3dApi() {
  const json = (res: Res, payload: unknown, status = 200) => { res.statusCode = status; res.setHeader("Content-Type", "application/json"); res.setHeader("Cache-Control", "no-store"); res.end(JSON.stringify(payload)); };
  const body = (req: Req) => new Promise<Record<string, unknown>>((ok, no) => {
    const parts: Buffer[] = []; let n = 0; if (!req.on) return ok({});
    req.on("data", (c) => { const b = Buffer.isBuffer(c) ? c : Buffer.from(String(c)); n += b.length; if (n > MAX_BODY) no(Object.assign(new Error("the file is too large"), { code: 413 })); else parts.push(b); });
    req.on("end", () => { try { ok(JSON.parse(Buffer.concat(parts).toString("utf8") || "{}")); } catch { no(Object.assign(new Error("the request could not be read"), { code: 400 })); } }); req.on("error", () => no(new Error("the request broke off")));
  });
  const handle = async (req: Req, res: Res, next: () => void) => {
    const [route, query = ""] = (req.url ?? "").replace(/^\/api\/world3d/, "").split("?"), method = (req.method ?? "GET").toUpperCase();
    try {
      if (method !== "GET" && String(req.headers?.["sec-fetch-site"] ?? "same-origin") === "cross-site") return json(res, { ok: false, error: "only LÉLU's own pages may use this" }, 403);
      if (method === "GET" && (route === "" || route === "/" || route === "/status")) {
        const b = blender(), url = generator(); let health: string | null = null;
        if (url) health = await askGenerator("/health", {}, 4000).then(async (r) => (r.ok ? String(((await r.json()) as { status?: string }).status ?? "up") : null)).catch(() => null);
        return json(res, { ok: true, cpu: { cores: cpus().length, load: Math.round(loadavg()[0] * 10) / 10 }, memory: { totalMB: Math.round(totalmem() / 1_048_576), freeMB: Math.round(freemem() / 1_048_576) }, gpu: gpu(), blender: b ? { version: b.version, busy, jobs: JOBS } : null, generator: url ? { configured: true, up: health !== null } : { configured: false, up: false } });
      }
      if (method === "POST" && route === "/blender") {
        const q = await body(req), job = String(q.job ?? ""); if (!JOBS.includes(job)) return json(res, { ok: false, error: `job must be one of ${JOBS.join(", ")}` }, 400);
        const glb = Buffer.from(String(q.glb ?? ""), "base64"); if (glb.subarray(0, 4).toString("latin1") !== "glTF") return json(res, { ok: false, error: "a GLB file is needed" }, 400);
        const o = (q.options && typeof q.options === "object" ? q.options : {}) as Record<string, unknown>, options = Object.fromEntries(Object.entries(o).filter(([k, v]) => ["ratio", "voxel", "width", "height", "samples"].includes(k) ? Number.isFinite(v) : k === "background" && /^#[0-9a-f]{6}$/i.test(String(v))));
        return json(res, { ok: true, ...(await runBlender(job, glb, options, res)) });
      }
      if (route === "/generate") {
        if (!generator()) return json(res, { ok: false, error: "no 3D generation server is set up (LELU_HUNYUAN3D_URL)" }, 501);
        if (method === "POST") {
          const q = await body(req), image = String(q.image ?? ""); if (image.length < 100) return json(res, { ok: false, error: "a picture is needed" }, 400);
          const r = await askGenerator("/send", { method: "POST", body: JSON.stringify({ image, remove_background: true, texture: q.texture === true, seed: Math.max(0, Math.floor(Number(q.seed ?? 1234))) || 0, num_inference_steps: Math.max(1, Math.min(20, Math.floor(Number(q.steps ?? 5)))) }) });
          if (!r.ok) return json(res, { ok: false, error: r.status === 503 || r.status === 429 ? "the generation server is busy" : `the generation server answered ${r.status}` }, 502);
          return json(res, { ok: true, uid: String(((await r.json()) as { uid?: string }).uid ?? "") });
        }
        const uid = new URLSearchParams(query).get("uid") ?? ""; if (!/^[0-9a-f-]{16,64}$/i.test(uid)) return json(res, { ok: false, error: "which one?" }, 400);
        const r = await askGenerator(`/status/${uid}`); if (!r.ok) return json(res, { ok: false, error: `the generation server answered ${r.status}` }, 502);
        const s = (await r.json()) as { status?: string; model_base64?: string; message?: string };
        return json(res, { ok: true, status: s.status ?? "unknown", ...(s.model_base64 ? { file: s.model_base64 } : {}), ...(s.message ? { message: s.message.slice(0, 200) } : {}) });
      }
      return next();
    } catch (error) { const e = error as Error & { code?: number }; json(res, { ok: false, error: /fetch failed|aborted|timeout/i.test(e.message) ? "the generation server did not answer" : e.message }, typeof e.code === "number" ? e.code : 502); }
  };
  return { attach(middlewares: { use: (route: string, fn: (req: Req, res: Res, next: () => void) => void) => void }) { middlewares.use("/api/world3d", (req, res, next) => { void handle(req, res, next); }); } };
}
