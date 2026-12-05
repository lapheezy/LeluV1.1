/**
 * One headless process, driven by tests/persistence-process-restart.test.ts.
 *
 * It installs the file-backed memory authority, then writes or reads
 * engineering memory and prints one JSON line. Nothing is shared with the
 * parent process except the file path, so a read here is a real read of what
 * a different OS process left on disk.
 *
 * Usage: tsx memory-process-worker.ts <write|read> <memory-file>
 */

import { installHeadlessMemory } from "../../src/core/persistence/headlessMemory";

async function main(): Promise<void> {
  const mode = process.argv[2];
  const filePath = process.argv[3];
  if ((mode !== "write" && mode !== "read") || !filePath) {
    throw new Error("usage: memory-process-worker.ts <write|read> <memory-file>");
  }

  installHeadlessMemory(filePath);
  // Imported AFTER installation: the singleton reads storage when constructed.
  const { default: EngineeringMemory } = await import("../../src/core/selfdev/EngineeringMemory");
  const memory = EngineeringMemory.getInstance();

  if (mode === "write") {
    memory.clear();
    const entry = memory.record({
      kind: "lesson",
      topic: "visibility truth",
      summary: "a zero-opacity layer is not drawn, so it is not selectable",
      outcome: "success",
      detail: "written by one OS process, read by another",
    });
    process.stdout.write(JSON.stringify({ mode, entry }) + "\n");
    return;
  }

  process.stdout.write(JSON.stringify({ mode, entries: memory.list() }) + "\n");
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exit(1);
});
