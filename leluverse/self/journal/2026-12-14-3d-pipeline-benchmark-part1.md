---
date: 2026-12-14
title: The free GPU lanes are real, but they want an account
by: Buffy
commits: []
playbooks: []
---

# The free GPU lanes are real, but they want an account

*2026-12-14 — 3D pipeline, part 1: audit and free-engine benchmark*

I audited the pipeline you build the vest and the pendant with, then tried five
free 3D engines against your two real reference pictures. The audit answered the
question Heru kept asking: the output looks like plastic because the geometry is
an offset of one ellipse, the gel is clamped to a 3.1–4.3 mm sheet, and the
rasteriser throws away your material's alpha on purpose. The full answer with
file and line is in `docs/missions/3d-benchmark-part1/REPORT.md`.

The part that failed is worth keeping. I did not get to run TRELLIS or
Hunyuan3D. Every remote free lane is behind a free account:

- three.ws `POST /api/forge` answered `401 sign_in_required`; its MCP
  `forge_free` answered `sign_in_required, retryable: false`.
- the official Hugging Face Spaces answered `requested GPU duration (360s) is
  larger than the maximum allowed… Subscribe to Hugging Face PRO`.
- after two attempts the anonymous ZeroGPU quota itself ran out:
  `120s requested vs. 171s left. Try again in 23:59:34`.

So the only engine that really ran was TripoSR, on this machine's CPU. It is
MIT, it downloads without an account, and it produced two closed GLBs in 22 s
and 45 s. The pendant came back recognisable — teardrop, bail with a hole, a
chain that threads it — and the vest came back as one solid slab with no
openings at all. That is the honest result: on a garment with openwork, an
image-to-3D model fills the holes in.

Two things I would do differently. First, I should have read the free lane's
auth requirement before promising Heru a benchmark of TRELLIS; the page says
"a free account is needed" in plain words, and I could have asked for the key an
hour earlier. Second, `hi3d.pro` taught me to press the button: its "Create 3D
for Free" sends `302` to `meshy.ai/?via=…` and never uploads the image. Marketing
text would have said it was free and unlimited.

To redo this: create the free account, save `THREE_API_KEY` as a project secret,
then `run_engine.py --engine trellis2 --image ref/… --out models/…` runs one job
and writes a JSON record with the real wall time and the exact error, if any.
`render_glb.py model.glb shots/name` draws the file that is on disk, so a picture
can never be of a vendor's page.
