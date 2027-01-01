#!/usr/bin/env bash
# Unpack the official m1k1o/neko/chromium image into $HOME/neko-root without
# Docker or root. Public GHCR layers only; whiteouts are ignored.
set -euo pipefail

ROOT="${NEKO_ROOT:-$HOME/neko-root}"
REPO="m1k1o/neko/chromium"
DIGEST="${NEKO_IMAGE_DIGEST:-sha256:ea1b1b36edf1b87aabab60265dda5bcb2d4eb9abe75562164592dd7360fb0808}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

mkdir -p "$ROOT"
TOK=$(curl -fsSL "https://ghcr.io/token?scope=repository:${REPO}:pull&service=ghcr.io" | python3 -c "import json,sys;print(json.load(sys.stdin)['token'])")
curl -fsSL -H "Authorization: Bearer $TOK" \
  -H "Accept: application/vnd.oci.image.manifest.v1+json" \
  "https://ghcr.io/v2/${REPO}/manifests/${DIGEST}" > "$TMP/manifest.json"

python3 - "$TMP/manifest.json" > "$TMP/layers.txt" <<'PY'
import json, sys
m = json.load(open(sys.argv[1]))
for layer in m.get("layers", []):
    print(layer["digest"])
PY

echo "unpacking $(wc -l < "$TMP/layers.txt") layers into $ROOT"
n=0
while read -r dig; do
  n=$((n + 1))
  echo "layer $n $dig"
  curl -fsSL -H "Authorization: Bearer $TOK" \
    "https://ghcr.io/v2/${REPO}/blobs/${dig}" | tar -xz -C "$ROOT"
done < "$TMP/layers.txt"

# Neko's Chromium must expose DevTools on loopback for /api/neko/navigate and
# /api/neko/inspect. Add the flags once if the image config does not have them.
CHROMIUM_CONF="$ROOT/etc/neko/supervisord/chromium.conf"
if [ -f "$CHROMIUM_CONF" ] && ! grep -q "remote-debugging-port=9222" "$CHROMIUM_CONF"; then
  python3 - "$CHROMIUM_CONF" <<'PY'
import sys
p = sys.argv[1]
s = open(p).read()
flags = " --hide-crash-restore-bubble --remote-debugging-address=127.0.0.1 --remote-debugging-port=9222 --remote-allow-origins=*"
lines = s.splitlines(True)
out = []
for line in lines:
    if "/usr/bin/chromium" in line and "--remote-debugging-port" not in line:
        line = line.rstrip("\n") + flags + "\n"
    out.append(line)
open(p, "w").write("".join(out))
PY
fi

# The image's policy has DeveloperToolsAvailability=2, which refuses every DevTools attach: LÉLU could open a
# page in Neko but never read or photograph it ("Not allowed", measured 2027-01-01). 0 allows it for pages and
# still refuses it for the force-installed extensions. The port itself stays on loopback (flags above).
POLICY="$ROOT/etc/chromium/policies/managed/policies.json"
if [ -f "$POLICY" ]; then
  sed -i 's/"DeveloperToolsAvailability": *[0-9]/"DeveloperToolsAvailability": 0/' "$POLICY"
fi

# Use normal desktop browser settings for Chromium (persistent profile,
# desktop user agent, SwiftShader WebGL, en-US, America/New_York).
bash "$(dirname "$0")/desktop-chromium.sh"

echo "unpacked into $ROOT (extracted size: $(du -sh "$ROOT" | cut -f1))"
echo "next: bash deploy/neko/rootless/run.sh"
