#!/usr/bin/env node
/* Serve one directory for the browser panel: no cache, no directory listing. */
import { createServer } from "node:http";
import { readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";

const port = Number(process.argv[2] ?? 3005);
const root = normalize(process.argv[3] ?? ".");
const types = { ".html": "text/html; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".json": "application/json", ".png": "image/png", ".log": "text/plain; charset=utf-8" };

createServer((request, response) => {
  const path = decodeURIComponent((request.url ?? "/").split("?")[0]);
  const file = normalize(join(root, path === "/" ? "live-run.html" : path));
  if (!file.startsWith(root)) {
    response.writeHead(403).end("no");
    return;
  }
  try {
    const body = readFileSync(file);
    statSync(file);
    response.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    response.end(body);
  } catch {
    response.writeHead(404, { "content-type": "text/plain" }).end(`not found: ${path}`);
  }
}).listen(port, "0.0.0.0", () => console.log(`static ${root} on ${port}`));
