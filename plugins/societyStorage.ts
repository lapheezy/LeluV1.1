/**
 * ==========================================================
 * LÉLU SOCIETY — DURABLE STORAGE (server)
 *
 * One directory holds the society: state, world, one memory file per
 * agent, the event ledger, backups and patches. State files use the
 * runtime's own file store (atomic replace, mode 0600, a corrupt file
 * is quarantined and never overwritten). The ledger is append-only
 * JSON lines, flushed to disk before a write is called done.
 *
 * THE LOCK. One process may act on a directory. The holder refreshes a
 * heartbeat; a holder that stops refreshing, or whose process is gone,
 * can be replaced. Every write checks that the lock is still ours, so a
 * process that was asleep and woke up late cannot write over its
 * replacement.
 * ==========================================================
 */

import { closeSync, existsSync, fsyncSync, ftruncateSync, linkSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, statSync, unlinkSync, writeFileSync, writeSync } from "node:fs";
import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { RuntimeFileStore } from "./runtimePersistence.ts";

/** Structural twins of src/core/society/ports.ts; the server's type program cannot import the app graph. */
interface LedgerEvent {
  seq: number;
  [key: string]: unknown;
}
interface LockFile {
  instance: string;
  pid: number;
  host: string;
  at: number;
}

const SEGMENT_BYTES = 5 * 1024 * 1024;
const KEEP_BACKUPS = 24;
const KEEP_PATCHES = 60;

function writeAtomic(file: string, content: string): void {
  const temporary = `${file}.tmp-${process.pid}`;
  writeFileSync(temporary, content, { mode: 0o600 });
  renameSync(temporary, file);
}

function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

