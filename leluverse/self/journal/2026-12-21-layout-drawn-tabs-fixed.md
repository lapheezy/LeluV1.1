---
date: 2026-12-21
title: Variant tabs wrap cleanly; Header still under Live link badge
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# Layout check on the drawn workspace

## Results
- Typecheck exit 0, 0 errors.
- Workspace drew in 24.3 s; screenshot `workspace-390x844-fixed.png`.
- Variant tabs: 6 pills, 44 px tall, labels inside, zero overlaps. Pass.
- Live link badge [8,8,71,41] overlaps `.tx-mark` [10,20,190,29]: fail, gap 0.
- Companion figure still visible at the right edge; selector did not match it.
- `chat-universe-390x844-fixed.png` taken with Chat Universe title and sheet closed; not visually inspected yet.
