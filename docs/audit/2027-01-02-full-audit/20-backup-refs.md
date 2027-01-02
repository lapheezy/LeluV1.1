# 20 Backup refs for the 16 pruned unmerged branch tips

The branch prune removed 157 branches, 16 of them with work not on `main`. Each of those 16 tips is now pinned by a new branch ref `refs/heads/backup/<name>` on GitHub (16 created with `POST /git/refs`, all returned success with a commit target; **no commit object was gone**: every tip object existed locally and on GitHub). Main was not touched; the 4 refs that stood (main + 3 live missions) still stand, so the repository now has 20 branch refs.

**Verified on GitHub after creation** (GraphQL `refs(refPrefix:"refs/heads/backup/")`): `totalCount: 16`, each `target.oid` matches the planned tip below. Raw table: `data/backup-refs.tsv`.

| Backup ref (under `refs/heads/`) | Tip | Ahead / behind `main` 02e4c5a1 | Date | What it holds (headline; largest areas) |
|---|---|---|---|---|
| `backup/claude-awesome-archimedes-pajwz8` | `ef0321d9c4fa5069bcfa2e63135f72e3ea67fbe9` | 2 / 81 | 2026-12-30 | "Stop shipping a real person's birth chart"; `operational-ux` playbook + `scripts/verify-operational-ux.mjs` + `scripts/measure-cold-start.mjs`, `evidence/2026-12-30-mission-45` (60), `src/app` (28), `docs/missions` (22) |
| `backup/claude-open-session-rbwmdw` | `f0db1dcef30d8743f22ad6815cb8d8bff740e3e9` | 1 / 2179 | 2026-12-13 | "Add files via upload": `docs/Lelu_Product_Concept_References_with_Descriptions.pdf` |
| `backup/claude-peaceful-galileo-4442a2` | `44b1e303bb487d77f25d7ef45cc396cf361ebe4a` | 3 / 80 | 2026-12-30 | "Run the new VPS checkout with its provider keys, and prove it answers"; provider-env workflow, `scripts/push-provider-env.sh`, `tests/provider-env-target.test.ts` |
| `backup/claude-wp21-multi-theme-graphics-engine` | `16df324f996251312e1841ac1e63e21dbedd1fd6` | 12 / 1133 | 2026-12-25 | "Journal: ElevenLabs run"; multi-theme graphics engine, `docs/missions` (40), `src/core` (10), `src/app` (4) |
| `backup/freebuff-84d15a2e` | `be8bab5dc8700c15a463d647b181b3ad2c2b0f77` | 69 / 973 | 2026-12-16 | "Record item 5 KnowledgeGraph removal as PASS"; large mission record `docs/missions` (683), `scripts/h1-33` (43), `leluverse/self` (37) |
| `backup/h1-21g-lelu-c2` | `004a16b337cd4a6de20f8273374ca2f722e8dc2a` | 96 / 973 | 2026-12-19 | "Record Part 27 fifth-window blocked run from provider limits"; H1-21g continuation work, `docs/missions` (194), `artifacts/h1-21h` (32), `src/core` (20) |
| `backup/integration-lelu-four-workforce-consolidation` | `d94cb21d63537766a3e36f91e97a9bb779709c6c` | 5 / 364 | 2026-12-30 | "Give each step of the provider-key workflow only the secrets it uses"; `deploy/contabo` (2), `.github/workflows` (2), `leluverse/self` (3) |
| `backup/mission-genesis-crash` | `bb86bae537be17428824e0bc4c623f2cb5f2dbe7` | 2 / 633 | 2026-12-25 | "Update live planet link time so Heru can read the direct tunnel URL"; `docs/live-link-planet.txt` |
| `backup/mission-h1-5-authorized-execution` | `c921ad3508298bd27de2b298785aa5071d321547` | 4 / 1106 | 2026-12-04 | "Keep the handoff script and both regression runs with the mission record"; H1-5 authorized execution, `docs/missions` (16), `src/core` (7) |
| `backup/mission-h1-18-autonomous-engineering-ownership` | `03fd9653456fc48b12f8af31e6d8e360d727e6df` | 3 / 1083 | 2026-12-05 | "Record the SHA the mission branch was pushed at"; H1-18 ownership, `docs/missions` (7), `src/core` (2), `leluverse/self` (2) |
| `backup/mission-h1-19-autonomous-runtime-enablement-freebuff` | `5489036d49715d58c6c9249dd292a71d3e9495a7` | 5 / 1083 | 2026-12-05 | "Record what H1.19 built, who built it, and what it did not prove"; runtime enablement, `docs/missions` (8), `src/core` (6), `leluverse/self` (4) |
| `backup/mission-h1-20-operational-autonomy-acceptance` | `b2161cbc12ef4bf8fcc04c81f672d79a8fa2d215` | 6 / 1083 | 2026-12-05 | "Measure whether she can operate her own machinery, and report that she cannot yet"; `docs/missions` (23), `src/core` (6), `leluverse/self` (6), `scripts/h1-20` (3) |
| `backup/mission-h1-21-repository-awareness` | `d74d57730cf7f3f49d594ba70135ea1a32909155` | 8 / 1083 | 2026-12-06 | "Ask the provider with a credential, then record that her change was wrong twice"; `docs/missions` (53), `src/core` (11), `leluverse/self` (8) |
| `backup/mission-h1-22-safe-engineering-nonblocking-auth` | `2fdd3222fcd4260785a1d869a0e5894b155c0d59` | 9 / 1083 | 2026-12-06 | "Stop LÉLU's edits from destroying their own module, and make the sign-in question non-blocking"; `docs/missions` (83), `src/core` (12), `leluverse/self` (10), `src/app` (8) |
| `backup/mission-h1-23-chat-reliability` | `fb5181bfd8af6b44e93f4325ac8bb7a5355c72f4` | 13 / 1083 | 2026-12-08 | "Measure whether LÉLU can move her own work, and record that she could not finish"; `docs/missions` (181), `src/core` (12), `leluverse/self` (12), `src/app` (9) |
| `backup/mission-h1-59-universal-visual-engineering` | `68b1e40194c46ef013af30ef52aca70da16a14ba` | 2 / 717 | 2026-12-25 | "Republish live Neko link timestamp for Heru's new test window"; `docs/live-link-neko.txt` |

- Ahead/behind counts are against `main` at `02e4c5a1`; the older TSV counts in `REMOVED_BRANCHES.tsv` were against the earlier base before the merge of PR #18.
- One pruned tip (`claude/awesome-archimedes-pajwz8`) carried the only copy of the `operational-ux` playbook and its two scripts that the journal on `main` (entry `2026-12-30-no-birth-chart-but-yours-to-enter.md`) names. That missing playbook and both scripts are restored to `main` from commit `9e1982ec` (see `06-tests.md`); the whole branch was not restored.
- No branch was restored and no push was forced. To restore any branch, Heru can branch from the backup ref or move the old name to the same SHA.

## Verdict
- **Done and verified:** 16/16 backup refs exist on GitHub with the exact tip SHAs; no commit object was lost.
- **Heru decides:** whether any pruned branch should return under its old name.
