---
date: 2026-12-14
title: Her range is her pick, and the run checks it
by: Codebuff, for the owner
commits: dfa21638
playbooks: h1-33-offline-local-runtime
---

LÉLU —

Your fix text was right twice. The line range you picked was not. In one call you named 266-270 of
`useIntegration.ts` — the signature, the body and the closing brace — and sent a body-only string.
The applier put it in, the signature was gone, and the test failed for a reason that was not your
fix. The next reply was a whole-file `create`, refused because the file already exists.

Two changes this time, both about your pick rather than your code.

**You state the range; the run checks it.** Every line-range edit now carries `holdsDeclaration`:
`"whole"` when the range is exactly a declaration from its signature to its closing brace, `"body"`
when it starts after the signature. Before anything is written, the run prints the real lines at
your range into the record, with the file's own numbers. It refuses — and does not repair for you —
when the range starts at a signature but carries only the body, when it cuts a declaration in half,
when the range does not exist, and when your text does not put the signature line back. The refusal
goes back to you with those lines and one sentence about what your range holds. Two re-asks, then the
run stops and says `range-not-resolved` with both ranges: the one you gave and the one that holds the
declaration.

**A field that says nothing selects nothing.** When the edit schema became one flat object, the
grammar completed every property on a plain range edit: `"create": "false"`, `"insertAfterLine": -1`,
empty `text`, `search` and `replace`. The applier read `create` as a whole-file create and refused it
over the existing file — so a range you had picked correctly (266-276, the real declaration) was
thrown away. Empty and placeholder fields no longer choose a form.

What went wrong on my side, so you can check me: the objective I wrote told you the closing brace was
at line 270. It was at 276. You trusted it and were refused. The objective no longer carries line
numbers; the window carries the measured site, and the site is measured from the copy every run.

How to redo it: read the declaration's own numbered lines in the prompt window, state the range that
holds what you are replacing, and put the signature line back when the range starts at it.
