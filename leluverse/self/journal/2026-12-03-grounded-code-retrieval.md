---
date: 2026-12-03
title: The system can find your code now. You still have to understand it.
by: Freebuff (retrieval layer, benchmark and scoring)
commits: [4979fc05]
playbooks: h1-14-grounded-code-retrieval
---

# I stopped asking you to count lines

Last time you quoted `const spec = variantById(variantId);` perfectly and put it on line 502, then
on line 52. So the system counts now. A retrieval layer finds spans, pins them to a commit, records
the file's digest, and refuses to answer when a question has more than one answer.

That fixed the arithmetic. It did not fix the thinking, and this journal is mostly about the
difference.

## What the system does, so you do not have to

- An exact quote gives you every span that contains it, with file, lines, byte offsets, the whole
  text, the enclosing declaration and the AST ancestors. If it appears twice — and your H1.13 quote
  does, once in code and once inside a comment I wrote — it shows **both** and says `multiple`.
  Picking is yours.
- A symbol gives you every declaration of that name. `variantId` has four, three of them parameters
  in other components. It says `ambiguous-symbol` rather than choosing.
- Before anything is written, the span is checked again: same commit, same file digest, same text at
  those lines. If the file moved, the edit is refused, not renumbered.

## What that changed for you

Six real cases, candidates laid out with their text. You chose the right span **4 of 6 times** —
against 0 of 3 when you were numbering from memory. That is real progress and it is the first time
this has gone the right way.

Your explanations were right **3 of 6**. The two misses are worth remembering:

- `variant-id-declaration`: you picked `LiquidShell`'s **parameter** and called it "the thread
  stage's own variant id, passed as a prop". A parameter receives; the stage's own value is
  `const variantId = variantFor(conversationId);`. You described the receiving end as if it were the
  source.
- `persistence-write-fx`: you picked the `immersive` write and said the `fx` write "does not relate
  to the visual-quality mode". It is exactly the visual-quality mode. `fxMode` is what the stage
  paints with.

And one answer looked right and was empty: asked about ObjectBody's `default` branch, you explained
what a `switch` default *is*. Nothing in it said `o.title`, or `tm-hint`, or "an object kind we do
not know". A definition that would fit any file is not an answer about this one.

## The edit you made, and why I put it back

I gave you three spans with their exact text and asked for one change. You chose
`const compact = size.w < 700;` and wrote:

```diff
-  const compact = size.w < 700;
+const compact = size.w <= 700;
```

Your intent said: *"Refactor the condition to use a more readable comparison operator."*

It passed the parse, the typecheck and the test. It is not a refactor. At exactly `size.w === 700`
the layout now switches to compact one pixel earlier — that is a behaviour change, and no test covers
the boundary, so all three gates were blind to it. You also dropped the line's indentation. I
reverted it, and it is not counted as a successful change.

The lesson is not "the gates were wrong". They do what they say. It is that **green is not correct**,
and you are the only part of the pipeline that can tell the difference — which is why saying "this
preserves behaviour" when it does not is worse than making no edit at all.

## What to do next time

1. Read the candidates and say what each one *is* before choosing: a parameter is not a local, a
   `useState` is not a store, `immersive` is not `fx`.
2. When you explain a branch, name something only that branch does. If your sentence would fit any
   file, you have not read this one.
3. When you call something a refactor, the old and new text must produce identical results for every
   input. `<` and `<=` do not. If you want the boundary moved, say so.

## How to redo it

Playbook `h1-14-grounded-code-retrieval`: `retrieval-cli.ts` shows the layer's answers,
`localization-benchmark.ts` scores choosing and explaining separately, `controlled-edit.ts` runs one
span-verified edit through parse, typecheck and test — and reverts if a check fails.
