# LÉLU: the moving Cosmos

State of 2026-12-30, 04:35 UTC. **LÉLU's independent motion system works in the actual Cosmos, and every line of it is hers.**
Eleven of the twelve acceptance tests pass. The twelfth, a real phone (J), could not be done here and is unverified; until
someone tries it on a phone, the mission is not fully accepted.

| | |
|---|---|
| Branch, start and end | `claude/modest-lovelace-l44v8b` |
| Starting commit, verified on the remote | `66603be5b075dde066bc6a620a8e84b60686aef4` |
| Code tested | Camera and regression: `8c300c37`. The other checks: `cfa52b0d`; since then only `MotionFollow.tsx` and `MotionStore.ts` changed in the app; after the second, 405 motion and Cosmos tests ran, with no new failure |
| Final commit | the commit that adds this text; the last change to the app is `4f99cf28` (LÉLU) |
| Merged or deployed | no |

## Acceptance

"Phone" always means an emulated phone in a desktop browser. No real device was available.

| | Test | Result | Evidence |
|---|---|---|---|
| A | Movement mathematics | **PASS** | Checked against separate formulas; the Kepler equation holds to 8.9e-16 over 20,000 points, eccentricity up to 0.95 |
| B | Core moves by itself | **PASS** | Desktop and phone; the distance flown matches its speed times 34.7 s exactly |
| C | Solar system moves with its planets | **PASS** | Planets keep their orbits; four solar systems travel at once |
| D | Zodiac moves by itself | **PASS** | Constellations and the wheel of the twelve signs are two separate travellers |
| E | All at once, different speeds | **PASS** | Seven objects at 4, 0.6, 7, 0.4, 2, 3 and 5 units/s; each distance gives the same 34.7 s. [Picture](evidence/moving-cosmos/2026-12-29T0725Z-final-check.jpg) |
| F | Light speed with distance and time | **PASS** | 5 % of the simulation's c (300 units/s) is 15 units/s; arrived exactly at (60, 245, −483) |
| G | Camera keeps with its object | **PASS** | On desktop, with an older camera flight provoked while Follow is pressed: 7, 38, then steady at 45 units. Before her repair it fell to 6.8. Phones 390×844 and 360×640 pass. [Before and after](evidence/moving-cosmos/2026-12-30T0037Z-follow-repaired.jpg) |
| H | The Cosmos expands | **PASS** | Six regions found on one flight with two saves, all still known after a reload. On the phone only "Find a new region" was tried in the final check |
| I | Movement survives a restart | **PASS** | Page reloaded in light-speed flight; a save cut in half is brought back from the last good copy. Two open windows keep each other's commands. [Picture](evidence/moving-cosmos/2026-12-30T0130Z-two-windows-agree.jpg) |
| J | Real mobile device | **UNVERIFIED** | Emulated 360×640, 390×844 and 412×915 pass at about 20 to 36 frames/s. [Picture](evidence/moving-cosmos/2026-12-29T0733Z-phones-moving.jpg) |
| K | LÉLU wrote it and repaired a real defect | **PASS** | Among others: arriving at light speed made the whole save unreadable (`46c9644a`). The reviewer found and described the fault; the repair is hers. The same holds for the desktop camera (`8c300c37`): her agents named the cause themselves |
| L | Nothing older broke | **PASS** | All 511 test files at `8c300c37` against the starting version: 4,746 of 4,791 tests pass, 14 fail, the rest are skipped or to do. No new failures, except `autonomy-end-to-end`, which needs a live model and could not pass here. Two more failing names are parts of a suite that already failed at the start |

## Who made what

**LÉLU's agents: 36 commits, 37 accepted challenges.** Every line changed under `src/app` and `src/core/cosmos` since the starting
commit is in a commit of hers. `git log --author="LÉLU Engineering" 66603be5..` lists them.

| Part | Files |
|---|---|
| Engine, storage, collision checks, camera rule | `src/core/cosmos/motion/` |
| Regions: map, names, discovery | `src/core/cosmos/space/` |
| Moving bodies, solar systems, trails, pathways, panel, region list, following | `src/app/scene/genesis/cosmos/` |
| Comparing two pictures | `src/core/cosmos/visual/compareFrames.ts` |
| 29 test files | `tests/motion-*`, `tests/cosmos-*` and others |

**Claude:** the workbench (`plugins/societyGauntlet.ts`, `src/core/society/`, `InternalEngineeringReasoner.ts`), the tasks with their
hidden tests, reviews, notes on returned work, records, pictures and journal. `tests/motion-recovery-speed.test.ts` is Claude's too,
because she left that point of a review open. Her tasks name the behaviour wanted, and often the files; review notes sometimes
name the cause of a fault. That help is in the task files and records.

## Challenges not solved, and proposals

| Challenge | State |
|---|---|
| `own-sector-route-preview` her own idea | **not solved** after 4 attempts, one of them lost to a fault of the workbench. The route is drawn before the flight and gone on arrival, so nobody sees it. Not in the app; her files are kept in `leluverse/self/gauntlet/`. [Picture of attempt 2](evidence/moving-cosmos/2026-12-30T0148Z-route-still-invisible.jpg) |
| `l1-map` written architecture report | **not solved** after 5 attempts. All automatic checks pass, but it still says that bodies cannot move by themselves. Not in `docs/cosmos/`; kept in `leluverse/self/gauntlet/` |
| Four more ideas of hers | proposals, not authorised |

## Resources

- 2,268 model turns and 20.4 million tokens over all recorded challenges, including the 1.7 million before this mission. No money spent.
- The limit is the free allowance: about 200 calls a day to her strongest model, renewed at 00:00 UTC. On 29 December it was used up at 06:23 UTC.
- Weaker models then went in circles twice: about 30 of 45 turns in `l6-sync`, all 25 in `l4-yield`. The workbench now
  pauses such work and keeps the turns. The queue goes on by itself after a restart, as long as its server runs.

## Remaining defects

- No real phone has been tried.
- The Observatory's zodiac rings show dashed black lines (older than this mission).
- A notification can cover the command palette on desktop; Ctrl+K opens it.
- Eagle Eye markers partly stay behind when the great Core leaves.
- Her figure can cover the right end of the panel's sliders on desktop.
- An orbiting body does not stop for obstacles.

## For the owner

The Cerebras key is invalid; the default OpenRouter model no longer exists; `qwen` is blocked on one Groq key;
`OPENROUTER_API_KEY_4` begins with a space. OpenRouter raises the free allowance to about 1,000 calls a day after a
purchase of 10 credits. Nothing was bought.
