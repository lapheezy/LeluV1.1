/**
 * LÉLU — WHAT CAN MAKE 3D, HERE AND NOW (3D World Expansion)
 *
 * Every way of making 3D behind one door. Each says what it can do, whether it is there right now and why not, and what
 * is used instead. The ones that run on this device are always there, so nothing here ever needs a paid service, a
 * graphics card or a network. The rest (Blender, a Hunyuan3D server, Modly on the person's own computer) are asked first
 * only when somebody chose them, and when they are missing or fail the work is done here and the result says so.
 */
import { exportScene } from "../creative/kit/Scene3D";
import { pixelsOf, registerImage } from "../creative/kit/SceneGeometry";
import { importModel } from "./GlbImport";
import { pictureToParts, type Solidity } from "./ImageTo3D";
import type { EditableWorld, NewObject, Vec3 } from "./WorldDocument";

export type Ability = "text" | "picture" | "solids" | "finish" | "render" | "import";
export type State = "ready" | "off" | "missing" | "unreachable" | "approval";
export interface Backend { id: string; label: string; where: "this device" | "this host" | "your computer" | "another server" | "paid service"; does: Ability[]; what: string; license: string; state: State; detail: string; instead?: string }
export interface Machine { cores: number | null; memoryGB: number | null; webgl: string | null; webgpu: boolean; phone: boolean; host: { cores: number; freeMB: number; totalMB: number; gpu: string | null } | null }
interface HostStatus { ok: boolean; cpu: { cores: number; load: number }; memory: { totalMB: number; freeMB: number }; gpu: string | null; blender: { version: string; busy: boolean } | null; generator: { configured: boolean; up: boolean } }

const MODLY_KEY = "lelu-world3d-modly";
/** Where the person runs Modly. Nothing is contacted until they give the address themselves. */
export const modlyAddress = (): string | null => { try { return localStorage.getItem(MODLY_KEY); } catch { return null; } };
export function setModly(address: string | null): void {
  if (address === null) { localStorage.removeItem(MODLY_KEY); return; }
  const u = new URL(address); if (!["127.0.0.1", "localhost", "[::1]"].includes(u.hostname)) throw new Error("Modly runs on your own computer: give an address such as http://127.0.0.1:8765");
  localStorage.setItem(MODLY_KEY, u.origin);
}
const api = async <T>(route: string, init?: RequestInit): Promise<T> => { const r = await fetch(`/api/world3d${route}`, init), j = (await r.json().catch(() => null)) as (T & { ok?: boolean; error?: string }) | null; if (!j) throw new Error("this host has no 3D backends"); if (j.ok === false) throw new Error(j.error ?? `the host answered ${r.status}`); return j; };
const post = <T>(route: string, data: unknown, signal?: AbortSignal) => api<T>(route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data), signal });
const hostStatus = () => api<HostStatus>("/status", { signal: AbortSignal.timeout(25_000) }).catch(() => null);

export async function machine(host?: HostStatus | null): Promise<Machine> {
  const h = host === undefined ? await hostStatus() : host, n = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { deviceMemory?: number; gpu?: { requestAdapter(): Promise<unknown> } });
  let webgl: string | null = null;
  if (typeof document !== "undefined") { const g = document.createElement("canvas").getContext("webgl2"); if (g) { const e = g.getExtension("WEBGL_debug_renderer_info"); webgl = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)).slice(0, 90); g.getExtension("WEBGL_lose_context")?.loseContext(); } }
  const webgpu = n?.gpu ? !!(await Promise.race([n.gpu.requestAdapter().catch(() => null), new Promise((ok) => setTimeout(() => ok(null), 1200))])) : false;
  return { cores: n?.hardwareConcurrency ?? null, memoryGB: n?.deviceMemory ?? null, webgl, webgpu, phone: typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches, host: h ? { cores: h.cpu.cores, freeMB: h.memory.freeMB, totalMB: h.memory.totalMB, gpu: h.gpu } : null };
}

