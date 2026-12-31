---
date: 2026-12-31
title: ArchitectureMap waits for the panel
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — do not parse the architecture map on the home screen

**What was done.** `eagleEye/architecture.ts` no longer imports
`ArchitectureMap` statically. A new `loadArchitectureMapDetails()` imports it
when the Eagle Eye Core panel opens (or a node is picked) and emits a fresh
snapshot when it is ready; the two node facts that read the map show once it
loads. The rest of the Eagle Eye readout, filter and node statuses stay live
on the same store.

**Why.** After removing three.core, `first5s.mjs` on the 390x844 profile still
listed `ArchitectureMap` at 181.5 KB decoded right after first paint. The
overlay only uses it for two detail facts ("Architecture subsystems", "Real
source files") inside the Core panel, but importing it statically loaded the
whole map on every phone before the user asked for that panel. The map stays
available: opening the panel imports it and refreshes the store.

**What the measurement showed.** The first-5s list still contains
`ArchitectureMap` (181.6 KB): `architecture.ts` also statically imports
`SelfDiagnostics` and `ExecutiveBoard`, and both import `ArchitectureMap` at
module scope. So this change alone did not reduce the bytes; it only removed
the overlay's direct edge. Moving the whole detail chain (SelfDiagnostics and
ExecutiveBoard) off the startup path is still open.

**How to redo it.** Keep `ArchitectureMap` behind a dynamic import owned by the
architecture store, guard the two synchronous readers with the cached class,
and call the loader from the panel/nodes open path. Verify the first-5s list
no longer contains `ArchitectureMap`; that needs SelfDiagnostics and
ExecutiveBoard also deferred, not just this edge. The home screen and readout
stay unchanged and opening the Eagle Eye panel still shows the two real counts.
