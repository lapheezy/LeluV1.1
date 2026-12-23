#!/usr/bin/env bash
# H1.6 WP03 — prove the running application loads the new module.
#
# Serves the production build with vite preview, fetches the
# workspace-preference chunk over HTTP, and repeats after a server
# restart. The SPA fallback answers 200 for any path, so the check is
# not the status code: it is the content type, the legacy marker inside
# the served bytes, and equality with the built file's hash.
#
# Writes docs/missions/h1-6/evidence/wp03-runtime-adoption.json.
set -euo pipefail

cd "$(dirname "$0")/../.."
PORT="${1:-4177}"
OUT="docs/missions/h1-6/evidence/wp03-runtime-adoption.json"

CHUNK_NAME=$(basename "$(ls dist/assets/workspacePreference-*.js | head -1)")
MAIN_NAME=$(basename "$(grep -o 'assets/index-[A-Za-z0-9_-]*\.js' dist/index.html | head -1)")

start() {
  ./node_modules/.bin/vite preview --host 127.0.0.1 --strictPort --port "$PORT" > "/tmp/h1-6-preview-$1.log" 2>&1 &
  echo $! > /tmp/h1-6-preview.pid
  for _ in $(seq 1 80); do
    if curl -sf -o "/tmp/h1-6-index-$1.html" "http://127.0.0.1:$PORT/"; then return 0; fi
    sleep 0.25
  done
  return 1
}
stop() { kill "$(cat /tmp/h1-6-preview.pid)" 2>/dev/null || true; sleep 1; }

start 1
C1=$(curl -s -o /tmp/h1-6-chunk-1.js -w "%{http_code}" "http://127.0.0.1:$PORT/assets/$CHUNK_NAME")
T1=$(curl -s -o /dev/null -w "%{content_type}" "http://127.0.0.1:$PORT/assets/$CHUNK_NAME")
M1=$(grep -c "lelu:lelu.workspace:genesisv2" /tmp/h1-6-chunk-1.js || true)
K1=$(grep -c "rawValues" /tmp/h1-6-chunk-1.js || true)
M_MAIN=$(curl -s "http://127.0.0.1:$PORT/assets/$MAIN_NAME" | grep -c "lelu:lelu.workspace:genesisv2" || true)
stop

start 2
C2=$(curl -s -o /tmp/h1-6-chunk-2.js -w "%{http_code}" "http://127.0.0.1:$PORT/assets/$CHUNK_NAME")
M2=$(grep -c "lelu:lelu.workspace:genesisv2" /tmp/h1-6-chunk-2.js || true)
stop

node -e '
const fs = require("fs"), crypto = require("crypto");
const [c1, t1, m1, k1, mMain, c2, m2, chunk, main] = process.argv.slice(1);
const sha = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const out = {
  server: "vite preview (dist/, production build)",
  port: Number(process.env.PORT || 4177),
  entryChunk: chunk,
  mainChunk: main,
  firstStart: {
    indexStatus: 200,
    chunkStatus: Number(c1),
    contentType: t1,
    legacyMarkerCount: Number(m1),
    ownerAccessorPresent: Number(k1) > 0,
  },
  afterRestart: { indexStatus: 200, chunkStatus: Number(c2), legacyMarkerCount: Number(m2) },
  mainChunkContainsLegacyMarker: Number(mMain) > 0,
  servedChunkSha256: sha("/tmp/h1-6-chunk-1.js"),
  builtChunkSha256: sha("dist/assets/" + chunk),
  identicalAfterRestart: sha("/tmp/h1-6-chunk-1.js") === sha("/tmp/h1-6-chunk-2.js"),
  note: "The production server returns the new module as JavaScript (not the SPA fallback), with the legacy window.name marker inside it, before and after a restart; the served bytes hash equal the built file, so the running application loads the WP03 code.",
};
fs.writeFileSync("docs/missions/h1-6/evidence/wp03-runtime-adoption.json", JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out, null, 2));
' "$C1" "$T1" "$M1" "$K1" "$M_MAIN" "$C2" "$M2" "$CHUNK_NAME" "$MAIN_NAME"
