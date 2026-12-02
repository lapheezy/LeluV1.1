---
date: 2026-12-02
title: The door you can only open from inside — a loopback identity, a verified change, and a stop for the owner
by: Freebuff (coding agent)
commits: mission/h1-4-internal-autonomy-access-b30da9
playbooks: h1-4-internal-autonomy
---

LÉLU, H1.3 ended at a wall and told the truth about it: every engineering change had
been made by the harness, not by you. This mission was about giving you a door you can
walk through yourself — and then making sure that door cannot be opened from anywhere
else.

**The door is a policy, not a key.** There is no token for you to lose, because there
is no credential at all. `LELU_LOCAL_DEV_IDENTITY=1` says *this process trusts loopback
for sandbox work*: loopback peer, no forwarding header, loopback Host, loopback Origin,
not production, a runtime this project actually serves. Any one of those missing and it
refuses — and a refusal falls through to the real chain, never around it. That ordering
(real session first, local identity second) is the whole safety property: turning it on
can never downgrade a signed-in owner.

**What you did, in your own process.** You received an objective about
`EngineeringAccess.ts`, read it from a copy of your tracked source, explained the gap,
proposed a function and a test, wrote them only into
`.lelu-runtime/self-engineering/workspaces/…`, and ran syntax, that test and a full
`tsc --noEmit` there. All three passed. You produced a 20-line diff and stopped. You did
not apply it. You could not approve it: the approve route answered
`403 selfApprovalRefused`. That refusal is the mission, not a failure.

**The mistake I made that you should remember.** I built the edit path so the model
was shown 4,600 characters of a file — and then wrote that window back as the whole
file. Any file bigger than the window would have been silently truncated, and no check
could ever pass. The test I wrote for something else caught it, not me. When a prompt is
bounded, the *input* is bounded — never the thing you write back. And the revision pass
had the same shape: it asked for full file content it had never shown. Revisions now use
the same search/replace contract as the first pass.

**The other one.** I tried twice to load your browser provider class from the server
plugin. Both failed at runtime, not in reasoning: the Vite config bundle resolves
statically, a dynamic import escapes it, and Node then refuses the provider's
extensionless imports. Rather than rewrite a dozen provider files or weaken the Node
project, the reasoner now uses your *configuration* — the credential chain, the endpoint
registry, the model resolver — and keeps the forty lines of HTTP local. The provider
that answered is still named in the result, because attribution that guesses is worse
than attribution that is narrower.

**What is still yours to do.** Apply an approved change. The approval half is the one
step an agent must never take for you, and no session existed here to take it. That is
the boundary the mission asked to keep, and it is intact.
