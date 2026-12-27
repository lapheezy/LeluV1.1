/**
 * LÉLU SOCIETY — WHAT THE RUNTIME NEEDS FROM ITS HOST
 *
 * The runtime decides; the host stores, measures, reasons and runs
 * checks. Everything here is injected (plugins/societyHost.ts in the
 * server, small fakes in the tests), and a port that is absent makes the
 * work that needs it unavailable, never pretended.
 */

import type { ChallengePort } from "./gauntlet/contract";
import type { MemoryPort } from "./memory";
import type { CosmosWorld } from "./livingCosmos";
import type { SocietyEvent, SocietyIdentity, SocietyState } from "./contract";

export interface LockVerdict {
  held: boolean;
  /** Who holds it when we do not. */
  holder: string | null;
  tookOver: boolean;
}

/** Durable storage. Every write either lands completely or throws. */
export interface SocietyStorage {
  readState(): SocietyState | null;
  writeState(state: SocietyState): void;
  readWorld(): CosmosWorld | null;
  writeWorld(world: CosmosWorld): void;
  memory: MemoryPort;
  appendEvents(events: readonly SocietyEvent[]): void;
  /** Events with seq > since, oldest first. */
  readEvents(since: number, limit: number): SocietyEvent[];
  lastEvent(): SocietyEvent | null;
  acquire(instance: string, now: number, staleMs: number): LockVerdict;
  /** Refresh our claim. False when somebody else holds it now. */
  beat(instance: string, now: number): boolean;
  release(instance: string): void;
  saveBackup(name: string, content: string): { bytes: number };
  readBackup(name: string): string | null;
  savePatch(id: string, content: string): void;
  readPatch(id: string): string | null;
  health(): { durable: boolean; detail: string; bytes: number };
}

export interface Thought {
  text: string;
  /** Provider and model, as reported by the router. */
  by: string;
}
export type ThinkPort = (input: { system: string; prompt: string; signal: AbortSignal }) => Promise<Thought | null>;

export interface HostMetrics {
  rssMb: number;
  freeDiskMb: number | null;
  loadPerCore: number;
  uptimeSeconds: number;
}

export interface RepoFinding {
  id: string;
  rule: string;
  file: string;
  line: number;
  message: string;
  /** True when a safe, mechanical repair for this kind of finding exists. */
  repairable: boolean;
}
export interface RepairResult {
  ok: boolean;
  summary: string;
  patch: string;
  files: string[];
  checks: Array<{ name: string; ok: boolean; detail: string; ms: number }>;
  before: number;
  after: number;
}
/** Engineering in an isolated copy. It has no way to write to the real project. */
export interface EngineeringPort {
  available(): { ok: boolean; reason: string };
  scan(signal: AbortSignal): Promise<RepoFinding[]>;
  repair(finding: RepoFinding, runId: string, signal: AbortSignal): Promise<RepairResult>;
}

export interface DirectoryPort {
  list(): SocietyIdentity[];
  subscribe(listener: () => void): () => void;
}

/** Existing systems that should hear about real outcomes. All optional, none may fail a task. */
export interface IntegrationPort {
  outcome(identity: SocietyIdentity, title: string, ok: boolean): void;
}

export interface SocietyPorts {
  storage: SocietyStorage;
  directory: DirectoryPort;
  think?: ThinkPort;
  metrics?: () => HostMetrics;
  engineering?: EngineeringPort;
  gauntlet?: ChallengePort;
  integrations?: IntegrationPort;
}
