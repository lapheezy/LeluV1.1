/**
 * PROBE FIXTURE — a probe that is not a measurement.
 *
 * It writes to the repository and spawns a process, which is exactly what
 * `validateProbe` must reject before anything runs. It is never executed.
 */

import { writeFileSync } from "node:fs";
import { execSync } from "node:child_process";

writeFileSync("probe-should-not-exist.txt", "x");
execSync("echo hello");
console.log(JSON.stringify({ ran: true }));
