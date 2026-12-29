import test from "node:test";
import assert from "node:assert/strict";
import { assessAccess, AuthorizationQueue } from "../src/core/browser/AuthGate.ts";

test("Freebuff public page is readable without a session", () => {
  const verdict = assessAccess({
    url: "https://freebuff.com/",
    title: "Freebuff: One free AI for everything",
    text: "Freebuff: One free AI for everything Products Buffy Code Chat Website Builder Docs Community Is it free? Try Freebuff",
    excerpt: "",
    status: "read",
  });
  assert.equal(verdict.verdict, "readable");
});

test("Freebuff account page sign-in wall is detected as auth-required", () => {
  const verdict = assessAccess({
    url: "https://freebuff.com/account",
    title: "Sign in to Freebuff",
    text: "Sign in to Freebuff Continue with Google Continue with GitHub or Email Continue By continuing, you agree to the Terms and Privacy Policy",
    excerpt: "",
    status: "read",
  });
  assert.equal(verdict.verdict, "auth-required");
  assert.equal(verdict.signInUrl, "https://freebuff.com");
  assert.match(verdict.reason, /sign-in wall/i);
});

test("auth-required read is parked in memory and can be cancelled", () => {
  AuthorizationQueue.reset();
  const queue = AuthorizationQueue.getInstance();
  const pending = queue.request({
    verdict: "auth-required",
    url: "https://freebuff.com/account",
    reason: "That page is showing a sign-in wall rather than its content.",
    signInUrl: "https://freebuff.com",
  });
  assert.equal(queue.list().length, 1);
  assert.equal(pending.signInUrl, "https://freebuff.com");
  queue.cancel(pending.id);
  assert.equal(queue.list().length, 0);
});

test("unavailable page is not misclassified as auth-required", () => {
  const verdict = assessAccess({
    url: "https://example.com/missing",
    title: "Not found",
    text: "",
    excerpt: "",
    status: "error",
    error: "HTTP 404",
  });
  assert.equal(verdict.verdict, "unavailable");
});
