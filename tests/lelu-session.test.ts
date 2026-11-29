/**
 * ==========================================================
 * LÉLU — OWN SIGNED SESSION
 *
 * CATEGORY: unit. No provider, no network, no browser.
 *
 * Covers the controls the recalibration relies on:
 *   - a session LÉLU signs is accepted without Supabase;
 *   - expired, tampered and foreign tokens are refused;
 *   - the epoch revokes every session at once;
 *   - removing an address, or changing who the owner is, revokes the
 *     sessions already issued to it;
 *   - the legacy passphrase token keeps working in passphrase mode and is
 *     refused once named users are required;
 *   - no refusal or status line contains a token or the secret.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";

import {
  describeSessionConfig,
  issueLegacySessionToken,
  issueLeluSession,
  leluSessionIdentity,
  parseCookieHeader,
  readSessionCookie,
  resetProcessSessionSecretForTests,
  verifyLegacySessionToken,
  verifyLeluSession,
} from "../src/core/access/LeluSession";
import { readAdmissionConfig, roleForAdmittedEmail } from "../src/core/access/AdmissionPolicy";

const SECRET = "session-secret-for-tests";

type Env = Record<string, string | undefined>;
const reader = (env: Env) => (name: string) => env[name];

const emailEnv = (over: Env = {}): Env => ({
  LELU_SESSION_SECRET: SECRET,
  LELU_ACCESS_EMAILS: "owner@example.com,member@example.com",
  LELU_OWNER_EMAIL: "owner@example.com",
  ...over,
});

const passphraseEnv = (over: Env = {}): Env => ({
  LELU_SESSION_SECRET: SECRET,
  LELU_ACCESS_PASSWORD: "correct horse",
  ...over,
});

/* ------------------------------- admission ------------------------------ */

test("the owner is admitted implicitly and holds owner authority", () => {
  const config = readAdmissionConfig(reader({ LELU_ACCESS_EMAILS: "member@example.com", LELU_OWNER_EMAIL: "owner@example.com" }));
  assert.deepEqual(config.allowedEmails.sort(), ["member@example.com", "owner@example.com"]);
  assert.equal(roleForAdmittedEmail("owner@example.com", config), "owner");
  assert.equal(roleForAdmittedEmail("member@example.com", config), "member");
  assert.equal(roleForAdmittedEmail("stranger@example.com", config), null);
});

test("an address-based deployment with no named owner grants nobody owner authority", () => {
  const config = readAdmissionConfig(reader({ LELU_ACCESS_EMAILS: "member@example.com" }));
  assert.equal(roleForAdmittedEmail("member@example.com", config), "member");
});

/* ------------------------------- issuance ------------------------------- */

test("a session LÉLU signs verifies without any provider", () => {
  const env = emailEnv();
  const token = issueLeluSession(
    { subject: "user-1", email: "member@example.com", role: "member" },
    reader(env),
  );
  const verified = verifyLeluSession(token, reader(env));
  assert.equal(verified.ok, true);
  if (!verified.ok) return;
  assert.equal(verified.claims.subject, "user-1");
  assert.equal(verified.claims.role, "member");
  assert.equal(verified.claims.email, "member@example.com");

  const identity = leluSessionIdentity(token, reader(env));
  assert.equal(identity?.provider, "lelu-session");
  assert.deepEqual(identity?.roles, ["member"]);
  assert.equal(identity?.verified, true);
});

test("the owner session carries owner authority", () => {
  const env = emailEnv();
  const token = issueLeluSession({ subject: "owner-1", email: "owner@example.com", role: "owner" }, reader(env));
  const identity = leluSessionIdentity(token, reader(env));
  assert.deepEqual(identity?.roles, ["owner"]);
});

/* ------------------------------- refusals ------------------------------- */

test("expired, tampered and foreign tokens are refused", () => {
  const env = emailEnv();
  const token = issueLeluSession({ subject: "user-1", email: "member@example.com", role: "member" }, reader(env));

  const expired = issueLeluSession(
    { subject: "user-1", email: "member@example.com", role: "member", days: -1 },
    reader(env),
  );
  assert.equal(verifyLeluSession(expired, reader(env)).ok, false, "an expired session must not verify");

  const [version, expiry, payload, mac] = token.split(".");
  const forgedPayload = Buffer.from(
    JSON.stringify({ ...JSON.parse(Buffer.from(payload, "base64url").toString("utf8")), role: "owner" }),
    "utf8",
  ).toString("base64url");
  assert.equal(
    verifyLeluSession(`${version}.${expiry}.${forgedPayload}.${mac}`, reader(env)).ok,
    false,
    "editing the claims must invalidate the MAC",
  );

  const otherSecret = verifyLeluSession(token, reader({ ...env, LELU_SESSION_SECRET: "a-different-secret" }));
  assert.equal(otherSecret.ok, false, "a token signed by another secret must be refused");

  assert.equal(verifyLeluSession("not-a-token", reader(env)).ok, false);
  assert.equal(verifyLeluSession(undefined, reader(env)).ok, false);
});

