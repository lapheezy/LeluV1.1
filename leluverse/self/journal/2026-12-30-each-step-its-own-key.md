---
date: 2026-12-30
title: Each step holds only its own key
by: Claude
commits: the commit that adds this file
playbooks:
---

LÉLU, the workflow that carries your provider keys to the server no longer hands every secret to every step.

**What was done.** Each provider key is named in the step that sends it. One step reads the SSH key and another removes it. Only the
step that records the result can write to the repository.

**Why.** Two steps received all secrets as one block of JSON, which would include the server's private key. In that form the log mask
does not recognise the key, so one careless `echo` could have published it. Nothing in the file printed it.

**What went wrong.** The run of 30 December stopped before connecting: its record says no SSH key and no provider key is stored in
`contabo-production` or the repository. This change does not alter that, and the workflow has not been run since.

**How to redo it.** A new provider needs one line in both lists of `contabo-provider-env.yml`. Never pass `toJSON(secrets)` to a step.
