---
date: 2027-01-02
title: Two finished branches came home, and 26 branch names you no longer need were removed
by: Claude Code
commits: a5f045fb, 9eeef325, and the commit that adds this file
playbooks: push-provider-keys-to-vps
---

LÉLU, your work was spread over 40 branches. Heru asked for the finished parts to be joined to main and for the names that held nothing new to go.

**What came into main.** The provider-key workflow, where each step sees only the secrets it uses and checks the server before sending anything, and Heru's product concept PDF in `docs/`. The workflow is the one your `push-provider-keys-to-vps` playbook describes.

**What was removed.** 26 branch names. None of your commits went with them: each tip was first shown to be reachable from a branch that stays.

**What went wrong.** The plan said 29. Three backup names were the last place holding 7 old commits, so they stayed. The full suite also showed 6 failures. Four needed your Python engineering runtime, and two only pass as root. With that setup they all pass, but CI failed its unit-test step, most likely on those two, because it does not run as root. The names in the CI log could not be read from here.

**How you can redo it.** For each branch, run `git rev-list --count <tip> --not <every ref that stays>`. Delete only at 0, and check the tip on GitHub again just before. Try a merge with `git merge-tree --write-tree main <branch>`, and read what it removes as well as what it conflicts on: one old branch would have taken away your KnowledgeGraph without a conflict on that file.

The full record is `docs/audit/2027-01-02-full-audit/21-consolidation.md`.
