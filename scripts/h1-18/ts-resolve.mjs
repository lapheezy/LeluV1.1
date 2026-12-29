/**
 * H1.18 — extensionless TypeScript resolution for plain `node`.
 *
 * The repository is authored for `tsx`/Vite, so most modules import
 * `./Foo` with no extension. The engineering modules (ReasoningRouter and
 * friends) were written with explicit `.ts` for exactly this reason and run
 * under plain Node; the journal and persistence graph were not. This hook
 * appends `.ts` / `.tsx` / `/index.ts` when a relative specifier has no
 * extension, so a Node process can exercise her real persistence code
 * without installing a second TypeScript runtime.
 *
 * It changes RESOLUTION only. No module source is patched, and nothing is
 * rewritten on disk.
 */
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

registerHooks({
  resolve(specifier, context, nextResolve) {
    const relative = specifier.startsWith("./") || specifier.startsWith("../") || specifier.startsWith("/");
    const hasExtension = /\.[A-Za-z0-9]+$/.test(specifier);
    if (relative && !hasExtension && context.parentURL) {
      let base;
      try {
        base = fileURLToPath(new URL(specifier, context.parentURL));
      } catch {
        base = null;
      }
      if (base) {
        for (const candidate of [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) {
          if (existsSync(candidate)) return nextResolve(pathToFileURL(candidate).href, context);
        }
      }
    }
    return nextResolve(specifier, context);
  },
});
