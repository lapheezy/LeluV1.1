/**
 * ==========================================================
 * LÉLU — H1.2: THE STATUS ENDPOINT MUST NOT LIE ABOUT WHY
 *
 * Mission 44.6 recorded that GET /api/engineer/status answered 503 in
 * identity-only mode (no LELU_ENGINEER_TOKEN, but a Supabase or LÉLU session
 * authority configured) while authorized POST routes worked. An operator
 * reading 503 concludes "the engineering runtime is disabled" and looks for a
 * token they do not need.
 *
 * These tests drive the REAL handler factory. Identity and password checks are
 * injected, exactly as tests/server-autonomy.test.ts does, because this
 * environment has no Supabase project.
 *
 * The distinction under test:
 *   503  no authority at all            → infrastructure unavailable
 *   401  authority configured, none presented → unauthorized
 *   403  verified identity without the engineering capability
 *   200  verified owner/member          → the capability report
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createEngineerApi } from "../plugins/engineerApi";
import { createNodeEngineerAdapter } from "../plugins/nodeAdapters";
import { createServerAutonomyStore } from "../plugins/serverAutonomy";

type Handler = (req: unknown, res: unknown, next: () => void) => void;

const TOKEN_ENV = "LELU_ENGINEER_TOKEN";

interface Identity {
  userId: string;
  email: string;
  role?: string;
}

const IDENTITIES: Record<string, Identity> = {
  owner: { userId: "u-owner", email: "owner@example.test", role: "owner" },
  member: { userId: "u-member", email: "member@example.test" }, // absent claim = member
  guest: { userId: "u-guest", email: "guest@example.test", role: "guest" },
  unknownRole: { userId: "u-odd", email: "odd@example.test", role: "wizard" },
};

function withEnv(value: string | undefined): () => void {
  const previous = process.env[TOKEN_ENV];
  if (value === undefined) delete process.env[TOKEN_ENV];
  else process.env[TOKEN_ENV] = value;
  return () => {
    if (previous === undefined) delete process.env[TOKEN_ENV];
    else process.env[TOKEN_ENV] = previous;
  };
}

/** Remove every identity-provider variable so "no authority" is testable. */
function clearIdentityEnv(): () => void {
  const names = [
    "SUPABASE_URL",
    "SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_ANON_KEY",
    "VITE_SUPABASE_URL",
    "VITE_SUPABASE_PUBLISHABLE_KEY",
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "LELU_ACCESS_PASSWORD",
    "LELU_ACCESS_EMAILS",
    "LELU_SESSION_SECRET",
  ];
  const saved = new Map(names.map((name) => [name, process.env[name]]));
  for (const name of names) delete process.env[name];
  return () => {
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  };
}

function harness(options: { identityAuthority: boolean } = { identityAuthority: true }) {
  const root = mkdtempSync(path.join(tmpdir(), "lelu-h1-2-status-"));
  const handlers: Record<string, Handler> = {};
  const api = createEngineerApi(createNodeEngineerAdapter("test"), {
    autonomy: createServerAutonomyStore(path.join(root, ".lelu-runtime", "autonomy.json")),
    ...(options.identityAuthority
      ? {
          verifyIdentity: async (req: { headers?: Record<string, string | string[] | undefined> }) => {
            const token = String(req.headers?.authorization ?? "").replace(/^Bearer\s+/i, "");
            const identity = IDENTITIES[token];
            return identity
              ? { ok: true, status: 200, identity, reason: "verified" }
              : { ok: false, status: 401, reason: "No session was presented." };
          },
        }
      : {}),
  });
  api.attach({ use: (route, handler) => { handlers[route] = handler as Handler; } });

  const call = (route: string, method: string, token?: string, body: Record<string, unknown> = {}) =>
    new Promise<{ status: number; data: Record<string, unknown> }>((resolve) => {
      const res = {
        statusCode: 200,
        setHeader: () => undefined,
        end: (raw?: string) => resolve({ status: res.statusCode, data: raw ? JSON.parse(raw) : {} }),
      };
      const json = JSON.stringify(body);
      handlers[route](
        {
          method,
          url: "/",
          headers: { host: "localhost", ...(token ? { authorization: `Bearer ${token}` } : {}) },
          on: (event: string, fn: (chunk?: unknown) => void) => {
            if (event === "data") fn(json);
            if (event === "end") fn();
          },
        },
        res,
        () => resolve({ status: 404, data: {} }),
      );
    });

  return {
    status: (token?: string) => call("/api/engineer/status", "GET", token),
    autonomy: (body: Record<string, unknown>, token?: string) =>
      call("/api/engineer/autonomy", "POST", token, body),
    dispose: () => rmSync(root, { recursive: true, force: true }),
  };
}

