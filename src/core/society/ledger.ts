/**
 * LÉLU SOCIETY — THE EVENT LEDGER
 *
 * Append-only and hash-chained: each event carries the hash of the one
 * before it, so a removed, edited or invented line breaks the chain.
 * Everything the Observatory shows is read from here or from the saved
 * state the same events were committed with.
 */

import { createHash } from "node:crypto";
import type { EventInput, SocietyEvent } from "./contract";

export const GENESIS_HASH = "0".repeat(64);

export function hashEvent(event: Omit<SocietyEvent, "hash">): string {
  // An explicit field order: the hash must not depend on how the object was built.
  return createHash("sha256")
    .update(JSON.stringify([event.prev, event.seq, event.at, event.type, event.actor, event.subject, event.text, event.workId, event.data ?? null]))
    .digest("hex");
}

export function sealEvent(head: { seq: number; hash: string }, input: EventInput, at: number): SocietyEvent {
  const base = {
    seq: head.seq + 1,
    at: input.at ?? at,
    type: input.type,
    actor: input.actor,
    subject: input.subject,
    text: input.text,
    workId: input.workId,
    // Round-tripped so what is hashed is exactly what will be read back.
    ...(input.data ? { data: JSON.parse(JSON.stringify(input.data)) as Record<string, unknown> } : {}),
    prev: head.hash,
  };
  return { ...base, hash: hashEvent(base) };
}

export interface ChainVerdict {
  ok: boolean;
  checked: number;
  throughSeq: number;
  hash: string;
  brokenAt: number | null;
  reason: string;
}

/** Verify events in order, starting from a trusted head. */
export function verifyChain(events: readonly SocietyEvent[], from: { seq: number; hash: string }): ChainVerdict {
  let seq = from.seq;
  let hash = from.hash;
  let checked = 0;
  for (const event of events) {
    if (event.seq <= from.seq) continue;
    const broken =
      event.seq !== seq + 1 ? `expected event ${seq + 1}, found ${event.seq}` : event.prev !== hash ? `event ${event.seq} does not follow the one before it` : hashEvent(event) !== event.hash ? `event ${event.seq} was altered` : null;
    if (broken) return { ok: false, checked, throughSeq: seq, hash, brokenAt: event.seq, reason: broken };
    seq = event.seq;
    hash = event.hash;
    checked += 1;
  }
  return { ok: true, checked, throughSeq: seq, hash, brokenAt: null, reason: `${checked} events verified through ${seq}` };
}
