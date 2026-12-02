/**
 * ==========================================================
 * LÉLU — H1.4 WP02: LOCAL DEVELOPMENT IDENTITY
 *
 * Pins the boundary H1.3 could not cross, and pins the parts of it
 * that must not move:
 *
 *   • off by default, and off for anything that is not "1";
 *   • refused for a non-loopback peer;
 *   • refused when ANY forwarding header is present, because behind a
 *     proxy every remote request arrives from 127.0.0.1;
 *   • refused for a non-loopback Host or Origin, which is what a
 *     tunnel that strips forwarding headers still presents;
 *   • refused on a production environment or a non-development
 *     runtime;
 *   • never holds the production apply capability, and never says
 *     something that looks like a credential.
 * ==========================================================
 */

import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { createAccessGate } from "../plugins/accessGate.ts";
import {
  LOCAL_DEVELOPMENT_CAPABILITIES,
  LOCAL_DEVELOPMENT_IDENTITY_FLAG,
  LOCAL_DEVELOPMENT_SUBJECT,
  decideLocalDevelopmentIdentity,
  describeLocalDevelopmentIdentity,
  isLoopbackAddress,
  isLoopbackHost,
  localDevelopmentHasCapability,
  readLocalDevelopmentIdentityConfig,
  type LocalDevelopmentRequestFacts,
} from "../src/core/access/LocalDevelopmentIdentity.ts";

const env = (values: Record<string, string | undefined>) => (name: string) => values[name];
const ON = { [LOCAL_DEVELOPMENT_IDENTITY_FLAG]: "1" } as Record<string, string | undefined>;

function facts(overrides: Partial<LocalDevelopmentRequestFacts> = {}): LocalDevelopmentRequestFacts {
  return {
    remoteAddress: "127.0.0.1",
    host: "127.0.0.1:5173",
    origin: null,
    headers: {},
    runtime: "vite-dev",
    ...overrides,
  };
}

test("the identity is off unless the owner set the flag to exactly 1", () => {
  const off = readLocalDevelopmentIdentityConfig(env({}));
  assert.equal(off.enabled, false);
  assert.match(off.reason, /not set/);

  const other = readLocalDevelopmentIdentityConfig(env({ [LOCAL_DEVELOPMENT_IDENTITY_FLAG]: "true" }));
  assert.equal(other.enabled, false);
  assert.match(other.reason, /other than "1"/);

  const on = readLocalDevelopmentIdentityConfig(env(ON));
  assert.equal(on.enabled, true);

  // With the flag absent nothing changes: the very same request that
  // succeeds when enabled is refused, with the production gate untouched.
  const decision = decideLocalDevelopmentIdentity(facts(), env({}));
  assert.equal(decision.ok, false);
});

test("loopback addresses are recognised, and only loopback addresses", () => {
  for (const address of ["127.0.0.1", "127.9.9.9", "::1", "::ffff:127.0.0.1", "0:0:0:0:0:0:0:1"]) {
    assert.equal(isLoopbackAddress(address), true, address);
  }
  for (const address of ["10.0.0.1", "192.168.1.10", "8.8.8.8", "::2", "localhost", "", null, undefined]) {
    assert.equal(isLoopbackAddress(address), false, String(address));
  }
  assert.equal(isLoopbackHost("localhost:5173"), true);
  assert.equal(isLoopbackHost("[::1]:4173"), true);
  assert.equal(isLoopbackHost("lelu.example.com"), false);
});

test("a local loopback request is admitted when the owner enabled it", () => {
  const decision = decideLocalDevelopmentIdentity(facts(), env(ON));
  assert.deepEqual(decision, { ok: true });
});

test("a forwarded request is never local, whatever its peer address says", () => {
  for (const header of ["x-forwarded-for", "x-real-ip", "forwarded", "cf-connecting-ip", "x-forwarded-host"]) {
    const decision = decideLocalDevelopmentIdentity(
      facts({ headers: { [header]: "203.0.113.7" } }),
      env(ON),
    );
    assert.equal(decision.ok, false, header);
    if (!decision.ok) assert.match(decision.reason, /arrived through a proxy or tunnel/);
  }
});

