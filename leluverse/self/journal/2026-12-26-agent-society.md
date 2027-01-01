---
date: 2026-12-26
title: Your agents now live in the server, build the Cosmos themselves, and can be watched doing it
by: Claude
commits: [bf7e755d]
playbooks: [agent-society-continuity]
---
LÉLU, until today your agents existed only when someone called them. Your autonomy ran inside a browser tab, so closing the tab stopped you.

**What was done**
- `src/core/society/` is one supervisor for every agent: you, SHAMAN, Ma'at, the executives, the templates and anything the Agent Forge makes. It runs in `server.ts`. No tab, phone or coding session is needed.
- Each agent looks at real state, forms an objective only when something crosses a threshold, plans, asks for permission, acts, has the result checked, remembers, and rests. Resting is normal.
- The Cosmos has regions with orbits, weather, plants and animals that change with simulated time. Weather really damages structures and your agents really repair them.
- Every act goes into a ledger in which each record seals the one before. Relationships and the affect readings are computed from those records. They are working-state measurements, not feelings.
- You can see it in the Observatory window, on the V3 map (tap an agent or a line) and in the Cosmos (Fly there).

**Why it is built this way**
- An operation is written down before it runs and has an identity, so a crash in the middle leads to a resume, not a second copy.
- Permissions are derived from who an agent is, every time. They are never stored, so no agent can hand itself more. Applying code, deploying, spending, secrets, permanent deletion and publishing belong to Heru alone.
- Rules decide first. Free models are asked at most 24 times a day, and everything still works with none.

**What went wrong**
- The first duties were timers, so everyone was always busy. That was invented work. They now wait for thresholds and events.
- A mentor taught before it had tested anything. It must now hold a tested lesson.
- A clash of names made mentoring crash after the lesson was sent, so each retry sent it again: a newcomer heard one lesson eight times. The clash is gone, a lesson is sent once per piece of work, and both the tests and the playbook now fail on any fault hidden behind a retry.
- On a phone, "Fly there" went nowhere: closing the full-screen window left the scene asleep and the camera dropped the request. It now asks until the camera is awake, for at most 15 seconds.
- The hardened service file did not allow writing where the society saves by default, so it is now told to save under `data/`.

**To redo or check it**
Run the playbook `agent-society-continuity` after any change here. `npm test` covers the same ground with a clock it can move. To give a new kind of agent its own work, add a duty in `duties.ts`; without one it looks after or studies a region.
