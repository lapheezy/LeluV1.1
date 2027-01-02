# LÉLU full audit — 2027-01-02 (pass 2 complete)

Repo: `lapheezy/LeluV1.1`, default branch `main` at `02e4c5a1` + this audit commit. Every number below is from a real run in this sandbox or marked as a record from an earlier run.

## Reports
- [01 Disk and cleanup](01-disk-and-cleanup.md) (+ `01b-space-freed.txt`) · [02 Folders](02-folders-and-files.md) · [03 Packages](03-packages-and-dependencies.md) · [04 Docs](04-docs-and-mission-folders.md) · [05 Scripts](05-scripts.md)
- [06 Tests](06-tests.md) · [07 Tools](07-agents-and-tools.md) · [08 Screens](08-screens-buttons-actions.md) · [09 API routes](09-api-routes.md) · [10 Assets](10-assets-and-media.md) · [11 Config](11-config-and-keys.md) · [12 Workflows](12-workflows-and-github-actions.md) · [13 Proofs](13-proofs-and-evidence.md) · [14 Supabase](14-supabase-memory-tables.md) · [15 Branches](15-github-branches-and-commits.md) · [16 Services](16-connected-services.md) · [17 Crash self-sense](17-crash-self-sense.md) · [18 Speed](18-speed.md) · [19 Open items](19-unfinished-and-next-steps.md) · [20 Backup refs](20-backup-refs.md)
- Data: `data/api-routes.txt`, `data/api-routes-sheet.json`, `data/tools-sweep-fixed.json`, `data/tools-sweep-rerun.json`, `data/boot-and-crash.json`, `data/backup-refs.tsv`, `data/ui-sweep/` (`screens.json`, shard logs), `data/ui-sweep-iphone.json`.
- Manifest: `REMOVED_BRANCHES.tsv`; pictures: `shots/` (old pass) and `shots/screens/` (old pass, 79).

## What pass 2 closed
1. **16 backup refs** for every pruned unmerged branch tip created on GitHub and verified (16/16 exact SHAs; no commit lost); 20 branch refs now = main + 3 live missions + 16 backups (`20-backup-refs.md`).
2. **Full test suite on main with the venv:** **5,095 tests, 5,064 pass, 0 fail, 31 skipped, exit 0**. Two real failures fixed at cause: restored missing `operational-ux` playbook and its 2 scripts from backup commit `9e1982ec`; `full-proof` playbook step kind `node` → `tsx`. No test/report edited to pass.
3. **Tool sweep re-run on fixed harness:** 287 registered, 254 executors, 93 worked, 161 refused with reason, **0 NOT REACHABLE, 0 HUNG** (`world.export` flipped worked→refused on empty page, clear reason).
4. **161 API routes called one by one, no session:** 40 × 2xx, 95 × 4xx, 26 × 5xx (19 need owner session and were not called with one; 2 disabled; 2 not configured; 1 Neko 502; 1 `/api/products/jobs` returns 500 without `?name=`). Raw status+body in `data/api-routes-sheet.json`.
5. **All 7 workflows triggered:** Android APK success; contabo voice probe success (real job skipped by branch gate); contabo provider env waiting reviewer (`action_required`); Forge fails on missing Meshy secret (no credits spent); Pages fails because Pages is not enabled (404); CI fails on real `mobile-chat.e2e.mjs` checks (11/132); full-proof old and new runs failed on two harness gaps now fixed (ui-sweep palette-list race; boot-and-crash failing-server strain too small and bypassed by service worker). Re-run of old full-proof requested (queued); final dispatch on fixed main see report 12.
6. **Exhaustive UI sweep, iPhone 16e profile 390x844:** 69 safe screens opened; 65 PASS in the 4-way parallel run + 5 screens that timed out under load all PASS alone; **353 controls pressed, 0 press-caused failures**; 295+43 changed something; 15 quiet for a person to judge; 2,441 controls covered/unreachable after a press changed the screen, 6 screens time-capped (not yet every control on every screen — see 19).
7. **Crash proof:** `boot-and-crash.mjs` exit 0; all 5 live crash checks pass; failing-server now 48 of last 70 calls failed → warned.
8. **Speed 11.9 s fault fixed:** palette no longer waits on `dockStage >= 2` idle work and is a static import; first buttons 1.2 s, palette pill 5.12 s, usable 5.17 s in this sandbox's throttled profile (warm 1.14 s); earlier cloud profile recorded 2.6–3.9 s. Under 4 s was not reproduced locally (250 requests / 238 JS chunks before composer — next step).
9. **Supabase:** sandbox still has no DNS; live tables **not tested**, no live claim.

## Heru's choices only
- Rewrite the 7.4 GiB GitHub history (or leave it).
- Delete the 426 duplicate pictures (369.6 MB) and the root junk files (listed in 19).
- Restore any pruned branch under its old name (all 16 tips are safe in `refs/heads/backup/<name>`).
