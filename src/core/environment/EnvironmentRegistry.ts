/**
 * Every environment that can be chosen: the six built-in worlds and every saved version of the ones made
 * from images, by the owner or by LÉLU. Saving never changes what is on screen; that is
 * InterfaceOrchestrator's decision (propose, preview, approve). Assets are referenced by key only.
 */
import KvStore from "../storage/KvStore";
import { validateEnvironment, type EnvironmentDefinition } from "./EnvironmentSchema";
import { BUILTIN_ENVIRONMENTS } from "./worlds";

export const REGISTRY_KEY = "lelu.environments.v1";
const MAX_VERSIONS = 12;

let cache: EnvironmentDefinition[] | null = null;
const listeners = new Set<() => void>();

function load(): EnvironmentDefinition[] {
  if (cache) return cache;
  const raw = KvStore.getInstance().get<unknown[]>(REGISTRY_KEY);
  // One damaged entry must not take the rest of the library with it.
  cache = (Array.isArray(raw) ? raw : []).map((d) => validateEnvironment(d).definition).filter((d): d is EnvironmentDefinition => !!d);
  return cache;
}
function store(next: EnvironmentDefinition[]): void {
  cache = next;
  KvStore.getInstance().set(REGISTRY_KEY, next);
  listeners.forEach((l) => l());
}

const EnvironmentRegistry = {
  subscribe(fn: () => void): () => void { listeners.add(fn); return () => void listeners.delete(fn); },
  /** Built-ins, then the newest version of each saved environment. */
  list(): EnvironmentDefinition[] {
    const newest = new Map<string, EnvironmentDefinition>();
    for (const d of load()) if (!newest.has(d.id) || newest.get(d.id)!.version < d.version) newest.set(d.id, d);
    return [...BUILTIN_ENVIRONMENTS.map((b) => newest.get(b.id) ?? b), ...[...newest.values()].filter((d) => !BUILTIN_ENVIRONMENTS.some((b) => b.id === d.id))];
  },
  versions(id: string): EnvironmentDefinition[] {
    return [...BUILTIN_ENVIRONMENTS, ...load()].filter((d) => d.id === id).sort((a, b) => b.version - a.version);
  },
  get(id: string, version?: number): EnvironmentDefinition | null {
    const all = this.versions(id);
    return (version === undefined ? all[0] : all.find((d) => d.version === version)) ?? null;
  },
  /** Saves as the next version of its id. Returns null (with why) if it is not usable; nothing is stored then. */
  save(input: unknown): { definition: EnvironmentDefinition | null; issues: string[] } {
    const { definition, issues } = validateEnvironment(input);
    if (!definition) return { definition, issues };
    const have = this.versions(definition.id);
    const same = have.find((d) => JSON.stringify({ ...d, version: 0 }) === JSON.stringify({ ...definition, version: 0 }));
    if (same) return { definition: same, issues };
    definition.version = (have[0]?.version ?? 0) + 1;
    const mine = [definition, ...load().filter((d) => d.id === definition.id).sort((a, b) => b.version - a.version)].slice(0, MAX_VERSIONS);
    store([...load().filter((d) => d.id !== definition.id), ...mine]);
    return { definition, issues };
  },
  /** The owner's own action: removes saved versions (a built-in returns to its original). */
  remove(id: string): boolean {
    const next = load().filter((d) => d.id !== id);
    if (next.length === load().length) return false;
    store(next);
    return true;
  },
  freeId(base: string): string {
    const slug = base.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "environment";
    let id = slug;
    for (let n = 2; this.versions(id).length; n++) id = `${slug}-${n}`;
    return id;
  },
  exportJson(d: EnvironmentDefinition): string { return JSON.stringify(d, null, 1); },
  resetForTests(): void { cache = null; },
};
export default EnvironmentRegistry;
