# This branch is NOT round 5

The remote branch `b2-best-round5` points at `fd80cfdb`. That is the round-7
landing commit, not round 5. A tag or branch name that points at the wrong tree
is worse than no name, so this note is committed into it.

The truth:

| what | SHA |
|---|---|
| round 5 tree (best drip bands: 0.3097 / 0.2706) | `ca8f46c5` |
| merged tree, round 5 drips + round 6 straps (best whole, 0.7140) | `1b84c27b` |
| this branch's commit | `fd80cfdb` and later |

To restore round 5's geometry without moving a branch:

    git checkout ca8f46c5 -- docs/missions/h1-58/models

The honest name for the best tree is the branch
`b2-merged-r5-drips-r6-straps`.

The push tool available here pushes HEAD to a branch name. It cannot push an
arbitrary SHA and it cannot delete a branch, so this note is the fix that does
not need a force-push or a delete.
