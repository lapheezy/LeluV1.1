/**
 * LÉLU — PROVIDER KEYS GO ONLY TO A NAMED, VERIFIED SERVER
 *
 * CATEGORY: integration, offline. The real scripts/push-provider-env.sh and
 * deploy/contabo/inject-env.sh run against a temporary directory; `ssh`,
 * `sudo` and `systemctl` are stand-ins on PATH. The merge needs root (chown).
 */
import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SCRIPT = "scripts/push-provider-env.sh";
const WORKFLOW = readFileSync(".github/workflows/contabo-provider-env.yml", "utf8");
const TARGET = "leluadmin@vps.example";

function sandbox(options: { login?: boolean; sudo?: boolean; unit?: string; env?: string } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "lelu-provider-env-"));
  const tool = (name: string, body: string) => {
    writeFileSync(join(dir, name), `#!/bin/bash\n${body}\n`);
    chmodSync(join(dir, name), 0o755);
  };
  // ssh: record the arguments, drop options and the target, run the command here.
  tool("ssh", `echo "$*" >> "${dir}/ssh.log"
${options.login === false ? "echo 'Permission denied (publickey).' >&2; exit 255" : ""}
while [ "$1" = -o ]; do shift 2; done; shift; exec bash -c "$*"`);
  tool("sudo", options.sudo === false ? "echo 'sudo: a password is required' >&2; exit 1" : 'shift; exec "$@"');
  tool("systemctl", `case "$*" in *LoadState*) echo ${options.unit ?? "loaded"};; *) echo inactive;; esac`);
  if (options.env !== undefined) writeFileSync(join(dir, "lelu.env"), options.env, { mode: 0o644 });
  const run = (args: string[], env: Record<string, string> = {}) => {
    const result = spawnSync("bash", [SCRIPT, ...args], {
      encoding: "utf8",
      env: { PATH: `${dir}:${process.env.PATH}`, HOME: dir, LELU_ENV_DIR: dir, ...env },
    });
    return { code: result.status, out: result.stdout + result.stderr };
  };
  const contacted = () => existsSync(join(dir, "ssh.log"));
  return { dir, run, contacted, done: () => rmSync(dir, { recursive: true, force: true }) };
}

test("no target, a malformed target or the retired VPS sends nothing", () => {
  const box = sandbox();
  const targets: Record<string, string>[] = [{}, { LELU_VPS: "-oProxyCommand=id" }, { LELU_VPS: "root@157.173.116.95" }];
  for (const env of targets) {
    for (const args of [[], ["--check"]]) {
      const { code, out } = box.run(args, { GROQ_API_KEY: "groq-value-1", ...env });
      assert.equal(code, 1, out);
      assert.match(out, /FAIL {2}LELU_VPS/);
    }
  }
  assert.equal(box.contacted(), false, "ssh was called");
  box.done();
});

test("--check stops at a refused login, missing sudo, a missing unit or enabled Anthropic", () => {
  const cases: [Parameters<typeof sandbox>[0], RegExp][] = [
    [{ login: false }, /FAIL {2}ssh login/],
    [{ sudo: false }, /FAIL {2}leluadmin cannot run bash as root/],
    [{ unit: "not-found" }, /FAIL {2}lelu\.service is not installed/],
    [{ env: 'LELU_ENABLE_ANTHROPIC=false\nLELU_ENABLE_ANTHROPIC="True"\n' }, /FAIL {2}Anthropic is ENABLED/],
  ];
  for (const [options, expected] of cases) {
    const box = sandbox(options);
    const { code, out } = box.run(["--check"], { LELU_VPS: TARGET });
    assert.equal(code, 1, out);
    assert.match(out, expected);
    box.done();
  }
});

test("--check passes without changing the server or printing a value", () => {
  const before = "LELU_ENABLE_ANTHROPIC=false\nGROQ_API_KEY=server-value-1\n";
  const box = sandbox({ env: before });
  const { code, out } = box.run(["--check"], { LELU_VPS: TARGET, GROQ_API_KEY: "groq-value-1" });
  assert.equal(code, 0, out);
  assert.match(out, /PASS {2}Anthropic is not enabled/);
  assert.doesNotMatch(out, /server-value-1|groq-value-1/);
  assert.equal(readFileSync(join(box.dir, "lelu.env"), "utf8"), before);
  assert.equal(existsSync(join(box.dir, "backups")), false);
  assert.match(readFileSync(join(box.dir, "ssh.log"), "utf8"), /StrictHostKeyChecking=yes/);
  box.done();
});

test("a push as a sudo user backs up, merges, writes 0600 and prints names only", { skip: process.getuid?.() !== 0 }, () => {
  const before = "# kept\nGROQ_API_KEY=server-value-1\nMESHY_API_KEY=\n";
  const box = sandbox({ env: before });
  const { code, out } = box.run(["--no-restart"], {
    LELU_VPS: TARGET, GROQ_API_KEY: "groq-value-1", MESHY_API_KEY: "meshy-value-1", OPENROUTER_API_KEY: "router-value-1",
    ANTHROPIC_API_KEY: "anthropic-value-1", VITE_NEWS_API_KEY: "vite-value-1",
  });
  assert.equal(code, 0, out);
  const file = join(box.dir, "lelu.env");
  const after = readFileSync(file, "utf8");
  assert.match(after, /^# kept\nGROQ_API_KEY=server-value-1\nMESHY_API_KEY=meshy-value-1\n/);
  assert.match(after, /^OPENROUTER_API_KEY=router-value-1$/m);
  assert.doesNotMatch(after, /ANTHROPIC|VITE_/);
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.equal(statSync(file).uid, 0);
  const backups = readdirSync(join(box.dir, "backups"));
  assert.equal(backups.length, 1);
  assert.equal(readFileSync(join(box.dir, "backups", backups[0]), "utf8"), before);
  assert.doesNotMatch(out + readFileSync(join(box.dir, "ssh.log"), "utf8"), /-value-1/);
  box.done();
});

test("the workflow takes its target from the environment and checks before it sends", () => {
  assert.doesNotMatch(WORKFLOW, /\d+\.\d+\.\d+\.\d+/, "no server address is written into the workflow");
  assert.doesNotMatch(WORKFLOW, /vars\.LELU_VPS\s*\|\|/, "LELU_VPS has no fallback");
  const check = WORKFLOW.indexOf("push-provider-env.sh --check 2>&1");
  const push = WORKFLOW.indexOf("if: steps.opt.outputs.check_only == 'false'");
  assert.ok(check > 0 && push > check, "the read-only check runs first and the push is opt-in");
});
