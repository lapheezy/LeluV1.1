/**
 * ==========================================================
 * LÉLU — H1.4 EXECUTABLE EVIDENCE:
 * INTERNAL AUTONOMY ACCESS AT RUNTIME
 *
 * Two separate OS processes, the production modules, and a
 * real file on disk. Nothing is stubbed:
 *
 *   tsx scripts/h1-4/verify-runtime-autonomy-access.ts write
 *       writes one marker per inventoried persistence domain
 *       through AutonomyDomainAccess → MediatedStore → the
 *       runtime file store, and proves the refusals.
 *
 *   tsx scripts/h1-4/verify-runtime-autonomy-access.ts verify
 *       is a FRESH process. It re-reads every marker from the
 *       same file and compares it to what the writer recorded.
 *
 * A marker that survives that second process is durable state,
 * not an in-memory claim; the denials are what make it access
 * control rather than a bypass.
 * ==========================================================
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import {
  activeRuntimeStore,
  installRuntimePersistence,
  runtimePersistenceStatus,
} from "../../plugins/runtimePersistence.ts";
import InternalAutonomyAuthority, {
  INTERNAL_AUTONOMY_SUBJECT,
  type InternalAutonomyGrant,
} from "../../src/core/access/InternalAutonomyAuthority.ts";
import AutonomyDomainAccess from "../../src/core/persistence/AutonomyDomainAccess.ts";
import MediatedStore from "../../src/core/persistence/MediatedStore.ts";
import { resetDefaultPersistenceProvidersForTests } from "../../src/core/persistence/defaultProviders.ts";
import { persistenceDomains, type PersistenceDomainId } from "../../src/core/persistence/domainInventory.ts";

const DOMAINS = persistenceDomains().map((domain) => domain.id);
const EVIDENCE_DIR = path.join(process.cwd(), "docs", "missions", "h1-4", "evidence");
const EVIDENCE_FILE = path.join(EVIDENCE_DIR, "runtime-access.json");

/** The exact keys the owning modules pass to MediatedStore (H1.3 owners). */
const DOMAIN_KEYS: Record<PersistenceDomainId, string> = {
  "chat-history": "multichat.workspace.v1",
  "thread-identity": "lelu.wp18.threads.v1",
  "workspace-layout": "interfaces.compositions.v1",
  "cosmos-spatial": "lelu.cosmos.objects.v1",
  "neural-map": "lelu.neural.multiverse.views.v1",
  "user-preferences": "lelu.experience.v1",
  "agent-state": "agents.v1",
  "development-records": "lelu.selfdev.journal.v1",
};

interface Case {
  name: string;
  expected: "allowed" | "refused";
  observed: "allowed" | "refused";
  pass: boolean;
  reason: string;
}

interface WrittenDomain {
  domain: PersistenceDomainId;
  key: string;
  nonce: string;
  providerId: string;
}

const failures: string[] = [];

function check(condition: boolean, message: string): void {
  if (!condition) failures.push(message);
}

function record(name: string, expected: Case["expected"], decision: { ok: boolean; reason?: string }): Case {
  const observed = decision.ok ? "allowed" : "refused";
  const pass = observed === expected;
  if (!pass) failures.push(`${name}: expected ${expected}, observed ${observed}`);
  return { name, expected, observed, pass, reason: decision.ok ? "permitted" : (decision.reason ?? "") };
}

function authorityFor(overrides: Record<string, string | undefined> = {}): InternalAutonomyAuthority {
  const env: Record<string, string | undefined> = {
    LELU_INTERNAL_AUTONOMY: "1",
    LELU_INTERNAL_AUTONOMY_DOMAINS: DOMAINS.join(","),
    LELU_INTERNAL_AUTONOMY_EPOCH: "0",
    ...overrides,
  };
  return new InternalAutonomyAuthority((name) => env[name]);
}

function grantOf(authority: InternalAutonomyAuthority, request = {}): InternalAutonomyGrant {
  const decision = authority.issue(request);
  if (!decision.ok) throw new Error(`could not issue a grant: ${decision.reason}`);
  return decision.grant;
}

