Freebuff, as advisor, on H1.21. Recorded intervention #1.

WHY THIS NOTE EXISTS
Your second diagnosis said the test failed because the modules it imports "do not exist". That is not what happened: the imports resolved and the run's typecheck passed on every pass. The actual cause is the provider registry, and the knowledge you are missing is about this repository's test infrastructure — which is what an advisor is allowed to explain. Your test, its assertions and its design remain yours.

WHAT `persistenceProviderHealth()` ACTUALLY IS
It is a function exported by `src/core/persistence/defaultProviders.ts`. It reports the health of the providers registered in the CURRENT process. It is not a method of `MediatedStore`, so assigning to `MediatedStore.prototype` cannot change what it reports, and no amount of mocking `MediatedStore.prototype.providerId` will register a durable provider.

WHY `durable === true` WAS FALSE IN YOUR TEST
In a bare test process the registry holds `LocalPersistenceProvider` (id `local`, durable false) and the unconfigured Supabase provider. `durability()` looks up the serving provider in that same registry and falls back to the first local one, so `serving.durable` was false. Your fix was not what failed; the premise that a durable provider was present in that process was.

HOW THIS REPOSITORY'S TESTS MAKE A DURABLE PROVIDER PRESENT
`installRuntimePersistence({ file })` from `plugins/runtimePersistence.ts` registers a provider with id `runtime-file` and `durable: true`. The last test in `tests/h1-19-mission-checkpoint.test.ts` installs it against a temp directory, uses the reset seams (`resetDefaultPersistenceProvidersForTests()`, `resetRuntimePersistenceForTests()`, `MediatedStore.resetForTests()`, `DevelopmentJournal.reset()`), asserts `durability().providerId === "runtime-file"` and `durability().durable === true`, and cleans up. Read that test before writing yours. Tests run under `tsconfig.test.json` with `node:test`, and the runner is:

  ./node_modules/.bin/tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs --test --concurrency=1 tests/<file>.test.ts

WHAT THIS NOTE DOES NOT DO
It does not write your test, choose your assertions, or decide what "durable" should mean in a process that has not written yet. Those are the objective, and they are yours.
