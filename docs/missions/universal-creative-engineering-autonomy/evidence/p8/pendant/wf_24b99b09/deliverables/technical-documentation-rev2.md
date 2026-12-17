# LÉLU EEG Sensor Pendant — technical datasheet

Workflow run `wf_24b99b09` · project `86585a56-f924-40fd-b295-211e937c3754` · product `eeg-pendant` · revision 2

**Revision 2:** validation 82/82 checks passed; no design defect found — revision 2 appends the validation record and keeps all limits visible

## 1. Reference and scale

- The single LÉLU pendant reference photograph has no scale. Pixel extents and ratios are measured; absolute millimetres stay unknown.
- Every absolute millimetre used here is a chosen default from the P4 adapted spec or PendantSpecification, and every chosen default keeps its note.
- The copper bezel is taken from the reference as a material/feature choice; its width 1.6 mm is the existing PendantSpecification chosen default (dim-proposed-bezel), not a measurement.

Reference record: `reference-pendant-h1-58` · image docs/missions/h1-58/reference/lelu-pendant-front.png · measured pixel entries 9 · unknowns 20

## 2. Product package

- Identity: eeg-pendant — LÉLU EEG Sensor Pendant
- Components 34 · Dimensions 58 · BOM lines 34 · Tests 28
- Mass 58.59 g shipped · 46.59 g worn · 1 g unweighed max
- Cost 134.4 AUD · Open questions 10

## 3. Chosen defaults (absolute millimetres stay unknown)

- `params.teardropHeightMm` = 34 mm [chosen-default] — Pendant params.teardropHeightMm: absolute height is unknown without a scale. Reference marks teardropHeightMm unknown; this field uses a chosen default, which is a choice, not a reference measurement.
- `params.teardropWidthMm` = 22 mm [chosen-default] — Pendant params.teardropWidthMm: absolute width is unknown without a scale. Reference marks teardropWidthMm unknown; this field uses a chosen default, which is a choice, not a reference measurement.
- `params.shellDepthMm` = 9.2 mm [chosen-default] — Pendant params.shellDepthMm: single front view does not show depth. Reference marks shellDepthMm unknown; this field uses a chosen default, which is a choice, not a reference measurement.
- `params.wallMm` = 1.1 mm [chosen-default] — Pendant params.wallMm: wall thickness is not visible in a front view. Reference marks wallMm unknown; this field uses a chosen default, which is a choice, not a reference measurement.
- `params.displayDiaMm` = 17 mm [chosen-default] — Pendant params.displayDiaMm: display diameter in mm is unknown without a scale. Reference marks displayDiaMm unknown; this field uses a chosen default, which is a choice, not a reference measurement.
- `params.sensorCount` = 4 sensors [chosen-default] — Pendant params.sensorCount: back sensor pads are not shown. Reference marks sensorCount unknown; this field uses a chosen default, which is a choice, not a reference measurement.
- `params.sensorPadDiaMm` = 3 mm [chosen-default] — Pendant params.sensorPadDiaMm: back sensor pad diameter is not shown. Reference marks sensorPadDiaMm unknown; this field uses a chosen default, which is a choice, not a reference measurement.
- `params.sensorSpacingMm` = 7.5 mm [chosen-default] — Pendant params.sensorSpacingMm: back sensor spacing is not shown. Reference marks sensorSpacingMm unknown; this field uses a chosen default, which is a choice, not a reference measurement.
- `params.bailBoreMm` = 2.6 mm [chosen-default] — Pendant params.bailBoreMm: bail bore in mm is unknown without a scale. Reference marks bailBoreMm unknown; this field uses a chosen default, which is a choice, not a reference measurement.
- `params.chainLengthMm` = 550 mm [chosen-default] — Pendant params.chainLengthMm: chain length is not shown in the frame. Reference marks chainLengthMm unknown; this field uses a chosen default, which is a choice, not a reference measurement.
- `params.chainWireMm` = 1.2 mm [chosen-default] — Pendant params.chainWireMm: chain wire gauge in mm is unknown without a scale. Reference marks chainWireMm unknown; this field uses a chosen default, which is a choice, not a reference measurement.
- `params.batteryMah` = 90 mAh [chosen-default] — Pendant params.batteryMah: battery capacity is not visible. Reference marks batteryMah unknown; this field uses a chosen default, which is a choice, not a reference measurement.
- `params.ledCount` = 6 LEDs [chosen-default] — Pendant params.ledCount: LED count is not visible. Reference marks ledCount unknown; this field uses a chosen default, which is a choice, not a reference measurement.
- `productSpecification.dimensions.dim-bezel-width.value` = 1.6 mm [chosen-default] — Pendant product specification dim-bezel-width: use the pendant's copper bezel width from the existing PendantSpecification as the chosen default. Reference marks bezelWidthMm unknown; this field uses a chosen default, which is a choice, not a reference measurement.

