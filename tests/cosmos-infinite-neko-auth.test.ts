import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assessNekoAccess, confirmNekoSession, nekoSessionExpired } from "../src/core/browser/NekoSignInGate.ts";
import { AuthorizationQueue } from "../src/core/browser/AuthGate.ts";
import { createNekoApi } from "../plugins/nekoApi.ts";

const read = (relative: string) => readFileSync(new URL(relative, import.meta.url), "utf8");

const WALL = {
  ok: true,
  url: "https://freebuff.com/account",
  title: "Sign in to Freebuff",
  text: "Sign in to Freebuff Continue with Google Continue with GitHub or Email Continue By continuing, you agree to the Terms and Privacy Policy",
};

const SIGNED_IN = {
  ok: true,
  url: "https://freebuff.com/account",
  title: "Account · Freebuff",
  text: "Your account LÉLU workspace Active project lelu-v1.1 Branch mission/h1-59-universal-visual-engineering Usage Billing Sign out",
};

test("Neko path detects the Freebuff sign-in wall and keeps the same sign-in origin", () => {
  const verdict = assessNekoAccess(WALL);
  assert.equal(verdict.verdict, "auth-required");
  assert.equal(verdict.signInUrl, "https://freebuff.com");
  assert.match(verdict.reason, /sign-in wall/i);
  assert.equal(nekoSessionExpired(WALL), false);
});

test("Neko path pauses a sign-in wall in memory and holds no credential", () => {
  AuthorizationQueue.reset();
  const queue = AuthorizationQueue.getInstance();
  const verdict = assessNekoAccess(WALL);
  const pending = queue.request(verdict);
  assert.equal(queue.list().length, 1);
  assert.equal(pending.signInUrl, "https://freebuff.com");
  // The parked request carries a URL and a sentence only: no password, token or field.
  assert.deepEqual(Object.keys(pending).sort(), ["id", "reason", "requestedAt", "signInUrl", "url"]);
  queue.cancel(pending.id);
  assert.equal(queue.list().length, 0);
});

test("retry confirms the session by reading the signed-in page in Neko", () => {
  const confirmation = confirmNekoSession(SIGNED_IN, "https://freebuff.com/account");
  assert.equal(confirmation.ok, true);
  assert.equal(confirmation.expired, false);
  assert.match(confirmation.reason, /confirmed in Neko/i);
  assert.equal(confirmation.page?.title, "Account · Freebuff");
});

test("retry before sign-in keeps the pause and explains what is still needed", () => {
  const confirmation = confirmNekoSession(WALL, "https://freebuff.com/account");
  assert.equal(confirmation.ok, false);
  assert.equal(confirmation.expired, false);
  assert.match(confirmation.reason, /still shows the sign-in wall/i);
});

test("expired Freebuff session in Neko returns to the pause card", () => {
  const expired = {
    ok: true,
    url: "https://freebuff.com/account",
    title: "Sign in to Freebuff",
    text: "Your session expired. Sign in to Freebuff to continue.",
  };
  assert.equal(nekoSessionExpired(expired), true);
  assert.equal(assessNekoAccess(expired).verdict, "auth-required");
  const confirmation = confirmNekoSession(expired, "https://freebuff.com/account");
  assert.equal(confirmation.ok, false);
  assert.equal(confirmation.expired, true);
  assert.match(confirmation.reason, /session expired/i);
});

test("an unreadable Neko page or unavailable page is not treated as signed in", () => {
  const offline = confirmNekoSession({ ok: false, error: "Neko DevTools connection failed" });
  assert.equal(offline.ok, false);
  const missing = confirmNekoSession({ ok: true, url: "https://freebuff.com/nope", title: "404", text: "" });
  assert.equal(missing.ok, false);
  const gate = assessNekoAccess({ ok: false, error: "Neko DevTools connection failed" });
  assert.equal(gate.verdict, "unavailable");
});

test("the server exposes /api/neko/inspect only on loopback", async () => {
  const routes = new Map<string, (req: Record<string, unknown>, res: Record<string, unknown>, next: () => void) => void>();
  createNekoApi(() => undefined).attach({ use: (path, handler) => routes.set(path, handler) });
  const inspect = routes.get("/api/neko/inspect");
  assert.ok(inspect, "inspect route is attached");
  let status = 0;
  let body = "";
  const res = { setHeader: () => undefined, end: (b: string) => { body = b; }, statusCode: 200 };
  inspect!({ method: "GET", socket: { remoteAddress: "203.0.113.9" } }, res as never, () => undefined);
  status = res.statusCode;
  assert.equal(status, 403);
  assert.match(body, /only available on this machine/i);
});

test("the Neko sign-in session lives in Neko's named Chromium profile volume, not in LÉLU", () => {
  const compose = read("../deploy/neko/docker-compose.yml");
  // Named volume mounted at Chromium's profile directory: a Freebuff sign-in survives
  // a Neko restart/redeploy, and LÉLU reload or dev-server restart cannot touch it.
  assert.match(compose, /neko-chromium-profile:\/home\/neko\/\.config\/chromium/);
  assert.match(compose, /^volumes:\n(?:.*\n)*?\s+neko-chromium-profile:/m);
  assert.doesNotMatch(compose, /tmpfs|emptyDir/);
  // No LÉLU auth/Neko source writes credentials to browser storage or cookies.
  for (const path of ["../src/core/browser/AuthGate.ts", "../src/core/browser/NekoSignInGate.ts", "../plugins/nekoApi.ts"]) {
    const source = read(path);
    assert.doesNotMatch(source, /localStorage|sessionStorage|document\.cookie/);
    assert.doesNotMatch(source, /type=["']password["']|<input[^>]+password/i);
  }
  // The deploy script generates passwords on the server, never commits them.
  const install = read("../deploy/neko/install.sh");
  assert.match(install, /NEKO_USER_PASSWORD=\$\(openssl rand -hex 16\)/);
  assert.match(install, /chmod 600 \.env/);
  assert.match(read("../.gitignore"), /^\.env\.local$/m);
});

test("the sign-in card follows Heru's rule on both browser paths", () => {
  const panel = read("../src/app/scene/genesis/GenesisBrowserPanel.tsx");
  assert.match(panel, /Type your username and password in the browser window\. LÉLU never sees or stores them\./);
  assert.match(panel, /data-signin-open-browser/);
  assert.match(panel, /I've signed in — retry/);
  // Both paths use the same card with the browser window beside it.
  assert.match(panel, /data-signin-stage/);
  assert.match(panel, /data-signin-page/);
  assert.match(panel, /data-neko-pause=/);
});
