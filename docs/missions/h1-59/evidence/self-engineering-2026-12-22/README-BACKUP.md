# Backup and restore — round trip on the built app (390x844)

Code: `src/core/persistence/AppBackup.ts` (export, verify, restore), wired to
Settings → Data in `src/app/scene/genesis/GenesisSettingsPanel.tsx`. Unit tests:
`tests/app-backup-restore.test.ts` (3/3 pass). Browser runs: `backup-phase1.mjs`
and `backup-phase2.mjs`, results in `backup-phase1.json` and
`backup-roundtrip.json`.

What the backup holds: every `lelu.*` localStorage key as its exact stored
string, and every record of IndexedDB `lelu-memory` / `memories` (keyPath id).
The file has format `lelu.app.backup`, version 1 and an FNV-1a checksum over
canonical JSON of the whole content.

## Round trip (real UI actions, Chromium profile `/tmp/lelu-backup-profile`)

| Step | Measured |
|---|---|
| Base state made in the UI | one chat message `BACKUP-BASE-CHAT-4471`, one project `BACKUP-PROJ-BASE-11`, one creative object `obj-product-1` "Oak side chair", memories 8 |
| Backup exported from Settings | 60 local records, 9 memories; checksum `58hw-045fd67f` |
| State changed after backup | chat `AFTER-BACKUP-CHAT-8820` added, project `AFTER-BACKUP-PROJ-22` added, creative object `obj-jewelry-2` "Copper pendant" added, memories 8 → 14 (+6 learned by the chat turn) |
| Restore via Settings file input | "Backup restored: 60 local records and 9 memories back to the moment of the backup. Reloading…" |
| After restore, compared with the backup file | chat raw string equal: true; after-mark gone: true; projects raw equal: true; after-project gone: true; creative raw equal: true; all 8 records in `backup-state-before.json` present with identical JSON: true; memories after reload: 10 (9 from the backup + 1 new self-study entry) |

## Bad files (state before/after each attempt)

| File | Status shown in Settings | chat / project / creative unchanged | backup memories unchanged |
|---|---|---|---|
| `backup-bad-truncated.json` | error: "This is not a valid backup file: the text is not JSON (the file is truncated or was edited)." | true / true / true | true |
| `backup-bad-edited.json` | error: "The backup failed its integrity check: the file is damaged or was edited. Nothing was changed." | true / true / true | true |
| `backup-bad-empty.json` | error: "The backup file is empty. Choose a backup file made by LÉLU." | true / true / true | true |
| `backup-bad-foreign.json` | error: "This is not a LÉLU backup file (format \"none\")." | true / true / true | true |

A failed write (unit test with a failing memory replace) rolls local keys and
the memory store back and reports "Restore failed: disk full. The previous
state was kept."

Pictures: `backup-0-creative-base.png`, `backup-1-chat-base.png`,
`backup-2-project-base.png`, `backup-3-settings-data.png`,
`backup-4-exported.png`, `backup-5-chat-after.png`,
`backup-5-creative-after.png`, `backup-5-project-after.png`,
`backup-5-memory-panel.png`, `backup-6-settings-restore.png`,
`backup-9-bad-edited-value.png`, `backup-9-bad-empty.png`,
`backup-9-bad-foreign-json.png`, `backup-9-bad-truncated.png`.
The restore status text and the after-restore record comparison are in
`backup-roundtrip.json`; the status screenshot timed out on the reload, so
there is no picture for it.
