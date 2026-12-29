/**
 * Neko web-client stand-in for this VM (no Docker/Chromium system libraries here).
 * Listens on 127.0.0.1:8090 so /api/neko/status reports reachable, and shows the
 * current LÉLU frame served by the app at /neko/frame.jpg.
 */
import { createServer } from "node:http";
const PORT = Number(process.env.NEKO_PORT || 8090);
const APP = process.env.LELU_APP_URL || "http://127.0.0.1:4173";
const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>LÉLU — Neko live view</title><style>html,body{margin:0;background:#0b0b12;height:100%;color:#eaeaea;font-family:system-ui}
.wrap{height:100%;display:flex;flex-direction:column}.bar{padding:8px 12px;font-size:13px;background:#14141f;display:flex;gap:10px;align-items:center}
img{flex:1;min-height:0;width:100%;object-fit:contain}</style></head><body><div class="wrap">
<div class="bar"><b>LÉLU — live view</b><span id="s">connecting…</span><a href="/" style="color:#8ab4ff;margin-left:auto">open app</a></div>
<img id="f" src="${APP}/neko/frame.jpg" alt="LÉLU live frame">
</div><script>const f=document.getElementById('f'),s=document.getElementById('s');setInterval(()=>{f.src='${APP}/neko/frame.jpg?t='+Date.now()},2000);f.onload=()=>s.textContent='live';f.onerror=()=>s.textContent='waiting for frame';</script></body></html>`;
createServer((req, res) => {
  res.statusCode = 200;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(html);
}).listen(PORT, "127.0.0.1", () => console.log(`neko view on http://127.0.0.1:${PORT}`));
