# Eagle Eye Earth-to-Street — piece 2 audit package

Spec: `plans/eagle-eye-earth-to-street.md` (Heru, 2026-12-22). Branch `freebuff/eagle-eye-core`. This package is audit + design only; no camera layers are built yet. It stops here for Heru's design check.

| File | What it holds |
|---|---|
| [00-baseline.md](00-baseline.md) | Branch, full HEAD SHA, `git status`, H1.23 resolution and integrity check, what CORE and Eagle Eye do today (the "before"), plus the piece-2 layout-fix commits |
| [01-repo-gate.md](01-repo-gate.md) | Repository validation gate: one line ADOPT / EXTRACT ONLY / REJECT per repo, with the code/licence facts behind each |
| [02-compatibility-matrix.md](02-compatibility-matrix.md) | Real matrix (what, licence, key, live feed proven, licence-safe display, extractable parts, risk, decision) and the unified camera schema field-by-field supplier table |
| [03-integration-design.md](03-integration-design.md) | Zoom ladder with one continuous camera, spatial index/clustering, viewport query flow, status model, street viewer, free street/360 sources, LÉLU tools (existing vs to add), cache durations, Florida feeds, Cesium trade-off, exact files to add/change, design questions for Heru |
| [04-feed-check.md](04-feed-check.md) | Read-only real feed check: fl511.com blocked (403), ArcGIS mirror 200 with 4,057 cameras, FDOT DIVAS snapshots verified live 200 JPEG, Mapillary token required, KartaView unreachable from the VM |
| [evidence/feed-check.txt](evidence/feed-check.txt) | Raw commands and outputs for the feed check |

Layout faults from piece 1 (item A) were fixed before this audit: commits `0c72a1ed`, `40770b8b`, `40de5cf2`, `31736b70`, `fdc1ccc7`, `9291c570`; re-shot proof at clean stamp `9291c57` in `proofs/eagle-eye/earth-390x844-{1-world,2-zoom,3-move}.png` (and 360×780, 430×932, 1024×659), numbers in `proofs/eagle-eye/README.md`.
