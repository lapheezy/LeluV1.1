# 21 Consolidation of branches into main

Done on 2027-01-02 on Heru's approval of the consolidation plan. Started from `main` `3e10f71f` with 40 branch refs. Ended with **14 branch refs**. Ordinary pushes only; no history was rewritten.

## 1. What merged

| Order | Branch | Merge commit | What it brought |
|---|---|---|---|
| 1 | `integration/lelu-four-workforce-consolidation` (`d94cb21d`, 5 commits) | `a5f045fb` | 11 files, 590 lines added, 45 removed: provider-key workflow where each step gets only its own secrets and checking is the default, `deploy/contabo/runtime-main.sh`, `tests/provider-env-target.test.ts`, 2 journal entries |
| 2 | `claude/open-session-rbwmdw` (`f0db1dce`, 1 commit) | `9eeef325` | `docs/Lelu_Product_Concept_References_with_Descriptions.pdf` |

### Checks

| Check | Result |
|---|---|
| Typecheck and build, after each merge | exit 0 both times |
| Full suite on `9eeef325` | **5,101 tests: 5,061 pass, 6 fail, 34 skipped** (734 s, exit 1) |
| The 6 failures, run again with their setup present | **all pass** (see below) |
| CI on `9eeef325` (run 53256212681) | **failure**. Passed: lint, typecheck, build, bundle check, Python runtime, and the whole `mobile-model-cache` job. Failed: **Unit tests** and **Live runtime** (the step that holds `mobile-chat.e2e.mjs`). Skipped because Unit tests failed: document readers and `verify-all.mjs` |

The full suite was run once, on the final merged tip. After merge 1 only typecheck, build and the focused tests were run.

The 6 failures were missing setup in the workspace, not changed behaviour:
- **4 product tests** (`p7-product-workflow`, `p8-second-product`, `product-pipeline`) had no Python engineering runtime. After `python3 engineering/runtime/bootstrap.py`, the step CI also runs, the three files pass 12/12.
- **2 tests in `provider-env-target`**, which arrived with merge 1, pass only as root. As a normal user the file gives 3 pass, 2 fail, 1 skipped; as simulated root (`unshare -r`) it passes 6/6. The CI runner is not root, so these 2 are the likely cause of the failed Unit tests step. **That is not confirmed:** the job log was too large to read from here, so the failing names in CI were not seen. The test was not edited.

CI was already red before the merges (run 53247083359 on `02e4c5a1`, both of the same steps). The runs on `c2de8a47`, `3e10f71f` and `a5f045fb` were cancelled by later pushes, so there is no finished CI run on `main` just before the merges to compare with.

## 2. What was deleted (26 refs)

Before deleting, each commit was checked against the refs that stay (`git rev-list <tip> --not <kept refs>` gave 0 for all 26), and each tip was compared with GitHub again just before its batch. Any ref can be restored from its SHA.

