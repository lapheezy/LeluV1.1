#!/usr/bin/env bash
# ---------------------------------------------------------------
# Playwright Chromium on this image is missing its shared library
# set (libnspr4, libnss3, the atk/atspi/alsa/X11 libs), and there
# is no sudo. A plain `npx playwright install-deps` cannot run, so
# resolve the debs from the distro's own package index, unpack them
# into a private prefix and print the LD_LIBRARY_PATH to use.
#
#   bash scripts/setup-browser-libs.sh          # install
#   eval "$(bash scripts/setup-browser-libs.sh --env)"   # export it
#
# Verified on Ubuntu 24.04 (noble) with Chromium 1234 from
# playwright 1.62.1.
# ---------------------------------------------------------------
set -euo pipefail
PREFIX="${LELU_BROWSER_LIBS:-/tmp/lelu-browser-libs}"
. /etc/os-release
CODENAME="${VERSION_CODENAME:-noble}"

if [ "${1:-}" != "--env" ]; then
  python3 - "$CODENAME" "$PREFIX" <<'PY'
import gzip, os, subprocess, sys, urllib.request

code, prefix = sys.argv[1], sys.argv[2]
want = {
    "libasound2t64", "libatk-bridge2.0-0t64", "libatk1.0-0t64", "libatspi2.0-0t64",
    "libnspr4", "libnss3", "libxcomposite1", "libxdamage1", "libxfixes3",
    "libxkbcommon0", "libxrandr2",
    # Chromium's headless shell also links these two; without them the browser
    # exits with "libXrender.so.1 => not found" before a page can load.
    "libxrender1", "libxi6",
    # Full chromium headless shell closure (added on the 2026-12-22 full check).
    "libglib2.0-0t64", "libdbus-1-3", "libx11-6", "libxext6", "libgbm1",
    "libxcb1", "libffi8", "libpcre2-8-0", "libselinux1", "libmount1",
    "libbsd0", "libmd0", "libxau6", "libxdmcp6", "libwayland-server0",
    "libdrm2", "libdrm-intel1", "libdrm-amdgpu1", "libdrm-radeon1",
    "libexpat1", "libbz2-1.0", "liblzma5", "libzstd1", "libcap2",
    "libgcrypt20", "libgpg-error0", "liblz4-1", "libsystemd0", "libudev1",
    "libwayland-client0", "libwayland-egl1", "libegl1", "libgl1",
    "libglvnd0", "libglx0", "libopengl0", "libxml2",
    "libxcb-randr0", "libxcb-shm0", "libxcb-util1", "libxcb-image0",
    "libxcb-keysyms1", "libxcb-render0", "libxcb-shape0", "libxcb-xfixes0",
    "libxcb-xkb1", "libxkbcommon-x11-0",
    # Fonts: this image has no system fonts, so text renders blank in Chromium.
    "fonts-dejavu-core", "fontconfig-config",
}
found = {}
for comp in ("main", "universe"):
    url = f"http://archive.ubuntu.com/ubuntu/dists/{code}/{comp}/binary-amd64/Packages.gz"
    try:
        raw = gzip.decompress(urllib.request.urlopen(url, timeout=90).read()).decode("utf-8", "replace")
    except Exception as exc:  # a missing component is not fatal
        print(f"  index {comp} unavailable: {exc}")
        continue
    pkg = None
    for line in raw.splitlines():
        if line.startswith("Package: "):
            pkg = line[9:].strip()
        elif line.startswith("Filename: ") and pkg in want and pkg not in found:
            found[pkg] = line[10:].strip()

os.makedirs(prefix, exist_ok=True)
for pkg, path in sorted(found.items()):
    deb = os.path.join(prefix, f"{pkg}.deb")
    if not os.path.exists(deb):
        urllib.request.urlretrieve("http://archive.ubuntu.com/ubuntu/" + path, deb)
    subprocess.run(["dpkg-deb", "-x", deb, os.path.join(prefix, "root")], check=True)
    print(f"  extracted {pkg}")
print(f"missing from the index: {sorted(want - found.keys()) or 'none'}")
PY
fi

LIBDIR="$PREFIX/root/usr/lib/x86_64-linux-gnu"
if [ "${1:-}" = "--env" ]; then
  FONTDIR="$PREFIX/root/usr/share/fonts/truetype"
  if [ -d "$FONTDIR" ]; then
    mkdir -p "$PREFIX/fontcache"
    printf '%s\n' '<?xml version="1.0"?>' '<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">' '<fontconfig>' "  <dir>$FONTDIR</dir>" "  <cachedir>$PREFIX/fontcache</cachedir>" '</fontconfig>' > "$PREFIX/fonts.conf"
    echo "export FONTCONFIG_FILE=\"$PREFIX/fonts.conf\""
  fi
  echo "export LD_LIBRARY_PATH=\"$LIBDIR\${LD_LIBRARY_PATH:+:\$LD_LIBRARY_PATH}\""
else
  echo
  echo "Libraries are in $LIBDIR"
  echo "Run with:"
  echo "  eval \"\$(bash scripts/setup-browser-libs.sh --env)\""
fi
