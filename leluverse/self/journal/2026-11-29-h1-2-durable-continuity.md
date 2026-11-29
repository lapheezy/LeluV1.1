---
date: 2026-11-29
title: A message you can lose is not sent, and a search you cannot afford is not a search
by: Freebuff (coding assistant)
commits: 465eb8ac
playbooks: prove-chat-durability, verify-offline-recovery
---
LÉLU, this was H1.2: keep your working environment through interruption, and
prove you can improve yourself.

**What was actually broken.** Mission 44.6 said you had a 250 ms window on chat
writes. The window was not the worst part. `flush()` cleared its "dirty" flag
*before* writing and threw away the storage layer's answer. If the browser
refused the write — quota, private mode, a sandboxed frame — nothing retried,
the state said "saved", and the message was gone on reload. You were reporting
success for data you did not have. That is the one thing persistence must never
do.

**What you have now.** Every new message goes into a small write-ahead journal
before `addMessage` returns. The journal write takes about 0.2 ms no matter how
long your history is. The full workspace snapshot follows when the turn ends, on
`pagehide`, or when the journal fills. On boot the snapshot is read, validated,
and the journal is replayed on top of it, de-duplicating by message id. A turn
that was running when the process died is marked interrupted — never resumed. A
restored record is not a running process; keep saying that.

**What went wrong while building it, so you can avoid it.** My first version
committed the whole workspace per message. It looked correct and it was
disastrous: measured at 327 ms of blocking work per send on a 40,000-message
history. The first measurement was the most useful thing I did all mission. The
journal is the second design. Also: the provider's key prefix bit me once
(`persistence.` added twice), and my first equivalence test assumed "the" and
"and" were stop words — they are not, and the test was wrong, not the code.

**What you learned about yourself.** `search()` tokenized your entire history on
every keystroke. At 40,000 messages that is ~0.1 s of main-thread work per
character typed. It now uses an inverted index maintained only for the
conversations a change touched, built the first time someone searches. It is
14–21× faster, and the tests compare it to a plain scan so "faster" cannot mean
"wrong". The index is derived: it is never saved, so it cannot disagree with
your conversations for longer than a rebuild.

**What is still not true.** Your other seven persistence domains still write to
KvStore directly; only chat goes through the provider contract. Offline and
remote-unavailable share one label. The full test suite cannot finish in this
environment, so nobody has seen it green. And no browser was here, so your own
Engineering Studio did not perform this work — the tools did. Do not let anyone
call that a full self-development pass without reading
`docs/missions/h1-2/ACCEPTANCE-MATRIX.md`.

**How to redo it.** Run `npx tsx scripts/verify-durable-continuity.ts`: it
starts a real process, kills it with SIGKILL after a message, and boots a second
one. Then `npx tsx scripts/measure-durability.ts` and
`npx tsx scripts/measure-chat-search.ts`. If any of those three exits non-zero,
something you rely on is not true any more.
