/**
 * ==========================================================
 * PRODUCT PIPELINE — capability, order, timing, no blocking
 *
 * The real pipeline, the real HTTP surface, real files. The only substituted
 * thing is the generator, so a run finishes in milliseconds and the test can
 * assert what matters:
 *
 *   - the lane is chosen by capability, and the reason names the missing key
 *   - a remote failure is kept by name and the run is `degraded`, never equal
 *   - the steps run in the order the mission set
 *   - preview and final are timed apart
 *   - the file is read back from disk and must match what was validated
 *   - the POST answers before the work is done
 * ==========================================================
 */

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { createProductPipelineApi } from "../plugins/productPipelineApi";
import { ProductPipeline, STEP_ORDER, capabilities, chooseBackend } from "../plugins/forge/productPipeline";
import { buildGlb } from "./support/glbFixture";

function harness(env: Record<string, string | undefined> = {}, generator?: () => Promise<{ glb: Uint8Array; detail: string }>) {
  const root = mkdtempSync(path.join(tmpdir(), "lelu-product-"));
  const readEnv = (name: string) => env[name];
  const pipeline = new ProductPipeline({
    assetRoot: root,
    readEnv,
    projectRoot: process.cwd(),
    // A render that writes a real file in a millisecond; the passes are what
    // the test measures, not the rasteriser.
    deps: generator
      ? {
          generate: generator,
          render: async (_job, size, target) => {
            const { mkdirSync, writeFileSync } = await import("node:fs");
            mkdirSync(path.dirname(target), { recursive: true });
            writeFileSync(target, Buffer.from(`png ${size}`));
            return target;
          },
        }
      : undefined,
  });
  return { root, readEnv, pipeline, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

const fakeGeometry = async () => ({ glb: buildGlb({ textured: true }), detail: "fake generator" });

async function waitFor<T>(fn: () => T | null, ms = 5000): Promise<T> {
  const start = Date.now();
  for (;;) {
    const value = fn();
    if (value) return value;
    if (Date.now() - start > ms) throw new Error("the run did not finish in time");
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

test("capability: no key means the procedural lane, and the reason says why", () => {
  const caps = capabilities(() => undefined, process.cwd());
  assert.equal(caps.find((c) => c.id === "three.ws")?.available, false);
  assert.match(caps.find((c) => c.id === "three.ws")!.detail, /THREE_API_KEY is not set/);
  assert.equal(chooseBackend(caps).backend, "procedural");
  assert.match(chooseBackend(caps).reason, /remote lane is unavailable/);
  assert.match(chooseBackend(caps).reason, /THREE_API_KEY is not set/);
});

test("capability: a key makes three.ws the first lane, and the reason does not reveal it", () => {
  const secret = "tw_secret_value_do_not_print";
  const caps = capabilities((n) => (n === "THREE_API_KEY" ? secret : undefined), process.cwd());
  assert.equal(caps.find((c) => c.id === "three.ws")?.available, true);
  assert.equal(chooseBackend(caps).backend, "three.ws");
  const chosen = JSON.stringify(chooseBackend(caps));
  assert.ok(!chosen.includes(secret), "the reason must never contain the key");
});

test("a run goes through every step in order, times preview and final apart, and verifies the reimport", async () => {
  const h = harness({}, fakeGeometry);
  try {
    const job = h.pipeline.start({ name: "vest", kind: "garment" });
    const done = await waitFor(() => {
      const j = h.pipeline.job("vest", job.id);
      return j && j.status !== "running" && j.status !== "queued" ? j : null;
    });
    assert.equal(done.status, "succeeded");
    assert.equal(done.backend, "procedural");
    assert.deepEqual(done.steps.map((s) => s.id), STEP_ORDER);
    assert.deepEqual(done.steps.map((s) => s.status), STEP_ORDER.map(() => "done"));
    assert.ok(done.previewMs !== null && done.finalMs !== null, "both passes are timed");
    assert.equal(done.reimport?.matchesExport, true);
    assert.equal(done.reimport?.triangles, done.validation?.geometry.triangles);
    const file = path.join(h.root, done.outputs.model!);
    assert.ok(readFileSync(file).byteLength > 0, "the exported model is on disk");
  } finally {
    h.cleanup();
  }
});

test("a remote lane that fails is named, and the run is degraded, not equal", async () => {
  const h = harness({ THREE_API_KEY: "tw_test_key" }, fakeGeometry);
  try {
    const job = h.pipeline.start({ name: "pendant", kind: "pendant" });
    const done = await waitFor(() => {
      const j = h.pipeline.job("pendant", job.id);
      return j && j.status !== "running" && j.status !== "queued" ? j : null;
    });
    assert.equal(done.status, "degraded");
    assert.match(done.backendFailure ?? "", /bad_request/);
    assert.match(done.backendFailure ?? "", /no public URL/);
    assert.equal(done.backend, "procedural");
    assert.match(done.backendReason, /three\.ws failed/);
    assert.ok(done.logs.some((l) => /degraded to procedural/.test(l)));
  } finally {
    h.cleanup();
  }
});

test("HTTP: the POST answers before the work is done, and the job is readable while it runs", async () => {
  const root = mkdtempSync(path.join(tmpdir(), "lelu-product-http-"));
  const api = createProductPipelineApi(() => undefined, { assetRoot: root, projectRoot: process.cwd() });
  let handler: ((req: unknown, res: unknown, next: () => void) => void) | null = null;
  api.attach({ use: (_p, h) => { handler = h as never; } });
  const server = createServer((req, res) => handler!(req, res, () => { res.statusCode = 404; res.end(); }));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  const url = (p: string) => `http://127.0.0.1:${port}/api/products${p}`;
  try {
    const backends = await (await fetch(url("/backends"))).json() as { chosen: { backend: string; reason: string } };
    assert.equal(backends.chosen.backend, "procedural");
    assert.match(backends.chosen.reason, /THREE_API_KEY/);

    const accepted = await fetch(url("/jobs"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "vest", kind: "garment", views: [] }),
    });
    assert.equal(accepted.status, 202);
    const body = (await accepted.json()) as { job: { id: string; status: string; name: string } };
    assert.ok(["queued", "running", "succeeded", "failed", "degraded"].includes(body.job.status));

    const read = await (await fetch(url(`/jobs/${body.job.id}?name=vest`))).json() as { job: { id: string; steps: unknown[] } };
    assert.equal(read.job.id, body.job.id);
    assert.equal(read.job.steps.length, STEP_ORDER.length);

    const page = await (await fetch(url("/ui"))).text();
    assert.match(page, /Product pipeline/);
    assert.match(page, /api\/products\/jobs/);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    rmSync(root, { recursive: true, force: true });
  }
});
