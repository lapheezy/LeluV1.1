/**
 * ==========================================================
 * PRODUCT PIPELINE — HTTP SURFACE AND PAGE
 *
 *   GET  /api/products/backends          what can generate, and why
 *   POST /api/products/jobs              { name, kind, views? } → 202, job running in the background
 *   GET  /api/products/jobs?name=<n>     a product's runs
 *   GET  /api/products/jobs/<id>?name=<n> one run, with steps, progress, times
 *   GET  /api/products/file?path=<rel>   a stored output (model, preview, final)
 *   GET  /api/products/ui                the page that shows the lane, the reason and the progress
 *
 * The POST answers at once. Generation, validation, export, reimport and the
 * two renders happen after the answer, so no caller waits on a model.
 * ==========================================================
 */

import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import type { ConnectLikeReq, ConnectLikeRes } from "./modelApi.ts";
import type { EnvReader } from "./meshyForge.ts";
import { ProductPipeline, chooseBackend, type StartInput } from "./forge/productPipeline.ts";

type Handler = (req: ConnectLikeReq, res: ConnectLikeRes, next: () => void) => void;
const MOUNT = "/api/products";

function sendJson(res: ConnectLikeRes, payload: unknown, status = 200): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

async function readBody(req: ConnectLikeReq): Promise<string> {
  const stream = req as unknown as AsyncIterable<Buffer>;
  let raw = "";
  for await (const chunk of stream) raw += chunk.toString();
  return raw;
}

const PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Product pipeline</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
 body{margin:0;background:#0f1010;color:#e9e9e6;font:15px/1.45 system-ui,sans-serif}
 main{max-width:1000px;margin:0 auto;padding:28px}
 h1{font-size:20px;margin:0 0 4px} p.lede{color:#9a9a96;margin:0 0 22px}
 .lane{border:1px solid #2a2c2b;border-radius:10px;padding:14px 16px;margin-bottom:18px;background:#161817}
 .lane b{color:#c9f26a} .lane.warn b{color:#f2c46a}
 .lane small{display:block;color:#9a9a96;margin-top:6px}
 form{display:flex;gap:10px;flex-wrap:wrap;align-items:end;margin-bottom:18px}
 label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:#9a9a96}
 input,select,button{background:#1b1e1c;color:#e9e9e6;border:1px solid #2f332f;border-radius:8px;padding:8px 10px;font:inherit}
 button{background:#c9f26a;color:#10120c;border:0;font-weight:600;cursor:pointer}
 table{border-collapse:collapse;width:100%;font-size:13px} td{padding:5px 8px;border-bottom:1px solid #232624}
 td.s{width:120px;color:#9a9a96} td.done{color:#c9f26a} td.failed{color:#f28a6a} td.running{color:#f2e06a}
 .bar{height:6px;background:#232624;border-radius:3px;overflow:hidden;margin:10px 0 18px}
 .bar i{display:block;height:100%;background:#c9f26a;width:0;transition:width .3s}
 .shots{display:flex;gap:14px;flex-wrap:wrap} .shots figure{margin:0;flex:1 1 320px}
 .shots img{width:100%;border-radius:8px;border:1px solid #2a2c2b;background:#151716}
 figcaption{font-size:12px;color:#9a9a96;margin-top:6px}
</style></head><body><main>
<h1>Product pipeline</h1>
<p class="lede">References in, geometry, assembly, validation, export, reimport, preview, final. The lane and its reason are shown before anything runs.</p>
<div class="lane" id="lane"><b>checking…</b></div>
<form id="run">
  <label>Product name<input name="name" value="vest" required></label>
  <label>Kind<select name="kind"><option value="garment">garment</option><option value="pendant">pendant</option></select></label>
  <label>Reference URLs (one per line, optional)<input name="views" placeholder="https://…"></label>
  <button type="submit">Run</button>
</form>
<div class="bar"><i id="fill"></i></div>
<table id="steps"></table>
<div class="shots" id="shots"></div>
<script>
const $ = (id) => document.getElementById(id);
let current = null;
async function backends(){
  const r = await fetch('/api/products/backends'); const j = await r.json();
  const chosen = j.chosen;
  const lane = $('lane');
  lane.className = 'lane' + (chosen.backend === 'procedural' ? ' warn' : '');
  lane.innerHTML = '<b>' + (chosen.backend ?? 'no lane available') + '</b><small>' + chosen.reason + '</small>' +
    '<small>' + j.capabilities.map(c => (c.available ? '✓ ' : '✗ ') + c.id + ' — ' + c.detail).join('<br>') + '</small>';
}
async function poll(){
  if(!current) return;
  const r = await fetch('/api/products/jobs/' + current.id + '?name=' + encodeURIComponent(current.name));
  if(!r.ok) return;
  const job = (await r.json()).job;
  $('fill').style.width = job.progress + '%';
  $('steps').innerHTML = job.steps.map(s => '<tr><td class="s">' + s.id + '</td><td class="' + s.status + '">' + s.status +
    '</td><td>' + (s.detail ?? s.error ?? '') + '</td><td>' + (s.ms ? s.ms + ' ms' : '') + '</td></tr>').join('');
  const shot = (label, file) => file ? '<figure><img src="/api/products/file?path=' + encodeURIComponent(file) + '&t=' + Date.now() + '"><figcaption>' + label + '</figcaption></figure>' : '';
  $('shots').innerHTML = shot('preview — ' + (job.previewMs ?? '—') + ' ms', job.outputs.preview) +
    shot('final — ' + (job.finalMs ?? '—') + ' ms', job.outputs.final);
  if(job.status === 'running' || job.status === 'queued') setTimeout(poll, 1500);
}
$('run').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const views = String(f.get('views') || '').split('\n').map(s => s.trim()).filter(Boolean)
    .map((url, i) => ({ id: 'v' + (i + 1), view: ['front', 'back', 'side', 'three-quarter'][i] || 'view ' + (i + 1), url }));
  const r = await fetch('/api/products/jobs', {method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ name: f.get('name'), kind: f.get('kind') === 'pendant' ? 'pendant' : 'garment', views })});
  const j = await r.json();
  if(!r.ok){ alert(j.error || 'the pipeline refused the run'); return; }
  current = { id: j.job.id, name: j.job.name };
  poll();
});
backends();
</script></main></body></html>`;

export function createProductPipelineApi(readEnv: EnvReader, options: { assetRoot?: string; projectRoot?: string } = {}) {
  const projectRoot = options.projectRoot ?? process.cwd();
  const assetRoot = options.assetRoot || readEnv("FORGE_ASSET_ROOT") || path.join(projectRoot, "leluverse", "assets");
  const pipeline = new ProductPipeline({ assetRoot, readEnv });
  mkdirSync(assetRoot, { recursive: true });

  function safeAsset(rel: string): string | null {
    const absolute = path.resolve(assetRoot, rel);
    return absolute.startsWith(path.resolve(assetRoot) + path.sep) && existsSync(absolute) && statSync(absolute).isFile() ? absolute : null;
  }

  async function handle(req: ConnectLikeReq, res: ConnectLikeRes, next: () => void): Promise<void> {
    const method = (req.method ?? "GET").toUpperCase();
    const [rawPath, rawQuery = ""] = (req.url ?? "").split("?");
    const route = rawPath.startsWith(MOUNT) ? rawPath.slice(MOUNT.length) || "/" : rawPath || "/";
    const query = new URLSearchParams(rawQuery);
    const parts = route.split("/").filter(Boolean).map(decodeURIComponent);

    try {
      if (method === "GET" && route === "/ui") {
        res.statusCode = 200;
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        res.end(PAGE);
        return;
      }
      if (method === "GET" && route === "/backends") {
        const caps = pipeline.capabilities();
        sendJson(res, { ok: true, capabilities: caps, chosen: chooseBackend(caps) });
        return;
      }
      if (method === "GET" && route === "/file") {
        const file = safeAsset(String(query.get("path") ?? ""));
        if (!file) {
          sendJson(res, { ok: false, error: "No such file." }, 404);
          return;
        }
        const type = file.endsWith(".png") ? "image/png" : file.endsWith(".glb") ? "model/gltf-binary" : "application/octet-stream";
        res.statusCode = 200;
        res.setHeader("Content-Type", type);
        res.setHeader("Cache-Control", "no-store");
        res.end(readFileSync(file) as unknown as string);
        return;
      }
      if (method === "GET" && route === "/jobs") {
        sendJson(res, { ok: true, jobs: pipeline.jobs(String(query.get("name") ?? "")) });
        return;
      }
      if (method === "POST" && route === "/jobs") {
        const body = JSON.parse((await readBody(req)) || "{}") as Partial<StartInput>;
        if (!body.name || (body.kind !== "garment" && body.kind !== "pendant")) {
          sendJson(res, { ok: false, error: "A run needs a name and a kind of garment or pendant." }, 400);
          return;
        }
        const views = Array.isArray(body.views) ? body.views.filter((v) => v && typeof v.id === "string" && typeof v.view === "string") : [];
        const job = pipeline.start({ name: String(body.name), kind: body.kind, views, prefer: body.prefer });
        sendJson(res, { ok: true, job }, 202);
        return;
      }
      if (method === "GET" && parts[0] === "jobs" && parts[1]) {
        const job = pipeline.job(String(query.get("name") ?? ""), parts[1]);
        if (!job) {
          sendJson(res, { ok: false, error: "No such run." }, 404);
          return;
        }
        sendJson(res, { ok: true, job });
        return;
      }
      next();
    } catch (error) {
      sendJson(res, { ok: false, error: error instanceof Error ? error.message : String(error) }, 500);
    }
  }

  return {
    pipeline,
    attach(host: { use: (path: string, handler: Handler) => void }): void {
      host.use(MOUNT, (req, res, next) => {
        void handle(req, res, next);
      });
    },
  };
}
