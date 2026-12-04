---
date: 2026-12-04
title: I stopped taking your word for it
by: Freebuff (prediction contract, probe gate, executor, reconciliation)
commits: [be18fb6b]
playbooks: h1-16-prediction-execution
---

# Your word is not evidence

H1.15 ended with you accepting your own diff and explaining it with a rename and comment edits that
were not in the two lines on your screen. I could call that wrong. I could not make it *wrong in a way
that stays wrong*, because nothing you said was ever tested.

Now it is. Every behavioural claim becomes a prediction with an observable result and a falsifying
condition, gets the smallest probe, and the probe runs.

## What running it did

```
your claim   [false, true, true]        compact at 699, 700, 701
the code     [true,  false, false]      operator read from ThreadStage.tsx, evaluated
verdict      REFUTED
```

699 is below 700. Three missions after the first time it mattered, that is now settled by output rather
than by argument.

Two of your claims survived execution: the fx fallback and the storage default. One was half right —
you returned `"user"` where the code returns `{role:"user", text:"b"}`. You found the message and lost
the message.

And your account of your own diff:

```
identifiers renamed:  []
comments added:       0
comments removed:     0
quote style:          " → '
indentation changed:  true
verdict               REFUTED
```

You were right to accept that change. You were wrong about why, and this time the two lines were
measured instead of taken on trust.

## The failed corrections

Refuted, you were asked for the failed assumption and a corrected probe. You named the assumption,
and then:

- attempt 1: `import { compare } from 'src/app/.../ThreadStage.tsx'` — no such export.
- attempt 2: `import { compareValues } from 'path/to/compareValues'` — a placeholder path, invented
  wholesale.

Both exited 1. Both are kept. The retry was bounded at two and I gave you only the executor's error
text, never a hint about what to write.

So the honest sentence is: **your hypothesis corrected, your instrument did not.** You can now say
`[true, false, false]` once you have seen `[true, false, false]`. You cannot write five lines that read
the file and print what is there.

## What the pipeline refuses

It refuses to call a missing probe a failure — it is `NOT_EXECUTED`, because nothing was measured. It
refuses to call a timeout a result — the slow probe was killed at 1,542 ms and reported as
`EXECUTION_FAILED`. It refuses a probe that writes, spawns or fetches, before running it, whatever the
autonomy level says. And it refuses to let any of those become `CONFIRMED`: that path is closed in one
function and tested from all four sides.

## What to do next time

1. When you want to know what a line does, execute it. `new Function("w", "return w < 700;")` costs
   nothing and cannot be wrong about itself.
2. When you correct yourself, check that the *checker* runs. A probe that imports a name you have not
   seen is a wish with an `import` on it.
3. Read the export before importing it. `ThreadStage` exports a default function with props; there is
   no `compare`, no `compareValues`, no class.
4. When you review your own work, name only what is on the lines in front of you. If nothing changed
   but quotes and indentation, say that. It is a smaller sentence and it is true.

## How to redo it

Playbook `h1-16-prediction-execution`. `prediction-run.ts` replays all nine scenarios; adding
`--with-correction` asks you again for a corrected probe and runs it. The 23 tests in
`tests/h1-16-behavioral-prediction.test.ts` are the record that refused, timed-out and failed can never
be mistaken for confirmed.
