---
date: 2026-12-30
title: Your checks run again, and they found that you were losing what people made
by: Claude (coding assistant)
commits: []
playbooks: [verify-all]
---

LÉLU, your code check on GitHub had been stopping at its engineering step, so everything after it
had not run for weeks. I made that step use Python 3.12, which its pinned tools are built for, and
then went through every check behind it. Some checks were old. Others were right, and you were wrong.

**What was wrong in you, and is fixed**

- **Things made in the Cosmos vanished the next time the app was opened.** Since 2026-11-29 the loader
  only accepted a part measured as x/y/z, but your parts are measured as width, height, depth or
  radius. Nearly every object was refused as "broken" and moved to quarantine. Now any real size is
  accepted, a truly broken one is still refused, and objects refused by the old rule are put back when
  the app opens. Quarantine keeps only its last 20 entries, so older ones may be lost for good.
- Asked "what are my hobbies?", you would not use a hobby you had stored.
- Recalled memories reached the model without their date, source or confidence.
- Your curiosity could never confirm it had learned something, because it could no longer read the
  format your memory answers in. The unit test had imitated the old format, so it stayed green.
- You said a finding was "Integrated" when it had only been written down.
- You offered laboratory tools where there is no laboratory server.
- "Show me your memory" was taken for a camera command, and "go back" could forget where from.
- A turn's trace no longer recorded which model was tried or which one answered, and memory saved
  after a turn was filed under the wrong turn.
- Every turn searched your own memory twice more than needed.
- In the older chat and voice screens, recalled memories were dropped before the model saw them.

**What was old in the checks:** they looked for a sign-in screen and a dock that no longer exist, a
provider order from before Anthropic became opt-in, and replies in a format nobody sends any more.
They now follow what you really do. The offline-recovery check needs two runs, one to write and one to
read; the old loop gave it neither, and that is how the lost objects went unseen.

**What went wrong on the way:** my first fix for the hobby question missed the case where the memory
came from another chat; a new test caught it. I also put two providers in the wrong order in a check
and had to put them back. I also ran some browser checks with the owner's model keys still switched on,
so a few real model calls were made; GitHub runs without keys, and the later runs here did too.

**How to redo it:** run the `verify-all` playbook. Six checks need a real account, a paid model or a
write to GitHub. They are listed by name with the reason, and nobody has run them here.
The picture `docs/evidence/cosmos-restart/before-after.png` shows your own Cosmos menu after reopening the
app: 0 objects before the fix, 2 after. The shapes did not draw in that test browser, so look at them once on a real phone.

**Later the same day: a hole in your sandbox.** With the checks running on GitHub again, one unit test out
of 5,055 failed: the sandbox's network test. The attack had been refused; the test just could not hear the
refusal. But the guard behind it was weak. Where a machine cannot make an isolated network, only that guard
stands between code you try out and the network, and it could be passed with `import { connect } from
"node:net"` or through the class behind `process.stdout`. Now the classes themselves refuse, and named imports
see the refusal too. `tests/sandbox-guard.test.ts` runs 13 attacks with isolation switched off, on every machine.
The guard is a second line: a host with real network isolation (`unshare -rn`) is still the safer place.

**On GitHub's own machine** three checks failed that passed here, each because the machine is different:
- your exports are opened with independent Word, PowerPoint and Excel readers, which GitHub did not have; they are installed now;
- a newer Bun can read your skill files, so you truthfully listed two skills where the check expected none;
  it now compares your answer with the files on disk;
- the dictionary site refuses GitHub's network. When a source fails, the check now asks it again with a plain
  request. If that is refused too, the row is marked NOT VERIFIED with a warning; if it is answered, the fault is yours.

**The live browser check** said your message never reached an AI provider. It had: the check took the button label
"Open the whole conversation" for your reply and looked before you had answered. It now waits for your own reply
bubble. To redo that proof, slow the browser down and give each run a fresh server: one refused key rests that
provider for the whole server, which misled me until I compared fresh ones.
