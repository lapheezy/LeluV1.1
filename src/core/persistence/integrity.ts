/**
 * ==========================================================
 * LÉLU — PERSISTENCE INTEGRITY HELPERS
 *
 * Two things every stored snapshot needs and neither of which the
 * storage backends provide:
 *
 *   canonicalJson  the SAME value must serialize to the SAME bytes on
 *                  every write, or a checksum over it means nothing.
 *                  JSON.stringify follows insertion order, so an object
 *                  rebuilt with keys in a different order would "fail"
 *                  integrity while being identical data.
 *
 *   fnv1a          a cheap, deterministic content hash. This is an
 *                  integrity check against torn/truncated writes, not a
 *                  cryptographic signature: it detects a partial write,
 *                  it does not authenticate an attacker who can write
 *                  the storage. Saying so matters — a checksum presented
 *                  as security would be a false claim.
 * ==========================================================
 */

/** Deterministic JSON: object keys sorted, no dependence on insertion order. */
export function canonicalJson(value: unknown): string {
  const seen = new WeakSet<object>();

  const walk = (input: unknown): string => {
    if (input === null || typeof input !== "object") {
      const encoded = JSON.stringify(input);
      // undefined / functions / symbols are not JSON; they must not become
      // the string "undefined" inside a payload that claims to be JSON.
      return encoded === undefined ? "null" : encoded;
    }
    if (input instanceof Date) {
      return JSON.stringify(input.toISOString());
    }
    if (seen.has(input as object)) {
      // A cycle is not storable data. Failing loudly here keeps a snapshot
      // from silently re-encoding a cycle as "null" and losing structure.
      throw new TypeError("Cannot persist a cyclic value.");
    }
    seen.add(input as object);
    try {
      if (Array.isArray(input)) {
        return `[${input.map(walk).join(",")}]`;
      }
      const entries = Object.keys(input as Record<string, unknown>)
        .filter((key) => (input as Record<string, unknown>)[key] !== undefined)
        .sort()
        .map((key) => `${JSON.stringify(key)}:${walk((input as Record<string, unknown>)[key])}`);
      return `{${entries.join(",")}}`;
    } finally {
      seen.delete(input as object);
    }
  };

  return walk(value);
}

/**
 * FNV-1a, 32-bit, hex-encoded, prefixed with its length.
 *
 * The length is included so two different strings of different lengths can
 * never produce the same reported digest by truncation alone.
 */
export function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${text.length.toString(36)}-${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

/** The integrity stamp for one snapshot envelope. */
export function snapshotChecksum(input: {
  schema: string;
  version: number;
  revision: number;
  payload: unknown;
}): string {
  return fnv1a(`${input.schema}:${input.version}:${input.revision}:${canonicalJson(input.payload)}`);
}
