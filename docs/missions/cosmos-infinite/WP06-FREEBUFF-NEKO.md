# WP06 — Freebuff, browser auth wall and Neko

**State: PARTIAL — public Freebuff read and sign-in-wall pause are PASS in the real app; Neko is BLOCKED (unconfigured); disconnect/interrupted-run recovery was not verified in this pass.**

## No-credential browser paths (cloud browser, real app)
- Opened the in-app Browser from the Command Palette (`evidence/wp06/00-browser-module-open.png`).
- Navigated to `https://freebuff.com/`. The site refuses embedding, so the panel switched to LÉLU's Reader with the real page text: title "Freebuff: One free AI for everything", product list and the $15M post line (`evidence/wp06/01-freebuff-public-reader.png`). No credentials were used; this is a public guest read.
- Navigated to `https://freebuff.com/account`. The page returns "Sign in to Freebuff / Continue with Google / GitHub or Email"; shown in the Reader (`evidence/wp06/02-freebuff-signin-wall.png`).
- Clicked "Read for Lélu" on that page. `assessAccess` returned `auth-required` (title + sign-in markers). LÉLU parked the read in the in-memory `AuthorizationQueue` and displayed the visible pause card: "Paused · sign-in needed / LÉLU needs you to sign in / That page is showing a sign-in wall rather than its content", an external `Open freebuff.com to sign in ↗` link, "I've signed in — retry", and "Cancel" (`evidence/wp06/03-freebuff-auth-pause.png`). The heading is slightly clipped at the top in that screenshot; the pause CSS was changed to top-align content afterwards, but the screenshot was not recaptured after the runner restarted.
- LÉLU does not sign in, store passwords, cookies or sessions.

## Code changes
- `src/core/browser/AuthGate.ts`: a 200 page whose title says "Sign in / Log in" and whose text is short is now classified `auth-required`, so Freebuff's account wall is detected instead of treated as readable content.
- `src/app/scene/genesis/GenesisBrowserPanel.tsx`: `readForLelu` calls `assessAccess`; on `auth-required` it parks the request with `AuthorizationQueue`, and renders the `[data-lelu-auth-pause]` card with retry/cancel.
- `src/app/scene/genesis/browser/browser.css`: pause-card styling, top-aligned so the heading is not clipped.
- `tests/cosmos-infinite-browser-auth.test.ts`: 4/4 pass (Freebuff public readable, account wall auth-required, queue park/cancel, 404 not auth-required).

## BLOCKED / not verified
- **Neko**: `/api/neko/status` returns `configured:false, reachable:false`. No Neko web client is configured (`VITE_NEKO_URL` missing). Live Neko rendering cannot be tested. Exact dependency: a reachable m1k1o/neko service with UDP 52000–52100.
- **Freebuff authenticated session**: BLOCKED at `https://freebuff.com/account` step "Sign in to Freebuff" — the user must sign in in their own browser. LÉLU cannot do this.
- **Browser disconnect / interrupted run / recovery**: not verified in this pass. Session persistence exists only as local tab records with a dormant resume card; this was not visually re-tested after the runner restart.
- **Session persistence**: only local tab metadata (`lelu.browser.tabs.v1`); no cookie or credential persistence, by design.
