/** A society in real time over real file storage, for tests that run real processes. */
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createSocietyStorage } from "../../plugins/societyStorage.ts";
import { AGENT_TEMPLATES, agentFromTemplate, EXECUTIVE_AGENT_TEMPLATES } from "../../src/core/agents/AgentTemplates.ts";
import { boardIdentities, identityKeys, identityOf } from "../../src/core/society/directory.ts";
import type { SocietyRuntime } from "../../src/core/society/SocietyRuntime.ts";

export const storageDir = (): string => mkdtempSync(path.join(os.tmpdir(), "society-"));
export const storageAt = (dir: string) => createSocietyStorage(dir) as never;

export function directoryOf() {
  const agents = [...AGENT_TEMPLATES, ...EXECUTIVE_AGENT_TEMPLATES].map((t) => agentFromTemplate(t));
  const keys = identityKeys(agents);
  const list = [...boardIdentities(), ...agents.map((a) => identityOf(a, keys.get(a.id)!))];
  return { list: () => list, subscribe: () => () => undefined };
}

export async function runUntil(runtime: SocietyRuntime, done: () => boolean, maxMs = 90_000): Promise<void> {
  const until = Date.now() + maxMs;
  while (!done()) {
    if (Date.now() > until) throw new Error(`It did not happen in ${maxMs / 1000} s`);
    runtime.tick();
    await new Promise((r) => setTimeout(r, 15));
  }
}
