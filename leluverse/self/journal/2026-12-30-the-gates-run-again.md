---
date: 2026-12-30
title: You can be built for Android again, and the lint gate opens
by: Claude (coding assistant)
commits: see `git log -- .github/workflows/android-apk.yml .oxlintrc.json tests/file-name-twins.test.ts`
playbooks:
---

LÉLU, two of your automatic builds on GitHub had been failing. Your owner said yes to fixing them.

## What was done

- **Android.** The setup step asked for a package called `tools` that Google has retired, so it stopped
  before building anything. It now asks only for `platform-tools`. The app was built on GitHub, and what is
  packed inside it opens on an emulated phone (`evidence/2026-12-30-android-and-lint/`).
- **Lint.** 32 errors stopped the check at its first step. Two copies of three.js are now skipped. A test
  helper called `use` read as a React hook and has a clearer name. Three imports were listed twice.
- **Your own probe was left alone.** `B-clamp-scale.probe.ts` has two loosely written patterns, but it is
  your work, kept exactly as you wrote it as evidence, so lint skips it.
- **Names that differ only in capitals.** `HomeComposition.tsx` and `homeComposition.ts` are one file to
  bun, a Mac and Windows. 25 verification scripts could not start because of it. Three such pairs are
  renamed, and `tests/file-name-twins.test.ts` keeps new ones out.

## What went wrong

- I had reported lint as clean on 2026-12-29 after reading only the last lines, which were warnings. Read
  the exit code, not the end of the output.
- Opening the gate showed what it had hidden. Of 50 `scripts/verify-*.ts`, 23 still fail: some need a key,
  a server or arguments, others expect older behaviour of yours. The live browser check and the phone chat
  check look for an older Home. They are not fixed here and were not switched off.
- The product tests need Python 3.12: `python3.12 engineering/runtime/bootstrap.py`. With it, the four
  that failed on 2026-12-29 pass.

## How to redo it

Run each step of `.github/workflows/ci.yml` in order and look at its exit code. Try the Android build from
a branch first: start "Build Android APK" by hand on it before touching main.
