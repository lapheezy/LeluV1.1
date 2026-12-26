#!/usr/bin/env bash
# Wrapper: sets the library path for the locally unpacked Chromium libs (see docs/missions/speed/README.md).
R="$(cd "$(dirname "$0")/../.." && pwd)/.pw"
export LD_LIBRARY_PATH="$R/libs/root/usr/lib/x86_64-linux-gnu:$R/libs/root/lib/x86_64-linux-gnu" PLAYWRIGHT_BROWSERS_PATH="$R"
exec node "$(dirname "$0")/phone-measure.mjs" "$@"