/** Everything that can make 3D, and the truth about each at this moment. */
export async function backends(): Promise<{ machine: Machine; list: Backend[] }> {
  const host = await hostStatus(), m = await machine(host), wasm = typeof WebAssembly === "object", modly = modlyAddress();
  const modlyUp = modly ? await fetch(`${modly}/health`, { signal: AbortSignal.timeout(2500) }).then((r) => r.ok).catch(() => false) : false;
  const broker = await fetch("/api/model/status", { signal: AbortSignal.timeout(4000) }).then(async (r) => (r.ok ? JSON.stringify(await r.json()) : "")).catch(() => "");
  const list: Backend[] = [
    { id: "recipes", label: "Recipes and shapes", where: "this device", does: ["text"], what: "builds known things, solids and scenes from words", license: "part of LÉLU", state: "ready", detail: "always here" },
    { id: "builders", label: "Parametric builders", where: "this device", does: ["text"], what: "engines, gearboxes, buildings, molecules, circuits, furniture and garments", license: "part of LÉLU", state: "ready", detail: "always here" },
    { id: "picture", label: "Picture to parts", where: "this device", does: ["picture"], what: "turns a picture into separate, editable parts with depth; the back is a guess", license: "part of LÉLU (method after img2threejs, Apache-2.0)", state: "ready", detail: "always here" },
    { id: "import", label: "Model files", where: "this device", does: ["import"], what: "reads GLB, glTF, OBJ and STL into editable parts", license: "three.js, MIT", state: "ready", detail: "always here" },
    { id: "sculta", label: "Sculta precise solids", where: "this device", does: ["solids"], what: "cuts, joins, gears, threads; STEP, 3MF and STL files", license: "MIT", state: wasm ? "ready" : "missing", detail: wasm ? "loads (3 MB) the first time it is used" : "this browser has no WebAssembly", ...(wasm ? {} : { instead: "shapes and reshaping without cutting" }) },
    { id: "blender", label: "Blender", where: "this host", does: ["finish", "render"], what: "tidies, remeshes and rounds a model; path-traced pictures", license: "GPL, a separate program", state: host?.blender ? "ready" : "missing", detail: host?.blender ? `Blender ${host.blender.version}${host.blender.busy ? ", busy" : ""}` : host ? "not installed on this host (set LELU_BLENDER)" : "this host has no 3D backends", ...(host?.blender ? {} : { instead: "the built-in reshaping and renderer" }) },
    { id: "hunyuan3d", label: "Hunyuan3D 2.1 server", where: "another server", does: ["picture"], what: "a neural model that guesses the whole shape from one picture", license: "Tencent community licence: not for the EU, the UK or South Korea", state: host?.generator.up ? "ready" : host?.generator.configured ? "unreachable" : "off", detail: host?.generator.up ? "answering" : host?.generator.configured ? "set up, but it does not answer" : "needs a graphics card with 10 GB or more; set LELU_HUNYUAN3D_URL", ...(host?.generator.up ? {} : { instead: "picture to parts on this device" }) },
    { id: "modly", label: "Modly", where: "your computer", does: ["picture"], what: "runs open 3D models on your own graphics card", license: "MIT (its models have their own)", state: modlyUp ? "ready" : modly ? "unreachable" : "off", detail: modlyUp ? "answering" : modly ? "no answer: start Modly and allow this page in MODLY_ORIGINS" : "off until you give its address", ...(modlyUp ? {} : { instead: "picture to parts on this device" }) },
    { id: "meshy", label: "Meshy", where: "paid service", does: ["text", "picture"], what: "online generation in the Forge; every job costs credits", license: "commercial service", state: /meshy"?\s*:\s*\{[^}]*"?(?:configured|available|ready)"?\s*:\s*true/i.test(broker) ? "approval" : "off", detail: /meshy"?\s*:\s*\{[^}]*"?(?:configured|available|ready)"?\s*:\s*true/i.test(broker) ? "asks you before every job" : "no key; never needed", instead: "recipes and picture to parts" },
  ];
  return { machine: m, list };
}