| Deleted ref | Tip | Why it was safe |
|---|---|---|
| `claude/open-session-rbwmdw` | `f0db1dcef30d8743f22ad6815cb8d8bff740e3e9` | Merged into main (`9eeef325`). |
| `claude/peaceful-galileo-4442a2` | `44b1e303bb487d77f25d7ef45cc396cf361ebe4a` | Superseded: 7 of its 8 files are identical on main; the 8th, `contabo-provider-env.yml`, is newer on main. Its 3 commits stay on the backup ref. |
| `freebuff/b3167ecdb410f579ecd5b3fb` | `99784cb90c41300f1c9721fe240beabbb8a366fb` | Ancestor of main (the merged audit branch). |
| `mission/compact-speed` | `aba12b6f82c059c64864d137c359f1508b5bf5c3` | Ancestor of main. |
| `mission/cosmos-visual-advancement` | `1279fe140c88c547848df3a396cfc6f9cd3455d5` | Ancestor of main. |
| `mission/universal-spatial-workspace` | `2367c2b2c16df90a1d3b320b49e62ab05bed389d` | Ancestor of main. |
| `mission/genesis-crash` | `bb86bae537be17428824e0bc4c623f2cb5f2dbe7` | Only an old tunnel link (`docs/live-link-planet.txt`, 2 lines). Its 2 commits stay on the backup ref. |
| `mission/h1-59-universal-visual-engineering` | `68b1e40194c46ef013af30ef52aca70da16a14ba` | Only an old tunnel link (`docs/live-link-neko.txt`, 2 lines). Its 2 commits stay on the backup ref. |
| `mission/h1-18-autonomous-engineering-ownership` | `03fd9653456fc48b12f8af31e6d8e360d727e6df` | Contained in `mission/h1-23-chat-reliability`. |
| `mission/h1-19-autonomous-runtime-enablement-freebuff` | `5489036d49715d58c6c9249dd292a71d3e9495a7` | Contained in `mission/h1-23-chat-reliability`. |
| `mission/h1-20-operational-autonomy-acceptance` | `b2161cbc12ef4bf8fcc04c81f672d79a8fa2d215` | Contained in `mission/h1-23-chat-reliability`. |
| `mission/h1-21-repository-awareness` | `d74d57730cf7f3f49d594ba70135ea1a32909155` | Contained in `mission/h1-23-chat-reliability`. |
| `mission/h1-22-safe-engineering-nonblocking-auth` | `2fdd3222fcd4260785a1d869a0e5894b155c0d59` | Contained in `mission/h1-23-chat-reliability`. |
| `backup/claude-awesome-archimedes-pajwz8` | `ef0321d9c4fa5069bcfa2e63135f72e3ea67fbe9` | Every commit is on a ref that stays. |
| `backup/claude-open-session-rbwmdw` | `f0db1dcef30d8743f22ad6815cb8d8bff740e3e9` | Every commit is on a ref that stays. |
| `backup/claude-wp21-multi-theme-graphics-engine` | `16df324f996251312e1841ac1e63e21dbedd1fd6` | Every commit is on a ref that stays. |
| `backup/freebuff-84d15a2e` | `be8bab5dc8700c15a463d647b181b3ad2c2b0f77` | Every commit is on a ref that stays. |
| `backup/h1-21g-lelu-c2` | `004a16b337cd4a6de20f8273374ca2f722e8dc2a` | Every commit is on a ref that stays. |
| `backup/integration-lelu-four-workforce-consolidation` | `d94cb21d63537766a3e36f91e97a9bb779709c6c` | Every commit is on a ref that stays. |
| `backup/mission-h1-18-autonomous-engineering-ownership` | `03fd9653456fc48b12f8af31e6d8e360d727e6df` | Every commit is on a ref that stays. |
| `backup/mission-h1-19-autonomous-runtime-enablement-freebuff` | `5489036d49715d58c6c9249dd292a71d3e9495a7` | Every commit is on a ref that stays. |
| `backup/mission-h1-20-operational-autonomy-acceptance` | `b2161cbc12ef4bf8fcc04c81f672d79a8fa2d215` | Every commit is on a ref that stays. |
| `backup/mission-h1-21-repository-awareness` | `d74d57730cf7f3f49d594ba70135ea1a32909155` | Every commit is on a ref that stays. |
| `backup/mission-h1-22-safe-engineering-nonblocking-auth` | `2fdd3222fcd4260785a1d869a0e5894b155c0d59` | Every commit is on a ref that stays. |
| `backup/mission-h1-23-chat-reliability` | `fb5181bfd8af6b44e93f4325ac8bb7a5355c72f4` | Every commit is on a ref that stays. |
| `backup/mission-h1-5-authorized-execution` | `c921ad3508298bd27de2b298785aa5071d321547` | Every commit is on a ref that stays. |

No pull request was open. `deploy/neko/README.md` told the reader to clone `mission/h1-59-universal-visual-engineering`; it now says `main`, where `deploy/neko` is identical.

## 3. What was kept (14 refs)

The plan said 29 deletions and 11 kept. **Three backup refs were held back** under Heru's rule to keep any ref whose commits would become unreachable:

| Held back | Tip | Commits only it holds |
|---|---|---|
| `backup/claude-peaceful-galileo-4442a2` | `44b1e303` | 3: the older provider-key workflow. The content is on main in a newer form. |
| `backup/mission-genesis-crash` | `bb86bae5` | 2: an old tunnel link |
| `backup/mission-h1-59-universal-visual-engineering` | `68b1e401` | 2: an old tunnel link |

None of the three holds work that main needs. Deleting them is Heru's call.