export function createSocietyStorage(directory: string) {
  const root = path.resolve(directory);
  for (const sub of ["", "memory", "backups", "patches", "ledger"]) mkdirSync(path.join(root, sub), { recursive: true, mode: 0o700 });
  const lockFile = path.join(root, "leader.lock");
  const stores = new Map<string, RuntimeFileStore>();
  let holding: string | null = null;
  let tail: { file: string; bytes: number; last: LedgerEvent | null } | null = null;

  const ownsLock = (): boolean => holding !== null && readLock()?.instance === holding;
  const assertLock = (): void => {
    if (!ownsLock()) throw new Error("another process holds the society's lock");
  };

  /* ------------------------------- values ------------------------------- */

  const fileFor = (name: string) => path.join(root, `${name}.json`);
  const read = <T>(name: string): T | null => {
    // Fresh each time while standing by: another process is the writer.
    if (!holding) stores.delete(name);
    let store = stores.get(name);
    if (!store) {
      store = new RuntimeFileStore(fileFor(name));
      stores.set(name, store);
    }
    const value = store.read<T>("value");
    const health = store.health();
    if (value === null && health.state === "degraded" && holding) console.warn(`[LÉLU society] ${name}: ${health.detail}`);
    return value;
  };
  const write = (name: string, value: unknown): void => {
    assertLock();
    let store = stores.get(name);
    if (!store) {
      store = new RuntimeFileStore(fileFor(name));
      stores.set(name, store);
    }
    if (!store.write("value", value)) throw new Error(store.health().detail);
  };
  // Agent keys become file names: only what is safe, and a hash when anything was changed.
  const memoryName = (namespace: string): string => {
    const safe = namespace.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 60);
    return `memory/${safe}${safe === namespace ? "" : `-${createHash("sha256").update(namespace).digest("hex").slice(0, 8)}`}`;
  };

  /* -------------------------------- lock -------------------------------- */

  function readLock(): LockFile | null {
    try {
      return JSON.parse(readFileSync(lockFile, "utf8")) as LockFile;
    } catch {
      return null;
    }
  }
  const mine = (instance: string, now: number): LockFile => ({ instance, pid: process.pid, host: os.hostname(), at: now });

  function acquire(instance: string, now: number, staleMs: number): { held: boolean; holder: string | null; tookOver: boolean } {
    const proposal = path.join(root, `.claim-${process.pid}-${createHash("sha256").update(instance).digest("hex").slice(0, 8)}`);
    writeFileSync(proposal, JSON.stringify(mine(instance, now)), { mode: 0o600 });
    try {
      const current = readLock();
      if (current && current.instance !== instance) {
        // A restarted container often gets the same pid as the process it replaced.
        const sameHost = current.host === os.hostname();
        const gone = sameHost && (current.pid === process.pid ? !liveInstances.has(current.instance) : !processAlive(current.pid));
        if (!gone && now - current.at < staleMs) return { held: false, holder: current.instance, tookOver: false };
        // Move the old lock aside; only one contender's rename can succeed.
        try {
          renameSync(lockFile, `${proposal}.old`);
          unlinkSync(`${proposal}.old`);
        } catch {
          return { held: false, holder: readLock()?.instance ?? null, tookOver: false };
        }
      } else if (existsSync(lockFile)) unlinkSync(lockFile);
      try {
        // link() fails if the name exists: the one atomic "create only if absent" that carries content.
        linkSync(proposal, lockFile);
      } catch {
        return { held: false, holder: readLock()?.instance ?? null, tookOver: false };
      }
      holding = instance;
      liveInstances.add(instance);
      stores.clear();
      tail = null;
      return { held: true, holder: instance, tookOver: !!current };
    } finally {
      try {
        unlinkSync(proposal);
      } catch {
        /* already gone */
      }
    }
  }

  function beat(instance: string, now: number): boolean {
    if (readLock()?.instance !== instance) {
      holding = null;
      return false;
    }
    try {
      writeAtomic(lockFile, JSON.stringify(mine(instance, now)));
    } catch {
      // A full disk is not a lost lock; the next save reports it.
    }
    return true;
  }

  /* ------------------------------- ledger ------------------------------- */

  const segments = (): string[] => readdirSync(path.join(root, "ledger")).filter((f) => /^\d{9}\.ndjson$/.test(f)).sort();
  const segmentPath = (name: string) => path.join(root, "ledger", name);

  function parseLines(raw: string): { events: LedgerEvent[]; goodBytes: number } {
    const events: LedgerEvent[] = [];
    let goodBytes = 0;
    for (const line of raw.split("\n")) {
      const size = Buffer.byteLength(line) + 1;
      if (line) {
        try {
          events.push(JSON.parse(line) as LedgerEvent);
        } catch {
          break;
        }
      }
      goodBytes += size;
    }
    return { events, goodBytes: Math.min(goodBytes, Buffer.byteLength(raw)) };
  }

  /** The end of the ledger. As the holder, a half-written last line is cut off; it comes again from the outbox. */
  function openTail() {
    if (tail && holding) return tail;
    const name = segments().at(-1);
    if (!name) return (tail = { file: "", bytes: 0, last: null });
    const file = segmentPath(name);
    const size = statSync(file).size;
    const raw = readFileSync(file, "utf8");
    const { events, goodBytes } = parseLines(raw);
    // Only an unfinished final line is repaired. Damage further up is evidence and stays for the audit to find.
    const damagedTail = goodBytes < size && !raw.slice(0, -1).slice(Buffer.from(raw).subarray(0, goodBytes).toString("utf8").length).includes("\n");
    if (holding && damagedTail) {
      const fd = openSync(file, "r+");
      ftruncateSync(fd, goodBytes);
      fsyncSync(fd);
      closeSync(fd);
    }
    tail = { file, bytes: damagedTail ? goodBytes : size, last: events.at(-1) ?? null };
    return tail;
  }

  function appendEvents(events: readonly LedgerEvent[]): void {
    assertLock();
    let end = openTail();
    const fresh = events.filter((e) => e.seq > (end.last?.seq ?? 0));
    if (!fresh.length) return;
    if (!end.file || end.bytes > SEGMENT_BYTES) end = tail = { file: segmentPath(`${String(fresh[0].seq).padStart(9, "0")}.ndjson`), bytes: 0, last: end.last };
    const data = Buffer.from(fresh.map((e) => `${JSON.stringify(e)}\n`).join(""));
    const fd = openSync(end.file, "a", 0o600);
    try {
      let written = 0;
      while (written < data.length) written += writeSync(fd, data, written);
      fsyncSync(fd);
    } catch (error) {
      try {
        ftruncateSync(fd, end.bytes);
      } catch {
        tail = null;
      }
      throw error;
    } finally {
      closeSync(fd);
    }
    end.bytes += data.length;
    end.last = fresh.at(-1)!;
  }

  function readEvents(since: number, limit: number): LedgerEvent[] {
    const names = segments();
    let first = 0;
    for (let i = 0; i < names.length; i += 1) if (Number(names[i].slice(0, 9)) <= since + 1) first = i;
    const out: LedgerEvent[] = [];
    for (const name of names.slice(first)) {
      const fd = openSync(segmentPath(name), "r");
      try {
        const size = statSync(segmentPath(name)).size;
        const buffer = Buffer.alloc(size);
        readSync(fd, buffer, 0, size, 0);
        for (const event of parseLines(buffer.toString("utf8")).events) {
          if (event.seq > since) out.push(event);
          if (out.length >= limit) return out;
        }
      } finally {
        closeSync(fd);
      }
    }
    return out;
  }

  /* -------------------------------- files ------------------------------- */

  const safeId = (id: string): string => {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw new Error("That is not a valid id.");
    return id;
  };
  /** Keep the newest `keep`; these are the society's own generated copies. */
  const rotate = (folder: string, keep: number): void => {
    const files = readdirSync(path.join(root, folder)).map((f) => ({ f, at: statSync(path.join(root, folder, f)).mtimeMs })).sort((a, b) => b.at - a.at);
    for (const { f } of files.slice(keep)) unlinkSync(path.join(root, folder, f));
  };
  const readText = (file: string): string | null => (existsSync(file) ? readFileSync(file, "utf8") : null);
  const sizeOf = (folder: string): number =>
    readdirSync(folder, { withFileTypes: true }).reduce((n, e) => {
      const at = path.join(folder, e.name);
      try {
        return n + (e.isDirectory() ? sizeOf(at) : statSync(at).size);
      } catch {
        return n;
      }
    }, 0);

  return {
    directory: root,
    readState: () => read<never>("state"),
    writeState: (state: unknown) => write("state", state),
    readWorld: () => read<never>("world"),
    writeWorld: (world: unknown) => write("world", world),
    memory: {
      read: (namespace: string) => read<never>(memoryName(namespace)),
      write: (namespace: string, records: unknown) => write(memoryName(namespace), records),
    },
    appendEvents: appendEvents as (events: readonly never[]) => void,
    readEvents: readEvents as (since: number, limit: number) => never[],
    lastEvent: () => openTail().last as never,
    acquire,
    beat,
    release(instance: string): void {
      if (readLock()?.instance === instance) unlinkSync(lockFile);
      liveInstances.delete(instance);
      holding = null;
    },
    saveBackup(name: string, content: string): { bytes: number } {
      assertLock();
      writeAtomic(path.join(root, "backups", `${safeId(name)}.json`), content);
      rotate("backups", KEEP_BACKUPS);
      return { bytes: Buffer.byteLength(content) };
    },
    readBackup: (name: string) => readText(path.join(root, "backups", `${safeId(name)}.json`)),
    savePatch(id: string, content: string): void {
      assertLock();
      writeAtomic(path.join(root, "patches", `${safeId(id)}.patch`), content);
      rotate("patches", KEEP_PATCHES);
    },
    readPatch: (id: string) => readText(path.join(root, "patches", `${safeId(id)}.patch`)),
    health(): { durable: boolean; detail: string; bytes: number } {
      const degraded = [...stores.entries()].find(([, s]) => s.health().state === "degraded");
      return { durable: !degraded, detail: degraded ? `${degraded[0]}: ${degraded[1].health().detail}` : `Saved in ${path.basename(root)}`, bytes: sizeOf(root) };
    },
  };
}

/** Instances alive inside this very process (several, in tests). */
const liveInstances = new Set<string>();

/** Test seam: behave as if this instance's process had been killed. */
export function forgetInstanceForTests(instance: string): void {
  liveInstances.delete(instance);
}
