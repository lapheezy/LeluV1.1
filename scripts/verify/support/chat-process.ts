/**
 * LÉLU — one chat process, for the two-process durability proof.
 *
 * Runs in its own OS process against a FILE-BACKED storage shim, so a write
 * really leaves this process and a kill really cannot be flushed afterwards.
 * Nothing here is mocked: the real MultiChatStore, the real SnapshotStore and
 * the real local provider are used; only `window.localStorage` is a file.
 *
 * Modes
 *   write <dir> <scenario>   add messages, print a receipt summary, optionally
 *                            SIGKILL itself without flushing
 *   read  <dir>              boot from the same directory and report what is
 *                            actually there
 *
 * Scenarios (write):
 *   single        one message, then kill
 *   rapid         20 consecutive messages, then kill
 *   threads       two conversations, then kill
 *   transition    switch active conversation, then kill
 *   storage-fail  writes fail after the first message, then exit normally
 *   stream        grow an existing message, report what is on disk immediately
 */

import {
  closeSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import path from "node:path";

const [mode, directory, scenario] = process.argv.slice(2);
if (!mode || !directory) {
  console.error("usage: chat-process.ts <write|read> <dir> [scenario]");
  process.exit(2);
}
mkdirSync(directory, { recursive: true });

/* ---------------------------- file-backed storage --------------------------- */

const encode = (key: string) => encodeURIComponent(key);
const fileFor = (key: string) => path.join(directory, encode(key));

/**
 * Opt-in stronger durability, for the question WP05 asks.
 *
 * `writeFileSync` returns when the bytes are in the OS page cache. That
 * survives a process crash (which is what SIGKILL tests) but not a power
 * loss. `LELU_FSYNC=1` writes to a temporary file, fsyncs the file, renames
 * it over the target and fsyncs the directory — the POSIX recipe for an
 * atomic replace whose contents are on the medium.
 *
 * This is a HARNESS capability, not an application one: the browser build
 * persists through `localStorage`, where the browser owns durability and no
 * fsync is available. That distinction is recorded in the mission report and
 * is why power-loss durability is not claimed for the web app.
 */
function fsyncEnabled(): boolean {
  return process.env.LELU_FSYNC === "1";
}

function durableWrite(file: string, value: string): void {
  const temporary = `${file}.tmp`;
  const fd = openSync(temporary, "w");
  try {
    writeSync(fd, value, null, "utf8");
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  renameSync(temporary, file);
  // The rename itself must reach the medium, or the directory entry can be
  // lost while the data blocks survive.
  try {
    const dirFd = openSync(path.dirname(file), "r");
    try {
      fsyncSync(dirFd);
    } finally {
      closeSync(dirFd);
    }
  } catch {
    // Directory fsync is not supported everywhere; the file fsync above is
    // the part that matters for content durability.
  }
}

class FileStorage {
  public failWrites = false;
  private writes = 0;
  public failAfter = Number.POSITIVE_INFINITY;

  public getItem(key: string): string | null {
    try {
      return readFileSync(fileFor(key), "utf8");
    } catch {
      return null;
    }
  }

  public setItem(key: string, value: string): void {
    if (this.failWrites) throw new Error("QuotaExceededError: simulated");
    this.writes += 1;
    if (this.writes > this.failAfter) throw new Error("QuotaExceededError: simulated after limit");
    if (fsyncEnabled()) durableWrite(fileFor(key), value);
    else writeFileSync(fileFor(key), value, "utf8");
  }

  public removeItem(key: string): void {
    try {
      unlinkSync(fileFor(key));
    } catch {
      /* absent is fine */
    }
  }

  public clear(): void {
    for (const entry of readdirSync(directory)) unlinkSync(path.join(directory, entry));
  }

  public get length(): number {
    return readdirSync(directory).length;
  }

  public key(index: number): string | null {
    return readdirSync(directory).map(decodeURIComponent)[index] ?? null;
  }
}

const storage = new FileStorage();
const runtime = globalThis as Record<string, unknown>;
runtime.window = globalThis;
runtime.localStorage = storage;
runtime.sessionStorage = new FileStorage();

/* --------------------------- no-network accounting -------------------------- */

let fetchCalls = 0;
runtime.fetch = async () => {
  fetchCalls += 1;
  throw new Error("No network is available in this verification.");
};

const { default: MultiChatStore } = await import("../../../src/core/multichat/MultiChatStore");
const store = MultiChatStore.getInstance();

const emit = (payload: Record<string, unknown>) => {
  process.stdout.write(`RESULT:${JSON.stringify({ ...payload, fetchCalls })}\n`);
};

if (mode === "read") {
  emit({
    mode: "read",
    recovery: store.recoveryReport(),
    durability: store.durability(),
    conversations: store.listAll().map((conversation) => ({
      id: conversation.id,
      title: conversation.title,
      processing: conversation.processing,
      messages: conversation.messages.map((message) => ({ id: message.id, text: message.text })),
    })),
  });
  process.exit(0);
}

const makeMessage = (id: string, text: string, timestamp: number) => ({
  id,
  role: "user" as const,
  text,
  timestamp,
  source: "local" as const,
});

const receipts: unknown[] = [];

switch (scenario) {
  case "single": {
    const conversation = store.create("Crash single");
    receipts.push(store.addMessage(conversation.id, makeMessage("m-1", "durable before the kill", 1_000)));
    emit({ mode: "write", scenario, conversationId: conversation.id, receipts, durability: store.durability() });
    // No flush, no exit handler: the process dies exactly as a crash would.
    process.kill(process.pid, "SIGKILL");
    break;
  }
  case "rapid": {
    const conversation = store.create("Crash rapid");
    for (let index = 0; index < 20; index += 1) {
      receipts.push(store.addMessage(conversation.id, makeMessage(`r-${index}`, `rapid message ${index}`, 2_000 + index)));
    }
    emit({ mode: "write", scenario, conversationId: conversation.id, receipts, durability: store.durability() });
    process.kill(process.pid, "SIGKILL");
    break;
  }
  case "threads": {
    const first = store.create("Crash thread A");
    const second = store.createBackground("Crash thread B", ["verification"]);
    for (let index = 0; index < 4; index += 1) {
      store.addMessage(first.id, makeMessage(`a-${index}`, `thread A ${index}`, 3_000 + index));
      store.addMessage(second.id, makeMessage(`b-${index}`, `thread B ${index}`, 4_000 + index));
    }
    emit({
      mode: "write",
      scenario,
      conversationId: first.id,
      secondaryId: second.id,
      receipts,
      durability: store.durability(),
    });
    process.kill(process.pid, "SIGKILL");
    break;
  }
  case "transition": {
    const first = store.create("Crash origin");
    store.addMessage(first.id, makeMessage("t-1", "message in the origin workspace", 5_000));
    const second = store.create("Crash destination");
    store.addMessage(second.id, makeMessage("t-2", "message in the destination workspace", 5_001));
    store.switchActive(first.id);
    store.flush();
    store.switchActive(second.id);
    emit({ mode: "write", scenario, conversationId: second.id, originId: first.id, receipts, durability: store.durability() });
    process.kill(process.pid, "SIGKILL");
    break;
  }
  case "storage-fail": {
    const conversation = store.create("Storage failure");
    receipts.push(store.addMessage(conversation.id, makeMessage("f-1", "written while storage worked", 6_000)));
    storage.failWrites = true;
    receipts.push(store.addMessage(conversation.id, makeMessage("f-2", "must stay pending", 6_001)));
    const duringFailure = store.durability();
    storage.failWrites = false;
    const recovered = await store.whenDurable(3_000);
    emit({
      mode: "write",
      scenario,
      conversationId: conversation.id,
      receipts,
      duringFailure,
      recovered,
      afterRecovery: store.durability(),
    });
    process.exit(0);
    break;
  }
  case "stream": {
    const conversation = store.create("Streaming growth");
    receipts.push(store.addMessage(conversation.id, makeMessage("s-1", "first token", 7_000)));
    const started = process.hrtime.bigint();
    store.upsertMessage(conversation.id, makeMessage("s-1", "first token and the rest of the reply", 7_000));
    const onDiskImmediately = storage.getItem("lelu.persistence.multichat.workspace.v1") ?? "";
    store.flush();
    const elapsedMs = Number(process.hrtime.bigint() - started) / 1_000_000;
    const onDiskAfterFlush = storage.getItem("lelu.persistence.multichat.workspace.v1") ?? "";
    emit({
      mode: "write",
      scenario,
      conversationId: conversation.id,
      receipts,
      // The message EXISTED before the growth; only the added text waits.
      grewImmediately: onDiskImmediately.includes("and the rest"),
      grewAfterFlush: onDiskAfterFlush.includes("and the rest"),
      elapsedMs,
      durability: store.durability(),
    });
    process.exit(0);
    break;
  }
  default: {
    console.error(`unknown scenario: ${scenario}`);
    process.exit(2);
  }
}
