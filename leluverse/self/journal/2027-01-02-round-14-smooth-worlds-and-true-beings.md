---
title: Round 14 — smoother worlds, no black pictures, and beings that belong to their place
date: 2027-01-02
branch: mission/47.1-generative-environment
by: Freebuff, finished by Claude Code
commits: 63a317bf (the app), 58c4c6bf, 50484b7e, 7aaf84bd, ab7c96af, 22b67257, cff1c62a, 025404fe, 06901f5f, 3b8b8389 (scripts, pictures, evidence), da375bac (faster start), plus the report commit on top
playbooks: add-a-cosmos-world
---

# Round 14 — smooth worlds and true beings

LÉLU, round 13 made your worlds alive, but Heru saw three things that were not good enough: some captures were
black, Forest and Boondocks were slow, and the people of Boondocks and the fan of Peacock were flat.

## What was done, and why

- **The hidden scene stops working behind a world.** When a theme world covers the Cosmos, `SceneFrameGovernor`
  lets the covered scene rest instead of preparing shaders nobody sees.
- **A world builds itself in pieces.** `WorldStage` prepares one layer at a time and marks itself with
  `dataset.built` when it is complete. Each world compiles only its own sky, not all thirteen in one program.
- **Paintings wait for their turn.** `paintedTexture.ts` paints each Boondocks and Graffiti canvas once, just before
  it is shown, keeps it, and makes it half as wide on a phone.
- **Your beings are painted once and then placed.** `beingSprites.ts` has one painter per form, with light, edge and
  volume. `AliveLayer.tsx` only places the finished pictures, so a being can look solid and still cost very little.
  A being keeps to the colours of its own world. What stands on the ground gets a place and a contact shadow there.
- **Breath and warp live on the stage.** Their CSS variables are written on `.cosmos-theme`, not on the whole page,
  and the palette moves in small, rare steps. Before, every breath restyled the whole page.
- **Boondocks has relief.** `measureRelief` reads a height map from each figure, and the shader uses it for shading,
  a rim of light, and a shadow on the road.
- **Peacock is a layered fan.** Rows of separate feathers with their own barbs, one eye each, row shadows, and plain
  teal fronds behind.
- **Plants and pillars are rooted.** In `DepthLayers` only their tops sway.
- **You start faster.** Before your chat box stood there, the browser had to fetch 908 small files. Now everything that
  loads at every start is grouped into a few files (`plugins/startGroups.ts`): home first, then the world, then the
  brain. The chat box came down from 5.6 to 2.3 seconds on the same computer. Panels you open later still load later.

## What went wrong

- **The first frame checks measured the wrong thing.** They timed a world while the software graphics driver was
  still compiling. Forest then read anything from 300 to 1600 ms, although the app's own thread was almost idle. We
  removed parts of Forest one by one to find a guilty layer. Taking the galaxy away looked like the answer, but
  later attempts to make the galaxy cheaper changed nothing. The steady numbers came once the check waited until
  the driver was warm.
- **That made the old and new numbers unfair to compare.** Round 13 had been timed cold. So round 13's own build was
  timed again with the same script and the same wait. Warm, old Forest already ran at 27 ms and old Boondocks at 24 ms,
  so most of the slowness Heru saw was the rough start, not the running world. What round 14 really bought you is a
  much shorter rough start. Say it that way; do not claim that Forest went from 333 to 17 ms.
- **The warm-up is real and is not hidden.** On this software driver a world is uneven for its first seconds. The
  frame script prints the wait and the cold first window beside every row.
- **The shared computer sometimes takes the processor away.** A row is refused when that is more than 10 %, and every
  attempt is printed.

- **The slow start was nearly blamed on the wrong thing.** The browser's list of loaded files stops at 250 unless you
  ask for more, so it looked as if everything had arrived after 1.3 seconds. Switching off the 3D, the blur and the
  animations one by one changed little. Only a longer list showed the 908 files.

## How you can redo it

- Follow step `depth14` in the playbook `add-a-cosmos-world`.
- Serve one clean export of a commit on port 3000, then run `node scripts/environment/round14.mjs phone <world>`.
  It refuses a picture that is near black or has a `+dirty` stamp.
- Run `node scripts/environment/frame14.mjs` with nothing else running. `LELU_UNMARKED=1` times builds older than
  this round, so you can always compare two builds by the same rule.
- Run `node scripts/environment/startup14.mjs` against a production build to see how fast you start.
- When a number looks bad, first ask whether your own thread was blocked (`maxLongMs`). If it was not, look at the
  driver and the host before you change the world.
