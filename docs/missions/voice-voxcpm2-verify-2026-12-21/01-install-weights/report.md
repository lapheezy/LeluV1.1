# Pass 01 — Install the pinned VoxCPM2 environment and fetch the weights

## Environment install

`bash services/voxcpm/install.sh` was run as shipped.

**What failed first:** `install.sh` tries `python3 -m pip install --user uv` when `uv` is missing. On this machine system Python is PEP 668 managed, so pip refused (externally-managed-environment) and the script exited 1 before creating the venv. Fix: installed `uv` to `~/.local/bin` with `python3 -m pip install --user --break-system-packages uv`, then reran `install.sh` unchanged.

**Second, more important finding:** `install.sh` installs `torch torchaudio` unpinned from the CPU wheel index. On 2026-12-21 that resolved `torch==2.16.0+cpu` with `torchaudio==2.11.1+cpu`. That pair installs, but `import voxcpm` then fails:

```
AttributeError: module 'torch.jit' has no attribute 'script'
  in voxcpm/modules/audiovae/audio_vae.py line 49: @torch.jit.script
```

The committed `services/voxcpm/requirements.lock` records the set that worked before: `torch==2.15.0+cpu`, `torchaudio==2.11.1+cpu`, `voxcpm==2.0.3` (and `huggingface-hub==2.4.0`, `torchcodec==0.17.0`). `install.sh` overwrote the lock with the new resolve. I restored the committed lock and synced the venv to it with:

```
uv pip sync --python .venv-voxcpm/bin/python \
  --extra-index-url https://download.pytorch.org/whl/cpu \
  --index-strategy unsafe-best-match services/voxcpm/requirements.lock
```

Result (`venv-pins-check.txt`): `torch 2.15.0+cpu`, `torchaudio 2.11.1+cpu`, `cuda False`, `threads 4`, `soundfile 0.14.0`, `numpy 2.5.4`, `voxcpm 2.0.3` — `import voxcpm` succeeds. Lock file left at the committed pins.

Logs: `install-attempt-1-unpinned.log` (the unpinned run that reported the import failure).

## Weights

`.venv-voxcpm/bin/python services/voxcpm/bootstrap.py`:

- repo `openbmb/VoxCPM2`, revision `7936080b41163874f38610f46f438e2c0757f9fd`
- 9 files, 4,960,731,830 bytes (~4.96 GB), downloaded in 54 s, 1 attempt
- verified per file and marked ready in `.voxcpm/state/model-ready.json`

Log: `bootstrap.log`.
