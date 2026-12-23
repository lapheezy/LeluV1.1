# Task template for LÉLU's engineering pathway — anchors only

Written after task C, where both attempts placed a test one line too early.

## The rule

An anchor is a **line to replace**, never a position. The applier replaces the
range `lineFrom`..`lineTo` with `replaceLines`. There is no insert operation, so
"after line 188" cannot be expressed. Give her the number, the exact old text,
and the exact new text.

## Template

```
Task <X>. One source line, one test added to an existing file. Do not create any file.

THE FILE: <path>
Its length is <N> lines.

THE LINE: line <n>. It is exactly this line, with its leading spaces:

<exact text of line n, with leading spaces>

THE CHANGE: replace lines <n> to <n> with exactly this line, same leading spaces:

<exact text of the new line, with leading spaces>

Do not touch line <n-1>. Do not touch any other line of the file.

THE TEST: <existing test path> has <M> lines. Its LAST line, line <M>, is exactly:

<exact text of the last line>

Replace lines <M> to <M> with exactly three things, in this order:
1. that same last line, unchanged and re-emitted,
2. one empty line,
3. your test.

Do not touch line <M-1>. Do not create any file.

THE TEST MUST CONTAIN THIS ASSERTION, EXACTLY, ON ITS OWN LINE:

  assert.<...>;

The test uses <helpers that already exist in that file>. <The exact stub fields.>
```

## Words that are not allowed in a task

- "append", "add below", "after the last line", "at the end" — a position, not a
  range.
- "the block that returns …", "the branch that …" — a description, not a line.
- "the line that holds <text>" without its number — a search, not an anchor.

## Why

- a2 changed the `composeLine` block instead of the `running` branch: both end
  with `return { … }`, and the anchor was described, not numbered.
- a3 named line 320 correctly, then sent the test insert as 182→181. One
  reversed range rejects the whole edit set, and the correct source edit was
  lost with it.
- c1 and c2 replaced line 187 (`  });`) instead of line 188 (`});`), so the new
  test sat inside the previous one.

Each time, the task asked for a position. The template asks for a replacement.
