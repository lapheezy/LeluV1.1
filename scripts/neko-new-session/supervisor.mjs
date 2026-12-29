/**
 * Tunnel supervisor for the Neko new-session link (Pinggy over SSH, no sign-in).
 * Keeps an HTTPS tunnel to the LÉLU app server (default 127.0.0.1:4173), restarts it
 * when it drops, and writes the current link to /tmp/neko-session/public-link.txt
 * so GET /api/public-link can print it.
 */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, appendFileSync } from "node:fs";

const DIR = "/tmp/neko-session";
const PORT = process.env.LELU_PORT || "4173";
const LINK_FILE = `${DIR}/public-link.txt`;
const LOG_FILE = `${DIR}/tunnel.log`;
mkdirSync(DIR, { recursive: true });

function log(line) {
  const m = `[${new Date().toISOString()}] ${line}\n`;
  appendFileSync(LOG_FILE, m);
  process.stdout.write(m);
}

let child = null;
let stopped = false;

function start() {
  const args = [
    "-p", "443",
    "-o", "StrictHostKeyChecking=no",
    "-o", "UserKnownHostsFile=/dev/null",
    "-o", "ServerAliveInterval=15",
    "-o", "ServerAliveCountMax=3",
    "-o", "ExitOnForwardFailure=yes",
    "-R0:127.0.0.1:" + PORT,
    "a.pinggy.io",
  ];
  child = spawn("ssh", args, { stdio: ["ignore", "pipe", "pipe"] });
  let buf = "";
  let wrote = false;
  const onData = (chunk) => {
    const text = chunk.toString();
    buf += text;
    const found = buf.match(/https:\/\/[a-z0-9.-]+\.(?:run\.pinggy-free\.link|free\.pinggy\.net)/i);
    if (found && !wrote) {
      wrote = true;
      writeFileSync(LINK_FILE, found[0] + "\n");
      log(`link ${found[0]}`);
    }
    for (const line of text.split(/\r?\n/)) if (line.trim()) log(`ssh: ${line.trim()}`);
  };
  child.stdout.on("data", onData);
  child.stderr.on("data", onData);
  child.on("exit", (code, sig) => {
    if (stopped) return;
    log(`ssh exited code=${code} sig=${sig}; restarting in 3s`);
    setTimeout(start, 3000);
  });
}

process.on("SIGTERM", () => { stopped = true; child?.kill("SIGTERM"); process.exit(0); });
process.on("SIGINT", () => { stopped = true; child?.kill("SIGTERM"); process.exit(0); });
log(`supervisor start -> 127.0.0.1:${PORT}`);
start();
