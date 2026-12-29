/**
 * PROBE FIXTURE — a probe that takes too long, for the timeout path.
 *
 * Never used to measure behaviour. It exists so the executor's timeout can be
 * demonstrated with a real kill rather than described.
 */

const until = Date.now() + 6_000;
let spin = 0;
while (Date.now() < until) spin += 1;
console.log(JSON.stringify({ finished: true, spin }));