The 11 planned refs, with the one thing to finish before each can merge. Counts and conflicts come from a test merge against `9eeef325`.

| Branch | Tip | Not in main | Conflicts | Finish this first |
|---|---|---:|---:|---|
| `main` | `9eeef325` + this report | - | - | - |
| `mission/47.1-generative-environment` | `06901f5f` (live, still moving) | 134 | 6 | Finish round 14 in its own chat, then bring main in and resolve the 6 files. |
| `mission/47.2-widget-system` | `3e0fb9e3` | 27 | 4 | Bring main in, resolve the 4 files, and run its phone and desktop board proofs again. |
| `mission/live-voice-while-working` | `0366d69e` | 25 | 7 | Bring main in, resolve the 7 files, and run its heard-on-phone proof again. |
| `integration/lelu-four-workforce-consolidation` | `d94cb21d` | 0 | 0 | Nothing. Merged; kept because the Contabo workflows deploy from it. |
| `claude/awesome-archimedes-pajwz8` | `ef0321d9` | 2 | 15 | Move its one-thing-at-a-time surfaces (`SurfaceState.ts`, `surfaces/`, `startupStages.ts`) onto today's interface. |
| `claude/wp21-multi-theme-graphics-engine` | `16df324f` | 12 | 9 | Move its voice-switched styles (`ThreadVariantTools.ts`) and phone windows onto today's window code. |
| `freebuff/84d15a2e8d81d60215320db5` | `be8bab5d` | 69 | 3 | Take only the lesson work (`LessonStore.ts`, `LessonTrial.ts`, `BundledModelRuntime.ts`) and leave out the KnowledgeGraph removal. |
| `h1-21g-lelu-c2` | `004a16b3` | 96 | 10 | Heru decides: move its 3 missing fixes (parts 24, 25, 26) to main, or drop the branch. |
| `mission/h1-23-chat-reliability` | `fb5181bf` | 13 | 14 | Decide which unique parts still matter (`WorkspaceRepository.ts`, `FilePersistenceProvider.ts`, `authIntent.ts`) and move only those. Holds all of H1-18 to H1-23. |
| `mission/h1-5-authorized-execution` | `c921ad35` | 4 | 6 | Decide if its change-set and apply-grant step (`ChangeSet.ts`, `applyGrants.ts`) is still wanted beside main's newer apply code. |

## 4. What goes backwards if merged as it is

- **`freebuff/84d15a2e…`**: the clearest case. A test merge removes `src/core/cognition/KnowledgeGraph.ts` and the code that uses it, without a conflict on that file. Main still uses it in `CognitiveCore.ts`, `AuthorityAdapters.ts` and `SupabaseContinuityTransport.ts`. (The plan implied a broken import; the merge would instead drop the feature silently.)
- **`claude/awesome-archimedes-pajwz8`**: carries the older provider-key workflow. Merge 1 made this a new conflict (14 before, 15 now); main's version must win.
- **`h1-21g-lelu-c2`, `mission/h1-23-chat-reliability`, `mission/h1-5-authorized-execution`**: all conflict with main's newer engineering loop (`InternalEngineeringWorkflow.ts`, `InternalEngineeringReasoner.ts`). Choosing their side would undo later fixes.
- **`claude/wp21-multi-theme-graphics-engine`**: conflicts with main's newer workspace bar and module host.

## 5. Still open

- **CI is red on main.** Read the Unit tests log of run 53256212681 to confirm the failing names. If they are the 2 root-only `provider-env-target` tests, either CI runs that file as root or Heru approves a change to the test. Until then CI also skips the document readers and `verify-all.mjs`.
- **Full-proof run 53254456519**, on `5a2baf53`, before these merges: `webkit-1`, `webkit-3` and `webkit-4` failed; `webkit-2`, `speed-before` and `speed-and-crash` passed; `desktop-1`, `desktop-2` and `webkit-5` were cancelled. Not investigated here.
- **GitHub Pages deploy fails**, as it did before: Pages was not enabled on the repo (report 12).
- The other open items in report 19 stand, including `mobile-chat.e2e.mjs`, the missing Meshy secret and the waiting Contabo review.
- **Not done, waiting for Heru:** the 426 duplicate pictures, the root junk files, rewriting git history, and the 3 held-back backup refs.
