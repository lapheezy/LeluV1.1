#!/usr/bin/env bash
# LÉLU — VoxCPM2 as GGUF, for a machine without a GPU.
#
#   bash services/voxcpm/gguf/install.sh [dir]      (default .voxcpm-gguf, git-ignored)
#
# Needs: git, cmake, a C++ compiler, curl, python3 with numpy and gguf
# (pip install numpy gguf). Peak disk ≈ 5 GB, kept ≈ 2.8 GB. Nothing is paid.
#
# 1. llama.cpp at a pinned release, plus reference-cache.patch: upstream encodes
#    the speaker clip again for every sentence (0.85 s per second of clip).
# 2. The 8-bit speech model, and the projector re-encoded to 8 bits: the
#    published BF16 one is slow on processors without bf16 instructions.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(cd "$here/../../.." && pwd)"
dir="${1:-$root/.voxcpm-gguf}"
tag="b13893"
repo="https://huggingface.co/ggml-org/VoxCPM2-GGUF/resolve/main"
mkdir -p "$dir"; dir="$(cd "$dir" && pwd)"

if [ ! -x "$dir/llama-server" ]; then
  [ -d "$dir/src" ] || git clone --quiet --depth 1 --branch "$tag" https://github.com/ggml-org/llama.cpp "$dir/src"
  git -C "$dir/src" apply --check "$here/reference-cache.patch" 2>/dev/null && git -C "$dir/src" apply "$here/reference-cache.patch"
  cmake -S "$dir/src" -B "$dir/build" -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DLLAMA_BUILD_TESTS=OFF -DLLAMA_BUILD_EXAMPLES=OFF -DLLAMA_CURL=OFF >/dev/null
  cmake --build "$dir/build" --target llama-server -j "${JOBS:-$(nproc)}"
  cp "$dir/build/bin/llama-server" "$dir/llama-server"
  rm -rf "$dir/build" "$dir/src"
fi
[ -f "$dir/VoxCPM2-Q8_0.gguf" ] || { curl -fL -C - -o "$dir/model.part" "$repo/VoxCPM2-Q8_0.gguf" && mv "$dir/model.part" "$dir/VoxCPM2-Q8_0.gguf"; }
if [ ! -f "$dir/mmproj-VoxCPM2-Q8_0.gguf" ]; then
  curl -fL -C - -o "$dir/mmproj-bf16.gguf" "$repo/mmproj-VoxCPM2-BF16.gguf"
  python3 -I "$here/requantise_mmproj.py" "$dir/mmproj-bf16.gguf" "$dir/mmproj.part"
  mv "$dir/mmproj.part" "$dir/mmproj-VoxCPM2-Q8_0.gguf"
  rm "$dir/mmproj-bf16.gguf"
fi
ls -lh "$dir"