function writePhase(): void {
  const directory = mkdtempSync(path.join(tmpdir(), "lelu-h1-4-access-"));
  const storeFile = path.join(directory, "runtime-store.json");

  resetDefaultPersistenceProvidersForTests();
  MediatedStore.resetForTests();
  const installation = installRuntimePersistence({ file: storeFile });
  check(installation.installed, "the runtime file store was not installed");
  const store = MediatedStore.getInstance();
  check(store.providerId() === "runtime-file", `provider resolution is ${store.providerId()}, expected the local authority`);

  const cases: Case[] = [];

  // 1. No grant at all.
  const noGrant = new AutonomyDomainAccess({ authority: authorityFor(), grant: null });
  cases.push(record("no grant", "refused", noGrant.read("chat-history", DOMAIN_KEYS["chat-history"])));

  // 2. A domain outside the operator-declared scope.
  const narrowAuthority = authorityFor({ LELU_INTERNAL_AUTONOMY_DOMAINS: "chat-history" });
  const narrowAccess = new AutonomyDomainAccess({ authority: narrowAuthority, grant: grantOf(narrowAuthority) });
  cases.push(record("undeclared domain", "refused", narrowAccess.read("agent-state", DOMAIN_KEYS["agent-state"])));

  // 3. An operation the grant does not carry.
  const readOnlyAuthority = authorityFor();
  const readOnly = new AutonomyDomainAccess({
    authority: readOnlyAuthority,
    grant: grantOf(readOnlyAuthority, { operations: ["read"] }),
  });
  cases.push(
    record("write without the write operation", "refused", readOnly.write("chat-history", DOMAIN_KEYS["chat-history"], {})),
  );

  // 4. Expiry.
  const expiryAuthority = authorityFor();
  const expiring = expiryAuthority.issue({ ttlMs: 1 }, 1_000);
  check(expiring.ok, "an expiring grant could not be issued");
  const expiredDecision =
    expiring.ok ? expiryAuthority.authorize(expiring.grant, "chat-history", "read", 1_002) : { allowed: false, reason: "not issued" };
  cases.push(
    record("expired grant", "refused", {
      ok: expiredDecision.allowed === true,
      reason: expiredDecision.allowed ? undefined : expiredDecision.reason,
    }),
  );

  // 5. Epoch revocation of a grant already in hand.
  const epochEnv: Record<string, string | undefined> = {
    LELU_INTERNAL_AUTONOMY: "1",
    LELU_INTERNAL_AUTONOMY_DOMAINS: "chat-history",
    LELU_INTERNAL_AUTONOMY_EPOCH: "0",
  };
  const epochAuthority = new InternalAutonomyAuthority((name) => epochEnv[name]);
  const epochGrant = grantOf(epochAuthority);
  epochEnv.LELU_INTERNAL_AUTONOMY_EPOCH = "1";
  const afterEpoch = epochAuthority.authorize(epochGrant, "chat-history", "read");
  cases.push(
    record("epoch revocation", "refused", {
      ok: afterEpoch.allowed === true,
      reason: afterEpoch.allowed ? undefined : afterEpoch.reason,
    }),
  );

  // 6. A chat grant cannot write the Cosmos object library.
  const crossAuthority = authorityFor({ LELU_INTERNAL_AUTONOMY_DOMAINS: "chat-history" });
  const crossAccess = new AutonomyDomainAccess({ authority: crossAuthority, grant: grantOf(crossAuthority) });
  cases.push(
    record("cross-domain key", "refused", crossAccess.write("chat-history", DOMAIN_KEYS["cosmos-spatial"], { id: "x" })),
  );

  // 7. The authorized path: one real write and read-back per domain.
  const authority = authorityFor();
  const access = new AutonomyDomainAccess({ authority, grant: grantOf(authority) });
  const nonce = `${Date.now()}-${process.pid}`;
  const written: WrittenDomain[] = [];

  for (const domain of DOMAINS) {
    const key = DOMAIN_KEYS[domain];
    const marker = { mission: "h1-4", domain, nonce, writer: INTERNAL_AUTONOMY_SUBJECT };
    const write = access.write(domain, key, marker);
    const read = access.read<typeof marker>(domain, key);
    const ok = write.ok && read.ok && JSON.stringify(read.ok ? read.value : null) === JSON.stringify(marker);
    check(ok, `${domain}: write/read round-trip failed`);
    written.push({
      domain,
      key,
      nonce,
      providerId: read.ok ? read.providerId : "unresolved",
    });
  }

  check(existsSync(storeFile), "the runtime store file does not exist after the writes");
  const onDisk = existsSync(storeFile) ? readFileSync(storeFile, "utf8") : "";
  const everyDomainOnDisk = written.every((entry) => onDisk.includes(entry.key) || onDisk.includes(entry.key.replace(/^lelu\./, "")));
  check(everyDomainOnDisk, "at least one domain key is missing from the file on disk");

  const evidence = {
    mission: "H1.4",
    phase: "write",
    generatedAt: new Date().toISOString(),
    subject: INTERNAL_AUTONOMY_SUBJECT,
    installation: runtimePersistenceStatus(),
    providerId: store.providerId(),
    storeFile,
    storeBytes: onDisk.length,
    everyDomainOnDisk,
    denials: cases,
    domains: written,
    audit: access.audit().slice(-12),
  };

  mkdirSync(EVIDENCE_DIR, { recursive: true });
  writeFileSync(EVIDENCE_FILE, `${JSON.stringify(evidence, null, 2)}\n`);

  console.log(JSON.stringify({ phase: "write", cases, domains: written.length, storeFile, everyDomainOnDisk }, null, 2));
}

