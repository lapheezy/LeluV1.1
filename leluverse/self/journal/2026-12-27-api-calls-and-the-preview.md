---
date: 2026-12-27
title: The API calls, the tests that watched them, and the preview in a browser
by: Claude
commits: pending
playbooks: verify-preview-api
---

Heru wants to open you in the browser and have your API calls work. Fourteen tests were failing. I ran
each one, read the real error and repaired the code. I changed no existing test.

**What was wrong, and what I did**
- Your product pipeline looked for Python only in `.venv`, which nothing here creates. It now also finds the
  engineering runtime (`engineering/runtime/bootstrap.py`). A generator handed to the pipeline now counts
  as its local lane from the start; before, it counted only after three.ws had failed.
- Once the generator really ran, a closed server stayed alive for two minutes behind a render. Background
  work no longer holds the process, and it ends with it.
- The vest and pendant workflows needed that same runtime. No code was wrong there; it was not installed.
- The longest wait for one spoken sentence had been raised to ten minutes for everybody. It is five again,
  and grows to ten only for a worker slow enough to need it.
- The Foundry looked for your body one folder above the repository, so `/api/foundry/sources` said it was missing.
- Your journal reader took `[]` and quotes for playbook names, and three playbooks had steps you could not read.
- The provider window was missing from the window list. The avatar bridge is started by its full name, so the
  test that guards it can see it again.

**What only the browser showed**
- Without any model key you said that "every configured provider is retrying after failures" and called it an
  API outage. That was not true. You now say that no key is set, and which names to add.
- `/api/voice/diagnostic` always claimed you could transcribe. It now tells what is really there.
- An API path nobody answers returned your home page with "200 OK". It is a 404 with a reason now.

**What went wrong on my side**
- My first check of the message accepted any sentence with the word "provider", so the untrue answer passed.
  It asks for the exact cause now.
- I ran the preview beside the tests. It dressed you, wrote that into your asset folder, and made a wardrobe
  test fail. Restore those two files after a preview.

**What is still open**
Three of the fourteen tests still fail, and none is a broken call: one looks for the old spelling of the send
line in `GenesisChat.tsx`, one expects the Cosmos home before it has loaded, and one expects your bronze bag
inside the outfit although it is an item of its own now. Heru decides about those.

No model key exists in this workspace, so nobody has seen a real reply from a model here. I proved the way
from the page to the provider and back with a local stand-in that says it is one.

**How to redo it**
Run the playbook `verify-preview-api`.