## 4. Jewellery variations (P2 engine lineage)

- **base:** `p8-pendant-base` parent=`null` identity=jewelry — Coiled bail pendant, Mk 2 · checks 8/11 · mass 5.5 g <= 35 g
- **child:** `p8-pendant-variant` parent=`p8-pendant-base` identity=jewelry — Coiled bail pendant, Mk 2 · checks 10/11 · mass 5.8 g <= 35 g
- **retained:** `p8-pendant-retained` parent=`p8-pendant-variant` identity=jewelry — Coiled bail pendant, Mk 2 · checks 11/11 · mass 7.1 g <= 35 g
- Real defect caught and corrected: `j2-collar-takeup` fixed=true by existing Second.ts retained stage (braid take-up)
- Changed axes: configuration, finish, stage

## 5. Local 3D shell model

- STL: `pendant-shell.stl` · 26284 bytes · 524 triangles · watertight=true · manifold=true · extents [22,34,9.2] mm
- GLB: `pendant-shell.glb` · 10216 bytes · Binary glTF 2.0, metres, Y-up, untextured single shell mesh.
- Mesh-derived copper shell mass estimate: 11.17 g

## 6. Limitations and open questions

- This mesh is the copper frame shell only (closed teardrop solid with an open front cavity). The glass inset, dome, electronics, bail and chain are in the P4 product package but are not part of this shell mesh.
- STL and GLB are exported and read back. There is no pendant STEP B-rep export in the local runtime; the vest STEP exporter is specific to the D58 vest model.
- The GLB is untextured; materials are not authored for the pendant shell.
- Mass is a mesh-derived copper-shell estimate at 8.96 g/cm3, not the P4 full BOM mass (58.59 g shipped / 46.59 g worn).
- Absolute millimetres are P4 chosen defaults because the single reference photograph has no scale; the reference mm values remain unknown.

- Open: What is the real body height? Measure the physical piece with a caliper before any metal is cut.
- Open: What does the back look like? Photograph it, because four back pads are currently an assumption.
- Open: Is the inset glass or ceramic? Test with a scratch pick and a thermal shock, or ask the maker.
- Open: How deep is the cavity? Open the back plate and measure it, or the electronics stack stays theoretical.
- Open: What is the actual mass? Weigh the piece; 46.59 g is this design's bill sum, not the original's figure.
- Open: What chain gauge and length? Measure the links and the chain on the bench.
- Open: Can a dry wall pad hold under 50 kΩ on skin? Test it on 10 subjects before committing to the electrode geometry.
- Open: Where does the radio radiate from inside a copper teardrop? Measure the antenna efficiency with the shell on.
- Open: What does the module actually contain? Photograph the open module; a port is this design's reading.
- Open: Which standard applies if it is sold as a wellness device rather than a medical one? Ask a test house and get the answer in writing.

## 7. Validation and revision

- Validation: 82/82 checks passed · ok=true
- Couture pendant construction: `obj-jewelry-5` · 3/3 checks

Workflow: `pendant-product-chain` · product `eeg-pendant` · generated from the run's real files.
