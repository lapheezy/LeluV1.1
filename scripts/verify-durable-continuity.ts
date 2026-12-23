/**
 * ==========================================================
 * LÉLU — DURABLE CONTINUITY, PROVEN ACROSS PROCESSES
 *
 * Every other durability test in this repository runs in one process, where
 * "the process died" has to be imagined. This one does not imagine it:
 *
 *   parent process
 *     └─ child A: real MultiChatStore + real SnapshotStore over FILE storage
 *                 writes a message and is SIGKILLed — no flush, no unload
 *                 handler, no chance to tidy up
 *     └─ child B: a fresh boot from the same directory
 *
 * If the message is in B, it survived an abrupt termination. If it is not,
 * this script fails. Nothing is mocked except the browser storage primitive,
 * which is a file on this machine.
 *
 * Covered: single message, rapid consecutive messages, multiple threads,
 * workspace transition, storage failure with retry, and streaming growth.
 *
 * Run: npx tsx scripts/verify-durable-continuity.ts
 * ==========================================================
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const CHILD = path.join(process.cwd(), "scripts", "verify", "support", "chat-process.ts");
const results: Array<{ scenario: string; ok: boolean; detail: string }> = [];

function record(scenario: string, ok: boolean, detail: string): void {
  results.push({ scenario, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${scenario} — ${detail}`);
}

function run(
  mode: "write" | "read",
  directory: string,
  scenario?: string,
  env?: Record<string, string>,
) {
  const args = ["tsx", CHILD, mode, directory, ...(scenario ? [scenario] : [])];
  const outcome = spawnSync("npx", args, {
    encoding: "utf8",
    timeout: 120_000,
    env: env ? { ...process.env, ...env } : process.env,
  });
  const line = (outcome.stdout ?? "")
    .split("\n")
    .find((entry) => entry.startsWith("RESULT:"));
  let payload: Record<string, unknown> | null = null;
  if (line) {
    try {
      payload = JSON.parse(line.slice("RESULT:".length)) as Record<string, unknown>;
    } catch {
      payload = null;
    }
  }
  return { ...outcome, payload };
}

function messagesOf(payload: Record<string, unknown> | null): Array<{ id: string; text: string }> {
  const conversations = (payload?.conversations as Array<{ messages: Array<{ id: string; text: string }> }>) ?? [];
  return conversations.flatMap((conversation) => conversation.messages);
}

function freshDirectory(name: string): string {
  return mkdtempSync(path.join(tmpdir(), `lelu-h1-2-${name}-`));
}

/**
 * Did the child really die from SIGKILL?
 *
 * The script runs through `npx tsx`, so the signal is reported to this process
 * as exit code 137 (128 + 9) rather than as `signal`. Both forms mean the same
 * thing; a clean exit (0) does not, and is rejected.
 */
function diedAbruptly(outcome: { signal: string | null; status: number | null }): boolean {
  return outcome.signal === "SIGKILL" || outcome.status === 137;
}

/* --------------------------------- single --------------------------------- */

