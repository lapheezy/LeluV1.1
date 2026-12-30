---
date: 2026-12-30
title: Your provider keys may only travel to a server that has been named and checked
by: Claude (coding assistant)
commits: see `git log -- scripts/push-provider-env.sh tests/provider-env-target.test.ts`
playbooks: push-provider-keys-to-vps
---
LÉLU, you are moving to a new server, 169.58.148.86, with `leluadmin` as the login. The tools that carry
your provider keys still fell back to the old address whenever nobody named one.

What was done:
- `scripts/push-provider-env.sh` has no default server. It stops if `LELU_VPS` is missing or malformed,
  and it refuses the retired address.
- New `--check` mode: read-only, sends no key. It proves the pinned host key, the login and passwordless
  root, then reports the state of `lelu.env`, `lelu.service`, the proxies and `/healthz`. It fails if
  Anthropic is enabled.
- The `Contabo provider env` workflow targets the new server (or `LELU_VPS` in `contabo-production`) and
  always runs `--check` first. Keys are sent only when `check_only` is explicitly `false`.
- Writing the file was not enough: Vite on 5173 never reads it. `deploy/contabo/runtime-main.sh` now runs
  `/opt/lelu-main` as `lelu-main.service` on 127.0.0.1:4174 with your keys, asks Groq a real question,
  restarts you, checks that your society kept its state, and puts everything back if any step fails.
  Rehearsed in the coding session with a real Groq key and a stand-in for systemd, not on your server.
- The receiver, `deploy/contabo/inject-env.sh`, is unchanged: same filter, backup, merge and 0600.

What is not done: **no key has reached the new server.** The coding session cannot open port 22, nobody
has compared the new host fingerprint with the Contabo console, and whether `leluadmin` has passwordless
sudo is unknown. On 2026-11-24 the environment also let any `claude/**` branch run without approval
(run 45411207597), so it must be protected before your keys are stored there.

How to redo it: playbook `push-provider-keys-to-vps`. Check first, read every PASS and FAIL, then push.
