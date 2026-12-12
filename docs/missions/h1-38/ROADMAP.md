# Two products, one development roadmap (H1.38)

Generated from the two packages, not written separately from them.

## Where the two products stand

| | EEG pendant | Slime vest |
|---|---|---|
| Components | 34 | 38 |
| Dimensions | 58 | 63 |
| Tests | 28 | 25 |
| Bill of materials | 34 lines, A$135.79 | 38 lines, A$1180.70 |
| Mass | 58.59 g | 903.9 g |
| Verified prices | 0 | 0 |
| Stages | 8, 25 weeks | 8, 48 weeks |
| Blockers from the validator | 0 | 0 |

## What both products need first

1. **The reference files.** Both packages rest on a photograph read by eye. One afternoon with the files, a scale bar and an image editor turns every `Requires measurement` entry into a number.
2. **A scale decision.** The pendant's absolute size and the vest's chest size set every downstream mass, cost and fit figure. Until they are fixed, section 2 is a set of proposals.
3. **One electrical bench each.** The pendant needs an electrode-and-amplifier bench before its housing is finalised; the vest needs one node and one hub on a bench before the web is cut.
4. **A price run.** No supplier has quoted. A request for quotation on the ten most expensive lines per product converts estimates into costs.

## Shared build order

| Phase | Pendant | Vest | Shared work |
|---|---|---|---|
| 1. Evidence | Measure the pendant photograph; get the back face | Measure the vest photograph; get the side view | Scale and trace method, one protocol |
| 2. Bench | Electrode impedance rig, front-end board | One node, one hub, haptic and LED on a bench | BLE profile, power measurement harness |
| 3. Prototype | Machined copper shell, cast or printed seat | Cast silicone web over knit, first fit | Fastener and connector standard, jigs |
| 4. Integrate | Board into shell, gasket, leak test | Electronics into web, wash test | Same test rigs, same pass criteria |
| 5. Validate | Drop, sweat, EMC pre-scan | Wear trial, wash cycles, skin patch | One report format for both |

## What is honestly not ready

- **The pendant is not an EEG device yet.** It is a decorative piece whose photographed form suggests one. A functional version needs a loaded electrode, a guarded front end and motion-artefact handling; that work is specified, not done.
- **The vest is not a printed garment.** Printing soft elastomer at garment scale is not a production process. The specified route is casting silicone over a knit carrier, with printing kept for node housings.
- **Neither cost is a quote.** Every price is an estimate.