test("no token and no identity authority: 503 disabled — infrastructure, not permission", async () => {
  const restore = withEnv(undefined);
  const restoreIdentity = clearIdentityEnv();
  const h = harness({ identityAuthority: false });
  try {
    const result = await h.status();
    assert.equal(result.status, 503);
    assert.equal(result.data.disabled, true);
    assert.equal(result.data.tokenRequired, false);
    assert.match(String(result.data.error), /no way to tell who is asking/i);
  } finally {
    h.dispose();
    restore();
    restoreIdentity();
  }
});

test("identity-only mode: an anonymous status read is 401, not 503", async () => {
  const restore = withEnv(undefined);
  const h = harness();
  try {
    const result = await h.status();
    assert.equal(result.status, 401, "the runtime is available; the caller is not authenticated");
    assert.equal(result.data.disabled, false);
    assert.equal(result.data.tokenRequired, false);
    assert.equal(result.data.identityRequired, true);
  } finally {
    h.dispose();
    restore();
  }
});

test("identity-only mode: the owner gets the capability report and the authority that decided it", async () => {
  const restore = withEnv(undefined);
  const h = harness();
  try {
    const result = await h.status("owner");
    assert.equal(result.status, 200);
    assert.equal(result.data.ok, true);
    assert.equal(result.data.available, true);
    assert.equal(result.data.authority, "identity");
    assert.equal(result.data.tokenRequired, false);
    assert.equal(result.data.identityRequired, true);
    assert.equal(result.data.identityRole, "owner");
    assert.ok(Array.isArray(result.data.operations) && (result.data.operations as string[]).length > 0);
  } finally {
    h.dispose();
    restore();
  }
});

test("identity-only mode: a member (absent role claim) is allowed; a guest and an unknown role are 403", async () => {
  const restore = withEnv(undefined);
  const h = harness();
  try {
    assert.equal((await h.status("member")).status, 200, "an absent claim is a member, as everywhere else");
    const guest = await h.status("guest");
    assert.equal(guest.status, 403);
    assert.equal(guest.data.disabled, false, "a refusal is not \"disabled\"");
    assert.match(String(guest.data.error), /does not hold the engineering capability/);
    assert.equal((await h.status("unknownRole")).status, 403);
  } finally {
    h.dispose();
    restore();
  }
});

test("token mode: a missing or wrong token is 401 on status, and the correct one reports the runtime", async () => {
  const restore = withEnv("secret-token-for-test");
  const h = harness();
  try {
    const anonymous = await h.status();
    assert.equal(anonymous.status, 401);
    assert.equal(anonymous.data.tokenRequired, true);
    const wrong = await h.status("not-the-token");
    assert.equal(wrong.status, 401);
    const ok = await h.status("secret-token-for-test");
    assert.equal(ok.status, 200);
    assert.equal(ok.data.authority, "token");
    assert.equal(ok.data.tokenRequired, true);
  } finally {
    h.dispose();
    restore();
  }
});

test("POST and GET agree about the authority on the same host", async () => {
  const restore = withEnv(undefined);
  const h = harness();
  try {
    const status = await h.status("owner");
    assert.equal(status.status, 200);
    assert.equal(status.data.authority, "identity");
    // The authorized POST path works in exactly this mode — that was the 44.6
    // discrepancy: status said disabled while this answered.
    const post = await h.autonomy({ action: "get" }, "owner");
    assert.equal(post.status, 200);
    assert.equal(post.data.ok, true);
  } finally {
    h.dispose();
    restore();
  }
});
