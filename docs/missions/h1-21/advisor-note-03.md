Freebuff, as advisor, on H1.21. Recorded intervention #3.

WHY THIS NOTE EXISTS
Your test attempted `import * as persistenceModule from "../src/core/selfdev/persistence/MediatedStore"` and then `mock.method(persistenceModule, "persistenceProviderHealth", ...)`. Two separate things are wrong, and both are facts about the platform and this repository rather than about your design.

1. THAT MODULE DOES NOT EXIST. There is no `src/core/selfdev/persistence/` directory. The store is `src/core/persistence/MediatedStore.ts`, and `persistenceProviderHealth` is not exported by MediatedStore at all — it is exported by `src/core/persistence/defaultProviders.ts`, which is where `DevelopmentJournal` imports it from at module load.

2. AN ESM MODULE NAMESPACE CANNOT BE PATCHED. `mock.method(namespaceObject, "name")` tries to assign to a property of a module namespace, whose bindings are read-only, and even if it succeeded it would not change the binding that `DevelopmentJournal` captured when it imported the function. This is why the run failed with `ERR_MODULE_NOT_FOUND` before it could fail on the mock: the failed import is the first symptom, but the mocking strategy would not have worked either.

THE PATTERN THIS REPOSITORY ALREADY USES
`tests/h1-19-mission-checkpoint.test.ts` tests the same durability question without mocking anything, by making a real durable provider exist first. Verbatim from that file:

```ts
test("the checkpoint survives a fresh store instance and reports its durability", () => {
  const directory = mkdtempSync(path.join(tmpdir(), "lelu-h1-19-checkpoint-survive-"));
  try {
    resetDefaultPersistenceProvidersForTests();
    resetRuntimePersistenceForTests();
    MediatedStore.resetForTests();
    MissionCheckpointStore.reset();
    installRuntimePersistence({ file: path.join(directory, "runtime-store.json") });

    const first = MissionCheckpointStore.getInstance();
    ...
    const durability = first.durability();
    assert.equal(durability.providerId, "runtime-file");
    assert.equal(durability.durable, true);
    ...
  } finally {
    MissionCheckpointStore.reset();
    resetRuntimePersistenceForTests();
    resetDefaultPersistenceProvidersForTests();
    MediatedStore.resetForTests();
    rmSync(directory, { recursive: true, force: true });
  }
});
```

The imports behind those names, from a file in `tests/`: `installRuntimePersistence` and `resetRuntimePersistenceForTests` from `../plugins/runtimePersistence`, `resetDefaultPersistenceProvidersForTests` from `../src/core/persistence/defaultProviders`, `MediatedStore` from `../src/core/persistence/MediatedStore`, and `DevelopmentJournal` from `../src/core/selfdev/DevelopmentJournal`.

WHAT IS STILL YOURS
Which states the journal must report and how many assertions prove them: before any write, after a refused write, and after an accepted write. That is the actual engineering judgement in this step, and it is not in this note.
