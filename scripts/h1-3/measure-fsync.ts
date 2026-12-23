/**
 * ==========================================================
 * LÉLU — H1.3 WP05: WHAT STRONGER DURABILITY COSTS
 *
 * WP05 asks whether fsync (or an equivalent platform
 * guarantee) is justified, and — if implemented — what it
 * costs. This measures the cost rather than asserting it.
 *
 * It compares three writes of the SAME payload:
 *
 *   buffered   writeFileSync            (process-crash durable only)
 *   fsync      tmp + fsync + rename + dir fsync
 *
 * The payload is a realistic workspace snapshot size, and the
 * numbers reported are p50 / p95 / mean per write over the
 * requested iterations, plus the ratio.
 *
 * This measures the HARNESS storage path. LÉLU's web build
 * persists through localStorage, where the browser owns the
 * durability policy and no fsync exists — so these numbers
 * must not be presented as the browser's write cost.
 *
 * Run: npx tsx scripts/h1-3/measure-fsync.ts [iterations]
 * ==========================================================
 */

import { closeSync, fsyncSync, mkdtempSync, openSync, renameSync, rmSync, writeFileSync, writeSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const ITERATIONS = Number(process.argv[2] ?? 300);
const PAYLOAD_BYTES = 8 * 1024;

function payload(): string {
  // Deterministic, snapshot-shaped JSON of roughly PAYLOAD_BYTES.
  const messages: Array<{ id: string; text: string }> = [];
  let size = 0;
  let index = 0;
  while (size < PAYLOAD_BYTES) {
    const text = `message ${index} ${"l".repeat(40)}`;
    messages.push({ id: `m${index}`, text });
    size += text.length + 16;
    index += 1;
  }
  return JSON.stringify({ version: 1, revision: index, messages });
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
  try {
    const dirFd = openSync(path.dirname(file), "r");
    try {
      fsyncSync(dirFd);
    } finally {
      closeSync(dirFd);
    }
  } catch {
    // directory fsync unsupported; content fsync already happened
  }
}

function stats(samples: number[]): { p50: number; p95: number; mean: number } {
  const sorted = [...samples].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  return {
    p50: at(0.5),
    p95: at(0.95),
    mean: samples.reduce((sum, value) => sum + value, 0) / samples.length,
  };
}

function measure(label: string, write: (file: string, value: string) => void): { label: string; p50: number; p95: number; mean: number } {
  const directory = mkdtempSync(path.join(tmpdir(), `lelu-fsync-${label}-`));
  const value = payload();
  const samples: number[] = [];
  try {
    // Warm-up, so the first write's file creation does not dominate p50.
    for (let index = 0; index < 5; index += 1) write(path.join(directory, "snapshot.json"), value);
    for (let index = 0; index < ITERATIONS; index += 1) {
      const started = process.hrtime.bigint();
      write(path.join(directory, "snapshot.json"), value);
      samples.push(Number(process.hrtime.bigint() - started) / 1e6);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
  return { label, ...stats(samples) };
}

const buffered = measure("buffered", (file, value) => writeFileSync(file, value, "utf8"));
const durable = measure("fsync", durableWrite);

const ratio = durable.p50 / buffered.p50;
const rows = [buffered, durable];

console.log(`payload: ${PAYLOAD_BYTES} bytes  iterations: ${ITERATIONS}\n`);
console.log("mode\tp50_ms\tp95_ms\tmean_ms");
for (const row of rows) {
  console.log(`${row.label}\t${row.p50.toFixed(3)}\t${row.p95.toFixed(3)}\t${row.mean.toFixed(3)}`);
}
console.log(`\nfsync p50 is ${ratio.toFixed(2)}x the buffered p50 (absolute cost +${(durable.p50 - buffered.p50).toFixed(3)} ms/write).`);
console.log("Scope: file-backed storage in the verification harness. The browser build uses localStorage and claims no power-loss durability.");
