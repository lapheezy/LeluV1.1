import test from "node:test";
import assert from "node:assert/strict";
import {
  APP_BACKUP_FORMAT,
  createAppBackup,
  memoryBackupLocal,
  restoreAppBackup,
  validateAppBackupText,
  type BackupMemoryStore,
} from "../src/core/persistence/AppBackup.ts";

function memoryStore(initial: unknown[] = []): BackupMemoryStore & { records: unknown[]; failNextReplace: boolean } {
  const store = {
    records: [...initial],
    failNextReplace: false,
    async read() {
      return [...store.records];
    },
    async replace(records: unknown[]) {
      if (store.failNextReplace) {
        store.failNextReplace = false;
        throw new Error("disk full");
      }
      store.records = [...records];
    },
  };
  return store;
}

const chat = (text: string) =>
  JSON.stringify({ schema: "lelu.multichat.workspace", version: 1, revision: 2, payload: { text } });
const memory = (id: string, prompt: string) => ({ id, space: "user", prompt, response: "noted", createdAt: 100 });

test("backup round trip restores the exact records from the backup moment", async () => {
  const local = memoryBackupLocal({
    "lelu.persistence.multichat.workspace.v1": chat("at backup"),
    "lelu.projects.v1": JSON.stringify([{ id: "p1", name: "Alpha" }]),
    "lelu.cosmos.objects.v1": JSON.stringify([{ id: "o1", name: "Pendant" }]),
    "other.app.key": "kept out",
  });
  const memories = memoryStore([memory("m1", "she remembers this")]);

  const made = await createAppBackup({ local, memories, now: 1700000000000 });
  assert.equal(made.ok, true);
  if (!made.ok) return;
  assert.equal(made.backup.format, APP_BACKUP_FORMAT);
  assert.equal(made.backup.counts.localKeys, 3);
  assert.equal(made.backup.counts.memories, 1);
  assert.equal(made.backup.local["other.app.key"], undefined);

  // Change state: a new chat message, a new memory, a new project, a new object.
  local.setItem("lelu.persistence.multichat.workspace.v1", chat("changed after backup"));
  local.setItem("lelu.projects.v1", JSON.stringify([{ id: "p1", name: "Alpha" }, { id: "p2", name: "Beta" }]));
  local.setItem("lelu.cosmos.objects.v1", JSON.stringify([{ id: "o1", name: "Pendant" }, { id: "o2", name: "Vest" }]));
  local.setItem("lelu.new.domain.v1", "added later");
  memories.records = [memory("m1", "she remembers this"), memory("m2", "added later")];

  const restored = await restoreAppBackup(made.text, { local, memories });
  assert.equal(restored.ok, true);
  if (!restored.ok) return;
  assert.deepEqual(restored.report, {
    localKeys: 3,
    removedKeys: 1,
    memories: 1,
    previous: { localKeys: 4, memories: 2 },
  });

  assert.equal(local.getItem("lelu.persistence.multichat.workspace.v1"), chat("at backup"));
  assert.equal(local.getItem("lelu.projects.v1"), JSON.stringify([{ id: "p1", name: "Alpha" }]));
  assert.equal(local.getItem("lelu.cosmos.objects.v1"), JSON.stringify([{ id: "o1", name: "Pendant" }]));
  assert.equal(local.getItem("lelu.new.domain.v1"), null);
  assert.equal(local.getItem("other.app.key"), "kept out");
  assert.deepEqual(memories.records, [memory("m1", "she remembers this")]);
});

test("bad or missing backup files give a clear error and write nothing", async () => {
  const local = memoryBackupLocal({ "lelu.projects.v1": JSON.stringify([{ id: "p1" }]) });
  const memories = memoryStore([memory("m1", "keep")]);
  const before = { local: local.dump(), memories: [...memories.records] };

  const cases: Array<[string, string, RegExp]> = [
    ["", "empty", /empty/i],
    ["not json {", "truncated", /not JSON/i],
    [JSON.stringify({ hello: "world" }), "foreign", /not a LÉLU backup/i],
  ];
  for (const [text, label, re] of cases) {
    const result = await restoreAppBackup(text, { local, memories });
    assert.equal(result.ok, false, label);
    if (result.ok) continue;
    assert.match(result.error, re);
  }

  const made = await createAppBackup({ local, memories });
  assert.equal(made.ok, true);
  if (!made.ok) return;
  const edited = JSON.parse(made.text);
  edited.local["lelu.projects.v1"] = JSON.stringify([{ id: "p9" }]);
  const tampered = JSON.stringify(edited);
  assert.notEqual(tampered, made.text);
  const badChecksum = await restoreAppBackup(tampered, { local, memories });
  assert.equal(badChecksum.ok, false);
  if (!badChecksum.ok) assert.match(badChecksum.error, /integrity check/i);

  const badKey = JSON.parse(made.text);
  badKey.local["evil.key"] = "x";
  const foreignKey = await restoreAppBackup(JSON.stringify(badKey), { local, memories });
  assert.equal(foreignKey.ok, false);
  if (!foreignKey.ok) assert.match(foreignKey.error, /outside LÉLU/i);

  const emptyKeySheet = validateAppBackupText("");
  assert.equal(emptyKeySheet.ok, false);

  assert.deepEqual(local.dump(), before.local);
  assert.deepEqual(memories.records, before.memories);
});

test("a failed write rolls back every change", async () => {
  const local = memoryBackupLocal({
    "lelu.projects.v1": JSON.stringify([{ id: "p1" }]),
    "lelu.only.before.v1": "before",
  });
  const memories = memoryStore([memory("m1", "before")]);
  const made = await createAppBackup({ local, memories });
  assert.equal(made.ok, true);
  if (!made.ok) return;

  // Change state, then try to restore with a memory-store failure.
  local.setItem("lelu.projects.v1", JSON.stringify([{ id: "p1" }, { id: "p2" }]));
  local.setItem("lelu.only.after.v1", "after");
  memories.records = [memory("m1", "before"), memory("m2", "after")];
  const before = { local: local.dump(), memories: [...memories.records] };

  memories.failNextReplace = true;
  const failed = await restoreAppBackup(made.text, { local, memories });
  assert.equal(failed.ok, false);
  if (!failed.ok) {
    assert.match(failed.error, /Restore failed: disk full/);
    assert.match(failed.error, /previous state was kept/i);
  }
  assert.deepEqual(local.dump(), before.local);
  assert.deepEqual(memories.records, before.memories);
});
