// Static server for speed measurements: serves dist/ with gzip like a real
// host would (vite preview sends assets uncompressed), SPA fallback, and
// long-lived caching on hashed assets. Usage: node scripts/serve-dist-gzip.mjs [dist] [port]
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, extname } from "node:path";
import { gzipSync } from "node:zlib";
const dir = process.argv[2] ?? "dist";
const port = Number(process.argv[3] ?? 3000);
const types = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".glb": "model/gltf-binary", ".webmanifest": "application/manifest+json", ".wasm": "application/wasm" };
const cache = new Map();
createServer((req, res) => {
  let p = decodeURIComponent((req.url ?? "/").split("?")[0]);
  if (p.startsWith("/api/")) { res.writeHead(404, { "content-type": "application/json" }); return res.end("{}"); }
  let f = join(dir, p);
  if (!existsSync(f) || statSync(f).isDirectory()) f = join(dir, "index.html");
  const ext = extname(f);
  let body = cache.get(f);
  if (!body) { body = readFileSync(f); cache.set(f, body); }
  const h = { "content-type": types[ext] ?? "application/octet-stream" };
  if (p.startsWith("/assets/")) h["cache-control"] = "public, max-age=31536000, immutable"; else h["cache-control"] = "no-cache";
  const ae = String(req.headers["accept-encoding"] ?? "");
  if (/\.(js|css|html|json|svg|wasm)$/.test(ext) && ae.includes("gzip")) {
    const key = f + ":gz"; let z = cache.get(key); if (!z) { z = gzipSync(body, { level: 6 }); cache.set(key, z); }
    h["content-encoding"] = "gzip"; h["content-length"] = z.length; res.writeHead(200, h); return res.end(z);
  }
  h["content-length"] = body.length; res.writeHead(200, h); res.end(body);
}).listen(port, "0.0.0.0", () => console.log(`serving ${dir} on ${port}`));