function verifyPhase(): void {
  if (!existsSync(EVIDENCE_FILE)) {
    throw new Error(`No evidence from the write phase at ${EVIDENCE_FILE}. Run "write" first.`);
  }
  const prior = JSON.parse(readFileSync(EVIDENCE_FILE, "utf8")) as {
    storeFile: string;
    domains: WrittenDomain[];
    installation: { file: string | null };
  };

  resetDefaultPersistenceProvidersForTests();
  MediatedStore.resetForTests();
  const installation = installRuntimePersistence({ file: prior.storeFile });
  check(installation.installed, "the runtime file store was not installed in the verifying process");

  const store = activeRuntimeStore();
  check(store !== null, "no active runtime store");
  const health = store?.health();

  const authority = authorityFor();
  const access = new AutonomyDomainAccess({ authority, grant: grantOf(authority) });
  const survived: Array<{ domain: string; key: string; survived: boolean }> = [];

  for (const entry of prior.domains) {
    const read = access.read<{ nonce: string; domain: string }>(entry.domain, entry.key);
    const ok = read.ok && read.value?.nonce === entry.nonce && read.value?.domain === entry.domain;
    check(ok, `${entry.domain}: the marker did not survive a second process`);
    survived.push({ domain: entry.domain, key: entry.key, survived: ok });
  }

  // Access control still applies in the second process.
  const anonymous = new AutonomyDomainAccess({ authority, grant: null });
  const refused = anonymous.read("chat-history", DOMAIN_KEYS["chat-history"]);
  check(refused.ok === false, "a grant-less process could still read persistence");

  const allSurvived = survived.every((entry) => entry.survived);
  const report = {
    mission: "H1.4",
    phase: "verify",
    verifiedInSeparateProcess: true,
    pid: process.pid,
    storeFile: prior.storeFile,
    providerHealth: health,
    allSurvived,
    survived,
    grantlessReadRefused: refused.ok === false,
    generatedAt: new Date().toISOString(),
  };
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  writeFileSync(path.join(EVIDENCE_DIR, "runtime-access-verify.json"), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
  check(allSurvived, "not every marker survived");
}

const phase = process.argv[2];
try {
  if (phase === "write") writePhase();
  else if (phase === "verify") verifyPhase();
  else throw new Error('Usage: tsx scripts/h1-4/verify-runtime-autonomy-access.ts <write|verify>');
} catch (error) {
  console.error("H1.4 EVIDENCE FAILED:", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
if (failures.length > 0) {
  console.error(`H1.4 EVIDENCE FAILED (${failures.length}):\n- ${failures.join("\n- ")}`);
  process.exitCode = 1;
}
