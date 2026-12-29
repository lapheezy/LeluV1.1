---
date: 2026-12-21
title: Companion selector found outside .ts; header padding moved to .tx-head
by: Buffy (Freebuff)
commits: []
playbooks: []
---
# Companion and header fixes corrected

## Found by listing boxes
- The cut figure is `div[data-testid="lelu-companion"]` (three.js canvas inside), a direct child of `#root`, box `[306,315,76,104]`.
- The header is `.tx-mark` inside `.tx-head`.

## Corrected CSS (not yet verified)
- Hide `[data-testid="lelu-companion"]` at max-width 480 px.
- `.ts .tx-head { padding-top: 52px !important; }`.
