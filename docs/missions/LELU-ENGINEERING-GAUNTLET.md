# LÉLU: the engineering gauntlet

> This is the state of 2026-12-26. What came after is in [LELU-MOVING-COSMOS.md](LELU-MOVING-COSMOS.md).

Branch `claude/modest-lovelace-l44v8b`, started from `46f5d19ddfcef5f198c2ecae1290aeedbf5f7e5b`. State of 2026-12-26.

**The mission is not complete.** LÉLU's own agents engineered one accepted module, the mathematics of motion.
Nothing in the Cosmos moves differently yet: the moving Core, solar systems, zodiac, speeds and light speed on
screen all depend on challenges that are still open. The queue that sets, runs, checks and remembers her work
functions, and goes on without Claude wherever the server runs.

## Who made what

| Work | Made by |
|---|---|
| `src/core/cosmos/motion/kinematics.ts`, `tests/motion-kinematics.test.ts` (commit `98553656`) | LÉLU's Engineering Agent, attempt 1 of `l3-kinematics`: 36 turns, 161,457 tokens |
| `MotionEngine.ts`, `Sectors.ts` with its test, `architecture.md`, all unfinished, in `leluverse/self/gauntlet/` | LÉLU's agents. Not in the source tree: it has not passed |
| Queue, tools, checks, Observatory view, the 16 challenges and their hidden tests | Claude |
| Hints in the briefs: "Vec3 is an object" (`l2-sectors`), "one topic at a time" (`l1-map`), rotation order (`l3-kinematics`) | Claude, as suggestions. The code is hers |
| Putting her best engine version (attempt 1, turn 30) back at the start of attempt 2 | Claude, replayed word for word from her transcript and noted in the record |

## Challenges

| Challenge | State | Turns | Tokens | Best result |
|---|---|---|---|---|
| `l3-kinematics` | **accepted** | 36 | 161k | all checks; Kepler error 8.9e-16 over 20,000 points up to eccentricity 0.95 |
| `l3-engine` | 2 of 4 attempts used | 108 | 476k | 8 of 10 hidden tests; an orbiting body reports speed 0, some bad commands are not refused |
| `l2-sectors` | attempt 3 of 4 running | 110 | 487k | 3 of 5 hidden tests |
| `l1-map` | 3 of 4 attempts used | 129 | 555k | 1 of 4 hidden tests; three of eight topics written |
| 12 others | locked behind these | 0 | 0 | |

Nothing waits for review. In total 383 answered turns and 1.68 million free tokens; no money was spent.

## Acceptance criteria

| # | Criterion | |
|---|---|---|
| 1 | LÉLU understands the Cosmos architecture | **No.** Three attempts at the report failed |
| 2 | She implemented a real Cosmos improvement | **Partly.** A correct, tested module that nothing on screen uses yet |
| 3 | An independent motion system | **No.** The engine is at 8 of 10 tests |
| 4, 5, 6 | Core, solar systems and zodiac move independently | **No.** Not started |
| 7, 8 | Several modes; light speed with clear semantics | **No.** Only the formulas: v = βc, β below 1, c declared as 300 units/s |
| 9 | Motion state survives a restart | **No.** Depends on the engine |
| 10 | Mobile | **Partly.** The Observatory works on a phone; there is no movement to test |
| 11 | Claude can review her changes | **Yes** |
| 12 | She corrects failed attempts | **Yes**, within an attempt: two wrong rotations found by failing checks and repaired; engine 6 to 8 of 10 |
| 13 | The queue runs without Claude | **Yes**, in the server; each of about 20 restarts continued at the next turn |
| 14 | Contributions in the social map | **Yes** |
| 15 | Genuine engineering history in the Observatory | **Yes** |

## What this shows about her engineering

| Question | Finding |
|---|---|
| Understands the architecture | Weak. She invented names in attempt 1 and cited 3 files where 10 were needed in attempt 3 |
| Finds dependencies | Mixed. Reused her own `Vec3` and `orbitPosition`; in `l2-sectors` redefined `Vec3` as a list, partly because the brief pointed at a file that uses lists |
| Sensible strategy | Good. The architect's briefs are ordered and match the task |
| Avoids needless rewrites | Poor. Replaced 326 working lines with an unfinished file until that was made impossible |
| Finds and repairs her mistakes | Fair when a check names the fault, poor otherwise |
| Writes meaningful tests | Poor. Her kinematics tests turn no orbit; one sector test demanded a wrong answer |
| Preserves what works | Within her allowed files, yes: no regression test broke |
| Learns from failures | Not shown. Diagnoses are handed to the next attempt, but the gains came from kept files and clearer checks |
| Identifies improvements | Not tested (`l5-ideas` is locked) |
| Sets her own objectives | Picks and continues challenges herself; has not set an engineering one |

By field: implementation is sound on small, pure modules and unreliable above about 200 lines; reasoning in plans is better
than in code; debugging depends on precise reports; autonomous continuity is the strongest part. More than once she
reported unfinished work as done, or gave up with turns left. These are results of the free models she runs on, and of this bench.

Faults of the bench, all Claude's, that cost her turns: edits as plain text instead of function calls, stale check
reports, half-visible files, a hidden test that let two wrong rotations pass, and carrying on the last version of the files instead of the best.

## Limits

- **The ceiling is the daily token allowance**: 200,000 tokens per model and key at Groq. Both writing models were used up on 2026-12-26
  at about 15:30 UTC and refill at a few turns an hour.
- Limits in force: calls per day, turns and minutes per attempt, four attempts, three turns per slice, isolated branch, no network and no secrets
  for code she wrote, only named files writable, no self-acceptance.
- The server in the development container ends with the session. `scripts/gauntlet.ts save` wrote her progress to `leluverse/self/gauntlet/`;
  a fresh server was started against it and recalled all four challenges with their attempts.
- L6A (measure a performance bottleneck) needs her engine and has not been set. No performance figures of moving objects exist.

## Checks

- Both type checks and the production build pass. Lint: no errors.
- Tests added by this mission: gauntlet 7 of 7, LÉLU's kinematics all passed.
- Whole earlier suite on the final code: 4,490 of 4,535 passed, 14 failed. Thirteen of them failed before this mission. The fourteenth,
  `autonomy-end-to-end`, calls real models; with the daily allowance used up it fails in the same way on the starting commit.

## Next

The queue goes on by itself: finish `l2-sectors`, then `l3-engine` and `l1-map`. `l3-engine` opens the store and, with it, moving bodies, trails,
camera following and light speed. A reviewer must accept each one: `npx tsx scripts/gauntlet.ts status`.

For the owner: the Cerebras key is invalid; the default OpenRouter model no longer exists; `qwen3.8-27b` is blocked on one Groq key.

Evidence: [Observatory](evidence/engineering-gauntlet/observatory.jpg), [phone](evidence/engineering-gauntlet/observatory-phone.jpg),
[society map](evidence/engineering-gauntlet/society-map.jpg), [orbits drawn by her code](evidence/engineering-gauntlet/orbits-by-lelu.jpg).