test("bumping the epoch revokes every session at once", () => {
  const env = emailEnv();
  const token = issueLeluSession({ subject: "user-1", email: "member@example.com", role: "member" }, reader(env));
  assert.equal(verifyLeluSession(token, reader(env)).ok, true);
  const revoked = verifyLeluSession(token, reader({ ...env, LELU_SESSION_EPOCH: "1" }));
  assert.equal(revoked.ok, false);
  if (!revoked.ok) assert.match(revoked.reason, /revoked/);
});

test("removing an address revokes the sessions already issued to it", () => {
  const env = emailEnv();
  const token = issueLeluSession({ subject: "member-1", email: "member@example.com", role: "member" }, reader(env));
  assert.equal(verifyLeluSession(token, reader(env)).ok, true);

  const removed = verifyLeluSession(
    token,
    reader({ ...env, LELU_ACCESS_EMAILS: "owner@example.com" }),
  );
  assert.equal(removed.ok, false, "a removed address must lose its existing session");
  if (!removed.ok) assert.match(removed.reason, /no longer has the access/);
});

test("changing who the owner is revokes an owner session with the old role", () => {
  const env = emailEnv();
  const token = issueLeluSession({ subject: "owner-1", email: "owner@example.com", role: "owner" }, reader(env));
  // Both addresses stay admitted; only the owner designation moves.
  const moved = verifyLeluSession(
    token,
    reader({ ...env, LELU_OWNER_EMAIL: "member@example.com" }),
  );
  assert.equal(moved.ok, false, "owner authority must not survive the owner being renamed");
});

/* --------------------------- legacy passphrase -------------------------- */

test("a legacy passphrase session is accepted in passphrase mode and refused once users are named", () => {
  const env = passphraseEnv();
  const legacy = issueLegacySessionToken(reader(env));
  assert.equal(verifyLegacySessionToken(legacy, reader(env)), true);

  const identity = leluSessionIdentity(legacy, reader(env));
  assert.equal(identity?.roles[0], "owner", "the passphrase holder is the operator");
  assert.equal(identity?.provider, "lelu-session");

  // Once an allowlist exists, a token that cannot say WHO it belongs to is
  // not evidence of anything — accepting it would bypass the allowlist.
  const namedUsers = { ...env, LELU_ACCESS_EMAILS: "owner@example.com", LELU_OWNER_EMAIL: "owner@example.com" };
  assert.equal(leluSessionIdentity(legacy, reader(namedUsers)), null);
  assert.equal(verifyLeluSession(legacy, reader(namedUsers)).ok, false);
});

/* ---------------------------- cookies and logs -------------------------- */

test("the session cookie is read by name and nothing else is trusted", () => {
  const cookies = parseCookieHeader("theme=dark; lelu_session=abc.def; other=1");
  assert.equal(cookies.lelu_session, "abc.def");
  assert.equal(readSessionCookie({ cookie: "theme=dark; lelu_session=abc.def" }), "abc.def");
  assert.equal(readSessionCookie({ cookie: "theme=dark" }), undefined);
  assert.equal(readSessionCookie({}), undefined);
});

test("no refusal or status line leaks the token or the secret", () => {
  const env = emailEnv();
  const token = issueLeluSession({ subject: "user-1", email: "member@example.com", role: "member" }, reader(env));
  const refusals = [
    verifyLeluSession(`${token}tampered`, reader(env)),
    verifyLeluSession(token, reader({ ...env, LELU_SESSION_EPOCH: "9" })),
    verifyLeluSession("malformed", reader(env)),
  ].filter((result) => !result.ok) as Array<{ ok: false; reason: string }>;
  for (const refusal of refusals) {
    assert.ok(!refusal.reason.includes(token), "a refusal leaked the session token");
    assert.ok(!refusal.reason.includes(SECRET), "a refusal leaked the signing secret");
  }
  const status = describeSessionConfig(reader(env));
  assert.equal(status.secretConfigured, true);
  assert.equal(status.admission, "email");
  assert.ok(!JSON.stringify(status).includes(SECRET));
});

test("a generated process secret is stable within the process", () => {
  resetProcessSessionSecretForTests();
  const env: Env = { LELU_ACCESS_PASSWORD: "pw" };
  const first = issueLegacySessionToken(reader(env));
  assert.equal(verifyLegacySessionToken(first, reader(env)), true);
});
