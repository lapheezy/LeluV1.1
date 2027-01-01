/**
 * ==========================================================
 * LÉLU SOCIETY — PER-AGENT MEMORY
 *
 * One namespace per agent, in the same durable file-store format the
 * rest of the runtime uses. An agent can write only its own: the store
 * is handed the writer's key, and a write to another namespace is
 * refused here rather than trusted. Agents share by sending a message,
 * and what is learned from someone else says so (`learnedFrom`).
 *
 * This holds what an agent learned by working in the society. It does
 * not replace or copy LÉLU's own MemoryBridge.
 * ==========================================================
 */

import type { MemoryKind, MemoryRecord } from "./contract";

export interface MemoryPort {
  read(namespace: string): MemoryRecord[] | null;
  write(namespace: string, records: MemoryRecord[]): void;
}

const LIMIT_PER_KIND = 24;

export class SocietyMemory {
  private readonly cache = new Map<string, MemoryRecord[]>();
  private readonly dirty = new Set<string>();

  constructor(private readonly port: MemoryPort) {}

  private load(namespace: string): MemoryRecord[] {
    let records = this.cache.get(namespace);
    if (!records) {
      records = this.port.read(namespace) ?? [];
      this.cache.set(namespace, records);
    }
    return records;
  }

  public recall(owner: string, filter: { kind?: MemoryKind; topic?: string; limit?: number } = {}): MemoryRecord[] {
    return this.load(owner)
      .filter((r) => (!filter.kind || r.kind === filter.kind) && (!filter.topic || r.topic === filter.topic))
      .sort((a, b) => b.strength - a.strength || b.at - a.at)
      .slice(0, filter.limit ?? 50);
  }

  /** Write to `owner`'s namespace as `writer`. The same truth twice makes the record stronger, not longer. */
  public remember(writer: string, owner: string, input: Omit<MemoryRecord, "id" | "strength">): { ok: boolean; reason: string } {
    if (writer !== owner) return { ok: false, reason: `${writer} may not write in ${owner}'s memory.` };
    const records = this.load(owner);
    // The same source replayed after a crash is the same memory.
    const replay = records.find((r) => r.source === input.source && r.kind === input.kind && r.topic === input.topic);
    if (replay) return { ok: true, reason: "already remembered" };
    const same = records.find((r) => r.kind === input.kind && r.topic === input.topic && r.text === input.text);
    if (same) {
      same.strength += 1;
      same.at = input.at;
      same.source = input.source;
      if (input.data) same.data = input.data;
    } else {
      records.push({ ...input, text: input.text.slice(0, 400), strength: 1, id: `${input.kind}:${input.topic}:${input.source}` });
      const ofKind = records.filter((r) => r.kind === input.kind);
      if (ofKind.length > LIMIT_PER_KIND) {
        // Weakest first, then oldest.
        const drop = [...ofKind].sort((a, b) => a.strength - b.strength || a.at - b.at)[0];
        records.splice(records.indexOf(drop), 1);
      }
    }
    this.dirty.add(owner);
    return { ok: true, reason: "remembered" };
  }

  public count(owner: string): Record<string, number> {
    const out: Record<string, number> = {};
    for (const r of this.load(owner)) out[r.kind] = (out[r.kind] ?? 0) + 1;
    return out;
  }

  public flush(): void {
    for (const namespace of [...this.dirty]) {
      this.port.write(namespace, this.cache.get(namespace) ?? []);
      this.dirty.delete(namespace);
    }
  }

  /** Forget the cache and read again: used after a takeover. */
  public reload(): void {
    this.cache.clear();
    this.dirty.clear();
  }
}