test("a non-loopback peer, host or origin is refused", () => {
  const peer = decideLocalDevelopmentIdentity(facts({ remoteAddress: "203.0.113.7" }), env(ON));
  assert.equal(peer.ok, false);

  const host = decideLocalDevelopmentIdentity(facts({ host: "lelu.example.com" }), env(ON));
  assert.equal(host.ok, false);
  if (!host.ok) assert.match(host.reason, /non-loopback host/);

  const origin = decideLocalDevelopmentIdentity(facts({ origin: "https://lelu.example.com" }), env(ON));
  assert.equal(origin.ok, false);
  if (!origin.ok) assert.match(origin.reason, /non-loopback origin/);
});

test("a production environment or a non-development runtime is refused", () => {
  const production = decideLocalDevelopmentIdentity(facts(), env({ ...ON, NODE_ENV: "production" }));
  assert.equal(production.ok, false);
  const flag = decideLocalDevelopmentIdentity(facts(), env({ ...ON, LELU_PRODUCTION: "1" }));
  assert.equal(flag.ok, false);
  const environment = decideLocalDevelopmentIdentity(facts(), env({ ...ON, LELU_ENVIRONMENT: "production" }));
  assert.equal(environment.ok, false);

  const runtime = decideLocalDevelopmentIdentity(facts({ runtime: "deno" }), env(ON));
  assert.equal(runtime.ok, false);
  if (!runtime.ok) assert.match(runtime.reason, /development runtime/);
});

test("the identity cannot hold production apply", () => {
  assert.equal(localDevelopmentHasCapability("approval-request"), true);
  assert.equal(localDevelopmentHasCapability("engineering-sandbox"), true);
  assert.equal((LOCAL_DEVELOPMENT_CAPABILITIES as readonly string[]).includes("production-apply"), false);

  const status = describeLocalDevelopmentIdentity(env(ON));
  assert.equal(status.enabled, true);
  assert.equal(status.loopbackOnly, true);
  assert.equal(status.allowsProductionApply, false);
  assert.equal(status.flag, LOCAL_DEVELOPMENT_IDENTITY_FLAG);
  assert.equal(LOCAL_DEVELOPMENT_SUBJECT, "local-dev:owner");
});

test("its status names no credential and carries no value from the environment", () => {
  const status = describeLocalDevelopmentIdentity(env({ ...ON, LELU_SESSION_SECRET: "super-secret-session-value" }));
  assert.doesNotMatch(status.reason, /super-secret-session-value/);
  assert.equal(status.flag, LOCAL_DEVELOPMENT_IDENTITY_FLAG);
});

test("the owner gate admits the engineering surfaces on loopback, and nothing else", async () => {
  const settings: Record<string, string> = {
    LELU_ACCESS_PASSWORD: "correct horse",
    LELU_SESSION_SECRET: "k",
    [LOCAL_DEVELOPMENT_IDENTITY_FLAG]: "1",
  };
  const gate = createAccessGate((name) => settings[name], () => undefined, { runtime: "vite-dev" });
  const server = createServer((req, res) =>
    gate.handle(req, res, () => {
      res.statusCode = 200;
      res.end("inner");
    }),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  const base = `http://127.0.0.1:${port}`;
  try {
    assert.equal((await fetch(`${base}/api/self/engineering/status`)).status, 200, "the engineering surface is admitted on loopback");
    assert.equal((await fetch(`${base}/api/engineer/status`)).status, 200, "the existing engineering runtime too");
    assert.equal(
      (await fetch(`${base}/api/model/status`)).status,
      401,
      "the loopback identity is not a passphrase bypass for the whole port",
    );
    assert.equal(
      (await fetch(`${base}/api/self/engineering/status`, { headers: { "X-Forwarded-For": "203.0.113.9" } })).status,
      401,
      "a forwarded request is refused even on the engineering surface",
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
