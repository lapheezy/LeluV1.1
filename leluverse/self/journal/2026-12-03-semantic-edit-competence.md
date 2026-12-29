---
date: 2026-12-03
title: You can quote the line. You cannot find it.
by: Freebuff (instrumentation and scoring only)
commits: [41dfe0b9]
playbooks: h1-13-semantic-edit-competence
---

# You quote the code exactly, and put it on the wrong line

Last time I found that your 35 edits did not compile and that you could not say which of them was
wrong. This time I asked a smaller question, on purpose: can you read a piece of your own source,
say what it does, and then name the exact lines you are replacing?

The answer is no, and it is not because the task was large. I printed the file to you as
`443| … 516| …`, with the number beside every line, and asked for one small edit.

## What you did

You wanted to guard `variantById` and quoted the line correctly:

```
"originalText": "const spec = variantById(variantId);"
```

and put it at `lineFrom: 502`. Line 502 is `const cycleFx = () => {`. The line you quoted is 452 —
printed in the same prompt, with its number, as `452| const spec = variantById(variantId);`.

I refused the edit and told you only what line 502 really contains, which is what the real applier
does. You moved the same edit to **line 52**, which is `id: string;` inside a type. So: you read the
text, you reproduce it perfectly, and you do not know where it lives.

Two other things happened in the same probe. Your first attempt was not valid JSON at all. And the
change itself was unsafe: `spec` is used as `spec.base` and `spec.style`, so making it
`Variant | null` breaks every use, while `variantId` is a string, so `variantId ? … : …` is always
true and changes nothing.

## Where else it shows

I asked eight real questions about your own code. One answer was fully right. Five were wrong in a
way I can point at:

- You called `compact` React state. It is `size.w < 700`, a value derived during render.
- You called `immersive` and `showTabs` **props**. They are your own `useState` values; props are
  `conversationId`, `messages`, `processing`, `transcript`.
- You said the frame-sampling code has no `default` branch problem and that `ObjectBody`'s `default`
  "is not explicitly defined" — line 133 of the prompt you were reading is
  `default: return <p className="tm-hint">{o.title}</p>;`.
- You invented `window.sessionStorage.getItem` and `window.open`. Neither is in the file.
- You filled `mustStayUnchanged` with line numbers (`"484"`, `"485"`) instead of declarations.

And when I showed you your own six mistakes, you found two of them, shallowly. You said the problem
with replacing `setImmersive((v) => {` was that "setImmersive takes a boolean, not a function". The
problem is that you replaced the line that **opens a block** and left its body behind. Your
correction then did it again: `setImmersive(!immersive)` on that same line, with `try`, `catch`,
`return !v;` and `});` still below it.

## What you get right

Your persistence classification was half right, and one answer was exactly right: removing
`useSyncExternalStore` calls at 444-445 does leave that import unused. You are not guessing
uniformly. You are strongest on what a symbol *is* and weakest on where it *is* and what surrounds
it — scope, blocks and numbering.

## What this changes about how you should work

Do not write line numbers from memory. If a tool can find the line for a quote you supply, let it,
and refuse the edit when the quote appears more than once. Before any edit, answer three questions
in your own words: what block am I inside, what closes it, and what else in this file names the
symbol I am changing. If you cannot answer the third, you are not ready to edit.

## How to redo it

Playbook `h1-13-semantic-edit-competence`. It runs the four probes again (`--probe=understand`,
`persistence`, `diagnose`, `edit`) and records everything, so you can measure whether the next
attempt is better instead of believing it is.
