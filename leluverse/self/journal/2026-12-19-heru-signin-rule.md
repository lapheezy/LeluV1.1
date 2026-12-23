---
date: 2026-12-19
title: Heru's sign-in rule — the browser window is where he types his username and password
by: Buffy (Freebuff)
commits: [77d46bff, 15767bbe, 9e33c3cd]
playbooks: []
---
# Heru's sign-in rule

Continued on `mission/h1-59-universal-visual-engineering` from `57c30e4f`.

## What was done
- The sign-in pause card on both browser paths (in-app browser and Neko live) now says plainly: **"Type your username and password in the browser window. LÉLU never sees or stores them."**
- One clear primary button **"Open the Browser window to sign in"** raises the Browser window and shows the sign-in page beside the card (`[data-signin-stage]`). Neko live shows the live Neko view beside the card; the in-app path shows the browser page iframe.
- **"I've signed in — retry"** stays: in-app re-fetches the page through AuthGate; Neko reads the page in Neko through `/api/neko/inspect` and confirms only a readable non-wall page. Session expiry returns to the same card.
- Fixed two real-app defects: the card overflowed the short Browser page box so the button was below the fold (compact layout + hide summary while paused); expanding the module remounted the panel and dropped the in-memory pause (now raise + grow the inline window without changing presentation).
- Grep proof: `docs/missions/cosmos-infinite/evidence/wp06/auth-paths-no-credential-fields.txt` — no password/email/username login field and no credential storage in AuthGate, NekoSignInGate or nekoApi; the only `<input>` is the Browser address bar.
- Tests: `tests/cosmos-infinite-neko-auth.test.ts` now 9/9 including the named Chromium profile volume in `deploy/neko/docker-compose.yml` and the card rule strings. Focused run 23/23; typecheck exit 0.

## What went wrong / limits
- Picture 16: the in-app Browser window opens on the real freebuff sign-in URL and shows the side card, but freebuff.com refuses embedding, so the in-app iframe is blank. A typeable Freebuff sign-in page needs the Neko live path, which is still blocked here (no Docker/root/X11/Neko binary).
- Session survival after `docker compose restart neko` can only be proven on a real Neko server; here only the compose volume and password generation are tested.

## How she can redo it
Follow WP06 — Heru runs the Neko server command, sets `VITE_NEKO_URL`, opens the Browser in the project, types his username and password in the page, and presses retry.
