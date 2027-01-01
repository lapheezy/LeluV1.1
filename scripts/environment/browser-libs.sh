#!/bin/sh
# Chromium's system libraries and fonts for the picture scripts, without root: unpacked into a folder outside the
# repository (default /tmp/lelu-browser). Nothing is installed. Then: . /tmp/lelu-browser/env.sh
#   sh scripts/environment/browser-libs.sh [folder]
set -e
D=${1:-/tmp/lelu-browser}; mkdir -p "$D/apt/lists/partial" "$D/apt/cache/archives/partial" "$D/root"
cp /var/lib/dpkg/status "$D/apt/status"
O="-o Dir::State=$D/apt -o Dir::State::status=$D/apt/status -o Dir::State::lists=$D/apt/lists -o Dir::Cache=$D/apt/cache -o APT::Sandbox::User= -o Debug::NoLocking=1"
apt-get $O update >/dev/null 2>&1 || true
P="libnss3 libnspr4 libdbus-1-3 libatk1.0-0t64 libatk-bridge2.0-0t64 libatspi2.0-0t64 libexpat1 libx11-6 libxcomposite1 libxdamage1 libxext6 libxfixes3 libxrandr2 libgbm1 libxcb1 libxkbcommon0 libasound2t64 libfontconfig1 libfreetype6 libudev1 fonts-dejavu-core fonts-noto-core fonts-noto-color-emoji"
apt-get $O -y --no-install-recommends --print-uris install $P | grep "^'" | cut -d"'" -f2 | xargs -n1 -P8 sh -c 'cd "$0" && curl -fsSLO "$1"' "$D/apt/cache/archives"
for f in "$D"/apt/cache/archives/*.deb; do dpkg-deb -x "$f" "$D/root"; done
rm -rf "$D/apt"; L=$D/root/usr/lib/$(uname -m)-linux-gnu
cat > "$D/fonts.conf" <<F
<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig><dir>$D/root/usr/share/fonts</dir><cachedir>$D/fontcache</cachedir></fontconfig>
F
printf 'export LD_LIBRARY_PATH=%s:%s\nexport FONTCONFIG_FILE=%s\n' "$L" "$D/root/lib/$(uname -m)-linux-gnu" "$D/fonts.conf" > "$D/env.sh"
du -sh "$D" | cut -f1