const b64 = (bytes: Uint8Array) => { let s = ""; for (let i = 0; i < bytes.length; i += 32_768) s += String.fromCharCode(...bytes.subarray(i, i + 32_768)); return btoa(s); };
const un64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const blobUrl = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error("the picture could not be read")); r.readAsDataURL(b); });

export interface PictureJob { backend?: "here" | "hunyuan3d" | "modly"; name?: string; solidity?: Solidity; height?: number; at?: Vec3; by?: "user" | "lelu"; seed?: number; onStep?: (text: string, share: number) => void; signal?: AbortSignal }
export interface PictureResult { ids: string[]; groupId?: string; used: string; notes: string[] }

/** A picture as a model in the world. A chosen backend that is absent or fails falls back to the one that is always here. */
export async function pictureToWorld(e: EditableWorld, picture: Blob, job: PictureJob = {}): Promise<PictureResult> {
  const notes: string[] = [], name = (job.name ?? "From a picture").slice(0, 60), step = (t: string, s: number) => job.onStep?.(t, s);
  if (job.backend && job.backend !== "here") {
    try {
      const glb = job.backend === "modly" ? await viaModly(picture, job) : await viaServer(picture, job);
      step("reading the model", 0.9); const m = await importModel(glb.buffer as ArrayBuffer, `${name}.glb`, { fit: job.height ?? 1.8 }), r = e.insertStep(m.parts, "picture", `make ${name} from a picture`, job.by ?? "user", { group: name, images: m.images, at: job.at });
      if (!r.ok) throw new Error(r.reason); return { ids: r.ids, groupId: r.groupId, used: job.backend, notes: [...m.notes, "the sides the picture does not show were guessed by the model"] };
    } catch (error) { if (job.signal?.aborted) throw error; notes.push(`${job.backend === "modly" ? "Modly" : "The Hunyuan3D server"} could not do it (${error instanceof Error ? error.message : String(error)}), so it was made on this device`); }
  }
  step("finding the thing in the picture", 0.2);
  const px = await pixelsOf(picture, 224), key = `picture-${Math.random().toString(36).slice(2, 9)}`, r = pictureToParts(px, { key, solidity: job.solidity, height: job.height ?? 1.8 });
  step("giving it depth", 0.7); registerImage(key, r.texture);
  // Kept with the world as a PNG, top row first as pictures are, so it opens and exports anywhere.
  const c = document.createElement("canvas"); c.width = r.texture.width; c.height = r.texture.height; const g = c.getContext("2d")!, im = g.createImageData(c.width, c.height);
  for (let y = 0; y < c.height; y++) im.data.set(r.texture.data.subarray(y * c.width * 4, (y + 1) * c.width * 4), (c.height - 1 - y) * c.width * 4); g.putImageData(im, 0, 0);
  const put = e.insertStep(r.parts as NewObject[], "picture", `make ${name} from a picture`, job.by ?? "user", { group: name, images: { [key]: c.toDataURL("image/png") }, at: job.at });
  if (!put.ok) throw new Error(put.reason);
  return { ids: put.ids, groupId: put.groupId, used: "here", notes: [...notes, ...r.notes] };
}

