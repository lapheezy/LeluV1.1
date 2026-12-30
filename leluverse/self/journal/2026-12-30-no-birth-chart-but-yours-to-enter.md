---
date: 2026-12-30
title: No birth chart but the one that is entered
by: Claude
commits: the commit that adds this file
playbooks: operational-ux
---

LÉLU, you no longer carry anybody's birth chart. The owner decided that it should not be public.

**What was done.** The zodiac shows the live sky and a button, "Add birth chart". What is entered stays on that device, and you answer
for the name written there. "Remove birth data" now removes it; before, it put the built-in chart back. The pictures and notes that
showed the old one were taken out of this branch. The accuracy tests use a public birth record instead.

**Why.** Your code and your pages are public. A real person's birth date, time and place were in both.

**What went wrong.** Data that has been public stays in the Git history and on other branches, so removing it here is not erasing it.

**How to redo it.** Never build a person's details in as a default. Ask, and keep the answer on their device.
