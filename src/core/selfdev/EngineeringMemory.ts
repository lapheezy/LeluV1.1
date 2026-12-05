/**
 * ==========================================================
 * LÉLU
 * ENGINEERING MEMORY — retrievable self-development history
 *
 * Explicit records of what LÉLU has attempted and learned while
 * engineering herself and her projects: improvement attempts,
 * successful/failed upgrades, rollbacks, regressions, UI
 * experiments, architecture decisions, performance findings and
 * engineering lessons. Cognition can query this so she does not
 * rediscover her own architecture or repeat failed experiments.
 *
 * Persisted through the shared KvStore, offline-first.
 * ==========================================================
 */

import MediatedStore from "../persistence/MediatedStore";

export type EngineeringMemoryKind =
  | "attempt"
  | "upgrade"
  | "rollback"
  | "regression"
  | "lesson"
  | "architecture"
  | "ui-experiment"
  | "performance"
  | "tool-run";

export interface EngineeringMemoryEntry {
  id: string;
  kind: EngineeringMemoryKind;
  /** Normalized subject — e.g. "memory-retrieval-indexing". */
  topic: string;
  summary: string;
  outcome: "success" | "failure" | "neutral";
  detail?: string;
  improvementId?: string;
  version?: string;
  timestamp: number;
  /**
   * Which persistence provider accepted the write, and whether it can hold
   * it across a restart. Absent on records written before this field existed.
   */
  provenance?: EngineeringMemoryProvenance;
}

export interface EngineeringMemoryProvenance {
  /** The provider that served the write (`file`, `local`, …). */
  provider: string;
  /** True only when that provider reported a location it can read back. */
  durable: boolean;
}

const KEY = "lelu.selfdev.engineering-memory.v1";
const MAX_ENTRIES = 200;

export function normalizeTopic(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export default class EngineeringMemory {
  private static instance: EngineeringMemory | null = null;
  private entries: EngineeringMemoryEntry[];
  private unsaved: EngineeringMemoryEntry[] = [];

  private constructor() {
    this.entries = MediatedStore.getInstance().get<EngineeringMemoryEntry[]>(KEY) ?? [];
    this.unsaved = [];
  }

  public static getInstance(): EngineeringMemory {
    if (!EngineeringMemory.instance) {
      EngineeringMemory.instance = new EngineeringMemory();
    }
    return EngineeringMemory.instance;
  }

  private persist(): boolean {
    try {
      // The store's answer IS the answer. This used to return true after
      // calling set(), so a refused write was reported as persisted and the
      // `unsaved` path below could never fire.
      return MediatedStore.getInstance().set(KEY, this.entries);
    } catch {
      return false;
    }
  }

  public record(input: Omit<EngineeringMemoryEntry, "id" | "timestamp" | "provenance">): EngineeringMemoryEntry {
    const store = MediatedStore.getInstance();
    const provenance: EngineeringMemoryProvenance = {
      provider: store.providerId(),
      durable: store.providerDurable(),
    };
    const entry: EngineeringMemoryEntry = {
      ...input,
      provenance,
      id: crypto.randomUUID(),
      timestamp: Date.now(),
    };
    this.entries = [entry, ...this.entries].slice(0, MAX_ENTRIES);
    const persisted = this.persist();
    if (!persisted) {
      // The provider looked able to hold writes, but this one did not land.
      entry.provenance = { ...provenance, durable: false };
      this.unsaved.push(entry);
    }
    return entry;
  }

  public list(): EngineeringMemoryEntry[] {
    return [...this.entries].sort((a, b) => b.timestamp - a.timestamp);
  }

  /** Has LÉLU attempted something on this topic before? */
  public hasAttempted(topic: string): boolean {
    const key = normalizeTopic(topic);
    if (!key) {
      return false;
    }
    return this.entries.some((entry) => entry.topic === key || entry.topic.includes(key) || key.includes(entry.topic));
  }

  /** Retrievable by cognition — fuzzy match over topic + text. */
  public retrieve(query: string, limit = 20): EngineeringMemoryEntry[] {
    const key = normalizeTopic(query);
    const tokens = query.toLowerCase().split(/\s+/).filter((token) => token.length > 2);
    return this.list()
      .filter((entry) => {
        if (!key) {
          return false;
        }
        const haystack = `${entry.topic} ${entry.summary} ${entry.detail ?? ""}`.toLowerCase();
        if (haystack.includes(key)) {
          return true;
        }
        return tokens.some((token) => haystack.includes(token));
      })
      .slice(0, limit);
  }

  public remove(id: string): void {
    this.entries = this.entries.filter((entry) => entry.id !== id);
    this.persist();
  }

  public clear(): void {
    this.entries = [];
    this.unsaved = [];
    this.persist();
  }

  public getUnsaved(): EngineeringMemoryEntry[] {
    return [...this.unsaved];
  }
}
