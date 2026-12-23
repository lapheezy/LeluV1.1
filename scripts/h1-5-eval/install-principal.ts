/**
 * Install the internal engineering principal into the durable runtime store.
 *
 * Separate from the objective driver so the restart proof can be run as two
 * distinct OS processes: this one installs, and `verify-restart.ts` (which
 * never installs) reads it back.
 *
 *   ./node_modules/.bin/tsx scripts/h1-5-eval/install-principal.ts
 */

import path from "node:path";

import MediatedStore from "../../src/core/persistence/MediatedStore.ts";
import { resetDefaultPersistenceProvidersForTests } from "../../src/core/persistence/defaultProviders.ts";
import { installRuntimePersistence, resetRuntimePersistenceForTests } from "../../plugins/runtimePersistence.ts";
import InternalEngineeringPrincipal from "../../src/core/engineering/InternalEngineeringPrincipal.ts";
import EngineeringAuthorization from "../../src/core/engineering/EngineeringAuthorization.ts";

const STORE_FILE = path.join(process.cwd(), ".lelu-runtime", "engineering", "runtime-store.json");

resetDefaultPersistenceProvidersForTests();
MediatedStore.resetForTests();
resetRuntimePersistenceForTests();
const store = installRuntimePersistence({ file: STORE_FILE });

const record = InternalEngineeringPrincipal.getInstance().install({
  issuedBy: "owner:capability-test-phase",
});
const preflight = EngineeringAuthorization.getInstance().preflight();

console.log(
  JSON.stringify(
    {
      pid: process.pid,
      store: { file: path.relative(process.cwd(), STORE_FILE), installed: store.installed },
      principalId: record.principalId,
      issuedAt: record.issuedAt,
      paths: record.scope.paths,
      preflight: { ready: preflight.ready, reason: preflight.reason },
    },
    null,
    2,
  ),
);
