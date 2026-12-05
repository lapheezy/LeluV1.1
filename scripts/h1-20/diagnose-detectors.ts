/**
 * H1.20 — read-only diagnosis of her empty finding set.
 *
 * Freebuff-authored instrumentation. It does not decide anything on her
 * behalf: it calls her repository analyzers with the same repository port her
 * cognition uses and prints the detector census, so "no findings" can be
 * explained (every detector quiet) rather than guessed.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { SourceAccessRepository } from "../../src/core/selfdev/SourceAccessRepository.ts";
import { analyzeRepository, type SourceFile } from "../../src/core/selfdev/RepositoryAnalyzers.ts";

async function readAll(paths: string[], repository: SourceAccessRepository): Promise<SourceFile[]> {
  const files: SourceFile[] = [];
  for (const filePath of paths) {
    const content = await repository.read(filePath);
    if (content !== null) files.push({ path: filePath, content });
  }
  return files;
}

async function main(): Promise<void> {
  const repository = new SourceAccessRepository();
  const sourcePaths = (await repository.list("src")).filter((p) => /\.(ts|tsx)$/.test(p));
  const testPaths = (await repository.list("tests")).filter((p) => /\.test\.(ts|tsx)$/.test(p));
  const files = await readAll(sourcePaths, repository);
  const tests = await readAll(testPaths, repository);

  const analysis = analyzeRepository({ files, tests });
  const byKind: Record<string, number> = {};
  for (const finding of analysis.findings) {
    byKind[finding.kind] = (byKind[finding.kind] ?? 0) + 1;
  }

  const report = {
    mission: "H1.20",
    instrumentationAuthor: "Freebuff",
    repository: await repository.describe(),
    sourceFilesListed: sourcePaths.length,
    sourceFilesRead: files.length,
    testFilesListed: testPaths.length,
    testFilesRead: tests.length,
    census: analysis.census,
    coveredModules: analysis.coveredModules.size,
    findings: analysis.findings.length,
    byKind,
    limits: "see DETECTOR_LIMITS in src/core/selfdev/RepositoryAnalyzers.ts",
  };

  const dir = path.join(process.cwd(), "docs/missions/h1-20/evidence");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "detector-census.json"), JSON.stringify(report, null, 1), "utf8");
  process.stdout.write(`${JSON.stringify(report, null, 1)}\n`);
}

main().catch((error) => {
  process.stderr.write(`[h1.20] detector diagnosis failed: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n`);
  process.exitCode = 1;
});
