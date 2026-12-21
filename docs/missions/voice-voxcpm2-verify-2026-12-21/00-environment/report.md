# Pass 00 — Environment

Date: 2026-12-21 (UTC). Branch: `mission/voice-voxcpm2-verify`, created from `origin/main` `f354012a`.

Machine:

| Item | Value |
|---|---|
| CPU | Intel Xeon E-2386G @ 3.50 GHz |
| Cores | 4 |
| RAM | 15 GiB total, ~13 GiB available, no swap |
| Disk `/workspace` | 99 GiB total, 15 GiB free at start of install |
| GPU | none (CPU only) |
| OS | Linux 7.0.0-38-generic x86_64 |
| Python | 3.12.3 (`/usr/bin/python3`) |
| Node | v24.22.1 |
| bun | not installed at start; installed 1.5.0 to `~/.bun/bin` for the app server |
| uv | not installed at start; installed to `~/.local/bin` |
| ffmpeg | not installed on PATH; bundled imageio-ffmpeg n9.0.2 used (with a small `ffprobe` duration shim for `live-conversation-mic.cjs`) |

No GPU, so the CPU path is the only path. `torch.get_num_threads()` default is 4.

Raw details: `environment.md` in this folder.
