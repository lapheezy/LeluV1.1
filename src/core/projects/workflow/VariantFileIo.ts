/**
 * ==========================================================
 * LÉLU — VARIANT FILE I/O
 * ==========================================================
 *
 * The product variation engines need to read a parent variant record and
 * write spec, BOM, mass, drawing and variant files. In Node tests and the
 * standalone runtime this is real `node:fs`; in the browser it reaches the
 * same workspace files through the small existing dev/runtime file bridge
 * (`POST /api/product-variants/files`), which only permits paths inside
 * `artifacts/`. The engines and stores are the same in both places.
 * ==========================================================
 */

export interface VariantFile {
  path: string;
  content: string;
}

export interface VariantFileIo {
  readonly kind: "node" | "browser";
  /** Resolve the output root for this run. */
  resolveRoot(args: Record<string, unknown>, projectId: string): string;
  join(...parts: string[]): string;
  /** The path recorded in artifacts: workspace-relative when possible. */
  relative(path: string): string;
  exists(path: string): Promise<boolean>;
  readText(path: string): Promise<string>;
  /** Write a whole set of files; throws on failure. */
  writeFiles(root: string, files: VariantFile[]): Promise<void>;
}

const BRIDGE = "/api/product-variants/files";

function rawRootOf(args: Record<string, unknown>, projectId: string): string {
  const raw = typeof args.outputRoot === "string" ? args.outputRoot.trim() : "";
  return raw || `artifacts/projects/${projectId}/product-variants`;
}

function browserIo(): VariantFileIo {
  const post = async (body: Record<string, unknown>): Promise<Record<string, unknown>> => {
    const response = await fetch(BRIDGE, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    let parsed: Record<string, unknown> = {};
    try {
      parsed = (await response.json()) as Record<string, unknown>;
    } catch {
      /* non-JSON response is reported below */
    }
    if (!response.ok || parsed.ok !== true) {
      throw new Error(String(parsed.error ?? `file bridge returned HTTP ${response.status}`));
    }
    return parsed;
  };

  return {
    kind: "browser",
    resolveRoot(args, projectId) {
      return rawRootOf(args, projectId).replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");
    },
    join(...parts) {
      return parts.filter(Boolean).join("/").replace(/\/+/g, "/");
    },
    relative(path) {
      return path.replace(/\\/g, "/");
    },
    async exists(path) {
      const result = await post({ op: "exists", path });
      return result.exists === true;
    },
    async readText(path) {
      const result = await post({ op: "read", path });
      return String(result.content ?? "");
    },
    async writeFiles(root, files) {
      await post({ op: "write", root, files });
    },
  };
}

type NodeFs = typeof import("node:fs");
type NodePath = typeof import("node:path");

function nodeIo(fs: NodeFs, path: NodePath): VariantFileIo {
  return {
    kind: "node",
    resolveRoot(args, projectId) {
      return path.resolve(process.cwd(), rawRootOf(args, projectId));
    },
    join(...parts) {
      return path.join(...parts);
    },
    relative(absolute) {
      const rel = path.relative(process.cwd(), absolute);
      return rel && !rel.startsWith("..") ? rel : absolute;
    },
    async exists(file) {
      return fs.existsSync(file);
    },
    async readText(file) {
      return fs.readFileSync(file, "utf8");
    },
    async writeFiles(root, files) {
      for (const file of files) {
        const target = path.resolve(root, file.path);
        if (target !== root && !target.startsWith(root + path.sep)) {
          throw new Error("A variant file path escapes its output root.");
        }
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, file.content, "utf8");
      }
    },
  };
}

export async function variantFileIo(): Promise<VariantFileIo> {
  try {
    const fs = (await import("node:fs")) as NodeFs;
    const path = (await import("node:path")) as NodePath;
    if (typeof fs?.existsSync === "function" && typeof fs?.writeFileSync === "function" && typeof path?.resolve === "function") {
      return nodeIo(fs, path);
    }
  } catch {
    /* browser: no node:fs, use the workspace file bridge */
  }
  if (typeof fetch === "function") return browserIo();
  throw new Error("No file system or workspace file bridge is available.");
}
