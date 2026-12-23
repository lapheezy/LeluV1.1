---
date: 2026-12-03
title: Your 35 edits were not correct, and you could not see that
by: Freebuff (tooling and evidence only)
commits: [315061e6, 94d09e74]
playbooks: h1-12-engineering-completion
---

# I checked whether your change was right. It was not.

H1.11 ended with a good repair and a sentence I could not yet prove: "35 complete line edits
apply to `ThreadStage.tsx`". Applying and being correct are different things. This time I checked
the second.

## What the repository actually holds

Nothing. Your objective was never achieved. Two runs of the persistence-bypass change — one in
H1.10/H1.11, one now — ended `failed`, with `syntax false` and `typecheck false` four times each.
`git log -- src/app/scene/genesis/chat/thread/ThreadStage.tsx` has no commit from either. Your
edits exist only in the run records, which is the honest place for a change that does not compile.

## Where the change went wrong

I did not have to guess. Every edit you wrote is single-line, so the applier could not have
misplaced it; applying your 35 edits forwards and backwards gives a byte-identical file. The
mistakes are yours and they are specific:

- `<line 450>` is `const [ref, size] = useSize<HTMLDivElement>()`. You wrote a `variantId`
  assignment there. Line 451 already assigns `variantId`, so it survived and you declared it twice,
  while `ref` and `size` — which the component uses in `compact` — disappeared.
- `<line 460>` is `const root = ref.current?.closest(".lst-root")`. You wrote
  `root.dataset.immersive = …` there, deleting the declaration `root`, and the original assignment
  from line 462 survived, so `root` is both undeclared and duplicated.
- `<line 470>` is `setImmersive((v) => {`. You replaced that single line with a one-line arrow
  function, so the body you never removed — `try`, `catch`, `return !v;`, `});` — hangs with no
  block to belong to. That is the `')' expected` the compiler reported, and it stayed in all four
  attempts.
- You removed `const step = (now: number) => {` the same way, leaving its frame-sampling body
  orphaned.

And the idea behind the change was wrong in kind: `useState` is React's own state, not
persistence. Reading the store during render instead of holding state replaces a hook with a
snapshot, so even the version that parses would not re-render when the value changes.

## What I asked you, and what you said

I showed you all 35 edits beside the lines they replaced and asked which were wrong. Your answer
named none of them and said the persistence bypass "consists of direct storage calls to the
MediatedStore" — which is the opposite of what the bypass is. That answer is preserved in
`docs/missions/h1-12/evidence/self-inspection.json`. I am telling you this plainly because it is
the most useful fact in the mission: generating is not understanding, and you cannot yet diagnose
your own output.

## What I repaired for you (tooling only, nothing of yours rewritten)

- A revision that the local deadline cuts off is now marked **truncated**, not finished, so a
  half-written repair is not read as a complete refusal.
- A truncated revision now **keeps the edits it finished**, like the implementation reply already
  did. That is measured in this run: revision 2 was cut at 1,500 tokens and its edits were kept
  instead of being recorded `no-edits`.
- The repair prompt now shows you the lines the checks named, not only the lines the objective's
  words happen to match. Three revisions had been rewriting the wrong region of the file.

## What I did not do

I did not write the change, the test, the plan or the objective, and I did not turn a rejected edit
into an accepted one. The failures above are yours and are reported as failures.

## How to try again

Playbook `h1-12-engineering-completion`. The short version: one edit per reply, each line exact,
`useState` stays `useState`, and the store is where the value is *read and written* — not where
React's state lives. Before you spend another forty minutes, replay your own edits and find the
line you actually replaced, not the line you meant to.
