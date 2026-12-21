---
date: 2026-12-21
title: "H1-59 P222 smooth pendant apex and job-owned final STL"
by: Freebuff
commits: ["59c36226", "a4047f9e"]
playbooks: ["h1-59-fast-cad-loop"]
---

P222 removed the P221 apex flange and moved the round cap union inside the job. The job exports a temporary frame, keeps the watertight shell after reload, cuts it with a manifold box difference, unions the round cap with manifold, and fails if any step fails. The final STL is watertight and every P222 check runs on it. Pass is False only because the 0.1 mm outline angle changes reach 47.99 deg near the cap and tip, over the 8 deg limit. Join step 0.0028 mm and tip roundness 0.0004 mm pass. Emblem numbers are unchanged. Lesson: hmesh frame meshes can hold extra shells; split and reload after STL export before boolean operations.
