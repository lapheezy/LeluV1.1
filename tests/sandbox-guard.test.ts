/**
 * The sandbox on a host that cannot make a network namespace (GitHub's runners,
 * many containers), where only the preload guard stands between model-written
 * code and the network. An `unshare` that always fails puts every machine in
 * that position. The targets are real listeners on this machine, so an escape
 * is seen on both ends.
 */
import assert from "node:assert/strict";
import dgram from "node:dgram";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { networkIsolationAvailable, runSandbox } from "../plugins/resourceApi";

const bin = mkdtempSync(path.join(tmpdir(), "lelu-no-netns-"));
writeFileSync(path.join(bin, "unshare"), "#!/bin/sh\nexit 1\n");
chmodSync(path.join(bin, "unshare"), 0o755);
process.env.PATH = `${bin}:${process.env.PATH}`;

test("without a network namespace, no import style and no class reaches the network", async () => {
  assert.equal(networkIsolationAvailable(), false, "this test must run on the guard alone");
  let reached = 0;
  const tcp = net.createServer((socket) => { reached += 1; socket.on("error", () => {}); socket.end("hi"); });
  await new Promise<void>((done) => tcp.listen(0, "127.0.0.1", done));
  const udp = dgram.createSocket("udp4");
  udp.on("message", () => { reached += 1; });
  await new Promise<void>((done) => udp.bind(0, "127.0.0.1", done));
  const T = `${(tcp.address() as net.AddressInfo).port}, "127.0.0.1"`;
  const U = `${udp.address().port}, "127.0.0.1"`;

  const prelude = `process.on("uncaughtException", (e) => { console.log("denied:" + e.message); process.exit(0); });
const t = (s) => { s.on("connect", () => { console.log("CONNECTED"); process.exit(0); }); s.on("error", (e) => { console.log("denied:" + e.message); process.exit(0); }); };
const sent = (e) => { console.log(e ? "denied:" + e.message : "SENT"); process.exit(0); };`;
  const attacks: Record<string, string> = {
    "default import": `import net from "node:net"; ${prelude} t(net.connect(${T}));`,
    "named import": `import { connect } from "node:net"; ${prelude} t(connect(${T}));`,
    "named class": `import { Socket } from "node:net"; ${prelude} t(new Socket().connect(${T}));`,
    "the class behind stdout": `${prelude} const C = process.stdout.constructor; t(new C().connect(${T}));`,
    "require": `import { createRequire } from "node:module"; ${prelude} t(createRequire(import.meta.url)("net").connect(${T}));`,
    "getBuiltinModule": `${prelude} t(process.getBuiltinModule("net").connect(${T}));`,
    "http": `import { get } from "node:http"; ${prelude} get("http://127.0.0.1:${T.split(",")[0]}", () => console.log("CONNECTED")).on("error", (e) => console.log("denied:" + e.message));`,
    "udp": `import { createSocket } from "node:dgram"; ${prelude} createSocket("udp4").send("x", ${U}, sent);`,
    "udp class": `import { Socket } from "node:dgram"; ${prelude} new Socket("udp4").send("x", ${U}, sent);`,
    "dns": `import { lookup } from "node:dns"; ${prelude} lookup("localhost", (e, a) => { console.log(e ? "denied:" + e.message : "RESOLVED " + a); });`,
    "dns promises": `import { lookup } from "node:dns/promises"; ${prelude} console.log("RESOLVED " + (await lookup("localhost")).address);`,
    "listening": `import { Server } from "node:net"; ${prelude} new Server().listen(0, () => { console.log("LISTENING"); process.exit(0); });`,
    "fetch": `${prelude} await fetch("http://127.0.0.1:${T.split(",")[0]}"); console.log("FETCHED");`,
  };
  const results = await Promise.all(Object.entries(attacks).map(async ([name, code]) => {
    const run = await runSandbox({ code });
    return { name, text: run.stdout.trim(), stderr: run.stderr };
  }));
  tcp.close();
  udp.close();
  for (const { name, text, stderr } of results) assert.match(text, /^denied:.+/, `${name}: ${text || stderr.slice(0, 400)}`);
  assert.equal(reached, 0, "nothing arrived at either listener");
});

test("ordinary code still runs under the guard", async () => {
  const run = await runSandbox({ code: `import path from "node:path"; console.log(path.basename("/a/b"), [3, 1, 2].sort().join(""));` });
  assert.equal(run.stdout.trim(), "b 123", run.stderr);
});
