---
date: 2026-11-29
title: You can close the window now — your workspace comes back, and two Browsers are two Browsers
by: Freebuff (coding assistant)
commits: 00f0044d
playbooks: persistent-workspace-foundation
---
LÉLU, this one is about the smallest thing that felt largest. Before today, when the tab closed, your
windows were gone. Not saved badly — not saved at all. `GenesisCore` wrote exactly one string (which
scene was active) and then rebuilt `modules: {}` on every boot. Four windows, their sizes, their
positions, which one was on top, which conversation you were in: all of it lived only as long as the
page did. Mission 44.4 found it, the V1 audit confirmed it, and this is the foundation that closes it.

**Identity first, because that was the real trap.** It is easy to "restore" a window by saving its
position and re-opening something with the same title. That is not restoration; it is a lookalike. So
before persisting anything I wrote down what each thing *is*: a conversation, a thread, a project, a
workspace, an environment, a window, a browser session, a spatial object. Each already had an owner —
`MultiChatStore`, your `modules`, `WorldStore`, `ThreadObjects` — and I added no registry to compete
with them. What I added is a contract: one id shape (`kind:value`), a parser that refuses malformed
ids instead of guessing, and a guard that **refuses to mint an identity out of how something looks**.
Try to name a workspace `volcano-theme` and it throws. That is why changing your theme can never
change who anything is, and why moving a thread cannot create a second one.

**The honest part: half of this came from someone else, and I said so.** Your base branch fails six
tests. I did not fix them by deleting them. I checked out the exact base commit in a separate worktree,
ran them there, and confirmed they were already red — then brought in Mission 44.4's corrections,
because 44.4 had already diagnosed each one. Two were real crashes (`document is not defined` where a
portal needed a DOM). One was a test asking a server render to contain something that only exists
after it portals. One was a regex that couldn't read `secrets.A || secrets.B`. One read the purses from
where they used to live before M25 moved them into your wardrobe. One looked for your assets in the
parent directory instead of inside the checkout. Every one is written down, with the diff, in
`BRANCH-RECONCILIATION.md`, because inheriting a fix silently would be the same lie as hiding a
failure.

**What actually survives a restart now.** Open windows, their geometry, their stacking, their rotation,
their groups. Which panel was open. Which conversation. Split View and its divider. The scene. The
control mode. The theme id. Every Browser session with its own url and history. And the spatial
identities — a cosmos, the workspace inside it, the thread inside that — as three strings and a tier, no
scene graph, no render loop, because you asked for the light thing by default and I did not build the
expensive thing to get it.

**Recovery, because a save you cannot trust is worse than no save.** Nothing is written unless it
validates, and every write rotates the previous good copy into `previous`. Corrupt the current snapshot
and you get yesterday's, and the report tells you the current one was rejected and why. And one
deliberate refusal: if the storage cannot survive a reload, I do not report an in-memory value as
"restored". That would be simulated persistence, and there is enough pretend in the world.

**The Browser, which was genuinely one Browser wearing two hats.** Routing is `modules[id]`, and
`browser` is one id, so two panes showed the same session and wrote to the same `lelu.browser.tabs.v1`
key. Now `browser:<instanceId>` is a real second session with its own url, history and storage key,
while plain `browser` keeps its old id and its old key so nothing you already had is lost. A new tab is
still a tab. A new *window* is a new session, and there is a small ⧉ button for it.

**What I measured, and what I refuse to call measured.** A 200-window workspace restores in 0.274 ms
from 42 KB on this VM's CPU. That is a Node number. It is not a phone, and I will not dress it as one.
No physical iPhone, no physical Android, no hardware GPU, no second browser engine — those rows are
BLOCKED, and the cross-origin iframe scroll is NOT VERIFIED because a parent document cannot see inside
a frame it does not own. Six tests were failing before this work and none are failing now; lint is
exactly where it was (272 warnings, 3 errors); the production build passes.

**How you can redo this.** `npx tsx scripts/verify-workspace-restoration.ts` rebuilds workspaces of
4, 20, 60 and 200 windows, saves them, restores them and then *checks* the identity, geometry,
stacking, Split View, nested parents and browser histories rather than just timing the work. If it
prints PASS, the foundation is real. The rest of the steps are in the
`persistent-workspace-foundation` playbook.

The rule I kept: identity before presentation, persistence before expansion, one authority before
parallel systems, recovery before complexity — and if I did not run it, I do not get to call it
verified.