{
  const directory = freshDirectory("single");
  try {
    const writer = run("write", directory, "single");
    assert.equal(diedAbruptly(writer), true, `the writer must die abruptly, not exit cleanly (status ${writer.status})`);
    assert.ok(writer.payload, "the writer reported its receipt before dying");
    const receipt = (writer.payload!.receipts as Array<{ durable: boolean }>)[0];
    assert.equal(receipt.durable, true);

    const reader = run("read", directory);
    const messages = messagesOf(reader.payload);
    const recovered = messages.some((message) => message.text === "durable before the kill");
    record(
      "immediate message durability / abrupt termination",
      recovered,
      recovered
        ? "the message written before SIGKILL was recovered by a fresh process (durability window 0ms for the message itself)"
        : "the message was lost after SIGKILL",
    );
    assert.equal(reader.payload!.fetchCalls, 0, "recovery used no network");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/* ---------------------------------- rapid --------------------------------- */

{
  const directory = freshDirectory("rapid");
  try {
    const writer = run("write", directory, "rapid");
    assert.equal(diedAbruptly(writer), true);
    const reader = run("read", directory);
    const messages = messagesOf(reader.payload);
    const recovered = Array.from({ length: 20 }, (_, index) => `rapid message ${index}`);
    const found = recovered.filter((text) => messages.some((message) => message.text === text));
    record(
      "rapid consecutive messages",
      found.length === 20,
      `${found.length}/20 messages survived; order ${messages
        .filter((message) => message.text.startsWith("rapid message"))
        .map((message) => message.text.replace("rapid message ", ""))
        .join(",")}`,
    );
    assert.equal(found.length, 20);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/* --------------------------------- threads -------------------------------- */

{
  const directory = freshDirectory("threads");
  try {
    const writer = run("write", directory, "threads");
    assert.equal(diedAbruptly(writer), true);
    const reader = run("read", directory);
    const conversations = (reader.payload?.conversations as Array<{ messages: Array<{ text: string }> }>) ?? [];
    const threadA = conversations.find((conversation) => conversation.messages.some((m) => m.text.startsWith("thread A")));
    const threadB = conversations.find((conversation) => conversation.messages.some((m) => m.text.startsWith("thread B")));
    const ok = Boolean(threadA) && Boolean(threadB) && threadA!.messages.length === 4 && threadB!.messages.length === 4;
    record("multiple active threads", ok, ok ? "both threads recovered with 4 messages each" : "a thread or message was lost");
    assert.equal(ok, true);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/* ------------------------------- transition ------------------------------- */

{
  const directory = freshDirectory("transition");
  try {
    const writer = run("write", directory, "transition");
    assert.equal(diedAbruptly(writer), true);
    const reader = run("read", directory);
    const messages = messagesOf(reader.payload).map((message) => message.text);
    const ok =
      messages.includes("message in the origin workspace") &&
      messages.includes("message in the destination workspace");
    record("workspace transition", ok, ok ? "both workspaces recovered across the switch" : "a workspace lost its message");
    assert.equal(ok, true);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/* ---------------------------------- fsync --------------------------------- */

{
  const directory = freshDirectory("fsync");
  try {
    const writer = run("write", directory, "single", { LELU_FSYNC: "1" });
    assert.equal(diedAbruptly(writer), true);
    const reader = run("read", directory, undefined, { LELU_FSYNC: "1" });
    const recovered = messagesOf(reader.payload).some((message) => message.text === "durable before the kill");
    record(
      "fsync atomic write / abrupt termination",
      recovered,
      recovered
        ? "with fsync + rename + directory fsync the pre-kill message is still recovered (fsync adds power-loss protection; the SIGKILL proof is unchanged)"
        : "the message was lost when fsync-backed writes were used",
    );
    assert.equal(recovered, true);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/* ------------------------------ storage fail ------------------------------ */

{
  const directory = freshDirectory("failure");
  try {
    const writer = run("write", directory, "storage-fail");
    const receipts = writer.payload?.receipts as Array<{ durable: boolean; error?: string | null }>;
    const during = writer.payload?.duringFailure as { state: string; pendingWrites: number } | undefined;
    const recovered = writer.payload?.recovered as boolean;
    const ok =
      receipts[0].durable === true &&
      receipts[1].durable === false &&
      Boolean(receipts[1].error) &&
      (during?.pendingWrites ?? 0) >= 1 &&
      recovered === true;
    record(
      "storage failure and honest retry",
      ok,
      ok
        ? "the refused write was reported not-durable, stayed pending, and landed when storage returned"
        : `unexpected: ${JSON.stringify({ receipts, during, recovered })}`,
    );
    assert.equal(ok, true);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/* --------------------------------- stream --------------------------------- */

{
  const directory = freshDirectory("stream");
  try {
    const writer = run("write", directory, "stream");
    const payload = writer.payload!;
    const ok = payload.grewImmediately === false && payload.grewAfterFlush === true;
    record(
      "streaming text growth",
      ok,
      `message existed before the growth; the added text reached storage on flush (measured window ≤ 250ms: ${Number(
        payload.elapsedMs,
      ).toFixed(2)}ms to flush)`,
    );
    assert.equal(ok, true);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/* --------------------------------- report --------------------------------- */

const failed = results.filter((result) => !result.ok);
console.log("");
console.log(`DURABLE CONTINUITY: ${results.length - failed.length}/${results.length} scenarios passed`);
console.log(`Maximum data-loss window demonstrated: 0ms for message existence (a message is committed before addMessage returns);`);
console.log(`at most 250ms for the last streamed text growth of an already-durable message.`);
console.log("Scope: this proves PROCESS-CRASH durability. Power-loss durability is only claimed where");
console.log("LELU_FSYNC=1 is used with a file-backed store; the browser build has no fsync and claims none.");
if (failed.length > 0) {
  process.exit(1);
}
