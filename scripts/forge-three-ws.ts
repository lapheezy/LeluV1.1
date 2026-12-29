/**
 * three.ws Forge runner.
 *
 *   npx tsx scripts/forge-three-ws.ts --images a.png,b.png --dry-run
 *   npx tsx scripts/forge-three-ws.ts --images a.png,b.png --out out/model.glb
 *
 * --dry-run prints the exact request this client would send and the exact
 * answer the service gives without a key (401), then stops. It never invents a
 * result and never calls a local model in place of the service.
 *
 * The key is read from THREE_API_KEY only. Nothing here prints it.
 */

import { writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

import ThreeWsForge, {
  ThreeWsForgeError,
  describeRequest,
  readKey,
  type ThreeWsErrorCode,
} from "../src/core/forge/ThreeWsForge.js";

interface Args {
  images: string[];
  out: string | null;
  dryRun: boolean;
  intervalMs?: number;
  timeoutMs?: number;
}

function parse(argv: string[]): Args {
  const args: Args = { images: [], out: null, dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--images") args.images = String(argv[++i] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    else if (a === "--out") args.out = argv[++i] ?? null;
    else if (a === "--dry-run") args.dryRun = true;
    else if (a === "--interval") args.intervalMs = Number(argv[++i]);
    else if (a === "--timeout") args.timeoutMs = Number(argv[++i]);
  }
  return args;
}

const STATUS_OF: Record<ThreeWsErrorCode, number> = {
  missing_key: 2,
  bad_request: 3,
  sign_in_required: 4,
  invalid_key: 5,
  rate_limited: 6,
  provider_unavailable: 7,
  backend_unconfigured: 8,
  content_refused: 9,
  timeout: 10,
  failed: 11,
  unknown: 12,
};

async function main(argv: string[]): Promise<number> {
  const args = parse(argv);
  const req = describeRequest({ imageUrls: args.images });

  console.log("request this client sends:");
  console.log(JSON.stringify(req, null, 2));

  let key: string;
  try {
    key = readKey();
  } catch (err) {
    if (!(err instanceof ThreeWsForgeError)) throw err;
    console.log(`\n${err.code}: ${err.message}`);
    // Prove the path without a key: the exact POST, with no Authorization
    // header, and the exact answer the service gives.
    const res = await fetch(`${req.url}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(req.body),
    });
    const text = await res.text();
    console.log(`\nlive answer without a key: HTTP ${res.status}`);
    console.log(text.slice(0, 2000));
    return 0;
  }

  if (args.dryRun) {
    console.log("\nkey present; dry run stops here (no submit).");
    return 0;
  }

  try {
    const result = await ThreeWsForge.run(
      { imageUrls: args.images, intervalMs: args.intervalMs, timeoutMs: args.timeoutMs },
      key,
    );
    console.log("\nresult:");
    console.log(
      JSON.stringify(
        {
          job_id: result.jobId,
          path: result.path,
          tier: result.tier,
          backend: result.backend,
          inline: result.inline,
          wall_ms: result.wallMs,
          bytes: result.bytes.byteLength,
          glb_url: result.glbUrl,
        },
        null,
        2,
      ),
    );
    if (args.out) {
      await mkdir(dirname(args.out), { recursive: true });
      await writeFile(args.out, result.bytes);
      console.log(`wrote ${args.out}`);
    }
    return 0;
  } catch (err) {
    if (!(err instanceof ThreeWsForgeError)) throw err;
    console.error(`\n${err.code}${err.status ? ` (HTTP ${err.status})` : ""}: ${err.message}`);
    if (err.retryAfterSeconds !== null) console.error(`retry after ${err.retryAfterSeconds} s`);
    return STATUS_OF[err.code] ?? 12;
  }
}

main(process.argv.slice(2)).then((code) => process.exit(code));
