# 02 Folders and files

Tracked files: **21,372**.

## Tracked files by extension
| Ext | Files | Ext | Files |
|---|---:|---|---:|
| png | 7,546 | tsx | 386 |
| json | 4,155 | wav | 254 |
| ts | 2,193 | svg | 236 |
| md | 1,737 | glb | 206 |
| jpg | 1,505 | log | 191 |
| stl | 838 | | |
| py | 513 | txt | 496 |
| mjs | 409 | | |

## Top folders
| Folder | Files | Size | Verdict |
|---|---:|---:|---|
| `docs/` | 12,924 | 5.3 GB apparent (docs/missions 7.5 GB on disk) | needed for history, heavy: proof images, logs and mission exports |
| `artifacts/` | 3,094 | 1.3 GB | mixed: generated outputs, many duplicates (e.g. foundry/m25c) |
| `src/` | 1,601 | – | **used** (app code) |
| `leluverse/` | 1,314 | 2.0 GB | **used** (self journal, playbooks, character assets) |
| `scripts/` | 638 | – | used for builds, proofs, tools |
| `tests/` | 570 | – | used |
| `research/` | 208 | – | reference, read-only |
| root | 101 | – | mixed |
| `public/` | 91 | – | used |
| `plugins/` | 85 entries (77 files) | – | **used** (server API plugins) |
| `proofs/` | 62 | – | kept proof |
| `evidence/` | 60 | – | kept proof |

MISSION-* folder variants: 22. Largest mission folders: h1-59 1.4 GB, h1-58 945 MB, m15-home 857 MB, universal-creative-engineering-autonomy 364 MB.

## Root files that look dead (tracked, not deleted — needs Heru review)
`.g_build`, `.g_lint`, `.g_test`, `.g_tsc`, `.ours`, `.theirs`, `.inspect.mjs`, `pw-probe.mjs`, `phase2-earthcore-planetexplorer-unify (1).diff`, `cleanup-probe-rows.sql`, `deno.json`, `deno.lock`, `skills-lock.json`, `sst-env.d.ts`, `world-lab.html`, `notebooks/lelu_recon_kaggle.ipynb`.
Verdict: dead/probe leftovers (not in the build); kept because deleting tracked files needs a reference check.

## Picture duplicates (not deleted)
286 groups, 426 redundant files, 369.6 MB. Verdict: **duplicate**, safe candidates after a reference check; no deletion done in this pass.