const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((ok, no) => { const t = setTimeout(ok, ms); signal?.addEventListener("abort", () => { clearTimeout(t); no(new Error("stopped")); }, { once: true }); });
async function viaServer(picture: Blob, job: PictureJob): Promise<Uint8Array> {
  job.onStep?.("asking the Hunyuan3D server", 0.05);
  const { uid } = await post<{ uid: string }>("/generate", { image: (await blobUrl(picture)).split(",")[1], seed: job.seed }, job.signal);
  for (let i = 0; i < 300; i++) { await wait(2000, job.signal); const s = await api<{ status: string; file?: string; message?: string }>(`/generate?uid=${uid}`, { signal: job.signal }); if (s.file) return un64(s.file); if (s.status === "error") throw new Error(s.message ?? "it failed"); job.onStep?.(`the server is ${s.status}`, Math.min(0.85, 0.1 + i * 0.02)); }
  throw new Error("it took longer than ten minutes");
}
async function viaModly(picture: Blob, job: PictureJob): Promise<Uint8Array> {
  const base = modlyAddress(); if (!base) throw new Error("its address is not set");
  const models = (await (await fetch(`${base}/model/all`, { signal: job.signal })).json()) as unknown, all = (Array.isArray(models) ? models : Object.values(models as object)) as Array<{ id?: string; model_id?: string; downloaded?: boolean }>, model = all.find((m) => m.downloaded); if (!model) throw new Error("no 3D model is installed in it");
  const form = new FormData(); form.append("image", picture, "picture.png"); form.append("model_id", String(model.id ?? model.model_id)); form.append("remesh", "none");
  const sent = (await (await fetch(`${base}/generate/from-image`, { method: "POST", body: form, signal: job.signal })).json()) as { job_id?: string; detail?: unknown }; if (!sent.job_id) throw new Error(typeof sent.detail === "string" ? sent.detail : "it did not take the job");
  const cancel = () => { void fetch(`${base}/generate/cancel/${sent.job_id}`, { method: "POST" }).catch(() => undefined); }; job.signal?.addEventListener("abort", cancel, { once: true });
  for (let i = 0; i < 600; i++) { await wait(1500, job.signal); const s = (await (await fetch(`${base}/generate/status/${sent.job_id}`, { signal: job.signal })).json()) as { status: string; progress?: number; step?: string; output_url?: string; error?: string }; if (s.status === "done" && s.output_url) return new Uint8Array(await (await fetch(new URL(s.output_url, base))).arrayBuffer()); if (s.status === "error" || s.status === "cancelled") throw new Error(s.error ?? "it stopped"); job.onStep?.(s.step ?? "Modly is working", Math.min(0.88, (s.progress ?? 0) / 100)); }
  throw new Error("it took longer than fifteen minutes");
}

/** A path-traced picture of the world by Blender. */
export async function blenderRender(e: EditableWorld, opts: { width?: number; height?: number; samples?: number } = {}): Promise<{ url: string; note: string; seconds: number }> {
  const { bytes } = await exportScene(e.program(), "glb"), r = await post<{ file: string; seconds: number; note: string }>("/blender", { job: "render", glb: b64(bytes), options: { ...opts, background: e.world.background } });
  return { url: `data:image/png;base64,${r.file}`, note: r.note, seconds: r.seconds };
}
/** Tidy, remesh or round chosen parts in Blender; they come back in their place as one undoable step. */
export async function blenderFinish(e: EditableWorld, ids: string[], job: "tidy" | "remesh" | "round", options: Record<string, number> = {}, by: "user" | "lelu" = "user"): Promise<{ ids: string[]; note: string }> {
  const list = e.resolve(ids); if (!list.length) throw new Error("choose the things to finish first");
  const only = new Set(list.flatMap((o) => [o.id, ...e.below(o.id)])), p = e.program(), group = e.world.groups.find((g) => g.id === list[0].groupId)?.name ?? list[0].name;
  const { bytes } = await exportScene({ ...p, objects: p.objects.map((o) => (only.has(o.id) ? o : { ...o, hidden: true })) }, "glb"), r = await post<{ file: string; note: string }>("/blender", { job, glb: b64(bytes), options });
  const m = await importModel(un64(r.file).buffer as ArrayBuffer, `${group}.glb`, { fit: 0 });
  // The importer stands a model at the middle; put it back where it stood.
  const { measure } = await import("./WorldDocument"), { Box3, Vector3 } = await import("three"), q = measure(p), box = new Box3(); for (const id of only) { const b = q.box.get(id); if (b) box.union(b); } q.free(); const c = box.getCenter(new Vector3());
  const put = e.insertStep(m.parts, "refine", `${job} ${group} in Blender`, by, { group: `${group} (${job})`, images: m.images, at: [c.x, box.min.y, c.z] }); if (!put.ok) throw new Error(put.reason);
  e.world.objects = e.world.objects.filter((o) => !only.has(o.id));
  return { ids: put.ids, note: r.note };
}
