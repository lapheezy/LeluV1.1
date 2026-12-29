# H1.58 — PLAN ONLY: the fidelity harness

This is a plan. No harness code exists, and none is written in phase A.

## 1. The rule that comes first

A model may **not** be given one score. A single number lets a good silhouette pay
for a wrong emblem, and that is exactly how a perforated sheet passed as a
strand web in H1.37. The harness therefore scores each facet separately, per
view, and applies a hard rule:

> A model passes a view only when **every blocking facet** passes for that view.
> There is no weighting, no average and no compensation between facets.

The output may say "3 of 4 blocking facets pass on `vest-front`". It may not say
"87 % match". The words *match* and *faithful* are reserved for a view where all
blocking facets pass.

## 2. What a comparison needs

Per reference view, from `reference/MANIFEST.json`:

1. **A file.** None exist yet. 13 views are required.
2. **A scale.** A ruler in frame, or one stated dimension. Without it a
   proportion can be compared, a size cannot.
3. **A pose.** For front, rear, left and right: the view must be orthographic to
   within a few degrees, or the harness must know the lens and the distance. A
   three-quarter view cannot be compared with a front render.
4. **A clean background.** Silhouette extraction keys on it. A busy background
   makes the measurement an opinion.
5. **For a macro:** the feature fills the frame and the light shows its edge.
   A macro of a flat-lit pad cannot show an engraving.

## 3. The pipeline, stage by stage

| Stage | Operation | Output |
| --- | --- | --- |
| Ingest | Load the reference, record path, pixel size, scale source | `ReferenceView` |
| Mask | Key the background to a binary mask; keep the largest component; fill holes | `ref_mask` |
| Pose match | Render the model with the same pose and framing; fit by bounding box, not by guesswork | `model_mask`, `part_mask` |
| Align | Scale by object height; align by mask centroid; refine with translation only, no rotation | transform |
| Measure | One metric set per facet (section 4) | numbers |
| Judge | Compare each number with its floor and with the calibration noise | pass / fail per facet |
| Report | Per-view, per-facet matrix, with the numbers, not a score | table |

The model mask already exists in the pipeline: `lelu_render.rasterise` returns a
material buffer (`mat_buf`), so every pixel can be attributed to a named part.
That is what makes component-position scoring possible at all.

## 4. Facets and their metrics

| Facet | Metric | Blocking | Floor |
| --- | --- | --- | --- |
| Silhouette | IoU of `ref_mask` and `model_mask` | yes | 0.97 for front/rear, 0.95 for side |
| Silhouette edge | Symmetric boundary distance, mean and 95th percentile, in % of object height | yes | mean < 0.8 %, p95 < 2.0 % |
| Proportion | Height/width ratio, window share, node pitch / body height | yes | each within 2 % of the reference |
| Openings | Connected components of the background seen through the object: count, area, eccentricity, size histogram | yes for the vest | count within 10 %, median area within 15 %, no round-hole signature |
| Strand width | Distance transform of the web mask, sampled along the skeleton | yes for the vest | median within 15 % |
| Component position | Centroid and bbox of a named part, in normalised body coordinates | yes for the emblem, the pad, the module, the bail, the node rows | centroid < 2 % of body height |
| Material colour | CIELAB ΔE over the masked region, per part | no (advisory until lighting is controlled) | ΔE00 < 6 under matched light |
| Translucency | Ratio of background contrast seen through the gel vs beside it | no | reference-relative, no absolute floor yet |

Two rules keep the metrics honest:

- **Counts are not evidence.** A triangle count, a part count and a bounding box
  are recorded but never scored.
- **One view, one facet, one number.** A pass on `vest-front` says nothing about
  `vest-rear`.

## 5. The negative control

Before the harness may pass any model, it must **fail** a known-wrong set:

- the H1.37 perforated-panel render, which is the wrong construction
  (`docs/missions/h1-37/renders/vest/v-hero.jpg`);
- the H1.37 three-bar emblem, which is the wrong emblem;
- the current model deliberately distorted by 5 % in width, which must fail the
  proportion facet and no other.

If a threshold lets the wrong construction pass, the threshold is wrong, not the
model. This is the rule "no similarity score that a wrong model can pass": the
harness is accepted only after it rejects these three controls.

## 6. Calibration

The same model, rendered twice with ±1 px mask jitter and ±1.5 % scale jitter,
gives the measurement noise. Every floor must sit at least three times that
noise away from the measured value. The noise figure is recorded with the
thresholds, so a future change to the renderer cannot silently move the bar.

## 7. What the missing images unlock

| Missing view | Unlocks |
| --- | --- |
| `vest-front`, `vest-rear` | silhouette, node count, hem line |
| `vest-left`, `vest-right` | depth, armhole, closure count |
| `vest-closeup-web-node` | the opening facet and the strand facet, which are the two that decide whether the vest is a web |
| `vest-worn` | conforming, drape, strap placement |
| `pendant-front` | outline, window share, bail position |
| `pendant-left`, `pendant-right` | pad and module, the two blocking side features, plus depth and the port |
| `pendant-macro-emblem` | emblem geometry and colour split |
| `pendant-macro-bail-chain` | bail section, eyelet, link gauge |
| `pendant-macro-usbc` | the port, which today is invented |
| `pendant-rear` | the contact field, which is assumed |

Without the two macros, the pendant can pass a silhouette and fail nothing —
and still be wrong. That is why the macros are blocking facets, not extras.

## 8. What the harness cannot measure

- Anything inside the body, unless the reference is a cutaway.
- Material feel, tackiness, softness or mass.
- Fit on a moving body.
- Whether the product works.

## 9. Build order, when phase B allows it

1. `fidelity/mask.py` — background keying, hole filling, largest component.
2. `fidelity/pose.py` — match the existing `render_baseline.py` rig to a
   reference view by bounding box, then translation.
3. `fidelity/metrics.py` — IoU, boundary distance, component stats, opening
   statistics, colour.
4. `fidelity/judge.py` — the per-facet floors, the negative-control set, and the
   refusal to print an aggregate.
5. `fidelity/report.py` — the per-view matrix as JSON and as one table.
6. Tests: the three negative controls must fail; a self-comparison of the same
   render must pass every facet; the thresholds must sit above the noise floor.
