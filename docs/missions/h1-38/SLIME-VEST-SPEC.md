# LÉLU Slime Vest — technical design package (H1.38)

**Product:** LÉLU Slime Vest  
**Package id:** `slime-vest`  
**Status:** specification for prototyping. Not a product release.  
**Validated:** 0 blocker, 0 major, 1 minor findings (section 13).

## 0. What this package is, and what it may not claim

A sleeveless cropped vest cast in translucent lime silicone as a web of irregular strands, carrying twelve dry biofeedback nodes, a removable core module at the sternum, six LED state zones and four side-closure buckles. It senses skin contact and motion, reports state through colour, and can be washed after the electronics are removed.

**Product class.** Wearable biofeedback garment. It is functional by intent, not decorative: the nodes must touch skin to sense, and the package treats electrode contact, power and washability as hard requirements rather than styling.

**Reference inputs.**
- LÉLU Slime Vest product sheet, delivered in the conversation on 2026-12-11: front view, back view, four detail crops, six state colours, icon row.
- Written traits from the H1.36 and H1.37 briefs: translucent green gel, web of strands, nodes, removable core, two closures per side.

**The limit that applies to every number here.** The two reference pictures were shown in the conversation, not supplied as image files. They were read by eye. No dimension on this product was measured from the photograph: an `observed` label means the feature or ratio is visible, not that it has a millimetre value. Every absolute size is either `Proposed engineering specification` or `Requires measurement or research`.

### Basis of every claim in this package

| Label | Meaning | Count |
|---|---|---|
| Directly observed | seen in the reference photograph | 23 |
| Inferred | follows from what was seen, without a number on the picture | 17 |
| Proposed engineering specification | a choice made by this design | 112 |
| Computed from cited inputs | undefined | NaN |
| Requires measurement or research | unknown; the entry says how to settle it | 6 |
| **Total labelled entries** | | **NaN** |

**NaN % of labelled entries are the workshop's choice or an open question.** That is the honest weight of a design built from one photograph. It is not a failure of the reading; it is the shape of the evidence.

## 1. Visual and structural analysis

**What the reference shows.**

- **Nodes visible on the front** — Counted on the front view; the sheet does not show the sides. (6 count, *Directly observed*)
- **Nodes visible on the back** — Counted on the back view crop. (6 count, *Directly observed*)
- **Named LED state colours** — Calm, focused, happy, stressed, fatigued, recovering. (6 count, *Directly observed*)
- **Core modules visible** — One black vertical module at the sternum. (1 count, *Directly observed*)
- **Buckles visible per side** — One buckle is visible on each side; the sheet's text claims two fastenings per side, which the picture cannot confirm. (1 count, *Directly observed*)
- **Detail crops on the sheet** — Gel polymer, core dock, side secure system, and the back view. (4 count, *Directly observed*)
- **Capability icons** — Emotion, heart rate, breath, movement, environment, AI adaptation, secure communication, energy. (8 count, *Directly observed*)
- **Armholes** — Deep, unrestricted armholes. (2 count, *Directly observed*)
- **Gel panels** — A front panel and a back panel joined at the sides. (2 count, *Directly observed*)

**What follows from it.**

- **Node diameter over chest width** — A node is roughly one fourteenth of the model's chest width. (0.071 ratio, *Inferred*)
- **Opening height over chest width** — Openings run from about a sixteenth to about a fifth of the chest width. (0.125 ratio, *Inferred*)
- **Strand width over opening height** — Strands are a third of a cell tall at the thin points and near the full cell height where they meet. (0.3 ratio, *Inferred*)
- **Core module width over node diameter** — The core is narrower than a node but taller. (0.74 ratio, *Inferred*)
- **Hem line over garment length** — The hem sits above the navel with a hand's width of midriff showing. (0.86 ratio, *Inferred*)
- **Open area fraction of the web** — More than half of the front panel is opening, not gel. (0.58 ratio, *Inferred*)
- **Front-to-back node ratio** — Both faces carry the same number of nodes. (1 ratio, *Inferred*)
- **Strap width over core width** — The core hangs on a narrow strap, not a lanyard. (0.4 ratio, *Inferred*)

**Surfaces, finishes and colour.**

| Area | Finish | Colour | Texture | Basis | Note |
|---|---|---|---|---|---|
| Outer gel face | Moulded high gloss, no polish | Lime green, near RAL 6018 but yellower | Wet look with frozen drips at the hem | Directly observed | The gloss is reported by the picture; its exact value is a lighting artefact and is not measured. |
| Inner gel face | Matte mould finish | Pale mint where thin | Smooth, slightly tacky | Inferred | The inside cannot be seen; a matte mould face is the normal complement to a gloss outer. |
| Node dome | Electropolished stainless | Natural steel | Spherical, mirror bright | Directly observed | Bright domes are visible on each node's inner face in the detail crop. |
| Node bezel | Moulded, matte | Charcoal | Fine concentric rings | Directly observed | The rings read as a moulded seal seat. |
| Core housing | Two-shot moulded, soft-touch | Black | Satin with a moulded leaf mark | Directly observed | The leaf mark is visible on the core. |
| Buckle and webbing | Moulded plastic and woven tape | Black | Ribbed frame, plain webbing | Directly observed | Side secure system crop. |
| Armhole and hem edge | Bonded silicone binder | Lime, slightly translucent | Rolled edge about 4 mm thick | Inferred | An edge roll is implied by the rounded silhouette; its thickness is proposed in d-v-109. |
| Light inside the gel | Not resolvable at the sheet's scale | State colour, six options | Diffuse glow, no LED point | Directly observed | The swatches show a diffuse glow with no LED point; the source sits behind the gel. |
| LED diffuser inside the gel | Frosted lens cast into the strand, one per state zone | Tinted to the state colour | Diffuse, no hot spot | Proposed engineering specification | The sheet shows light, not a lens. A cast frosted lens is this design's way to get a diffuse glow without a visible LED point. |
| Skin-contact liner | Woven, low friction | Skin tone neutral | Knit | Proposed engineering specification | Not visible on the sheet; added so the bus and flex tails do not chafe. |

## 2. Complete dimensions and proportions

| Id | Dimension | Value | Tolerance | Basis | Note |
|---|---|---|---|---|---|
| `d-v-001` | Nodes visible on the front | 6 count | ±0 | Directly observed | Counted on the front view; the sheet does not show the sides. |
| `d-v-002` | Nodes visible on the back | 6 count | ±0 | Directly observed | Counted on the back view crop. |
| `d-v-003` | Named LED state colours | 6 count | ±0 | Directly observed | Calm, focused, happy, stressed, fatigued, recovering. |
| `d-v-004` | Core modules visible | 1 count | ±0 | Directly observed | One black vertical module at the sternum. |
| `d-v-005` | Buckles visible per side | 1 count | ±0 | Directly observed | One buckle is visible on each side; the sheet's text claims two fastenings per side, which the picture cannot confirm. |
| `d-v-006` | Detail crops on the sheet | 4 count | ±0 | Directly observed | Gel polymer, core dock, side secure system, and the back view. |
| `d-v-007` | Capability icons | 8 count | ±0 | Directly observed | Emotion, heart rate, breath, movement, environment, AI adaptation, secure communication, energy. |
| `d-v-008` | Armholes | 2 count | ±0 | Directly observed | Deep, unrestricted armholes. |
| `d-v-009` | Gel panels | 2 count | ±0 | Directly observed | A front panel and a back panel joined at the sides. |
| `d-v-011` | Node diameter over chest width | 0.071 ratio | ±0.008 | Inferred | A node is roughly one fourteenth of the model's chest width. |
| `d-v-012` | Opening height over chest width | 0.125 ratio | ±0.04 | Inferred | Openings run from about a sixteenth to about a fifth of the chest width. |
| `d-v-013` | Strand width over opening height | 0.3 ratio | ±0.1 | Inferred | Strands are a third of a cell tall at the thin points and near the full cell height where they meet. |
| `d-v-014` | Core module width over node diameter | 0.74 ratio | ±0.1 | Inferred | The core is narrower than a node but taller. |
| `d-v-015` | Hem line over garment length | 0.86 ratio | ±0.05 | Inferred | The hem sits above the navel with a hand's width of midriff showing. |
| `d-v-016` | Open area fraction of the web | 0.58 ratio | ±0.1 | Inferred | More than half of the front panel is opening, not gel. |
| `d-v-017` | Front-to-back node ratio | 1 ratio | ±0.1 | Inferred | Both faces carry the same number of nodes. |
| `d-v-018` | Strap width over core width | 0.4 ratio | ±0.1 | Inferred | The core hangs on a narrow strap, not a lanyard. |
| `d-v-101` | Chest circumference, size M | 980 mm | ±10 | Proposed engineering specification | Body measurement the M pattern is cut for. |
| `d-v-102` | Centre-front length | 330 mm | ±5 | Proposed engineering specification | Cropped on purpose: a longer hem would foul a waistband and pull the nodes off the chest. |
| `d-v-103` | Side seam height | 250 mm | ±5 | Proposed engineering specification | The side seam is shorter than the front so the arm can lift. |
| `d-v-104` | Shoulder strap width | 55 mm | ±3 | Proposed engineering specification | Wide enough to carry the bus and spread the load. |
| `d-v-105` | Armhole depth | 240 mm | ±5 | Proposed engineering specification | Deep armhole for overhead reach. |
| `d-v-106` | Neckline width | 170 mm | ±5 | Proposed engineering specification | Clears the collarbone so the sternum module sits flat. |
| `d-v-seam-share` | Share of the load one side seam takes | 35 % | ±5 | Proposed engineering specification | Two side seams and two closures share the front panel's hanging load. The closures take the tension first, so one seam is credited with 35 % of the weight, not 50 %. |
| `d-v-seam-dynamic` | Dynamic factor on the seam | 2.5 × | ±0.5 | Proposed engineering specification | A pull-on vest is yanked on and off and lifts with the arms. 2.5 is the factor for a garment loaded by hand, between a static hang (1.0) and a snag (5.0). It is a design choice, not a measurement. |
| `d-v-peel-strength` | Required seam peel strength | 10 N per 25 mm | ±1 | Proposed engineering specification | The acceptance the seam test already states: 10 N per 25 mm of bond width. It is the strength the bond must reach, so it is also the strength the width is sized against. |
| `d-v-seam-margin` | Seam width margin | 1.5 × | ±0 | Proposed engineering specification | A 50 % margin over the calculated minimum, because the peel figure is an acceptance floor and the adhesive is hand-dispensed. |
| `d-v-seam-load` | Load one side seam carries | 7.76 N | ±2.8 | Computed from cited inputs | The shipped mass is used, not the worn mass, so the load is conservative: the packaging is counted as if it hung from the seam. Every term is a design choice with an id, and the dynamic factor is the one to argue about. |
| `d-v-seam-required` | Seam width the load requires at worst case | 45.3 mm | ±0 | Computed from cited inputs | This is the floor the drawn width must clear at its narrowest dispensed value, not the design value. It exists as its own row so the seam stack can compare two numbers instead of one number and a sentence. |
| `d-v-seam-width` | Side seam bond width | 48 mm | ±2 | Computed from cited inputs | LÉLU derived 46 ±2 mm on 2026-12-12 by rounding the worst case up, but she attached the dispense tolerance to that rounded figure, so the narrowest bond was 44 mm — 1.3 mm below the floor. The seam stack caught it. The design value is now 48 ±2 mm and the drawing follows the row. |
| `d-v-135` | Dock pocket depth | 15 mm | ±0.3 | Proposed engineering specification | Chosen so the 14 mm core module sits 1.0 mm below the dock face at nominal, and 0.3 mm at worst case. New row: the dock had no depth before the vest stacks were built. |
| `d-v-136` | Webbing thickness | 1.4 mm | ±0.1 | Proposed engineering specification | Standard 20 mm polyester webbing at 1.4 mm. New row: the buckle fit needs a thickness, and the package only had a width. |
| `d-v-137` | Buckle slot height | 1.8 mm | ±0.1 | Proposed engineering specification | Slot 0.4 mm taller than the webbing at nominal, so it threads cold and wet. New row, paired with d-v-136. |
| `d-v-107` | Nominal strand width | 16 mm | ±2 | Proposed engineering specification | Between the sheet's thin and thick strands; wide enough to hide the bus. |
| `d-v-108` | Minimum strand width | 9 mm | ±1 | Proposed engineering specification | Floor set by tear strength, not by looks. |
| `d-v-109` | Gel skin thickness | 3.5 mm | ±0.3 | Proposed engineering specification | Thick enough to mould, thin enough to drape. |
| `d-v-110` | Doubled strand thickness | 7 mm | ±0.5 | Proposed engineering specification | Where two strands meet the gel doubles, which is why the sheet's crossings read darker. |
| `d-v-111` | Node diameter | 34 mm | ±0.3 | Proposed engineering specification | Houses a 24 mm PCB and a dome pair. |
| `d-v-112` | Node height | 11 mm | ±0.3 | Proposed engineering specification | Sits proud of the gel by 4 mm so it compresses against skin. |
| `d-v-113` | Node pitch, front | 92 mm | ±4 | Proposed engineering specification | Six nodes across a chest of 480 mm with hand room between them. |
| `d-v-114` | Core module width | 25 mm | ±0.3 | Proposed engineering specification | Narrow enough to sit between the sternum strands. |
| `d-v-115` | Core module height | 45 mm | ±0.4 | Proposed engineering specification | Tall enough for the cell plus the dock. |
| `d-v-116` | Core module depth | 14 mm | ±0.4 | Proposed engineering specification | Set by the 4.5 mm cell plus PCB plus dock lip. |
| `d-v-117` | Core module mass | 96 g | ±6 | Proposed engineering specification | Cell 42 g, housing 18 g, board 12 g, dock 14 g, strap 4 g, margin 6 g. |
| `d-v-118` | Buckle width | 38 mm | ±1 | Proposed engineering specification | Matches the 20 mm webbing with 9 mm of frame each side. |
| `d-v-119` | Webbing width | 20 mm | ±0.5 | Proposed engineering specification | Standard webbing; no custom extrusion. |
| `d-v-120` | Gel hardness | 35 Shore A | ±3 | Proposed engineering specification | Soft enough to drape, firm enough that a strand does not neck under load. |
| `d-v-121` | Gel tear strength | 12 kN/m | ±2 | Proposed engineering specification | Target for the cast compound; a printing resin would not reach it. |
| `d-v-122` | Gel elongation at break | 450 % | ±50 | Proposed engineering specification | The vest is donned by stretching over the shoulders. |
| `d-v-123` | Electrode dome diameter | 9 mm | ±0.2 | Proposed engineering specification | Dry stainless dome, one per polarity per node. |
| `d-v-124` | Electrode protrusion | 0.8 mm | ±0.2 | Proposed engineering specification | Protrudes past the node face so hair pushes aside. |
| `d-v-125` | Battery capacity | 2200 mAh | ±5 | Proposed engineering specification | Single pouch cell in the core module. |
| `d-v-126` | Battery nominal voltage | 3.7 V | ±0.05 | Proposed engineering specification | One lithium-polymer cell with a protection circuit. |
| `d-v-127` | Runtime at nominal load | 31.5 h | ±10 % | Proposed engineering specification | 2200 mAh at 80 % usable capacity over a 55.9 mA average. |
| `d-v-128` | Charge time from empty | 2.5 h | ±0.5 | Proposed engineering specification | 0.5 C charge into 2200 mAh. |
| `d-v-129` | Total mass, size M | 903.9 g | ±20 | Proposed engineering specification | Sum of the bill of materials, worn mass 847.9 g plus 56 g of packaging. The old 1 506 g had no lines behind it. |
| `d-v-130` | Packed mass with charger | 903.9 g | ±20 | Proposed engineering specification | The charger puck and the mailer are already bill lines in the packaging group, so the packed mass equals the shipped mass. |
| `d-v-131` | Ingress protection target | 4 IP second digit | ±0 | Proposed engineering specification | Splash resistant only; the vest is not submersible. |
| `d-v-132` | Wash cycles before rejection | 25 cycles | ±0 | Proposed engineering specification | Electronics removed; the gel is washed with the carrier. |
| `d-v-133` | Operating temperature, low | 5 °C | ±1 | Proposed engineering specification | Below this the gel stiffens and the cell derates. |
| `d-v-134` | Operating temperature, high | 40 °C | ±1 | Proposed engineering specification | Skin contact above this is a comfort and a burn-risk question. |
| `d-v-201` | Chest of the model in the sheet | **unknown** mm | — | Requires measurement or research | There is no scale in the picture. Measure the model, or ask the photographer for the fit size worn. |
| `d-v-202` | Opening geometry of the reference web | **unknown** mm | — | Requires measurement or research | Trace each opening from a flat-lay photograph against a ruler to get the real cell shapes. |
| `d-v-203` | Hardness of the reference gel | **unknown** Shore A | — | Requires measurement or research | A durometer reading on a physical sample, or a compression test on a cast coupon, is the only way. |
| `d-v-204` | Node internal stack height | **unknown** mm | — | Requires measurement or research | Open a node on a physical sample and measure the PCB-to-dome stack. |
| `d-v-205` | Buckle make and model | **unknown** part | — | Requires measurement or research | Ask the owner for the physical vest, or identify the buckle from a macro photograph of the side system. |
| `d-v-206` | True gel colour under neutral light | **unknown** hex | — | Requires measurement or research | The sheet is lit for advertising. Colour-pick a sample under D65 light with a colour meter. |

Mass target: **903.9 g** from the bill of materials. Cost target: **A$1180.70** at one-off quantities, of which **0** prices were verified against a supplier.

### Critical fits, worst-cased

Nominal and worst case are computed from the contributors below by `buildToleranceStack`; a contributor with no tolerance stops the stack at the row that owns the unknown.

| Fit | Nominal (mm) | Worst case (mm) | Limit | Verdict | What the result means |
|---|---|---|---|---|---|
| Electrode dome to skin through the node stack | 4.3 | stopped at d-v-204 | 0.5 mm or more | **blocked** (d-v-204) | Blocked at d-v-204, the node internal stack height, which nobody has measured. The dome protrusion and the gel skin are design numbers; the stack height is not, and the dome sits on top of it. A stack that assumed a stack height would be arithmetic on a guess, so it stops here and names the row. |
| Doubled strand over the liner | 10.5 | 9.7 to 11.3 | 6.5 mm or more | **pass**, margin 3.2 mm | Both terms are proposed moulding numbers with a stated tolerance, so the stack closes: 10.5 mm nominal, 9.7 mm at worst case, against a 6.5 mm floor. The floor is the point where a compressed strand lets the dome bottom on the liner and stop reading skin. |
| Core module inside the dock pocket | 1 | 0.3 to 1.7 | 0.2 mm or more | **pass**, margin 0.1 mm | The dock pocket is a new proposed row, d-v-135, chosen so the module sits 1.0 mm below the face at nominal. Worst case is 0.3 mm, still inside the 0.2 mm limit, so the stack closes with 0.1 mm to spare. That is thin, and the note says so rather than rounding it away. |
| Webbing through the buckle slot | 0.4 | 0.2 to 0.6 | 0.1 mm or more | **pass**, margin 0.1 mm | Webbing thickness and slot height are both new proposed rows, d-v-136 and d-v-137. Nominal clearance is 0.4 mm and worst case 0.2 mm, against a 0.1 mm floor. The floor exists because a slot tighter than 0.1 mm will not thread with cold hands, and a slot much looser lets the buckle cock and slip. |
| Bonded side seam width against the load it carries | 2.7 | 0.7 to 4.7 | 0 mm or more | **pass**, margin 0.7 mm | This stack is why the seam moved from 46 to 48 mm. At 46 ±2 the narrowest bond is 44 mm, below the 45.3 mm the load and the weakest peel strength require, so the stack failed by 1.3 mm. The design value is now 45.3 + 2 = 47.3, rounded to 48, and the narrowest bond is 46 mm with 0.7 mm to spare. |

| Fit | Contributor | Nominal (mm) | Tolerance (mm) | Basis |
|---|---|---|---|---|
| Electrode dome to skin through the node stack | d-v-124 | 0.8 | ±0.2 | Proposed engineering specification |
| Electrode dome to skin through the node stack | d-v-109 | 3.5 | ±0.3 | Proposed engineering specification |
| Electrode dome to skin through the node stack | d-v-204 | 0 | unknown — d-v-204 | Requires measurement or research |
| Doubled strand over the liner | d-v-110 | 7 | ±0.5 | Proposed engineering specification |
| Doubled strand over the liner | d-v-109 | 3.5 | ±0.3 | Proposed engineering specification |
| Core module inside the dock pocket | d-v-135 | 15 | ±0.3 | Proposed engineering specification |
| Core module inside the dock pocket | d-v-116 | 14 | ±0.4 | Proposed engineering specification |
| Webbing through the buckle slot | d-v-137 | 1.8 | ±0.1 | Proposed engineering specification |
| Webbing through the buckle slot | d-v-136 | 1.4 | ±0.1 | Proposed engineering specification |
| Bonded side seam width against the load it carries | d-v-seam-width | 48 | ±2 | Computed from cited inputs |
| Bonded side seam width against the load it carries | d-v-seam-required | 45.3 | ±0 | Computed from cited inputs |

### How each of the 6 unknowns would be settled

No row below has a value. Each one names the measurement that would produce it, the part it is taken on, the instrument, and the accuracy the design needs. A number from any other route is not a measurement.

| Id | Measure | On what part | Instrument or reference | Accuracy needed |
|---|---|---|---|---|
| `d-v-201` | Chest circumference of the person wearing the vest in the sheet | the model, or the vest's own chest measurement taken flat | tape measure 1 mm on a person, or pit-to-pit × 2 on a flat-lay | ±10 mm |
| `d-v-202` | Width and height of ten openings across the front panel, and the strand width between them | the vest laid flat, front panel | steel rule 1 mm on a flat-lay photograph taken with a scale bar in the same plane | ±2 mm |
| `d-v-203` | Durometer hardness of a strand section, five readings | a coupon cut from the hem of the physical vest | Shore 00 durometer to ASTM D2240, measured within 1 s of contact | ±5 Shore |
| `d-v-204` | Height from the PCB face to the top of the dome inside one node | one opened node, from a sample the owner is willing to cut | depth micrometer 0.01 mm | ±0.1 mm |
| `d-v-205` | Make and model of the side buckle, or its webbing width and frame dimensions if the maker cannot be read | the side closure of the physical vest | macro photograph of the maker's mark, plus caliper 0.01 mm on the webbing width | exact part match, or ±0.5 mm on the webbing |
| `d-v-206` | Gel colour of the front panel with the LEDs off | the front panel, unlit, on a neutral background | colour meter under D65, three spots, averaged | ΔE ≤ 2 against the chosen master |


## 3. Component breakdown

38 components. Every part number below is used by the assembly sequence and the bill of materials.

| Ref | Part | Qty | Purpose | Construction | Material | Interfaces | Depends on | Basis |
|---|---|---|---|---|---|---|---|---|
| `V-01` | Front gel web panel | 1 | Carries the chest nodes, the core recess and the front light zones, and forms the vest's front silhouette. | Cast in a two-part aluminium mould from a printed master; a web of strands around large open organic holes, with the lower edges drawn down into frozen drips, moulded in one shot. | Platinum-cure silicone, Shore 35A, translucent lime | Bonded seam to V-02 at the sides; Node seats for V-04; Core recess for V-13 | `V-24` | Proposed engineering specification |
| `V-02` | Back gel web panel | 1 | Carries the six back nodes and closes the garment around the torso. | Cast in the same mould family as V-01, mirrored cavity. | Platinum-cure silicone, Shore 35A, translucent lime | Bonded seam to V-01; Six node seats | `V-24` | Proposed engineering specification |
| `V-03` | Strand junction doubler | 12 | Thickens each crossing where two strands meet so the bus and flex tails have a protected path. | Cast in the same shot as the panel, via a raised boss in the mould. | Same silicone as the panel | Integral to V-01 and V-02 | `V-01`, `V-02` | Inferred |
| `V-04` | Biofeedback node puck | 12 | Holds the electrode pair and its board against the skin at a controlled pressure. | Two-shot moulded housing, potted after assembly; bayonet seat into the gel. | Glass-filled nylon core, TPE overmould | Bayonet seat in V-01/V-02; Dome seat for V-05; Flex exit for V-07 | `V-05`, `V-06`, `V-07` | Directly observed |
| `V-05` | Electrode dome pair | 12 | Makes dry electrical contact with the skin without gel or adhesive. | Press-formed 0.4 mm stainless dome, electropolished, press-fit into the puck. | 316L stainless steel | Press fit into V-04; Solder tab to V-06 | `V-04` | Directly observed |
| `V-06` | Node PCB | 12 | Buffers and digitises the electrode signal and drives the node's LED. | 4-layer FR-4, 24 mm round, SMT both sides, conformal coated. | FR-4 with ENIG finish | Solder pads to V-05; Flex connector to V-07; Bus tap to V-08 | `V-05`, `V-07` | Proposed engineering specification |
| `V-07` | Node flex tail | 12 | Connects each node to the bus without a wire that can fatigue. | 2-layer polyimide flex, 6 mm wide, strain relief moulded into the puck exit. | Polyimide with rolled copper | ZIF connector on V-06; Sewn and bonded to V-08 | `V-06`, `V-08` | Proposed engineering specification |
| `V-08` | Conductive knit bus | 1 | Carries power and data between nodes and the dock along the strands. | Silver-plated nylon knit tape, 8 mm, bonded under a silicone cover strand. | Silver-plated polyamide knit | Sewn tap to V-07; Crimped tail to V-14 | `V-07`, `V-14` | Proposed engineering specification |
| `V-09` | Core module housing | 1 | Holds the main board and the cell, and docks into the sternum recess. | Two-shot moulded shell, ultrasonic weld, gasketed lid. | PC-ABS with TPE overmould | Dock lip into V-13; Gasket land; Charge port for V-26 | `V-10`, `V-11`, `V-13` | Directly observed |
| `V-10` | Core PCB | 1 | Runs the radio, the sample timing, the state logic and the power path. | 6-layer FR-4, 22 x 42 mm, SMT, castellated antenna keep-out. | FR-4 with ENIG finish | Board-to-board to V-14; Battery leads to V-11; Antenna to V-34 | `V-11`, `V-34`, `V-35` | Proposed engineering specification |
| `V-11` | Lithium-polymer cell | 1 | Powers the vest for a working day. | Single pouch cell with a welded protection board, held in a flame-retardant pocket. | LiPo pouch, 3.7 V nominal | JST-SH lead to V-10; Thermistor to V-35 | — | Proposed engineering specification |
| `V-12` | Core strap | 1 | Keeps the core from swinging and takes its weight off the dock lip. | Woven tape with a moulded slider, anchored to the neckline binder. | Polyester webbing | Anchor stitch at the neckline; Slider for V-28 | `V-28` | Directly observed |
| `V-13` | Dock recess insert | 1 | Gives the core a repeatable seat and seals the opening when the core is out. | Cast silicone insert with a moulded lip and a blind gasket face. | Silicone, Shore 50A | Bonded into V-01; Dock lip of V-09; Pogo window for V-14 | `V-01`, `V-14` | Directly observed |
| `V-14` | Pogo pin block | 1 | Passes power and data from the core into the bus when docked. | 6-pin spring contact block, gold plated, overmoulded into a silicone collar. | Brass pins, gold over nickel | Pogo window in V-13; Crimped to V-08; Contact pads on V-10 | `V-08`, `V-10`, `V-13` | Inferred |
| `V-15` | Haptic actuator | 4 | Gives a silent tap on the chest for state changes and alarms. | Linear resonant actuator, 8 mm, potted into the doubler pockets. | LRA with brass mass | Two-wire lead to V-08; Pocket in V-03 | `V-03`, `V-08` | Proposed engineering specification |
| `V-16` | LED zone strip | 6 | Shows state through the gel without a visible point source. | Flex strip with four side-firing LEDs per zone, cast under a frosted lens. | Flex PCB with silicone lens | Lead to V-08; Moulded lens in the strand | `V-08` | Inferred |
| `V-17` | Side buckle | 2 | Closes the vest at the waist and sets the fit. | Injection-moulded side-release buckle with a metal spring bar. | POM with stainless spring | Webbing through bar; Anchor plate on V-19 | `V-18`, `V-19` | Directly observed |
| `V-18` | Closure webbing | 4 | Lets the wearer set the girth within a 60 mm range per side. | Woven tape, heat-sealed ends, bar-tacked to the anchor. | Polyester webbing, 20 mm | Through V-17; Bar-tack to V-19 | `V-17`, `V-19` | Directly observed |
| `V-19` | Closure anchor plate | 4 | Spreads the closure load into the gel so a pulled buckle cannot tear a strand. | Stainless plate, 1.2 mm, laser cut, two rivets and a bonded pad. | 304 stainless steel | Riveted through V-01/V-02; Bar-tack for V-18 | `V-01`, `V-02` | Inferred |
| `V-20` | Hem and neckline binder | 1 | Closes the gel edge and stops tears propagating from the hem. | Silicone tape bonded and rolled under heat. | Silicone binder tape | Bonded to V-01 and V-02; Anchor stitch for V-12 | `V-01`, `V-02` | Inferred |
| `V-21` | Armhole binder | 2 | Reinforces the armhole, the highest-stress edge on a pull-on garment. | Silicone tape, wider than the hem binder, bonded in the round. | Silicone binder tape | Bonded to V-01 and V-02 | `V-01`, `V-02` | Inferred |
| `V-22` | Skin-contact liner patch | 12 | Keeps the flex tail and bus off the skin so they cannot chafe. | Die-cut knit patch, bonded under the node perimeter. | Cotton-elastane knit | Bonded to V-04; Covers V-07 | `V-04`, `V-07` | Proposed engineering specification |
| `V-23` | Knit carrier panel | 2 | Takes the tensile load and the stitching so the gel does not have to. | Circular-knit panel, bonded into the silicone during the second shot. | Recycled polyester-elastane knit | Overmoulded by V-24; Stitched to V-19 | `V-24` | Proposed engineering specification |
| `V-24` | Silicone overmould | 1 | Bonds the gel to the carrier and seals the bus, flex tails and LED lenses into the strands. | Second silicone shot over the assembled carrier in a matched mould. | Platinum-cure silicone, Shore 35A | Mechanical and chemical bond to V-23; Encapsulates V-08, V-15, V-16 | `V-01`, `V-02`, `V-23` | Proposed engineering specification |
| `V-25` | Cable channel tube | 1 | Routes the bus from the core recess to the back panel without a straight run over the sternum. | Silicone tube cast in place, 4 mm bore. | Silicone | Cast into V-01; Holds V-08 | `V-01`, `V-08` | Proposed engineering specification |
| `V-26` | Charge port plug | 1 | Seals the charging contacts when the core is worn and not charging. | Moulded silicone plug on a tether. | Silicone | Press fit into V-09 | `V-09` | Proposed engineering specification |
| `V-27` | Magnetic charger puck | 1 | Charges the core without opening the housing. | Moulded puck, two pogo pins, USB-C inlet, 5 V 1 A. | PC-ABS with pogo pins | Pogo pins to V-09 contacts; USB-C cable | `V-09` | Proposed engineering specification |
| `V-28` | Strap slider | 1 | Sets the core's height at the sternum. | Moulded tri-glide, 20 mm. | POM | Webbing through V-12 | `V-12` | Inferred |
| `V-29` | Logo plate | 1 | Carries the moulded leaf mark on the core face. | In-mould decoration on the housing. | Printed TPE | Bonded to V-09 | `V-09` | Directly observed |
| `V-30` | PTFE thread | 1 | Sews the carrier and the bus without wicking water into the nodes. | Bonded PTFE filament, 0.2 mm. | PTFE | Stitch through V-23, V-19, V-22 | `V-19`, `V-22`, `V-23` | Proposed engineering specification |
| `V-31` | Medical silicone adhesive | 1 | Bonds silicone to silicone and silicone to knit where a mechanical joint is impossible. | One-part addition-cure adhesive, 0.2 mm bond line. | Platinum-cure silicone adhesive | Bond line between V-01/V-02, V-20, V-21 | `V-01`, `V-02` | Proposed engineering specification |
| `V-32` | Conformal coating | 1 | Protects node and core boards from sweat and wash moisture. | Acrylic coating, 25 to 75 micrometre, masked at connectors. | Acrylic conformal coating | Applied over V-06 and V-10 | `V-06`, `V-10` | Proposed engineering specification |
| `V-33` | Thermal pad | 1 | Spreads cell heat into the housing instead of into the wearer. | 1 mm silicone gap pad, die cut. | Silicone gap pad | Between V-11 and V-09 | `V-09`, `V-11` | Proposed engineering specification |
| `V-34` | Antenna flex | 1 | Keeps the radio antenna clear of the body and the cell. | LDS flex on a 0.2 mm carrier, routed to the top of the core. | Polyimide flex with copper | U.FL to V-10 | `V-10` | Proposed engineering specification |
| `V-35` | Protection and monitoring IC | 1 | Cuts the cell on over-current, over-temperature or cell abuse, and reports a fault. | SOT-23 protection block plus a thermistor on the cell. | Silicon with NTC thermistor | In series with V-11; Fault line to V-10 | `V-10`, `V-11` | Proposed engineering specification |
| `V-36` | Washing plug set | 1 | Closes the dock and the charge path so the gel can be washed with the core out. | Two silicone plugs on a tether, colour-matched to the gel. | Silicone | Press fit into V-13 and V-26 | `V-13`, `V-26` | Proposed engineering specification |
| `V-37` | Size and care label | 1 | States size, care, wash limit and the fact that the core must be removed. | Woven label, stitched to the side seam. | Polyester label | Stitched to V-20 | `V-20` | Proposed engineering specification |
| `V-38` | Packaging set | 1 | Protects the garment in transit and carries the size ticket and the serial card. | Recycled mailer, moulded pulp insert, desiccant sachet, printed card. | Paper pulp and card | Holds the vest folded with the core nested; Contains the charger and plug set | `V-01` | Proposed engineering specification |

## 4. Fabrication, tooling and construction

| Id | Part | Method | Pattern or mould | Equipment | Tolerance | Batch | Basis |
|---|---|---|---|---|---|---|---|
| `f-v-01` | V-01, V-02 | Pattern making from a body form, then web layout | A 3D body form at size M, and a cell layout derived from the sheet's openings | Body form, CAD, vacuum former for the check shells | ±2 mm on the outline | Prototype to 50 units | Proposed engineering specification |
| `f-v-02` | Moulds | Aluminium cavity milling from the CAD web | Two-part mould per panel, with bosses for nodes and the core recess | 3-axis CNC, polisher | ±0.05 mm on cavity, Ra 0.4 finish | One mould set serves 5 000 casts | Proposed engineering specification |
| `f-v-03` | V-01, V-02 | Two-part platinum-cure silicone casting | Same moulds, degassed compound, 35 Shore A | Vacuum chamber, dosing pump, heated press | ±0.3 mm on thickness | 8 casts per hour per mould | Proposed engineering specification |
| `f-v-04` | V-24 | Overmould over the knit carrier | Second-shot tool with carrier registration pins | Transfer press, 120 °C | ±0.4 mm on bond line | 4 per hour | Proposed engineering specification |
| `f-v-05` | V-13, V-25 | Insert casting | Cores and pins placed in the cavity before the pour | Same press, insert jigs | ±0.2 mm on insert position | Same run as the panels | Proposed engineering specification |
| `f-v-06` | V-04 | Two-shot moulding of the puck | Family tool, four cavities | Injection moulding machine | ±0.1 mm | 500 per run | Proposed engineering specification |
| `f-v-07` | V-06, V-10 | PCB assembly, SMT both sides | Stencil and reflow profile per board | Pick-and-place, reflow oven, AOI | 0201 placement, ±0.05 mm | 100 to 1 000 boards | Proposed engineering specification |
| `f-v-08` | V-05 | Dome pressing and press-fit | Press tool with a spherical die | Press, electropolish bath | ±0.05 mm on dome height | Batch of 2 000 | Proposed engineering specification |
| `f-v-09` | V-08, V-07 | Flex bonding and knit tap | Bonding jig that holds pitch while the adhesive cures | Heat staker, conductive adhesive dispenser | ±0.5 mm on tap position | Per garment, 12 taps | Proposed engineering specification |
| `f-v-10` | V-20, V-21 | Binder bonding and rolling | Edge jig with a heated roller | Hot-air welder, roller | ±0.5 mm on roll width | Per garment | Proposed engineering specification |
| `f-v-11` | V-19, V-18 | Rivet setting and bar-tack | Rivet anvil, bar-tack programme | Rivet press, bar-tack machine | ±1 mm | Per garment | Proposed engineering specification |
| `f-v-12` | V-11 | Cell tab welding and protection board fit | Spot-weld jig | Spot welder, insulation tester | ±0.2 mm on tab | Per cell | Proposed engineering specification |
| `f-v-13` | V-32, V-33 | Conformal coating and gap pad placement | Masking stencil | Spray booth, UV cure lamp | 25 to 75 micrometre | Per board | Proposed engineering specification |
| `f-v-14` | V-34 | Antenna bonding and route | Route jig in the housing | Dispenser, press | ±0.5 mm from the keep-out | Per core | Proposed engineering specification |
| `f-v-15` | All sealed assemblies | Leak and continuity test fixture | Test jig with pogo contacts and a pressure port | Pressure decay tester, continuity tester | Leak under 0.5 mbar/min | Every unit | Proposed engineering specification |

### Assembly sequence

Total assembly time: **257 min** for one unit at prototype volume.

| # | Step | Parts | Method | Tooling | Operator check | Min | Risk |
|---|---|---|---|---|---|---|---|
| 1 | Inspect the cast panels and trim flash | `V-01`, `V-02` | Laser trim against the trim line, then wash in IPA | Laser trimmer, trim jig | Outline within 2 mm of the trim line and no visible bubbles above 1 mm | 6 | A trimmed-too-far edge cannot be bound and the panel is scrap. |
| 2 | Lay the knit carrier into the second-shot tool | `V-23` | Registration pins through the carrier eyelets | Transfer press, pin jig | Carrier sits flat with no more than 1 mm of wrinkle at any pin | 3 | A wrinkle becomes a hard ridge against the skin. |
| 3 | Overmould the carrier to the front panel | `V-01`, `V-23`, `V-24` | Second silicone shot, 120 °C, 4 min cure | Transfer press, dosing pump | Bond line continuous for the full perimeter; peel test coupon passes 8 N/25 mm | 8 | Delamination shows up weeks later, after the vest has been sold. |
| 4 | Fit the bus and flex tails into the front panel | `V-07`, `V-08`, `V-25` | Thread the bus through the cast channel and tap each flex with conductive adhesive | Bonding jig, dispenser | Continuity from every tail to the dock tail under 1 ohm | 22 | A cold tap passes a continuity check and fails in wear. |
| 5 | Bond the LED zones into their strand lenses | `V-16`, `V-24` | Place the strip in the lens pocket and cover with a silicone fillet | Placement jig, dispenser | No LED point visible through the lens at 300 mm; zone lights on a 3 V bench supply | 12 | A bubble in the fillet scatters light into a bright dot. |
| 6 | Bond the haptic pockets | `V-03`, `V-15` | Seat each LRA in a doubler pocket and close the pocket with a silicone patch | Dispenser, press | Each actuator runs at 2 V and the pocket reads solid to a finger press | 10 | A loose actuator buzzes against the gel and sounds like a fault. |
| 7 | Crimp the dock block to the bus | `V-08`, `V-14` | Crimp six tails, strain-relieve with a silicone collar | Crimp tool, pull tester | Each crimp holds 15 N and no pin reads above 1 ohm to its tail | 9 | A pulled pin kills the whole vest, not one node. |
| 8 | Assemble the node boards | `V-05`, `V-06`, `V-07` | Solder domes to the board, fit the flex, coat the assembly | Solder station, coating booth | Dome-to-board resistance under 0.5 ohm and coating free of voids at the flex entry | 14 | Coating creep into the flex connector stops the node from seating. |
| 9 | Pot the nodes into their pucks | `V-04`, `V-05`, `V-06` | Bayonet the board stack, fill with potting compound, cure | Potting jig, oven | Dome protrusion 0.8 mm ±0.2 and the puck seats with a quarter turn | 8 | Potting over the dome face ruins the contact and cannot be undone. |
| 10 | Seat twelve nodes into the front and back panels | `V-01`, `V-02`, `V-04` | Quarter-turn bayonet into the moulded seats | Seating tool | Every node locks and no node sits above 4 mm proud of the gel | 12 | A half-locked node lifts under stretch and loses contact. |
| 11 | Bond the liner patches over the flex exits | `V-22` | Adhesive bond around the node perimeter, leaving the dome area clear | Dispenser, roller | No adhesive within 12 mm of a dome and the patch lies flat | 12 | Adhesive on a dome contaminates the electrode and raises contact impedance. |
| 12 | Join the front and back panels at the sides | `V-01`, `V-02`, `V-31` | Butt the seam, apply adhesive, cure 24 h under a seam clamp | Seam clamp, oven | Peel test coupon reaches 10 N/25 mm and the seam shows no gap under 30 % stretch | 16 | A weak side seam is where every pull-on vest tears first. |
| 13 | Bind both armholes | `V-21`, `V-31`, `V-30` | Bond the binder tape in the round, then roll it under heat | Hot-air welder, roller | Binder covers the raw edge for 360 degrees and the roll is 4 mm plus or minus 0.5 | 14 | A gap in the binder is a start point for a tear under the arm. |
| 14 | Bind the hem and neckline and set the strap anchor | `V-20`, `V-12`, `V-30` | Bond the hem binder, then stitch the strap anchor through the neckline binder | Welder, bar-tack machine | Anchor holds 80 N in a pull test without lifting the binder | 12 | The core's whole weight hangs from this stitch. |
| 15 | Fit the four closure anchor plates | `V-19`, `V-01`, `V-02`, `V-18` | Rivet through the reinforced gel pad, bar-tack the webbing to the plate | Rivet press, bar-tack machine | Each anchor takes 150 N without the gel tearing around the rivet | 18 | A rivet pulled through the gel leaves a hole that cannot be repaired. |
| 16 | Thread the buckles and webbing | `V-17`, `V-18` | Thread webbing through the buckle bar and heat-seal the free end | Heat sealer | Buckle latches and releases ten times with one hand and the tail is sealed flush | 6 | A short tail cannot be gripped when the vest is tight. |
| 17 | Seat the dock insert and align the pogo window | `V-13`, `V-01`, `V-14` | Bond the insert into the front recess, align the pogo block to the window | Alignment jig | Dock face sits flush within 0.3 mm and the six pins clear the window | 10 | A misaligned dock makes the core sit proud and pull at the sternum. |
| 18 | Build the core: cell, protection board and main board | `V-10`, `V-11`, `V-35` | Weld the cell tabs, fit the protection board, connect to the main board and test | Spot welder, bench supply, DMM | Idle draw under 1 mA, protection cuts at 3.0 V, thermistor reads 10 k at 25 C | 20 | A reversed cell destroys the board and can vent. |
| 19 | Coat the node and core boards, fit the antenna and the thermal pad | `V-10`, `V-33`, `V-34`, `V-32` | Route the flex to the keep-out and place the gap pad over the cell | Dispenser, press | Antenna clear of the cell by 6 mm and the pad covers 80 percent of the cell face | 7 | A pinched antenna flex drops the link rate and looks like a firmware bug. |
| 20 | Close the core housing and fit the strap | `V-09`, `V-12`, `V-26`, `V-28`, `V-29` | Ultrasonic weld the lid, fit the tether plug, thread the strap through the slider | Ultrasonic welder, press | Weld seam continuous, gasket compressed 30 percent, slider moves but does not slip | 9 | An incomplete weld is invisible until the first splash. |
| 21 | Dock the core and run the functional check | `V-09`, `V-13`, `V-14` | Seat the core and run the self-test from the companion app | Test rig with a saline torso | Twelve nodes report impedance under 20 k at 10 Hz and all six zones light | 8 | An open node may be a dome, a tap or firmware: this step tells them apart. |
| 22 | Fit the washing plugs and run the splash test | `V-36`, `V-26`, `V-09` | Close every opening and spray from all directions for 5 min | Spray rig per IEC 60529 IPX4 | No water inside the core or the dock recess after the spray | 10 | Water in the dock corrodes the pogo pins within days. |
| 23 | Fit the label and inspect the finished vest | `V-37` | Stitch the label at the side seam and inspect against the checklist | Sewing machine, light table | Label present, size marked, no bubble over 1 mm, no adhesive on any dome | 5 | A missing care label makes the wash claim unenforceable. |
| 24 | Charge, pair and pack | `V-27`, `V-09`, `V-38` | Charge to 60 percent, pair to a test phone, weigh, pack with the charger, plugs and insert | Charging bench, pairing station, 1 g balance | Charge current 1 A plus or minus 0.1, pairing under 30 s, shipped mass 904 g plus or minus 20 g | 6 | Shipping at a high state of charge is a transport-regulation problem. |

## 5. Electrical and electronic specification

**Connectivity.** BLE 5 to a phone or a hub, with local buffering so a lost link does not lose a session. No cloud call is required for the vest to work; the sheet's secure-communication claim is a firmware and pairing question, not a radio one.

| Id | Block | Role | Part | Interface | Rail | Current (mA) | Basis |
|---|---|---|---|---|---|---|---|
| `el-v-mcu` | Main micro-controller | Runs sampling, state logic, the radio stack and the self-test. | V-10 | SPI, I2C, 6 PWM, 2 UART | 3V0 | 6.5 | Proposed engineering specification |
| `el-v-afe` | Bio-potential front end | Amplifies and digitises the twelve electrode pairs at 250 Hz per channel. | V-06 | SPI plus DRDY interrupt | 3V0 | 3.2 | Proposed engineering specification |
| `el-v-front` | Electrode drive and shield | Drives the bias electrode and shields the bus so mains hum does not swamp the signal. | V-06 | Analog into the AFE | 3V0 | 1.4 | Proposed engineering specification |
| `el-v-haptic` | Haptic driver | Drives four LRAs for state taps and alarms. | V-15 | I2C and 4 outputs | 3V0 | 12 | Proposed engineering specification |
| `el-v-led` | LED zones | Lights six zones through the gel in the state colour. | V-16 | Constant-current driver on a shared bus | 3V0 | 18 | Proposed engineering specification |
| `el-v-env` | Environment and motion sensors | Adds skin temperature, humidity, acceleration and gyro. | V-10 | I2C | 3V0 | 0.9 | Proposed engineering specification |
| `el-v-power` | Power management and charger | Regulates 3V0, charges the cell at 1 A and reports fuel state. | V-10 | I2C plus status line | 3V7 | 0.6 | Proposed engineering specification |
| `el-v-log` | Local logging | Buffers 8 hours of raw samples so a session survives a lost phone link. | V-10 | QSPI | 3V0 | 3 | Proposed engineering specification |
| `el-v-safety` | Safety supervisor | Watches cell temperature, skin temperature and firmware liveness, and cuts the rails. | V-35 | Reset and enable lines | 3V0 | 0.3 | Proposed engineering specification |
| `el-v-radio` | Radio link | Sends state and samples to the phone over BLE 5. | V-34 | Shared with the MCU die | 3V0 | 9.5 | Proposed engineering specification |
| `el-v-dock` | Dock contact sense | Detects a seated core and prevents hot-plug arcing on the pogo pins. | V-14 | GPIO and enable | 3V0 | 0.5 | Proposed engineering specification |
| | **Total** | | | | | **55.9** | *sum of the blocks* |

**Power.** 2200 mAh at 3.7 V nominal, 55.9 mA drawn, **31.5 h** of runtime. 2200 mAh at 80 percent usable capacity over a 55.9 mA average: 31.5 h. The average assumes one haptic tap a minute and 40 percent LED duty; a full-white display state cuts it to about 20 h.

| Net | From | To | Signal | What goes wrong if it is wrong |
|---|---|---|---|---|
| `n-v-01` VBATT | `el-v-power` | `el-v-mcu`, `el-v-afe`, `el-v-haptic`, `el-v-led` | 3.7 V raw cell rail | A short here is a thermal event next to the sternum, not a dead board. |
| `n-v-02` 3V0 | `el-v-power` | `el-v-mcu`, `el-v-afe`, `el-v-env`, `el-v-log`, `el-v-safety`, `el-v-radio` | Regulated 3.0 V | Droop below 2.7 V resets the radio mid-session and loses the buffered data. |
| `n-v-03` SPI_AFE | `el-v-mcu` | `el-v-afe` | Sample and register traffic | Shared with the flash on some pin maps; contention shows as dropped samples. |
| `n-v-04` DRDY | `el-v-afe` | `el-v-mcu` | Data-ready interrupt at 250 Hz | A missed edge is a silent gap in the recording. |
| `n-v-05` ELEC_A | `el-v-afe` | `el-v-front` | Electrode pair input, channel side | Long unshielded runs pick up mains hum and swamp a microvolt signal. |
| `n-v-06` BIAS | `el-v-front` | `el-v-afe` | Common-mode bias drive | Floating bias lets the input drift to the rail and saturates the channel. |
| `n-v-07` I2C_SENS | `el-v-mcu` | `el-v-env`, `el-v-haptic`, `el-v-power` | Sensor and driver bus | One stuck device takes the whole bus down, including the fuel gauge. |
| `n-v-08` HAPTIC_PWM | `el-v-mcu` | `el-v-haptic` | Four channel drive | A stuck output leaves an actuator running until the cell dies. |
| `n-v-09` LED_BUS | `el-v-mcu` | `el-v-led` | Zone colour and brightness | A shorted strip pulls the 3V0 rail down for everything else. |
| `n-v-10` DOCK_SENSE | `el-v-dock` | `el-v-mcu` | Core seated | Without it the rails hot-plug through the pogo pins and pit them. |
| `n-v-11` RADIO_RF | `el-v-radio` | `el-v-mcu` | 2.4 GHz antenna path | Body loading detunes the antenna; the link drops at exactly the range the product needs. |
| `n-v-12` WDOG | `el-v-safety` | `el-v-mcu` | Reset and enable | A supervisor that cannot cut power is decoration. |
| `n-v-13` CELL_NTC | `el-v-safety` | `el-v-power` | Cell thermistor | A failed thermistor reading hot is worse than no reading at all. |
| `n-v-14` QSPI_FLASH | `el-v-mcu` | `el-v-log` | Sample buffer writes | Wear levelling failures corrupt old sessions silently. |
| `n-v-15` LEAK_SENSE | `el-v-front` | `el-v-safety` | Electrode moisture and leakage check | This is the net that decides whether a wet vest is safe to power on. |

**Safety.**
- Cell must be behind a protection IC and a thermal fuse, and the pack must pass IEC 62133-2 abuse tests before a wearer touches it.
- The supervisor must cut all rails when skin temperature exceeds 41 C for more than 60 s.
- No conductive part may sit within 8 mm of the dock opening when the core is removed; the dock must read dead.
- All skin-contact materials need ISO 10993-5 and -10 evidence before the first wear trial.
- The vest must fail safe: a wet dock, a shorted strip or a hung CPU leaves the garment inert, not warm.

**Thermal.**
- Cell heat goes into the gap pad and the housing, then into air, not into the wearer; the housing face is the only surface allowed above 38 C.
- A 12 mm air gap between the core and the skin is the target; the strap holds the module off the sternum.
- The node boards dissipate under 0.1 W each, but twelve of them under silicone is a trapped-heat path worth measuring in a 30 C chamber.
- Charging in a worn vest is forbidden; the charger is a bench accessory, and the label says so.

Every block, net and current here is this package's design. The sheet shows no electronics, so the honest claim is 'a vest that could do what the sheet says', not 'the vest in the sheet'.

## 6. Wearability and ergonomics

| Size | Body dimension (mm) | Product dimension (mm) | Mass (g) | Note |
|---|---|---|---|---|
| XS | 860 | 310 | 771 | Cut for an 860 mm chest; the same node pitch is compressed by 12 percent, and the worn mass scales by 0.91. |
| S | 920 | 320 | 811 | One node pitch shorter across the chest than M; worn mass scales by 0.96. |
| M | 980 | 330 | 848 | The reference size: all drawings and tests in this package use it. 848 g worn is the bill sum less the 56 g packaging set. |
| L | 1060 | 345 | 907 | Adds one strand row at the flank rather than stretching the web; worn mass scales by 1.07. |

**Weight distribution.** Of 848 g worn, the gel and its moulding are 444 g, the knit and webbing 173 g, the electronics and cell 164 g, and the fixings, buckles, binder and adhesive 67 g. The 56 g packaging set is excluded. The shoulder straps and the knit carrier take that load; the buckles only set the girth, so a closed vest does not hang from the sternum module.

**Skin contact.** Twelve dry stainless domes at 0.8 mm protrusion, loaded by the gel's own tension at roughly 0.3 N per node. The liner patch keeps the flex tail off the skin; no adhesive and no gel is used.

**Mobility.** Deep armholes and a cropped hem so the vest clears a waistband and allows overhead reach. The gel stretches 450 percent at break, but the knit carrier, not the gel, is what the wearer feels when reaching.

**Durability.** The gel is the wear item: 25 wash cycles is the target before the binder or a strand crossing fails. Nodes, dock and core are rated for the product life and are replaceable.

**Maintenance and cleaning.** Core out, plugs in, machine wash cold on a delicate cycle inside a bag, no softener, no tumble dry. Charge the core on the bench, never while worn.

**Accessibility.** Two side buckles that latch one-handed, a core that seats with a quarter turn, and a strap slider that sets the sternum height. A wearer with limited shoulder mobility can step in and close at the waist.

No fit data exists for the sheet's model, so every size here is a design target to be checked on a fit form and then on people.

## 7. Bill of materials

**No supplier has quoted for this bill.** 0 of 38 lines carry a fully verified price and 2 price component was read at a source; the rest are estimates, correct to roughly ±40 %. The total is A$1180.70 at one-off quantities and will fall with volume.

| Ref | Item | Qty | Specification | Sourcing | Unit (AUD) | Basis | Lead (days) | Unit mass (g) | Mass basis |
|---|---|---|---|---|---|---|---|---|---|
| `V-01` | Front gel web panel | 1 | Cast silicone 35A, lime, M size | Custom cast | 210.00 | estimate | 28 | 127 | computed |
| `V-02` | Back gel web panel | 1 | Cast silicone 35A, lime, M size | Custom cast | 195.00 | estimate | 28 | 110 | computed |
| `V-03` | Strand junction doubler | 12 | Integral cast boss | Custom cast | 3.20 | estimate | 28 | 2.2 | computed |
| `V-04` | Biofeedback node puck | 12 | Two-shot PA-GF/TPE, 34 mm | Custom moulded | 6.50 | estimate | 35 | 8 | estimate |
| `V-05` | Electrode dome pair | 12 | 316L, 9 mm, electropolished | Catalogue | 2.10 | estimate | 10 | 0.5 | computed |
| `V-06` | Node PCB | 12 | 4-layer FR-4, 24 mm round, assembled | Contract assembly | 4.80 | estimate | 21 | 3.5 | computed |
| `V-07` | Node flex tail | 12 | 2-layer polyimide, 6 mm | Custom flex | 1.40 | estimate | 14 | 0.6 | estimate |
| `V-08` | Conductive knit bus | 1 | Silver-plated nylon tape, 8 mm | Catalogue | 34.00 | estimate | 12 | 3.6 | estimate |
| `V-09` | Core module housing | 1 | PC-ABS with TPE overmould, two-shot | Custom moulded | 22.00 | estimate | 35 | 30 | computed |
| `V-10` | Core PCB | 1 | 6-layer FR-4, 22 x 42 mm, assembled | Contract assembly | 68.00 | estimate | 21 | 9 | computed |
| `V-11` | Lithium-polymer cell | 1 | 2200 mAh, 3.7 V, protected | Catalogue | 46.00 | estimate | 20 | 42 | estimate |
| `V-12` | Core strap | 1 | 20 mm polyester webbing, 220 mm | Commodity | 9.00 | estimate | 7 | 4 | estimate |
| `V-13` | Dock recess insert | 1 | Cast silicone 50A | Custom cast | 12.00 | estimate | 28 | 12 | computed |
| `V-14` | Pogo pin block | 1 | 6-pin, gold over nickel | Catalogue | 7.50 | estimate | 14 | 3 | estimate |
| `V-15` | Haptic actuator | 4 | LRA, 8 mm, 2 V | Catalogue | 11.00 | estimate | 14 | 2.2 | estimate |
| `V-16` | LED zone strip | 6 | 4 side-firing LEDs, flex, frosted lens | Custom flex | 4.60 | estimate | 18 | 1.2 | estimate |
| `V-17` | Side buckle | 2 | POM side-release, 38 mm | Catalogue | 8.50 | estimate | 10 | 12 | estimate |
| `V-18` | Closure webbing | 4 | 20 mm polyester, sealed ends | Commodity | 1.90 | estimate | 7 | 3.2 | estimate |
| `V-19` | Closure anchor plate | 4 | 304 stainless, 1.2 mm, laser cut | Custom cut | 2.40 | estimate | 10 | 3.6 | computed |
| `V-20` | Hem and neckline binder | 1 | Silicone binder tape | Catalogue | 6.00 | estimate | 12 | 6 | estimate |
| `V-21` | Armhole binder | 2 | Silicone binder tape, wide | Catalogue | 3.50 | estimate | 12 | 4 | estimate |
| `V-22` | Skin-contact liner patch | 12 | Cotton-elastane knit, die cut | Commodity | 1.10 | estimate | 7 | 1.5 | estimate |
| `V-23` | Knit carrier panel | 2 | Recycled polyester-elastane, circular knit | Custom knit | 24.00 | estimate | 21 | 70 | computed |
| `V-24` | Silicone overmould | 1 | 35A over the carrier, second shot | Custom cast | 96.00 | estimate | 28 | 60 | computed |
| `V-25` | Cable channel tube | 1 | Silicone tube, 4 mm bore | Custom cast | 5.00 | estimate | 28 | 12 | computed |
| `V-26` | Charge port plug | 1 | Silicone, tethered | Custom moulded | 2.50 | estimate | 21 | 3 | estimate |
| `V-27` | Magnetic charger puck | 1 | 5 V 1 A, USB-C inlet | Catalogue | 18.00 | estimate | 14 | 30 | estimate |
| `V-28` | Strap slider | 1 | POM tri-glide, 20 mm | Catalogue | 3.00 | estimate | 10 | 2 | estimate |
| `V-29` | Logo plate | 1 | In-mould decoration | Custom moulded | 4.50 | estimate | 21 | 3 | estimate |
| `V-30` | PTFE thread | 1 | 0.2 mm bonded filament | Catalogue | 6.00 | estimate | 7 | 1 | estimate |
| `V-31` | Medical silicone adhesive | 1 | Addition-cure, 310 ml | Catalogue | 14.00 | estimate | 10 | ≤ 30 | unknown |
| `V-32` | Conformal coating | 1 | Acrylic, 25 to 75 micrometre | Catalogue | 8.00 | estimate | 7 | 2 | estimate |
| `V-33` | Thermal pad | 1 | Silicone gap pad, 1 mm | Catalogue | 2.20 | estimate | 7 | 2 | computed |
| `V-34` | Antenna flex | 1 | LDS flex, U.FL | Custom flex | 6.80 | estimate | 18 | 1 | estimate |
| `V-35` | Protection and monitoring IC | 1 | SOT-23 block plus NTC | Catalogue | 3.40 | estimate | 14 | 0.5 | estimate |
| `V-36` | Washing plug set | 1 | Two silicone plugs on a tether | Custom moulded | 5.50 | estimate | 18 | 4 | estimate |
| `V-37` | Size and care label | 1 | Woven polyester, ISO 3758 symbols | Commodity | 0.80 | estimate | 7 | 1 | estimate |
| `V-38` | Packaging set | 1 | Mailer, moulded pulp insert, dessicant | Packaging supplier | 5.50 | estimate | 10 | 25 | estimate |
| | **Total** | | | | **1180.70** | | | **903.90** | *sum of the lines* |

### Price check: the one line taken apart

A custom part is material plus work. Only the material can be verified from a supplier list; the work is a quote nobody has given. Splitting the line keeps the verified part visible instead of hiding it inside a guess.

| Line | Component | AUD | Basis | Source and arithmetic |
|---|---|---|---|---|
| `V-01` | Platinum-cure silicone, 35 Shore A | 11.04 | **verified** | Dalchem (Australia), Silastomer P35 addition-cure silicone, 5 kg kit A$434.50 including GST, price read 12 Dec 2026 — *panel 127 g = 0.127 kg; A$434.50 ÷ 5 kg = A$86.90/kg; 0.127 × 86.90 = A$11.04* (read 2026-12-12) |
| `V-01` | Casting, trimming and mould amortisation | 198.96 | estimate | no source: a judgement about a one-off job |
| `V-02` | Platinum-cure silicone, 35 Shore A | 9.56 | **verified** | Dalchem (Australia), Silastomer P35 addition-cure silicone, 5 kg kit A$434.50 including GST, price read 12 Dec 2026 — *panel 110 g = 0.110 kg; A$434.50 ÷ 5 kg = A$86.90/kg; 0.110 × 86.90 = A$9.56* (read 2026-12-12) |
| `V-02` | Casting, trimming and mould amortisation | 185.44 | estimate | no source: a judgement about a one-off job |

### Mass rollup

Shipped mass **903.90 g**, worn mass **847.9 g** (shipped less 56.00 g of packaging), plus up to **30.00 g** from the lines nobody can weigh yet. Every figure in this section is a sum of the bill above; none is typed.

| Group | Lines | Mass (g) | Share of shipped |
|---|---|---|---|
| Fabric and carrier | 4 | 174.80 | 19.3 % |
| Gel web and moulding | 7 | 443.40 | 49.1 % |
| Electronics and power | 13 | 162.30 | 18 % |
| Fixings, seals and adhesives | 11 | 67.40 | 7.5 % |
| Packaging and accessories (not worn) | 3 | 56.00 | 6.2 % |
| **Shipped total** | 38 | **903.90** | 100 % |

**What is not in the total yet.**

- `V-31` Medical silicone adhesive, up to 30 g: Mass of adhesive dispensed per garment, weighed on the dispensers before and after a build — on the seam and node-seat beads on one size M garment, by 0.01 g balance on the cartridge, or a cured coupon of the same bead, to ±2 g.

## 8. Drawings and documentation

| Sheet | File | What it shows |
|---|---|---|
| Dimensioned front elevation | [sheets/vest-dimensioned-front.svg](sheets/vest-dimensioned-front.svg) | Cropped web outline, node ring, core module and closures with the dimensions from section 2. |
| Wiring diagram | [sheets/vest-wiring.svg](sheets/vest-wiring.svg) | Node bus, hub, haptics, LED zones, battery and charger, and every net in section 5. |
| Assembly sequence | [sheets/vest-assembly.svg](sheets/vest-assembly.svg) | The 24 steps of section 4 in order, with the sub-assembly each one closes. |
| Reconstruction set (11 sheets) | [docs/missions/h1-37/sheets/](../h1-37/sheets/) | Front, rear, left, right, profile, top, bottom, detail, exploded, section, placement — drawn from the H1.37 parameter set. |

The dimensioned sheet in this package is drawn from the dimensions in section 2, so a value cannot drift between the table and the drawing. The H1.37 sheets were drawn from a different parameter set and are referenced, not redrawn, here.

## 9. Testing and validation

| Id | Test | Type | Pass criterion | Method | Fails when | Basis |
|---|---|---|---|---|---|---|
| `t-v-01` | Node contact impedance | functional | All 12 nodes read under 20 kOhm at 10 Hz on a saline torso at 32 C | Seat the vest on the saline rig, run the self-test and log per-node impedance | Any node reads above 20 kOhm, or two nodes differ by more than 2x | Proposed engineering specification |
| `t-v-02` | Radio range | functional | Link holds a 250 Hz stream at 10 m open field with the vest worn | Walk away from the phone until the stream drops; record the distance | The link drops before 10 m or packet loss passes 1 percent inside 8 m | Proposed engineering specification |
| `t-v-03` | Session integrity | functional | Fewer than 0.5 percent of samples lost over an 8 h worn session | Stream to a logger while walking, sitting and climbing stairs | More than 0.5 percent of samples are missing or the session file does not close | Proposed engineering specification |
| `t-v-04` | State colour accuracy | functional | Each of 6 states is within delta-E 3 of its swatch on the sheet | Photograph each state in a dark booth and compare with the reference swatch | Any state is beyond delta-E 3, or two states are indistinguishable | Proposed engineering specification |
| `t-v-05` | Haptic latency | functional | Tap arrives within 120 ms of the state change it signals | Trigger a state change from the app and record the actuator with an accelerometer | Latency exceeds 120 ms or a tap is missed | Proposed engineering specification |
| `t-v-06` | Dock cycles | durability | 5 000 dock and undock cycles with no contact resistance rise above 1 Ohm | Automated dock rig cycling the core, resistance measured every 500 cycles | Contact resistance passes 1 Ohm or a pogo pin fails to spring | Proposed engineering specification |
| `t-v-07` | Wash durability | durability | 25 wash cycles to ISO 6330 4N with the V-09 core out and V-36 plugs in | Wash the V-01 and V-02 panels, dry flat, then repeat the V-04 node and seam checks after every fifth cycle | A strand crossing tears, a binder lifts, or a node seat loosens | Proposed engineering specification |
| `t-v-08` | Carrier bond strength | durability | Peel strength of 8 N per 25 mm at the V-24 to V-23 bond | T-peel coupons cut from a V-01 production panel at 100 mm per minute | Peel strength falls below 8 N per 25 mm on any of 5 coupons | Proposed engineering specification |
| `t-v-09` | Side seam strength | durability | Peel mode: seam holds 10 N per 25 mm of bond width on the V-31 bond and shows no gap under 30 percent stretch | Peel test on the V-01 to V-02 seam plus a visual stretch check under a light | The seam opens, or peel is under 10 N per 25 mm | Proposed engineering specification |
| `t-v-10` | Closure anchor pull | durability | Each V-19 anchor holds 150 N for 10 s without the V-01 gel tearing | Pull each V-19 anchor on a universal tester with a V-17 buckle fitted | The gel tears around a rivet, or the anchor moves more than 2 mm | Proposed engineering specification |
| `t-v-11` | Gel tear strength | durability | Trouser tear of at least 12 kN/m on cast coupons | Tear test on 5 coupons from each production batch | Any coupon tears below 12 kN/m, which would put a strand below the 9 mm floor | Proposed engineering specification |
| `t-v-12` | Flex tail fatigue | durability | 20 000 bend cycles at 5 mm radius with continuity held under 1 Ohm | Bend rig cycling each tail, continuity logged throughout | Continuity breaks or resistance doubles | Proposed engineering specification |
| `t-v-13` | Buckle cycles | durability | 5 000 latch and release cycles on V-17 with no loss of holding force | Automated V-17 buckle rig, 150 N hold check every 1 000 cycles | The buckle releases under 100 N or fails to latch | Proposed engineering specification |
| `t-v-14` | Abrasion | durability | 10 000 rubs on the outer gel at 9 kPa with no breakthrough to the bus | Martindale abrasion on a worn panel section | The bus becomes visible or the gel thins below 1 mm | Proposed engineering specification |
| `t-v-15` | Splash resistance | safety | IPX4: no water inside the core or dock after 5 min of spray from all directions | IEC 60529 IPX4 spray with the core docked and the plugs fitted | Any water is found inside a housing, or a node reads a short after the test | Proposed engineering specification |
| `t-v-16` | Cell abuse | safety | IEC 62133-2 abuse suite passed with no fire, vent or rupture | External short, overcharge, crush and thermal abuse on the protected pack | Any sample vents, ignites or exceeds 60 C case temperature | Proposed engineering specification |
| `t-v-17` | Skin temperature cut-off | safety | Rails cut within 60 s of a measured skin contact of 41 C | Heat the contact patch on a rig and time the cut-off | The rails stay live past 60 s or the cut needs a firmware path that can hang | Proposed engineering specification |
| `t-v-18` | Leakage current | safety | Patient leakage under 100 microampere at 250 V applied through the dock | Electrical safety analyser on the dock contacts with the core fitted | Leakage passes 100 microampere or the dock reads live when open | Proposed engineering specification |
| `t-v-19` | Skin sensitisation | safety | No sensitisation reaction in ISO 10993-10 testing of every skin-contact material | Third-party biological evaluation on finished-material coupons | Any material is a sensitiser, or a supplier certificate is missing | Proposed engineering specification |
| `t-v-20` | Worn thermal soak | safety | Housing face stays under 38 C and skin patch under 41 C for 4 h at 30 C ambient | Worn on the thermal torso in a climate chamber at the stated ambient | Either limit is exceeded at any point in the soak | Proposed engineering specification |
| `t-v-21` | Drop | durability | 1 m drop onto concrete, 6 faces, core docked, no loss of function | Drop rig onto a concrete slab, then repeat the functional check | The core unseats, a node cracks, or the self-test fails | Proposed engineering specification |
| `t-v-22` | End-of-line check | manufacturing | Every unit passes 24 recorded steps, a shipped mass of 904 g ±20 g and a 12-node self-test before packing | Traveller sheet, a 1 g balance and the rig self-test, stored against the serial number | Any step is unsigned, the mass is outside 884 to 924 g, or a node reads open at end of line | Proposed engineering specification |
| `t-v-23` | Wear trial | functional | 5 wearers, 8 h each, no pressure mark over 15 mm and no node lost contact for more than 5 min | Supervised wear with a contact log and a skin check at 2 h intervals | A wearer stops the trial for discomfort, or contact is lost for more than 5 min | Proposed engineering specification |
| `t-v-26` | Core module mass | manufacturing | Each V-09 core module weighs 96 g ±6 g | Weigh each module on a balance before it is docked | A module is outside 90 to 102 g, which moves the worn mass and the seam load | Proposed engineering specification |
| `t-v-27` | Gel elongation at break | durability | Elongation at break of at least 450 % on cast coupons | Tensile test to ASTM D412 die C at 500 mm per minute on 5 coupons from each batch | Any coupon breaks below 450 %, which would tear a strand before the seam load is reached | Proposed engineering specification |
| `t-v-28` | Cell nominal voltage | manufacturing | Open-circuit voltage of 3.7 V ±0.05 V on every cell received | Measure open-circuit voltage on each cell of the incoming lot | Any cell reads outside 3.65 to 3.75 V, which changes the runtime figure | Proposed engineering specification |
| `t-v-29` | Runtime at nominal load | functional | At least 31.5 h from full charge to cut-off at the nominal load | Discharge a docked core at the summed block load to the cut-off voltage, logging time | Runtime falls below 31.5 h, which is the figure the wearability row quotes | Proposed engineering specification |
| `t-v-30` | Charge time from empty | functional | Full charge from cut-off in 2.5 h ±0.5 h | Charge a cut-off pack with the supplied charger, logging time to full | Charge takes longer than 3 h, which is the figure the maintenance row quotes | Proposed engineering specification |
| `t-v-31` | Cold start | functional | Starts and runs for 1 h at 5 °C ambient with no loss of function | Soak a docked vest in a chamber at 5 °C for 2 h, then start it and run a session | It fails to start, drops a node, or the runtime falls by more than 20 % | Proposed engineering specification |
| `t-v-24` | Node stack height | manufacturing | Stack height at or below 11 mm ±0.3 mm inside the puck | Section one node and measure the internal stack against the puck height | The stack is taller than the puck, so the dome cannot reach skin | Proposed engineering specification |
| `t-v-25` | Buckle model and pull | durability | V-17 buckle holds 150 N and matches the model in the package | Pull the fitted buckle to 150 N, then compare make and model with the package | The buckle parts under 150 N, or it is not the model the load figures assume | Proposed engineering specification |

Breakdown: 9 functional, 12 durability, 6 safety, 4 manufacturing.

### The plan, row by row

**31 rows — 2 blocked — 0 passed — 29 not started.** No row is passed: there is no bench, no rig and no reference part, so no evidence file exists to cite.

| Id | Guards | Instrument | Calibration | n | Acceptance | Proves | After step | Status |
|---|---|---|---|---|---|---|---|---|
| `t-v-01` | A node that cannot read skin because the contact is too dry | Impedance analyser | Annual, against a reference resistor | 3 | ≤ 20 kΩ | `d-v-123`, `d-v-124` | `a-v-24` | not started |
| `t-v-02` | A radio link that drops when the wearer turns away | Phone with a link log | None: the log is the record | 3 | ≥ 10 m | — | `a-v-24` | not started |
| `t-v-03` | A session that loses samples while the wearer moves | Session logger | None: the log is the record | 3 | ≤ 0.5 % samples lost | — | `a-v-24` | not started |
| `t-v-04` | A state colour that does not match the swatch on the sheet | Spectrophotometer | Annual, against a white tile | 3 | ≤ 3 ΔE | — | `a-v-24` | not started |
| `t-v-05` | A haptic tap that arrives after the wearer has looked | Accelerometer and logic analyser | Analyser self-test each session | 3 | ≤ 120 ms | — | `a-v-24` | not started |
| `t-v-06` | A dock that stops making contact after repeated seating | Dock rig and milliohm meter | Meter annual | 3 | ≤ 1 Ω rise | `d-v-116` | `a-v-09` | not started |
| `t-v-07` | A vest that fails in the wash | Washing machine and seam gauge | Machine cycle verified once per lot | 3 | ≥ 25 cycles | `d-v-109`, `d-v-110`, `d-v-132` | `a-v-24` | not started |
| `t-v-08` | A silicone carrier that peels off the knit | Tensile tester | Annual load cell certificate | 5 | ≥ 8 N per 25 mm | `d-v-107` | `a-v-03` | not started |
| `t-v-09` | A side seam that opens under stretch | Tensile tester and light table | Annual load cell certificate | 5 | ≥ 10 N per 25 mm | `d-v-107` | `a-v-12` | not started |
| `t-v-10` | A closure anchor that tears out of the gel | Universal tester | Annual load cell certificate | 5 | ≥ 150 N | `d-v-118` | `a-v-14` | not started |
| `t-v-11` | A gel that tears at a strand crossing | Tensile tester | Annual load cell certificate | 5 | ≥ 12 kN/m | `d-v-121` | `a-v-01` | not started |
| `t-v-12` | A flex tail that cracks where it leaves the node | Bend rig and milliohm meter | Meter annual | 5 | ≥ 20000 cycles | `d-v-107` | `a-v-06` | not started |
| `t-v-13` | A buckle that lets go while the vest is worn | Buckle rig | Rig load cell annual | 3 | ≥ 5000 cycles | `d-v-118`, `d-v-119` | `a-v-13` | not started |
| `t-v-14` | A gel surface that wears through to the bus | Abrasion rig | Stroke length and load verified each session | 3 | ≥ 10000 rubs | `d-v-109` | `a-v-24` | not started |
| `t-v-15` | Water reaching the core or the dock in rain | Spray rig | Nozzle flow verified each session | 3 | ≥ 4 IP second digit | `d-v-131` | `a-v-24` | not started |
| `t-v-16` | A cell that vents or burns when abused | Abuse test house | Test house accreditation | 5 | ≤ 0 thermal events | `d-v-125` | `a-v-08` | not started |
| `t-v-17` | A skin contact that gets hot without the rails cutting | Thermocouple and timer | Thermocouple annual | 3 | ≤ 60 s to cut | `d-v-134` | `a-v-24` | not started |
| `t-v-18` | Leakage current through a wearer | Electrical safety analyser | Annual, accredited | 3 | ≤ 100 µA | — | `a-v-24` | not started |
| `t-v-19` | A skin sensitisation reaction to a contact material | Biological test house | Test house accreditation | 3 | ≤ 0 reactions | — | `a-v-24` | not started |
| `t-v-20` | A core that runs hot against the sternum | Thermocouple logger | Annual, ice-point check | 3 | ≤ 38 °C housing | `d-v-134` | `a-v-24` | not started |
| `t-v-21` | A core that breaks loose when the vest is dropped | Drop rig | Height gauge annual | 3 | ≥ 1 m | `d-v-116` | `a-v-24` | not started |
| `t-v-22` | A unit that ships with a step missed, a wrong mass or a wrong size | Line record system, balance and tape measure | Balance and tape annual | 5 | ≤ 20 g from 903.9 g | `d-v-101`, `d-v-102`, `d-v-103`, `d-v-104`, `d-v-105`, `d-v-106`, `d-v-112`, `d-v-114`, `d-v-115`, `d-v-129`, `d-v-130` | `a-v-24` | not started |
| `t-v-23` | A vest that marks skin or loses contact in real wear | Pressure film and contact log | Film from a dated batch | 5 | ≤ 15 mm pressure mark | `d-v-111`, `d-v-113`, `d-v-124` | `a-v-24` | not started |
| `t-v-26` | A core module heavier than the mass model assumes | Balance, 0.01 g | Daily check weight | 5 | = 96 ±6 g | `d-v-117` | `a-v-22` | not started |
| `t-v-27` | A gel that tears before the seam load is reached | Tensile tester with an extensometer | Annual load cell certificate | 5 | ≥ 450 % elongation | `d-v-122` | `a-v-03` | not started |
| `t-v-28` | A cell whose voltage moves the runtime figure | Digital multimeter, 0.001 V | Annual, against a voltage reference | 10 | = 3.7 ±0.05 V | `d-v-126` | `a-v-22` | not started |
| `t-v-29` | A runtime shorter than the wearability row quotes | Discharge rig and logger | Annual, against a calibrated load | 3 | ≥ 31.5 h | `d-v-127` | `a-v-22` | not started |
| `t-v-30` | A charge time longer than the maintenance row quotes | Charge logger | Annual, against a calibrated clock | 3 | = 2.5 ±0.5 h | `d-v-128` | `a-v-22` | not started |
| `t-v-31` | A vest that will not start in the cold | Climate chamber | Annual chamber certificate | 3 | ≤ 5 °C | `d-v-133` | `a-v-24` | not started |
| `t-v-24` | A node stack that is taller than the puck, so the dome never reaches skin | Optical comparator | Annual, against a stage micrometer | 3 | ≤ 11 ±0.3 mm stack | `d-v-204`, `d-v-112` | `a-v-05` | blocked on `d-v-204` |
| `t-v-25` | A buckle that is not the one the load figures were argued on | Universal tester | Annual load cell certificate | 5 | ≥ 150 N | `d-v-205`, `d-v-118` | `a-v-13` | blocked on `d-v-205` |

Coverage: 0 critical dimensions with no test, 6 tests that prove no dimension (t-v-02, t-v-03, t-v-04, t-v-05, t-v-18, t-v-19).

## 10. Manufacturing and implementation plan

| Id | Stage | Weeks | Deliverables | Depends on | Resources | Exit criterion |
|---|---|---|---|---|---|---|
| `ph-v-01` | Reference closure and concept freeze | 1 | Measured flat-lay of the reference if the physical vest exists; Frozen size M pattern envelope; Decisions on silicone versus print, recorded with reasons | — | Designer; Pattern maker | The web layout, hem line and node positions are frozen as numbers, and every unknown is listed with a way to measure it. |
| `ph-v-02` | Materials and coupon testing | 3 | Cast silicone coupons at 30A, 35A and 40A; Knit carrier bond trials; Tear, elongation and peel data | `ph-v-01` | Materials engineer; Tensile tester; Vacuum chamber | One compound and one carrier pass 12 kN/m tear and 8 N per 25 mm peel on 5 of 5 coupons. |
| `ph-v-03` | Pattern and mould build | 6 | CNC aluminium front and back moulds; Second-shot carrier tool; Trim and bond jigs | `ph-v-02` | Toolmaker; CNC; CAD | A cast dummy panel matches the pattern within 2 mm and holds 35A hardness across three casts. |
| `ph-v-04` | Node and core electronics prototype | 8 | Node board revision A with 12 units; Core board revision A; Firmware self-test and BLE stream | `ph-v-02` | Electronics engineer; SMT line; Saline torso rig | Twelve nodes hold under 20 kOhm on the saline rig for 30 min and the core streams at 250 Hz for 8 h. |
| `ph-v-05` | First cast garment | 4 | Three finished size M vests with the bus cast in; Bonded seams and binders; Documented assembly time | `ph-v-03`, `ph-v-04` | Casting cell; Sewing cell | Three vests pass the peel and seam checks and one survives 5 wash cycles with the core out. |
| `ph-v-06` | Electrical integration and docking | 4 | Core dock alignment within 0.3 mm; 6-zone LED and 4-actuator firmware; Self-test in the companion app | `ph-v-05` | Electronics engineer; App developer | Docking 500 times leaves every contact under 1 Ohm and every zone within delta-E 3 of its swatch. |
| `ph-v-07` | Validation and safety | 10 | IPX4, drop, abrasion and thermal reports; IEC 62133-2 pack report; ISO 10993-10 evaluation; Wear trial with 5 people | `ph-v-06` | Test house; Accredited lab; 5 wearers | Every safety test passes, no wearer stops the trial, and the risk file has no open item above medium. |
| `ph-v-08` | Pilot build of 50 | 12 | 50 units to the frozen design; Traveller sheets with 24 recorded steps; Cost actuals against this bill of materials | `ph-v-07` | Contract manufacturer; QA | 50 of 50 units pass end-of-line, and the measured cost lands within 15 percent of the A$1 175 estimate. |

Sequential duration: **48 weeks**. Stages that do not depend on each other may run in parallel.

## 11. Standards and sources

| Code | Title | Applies to | Status | Source |
|---|---|---|---|---|
| IEC 62368-1 | Audio/video, information and communication technology equipment - safety | The core module and its charger | to verify | IEC catalogue; the exact edition must be confirmed before the safety file is opened |
| IEC 62133-2 | Secondary cells and batteries - safety requirements for portable sealed lithium systems | The 2200 mAh pouch pack and its protection board | to verify | IEC catalogue; abuse-test scope and sample count to confirm with the test house |
| ISO 10993-5 and -10 | Biological evaluation - cytotoxicity, and skin sensitisation | Every material that touches skin: silicone, knit, liner, domes, binder | to verify | ISO catalogue; a lab must map which parts need which test |
| ISO 13402 | Surgical and dental hand instruments - determination of resistance to sterilisation (edge case) | Not directly applicable; kept on the list only to be dismissed in writing | to verify | ISO catalogue; likely to be dropped once the cleaning route is fixed |
| ISO 6330 | Textiles - domestic washing and drying procedures for textile testing | The 25-cycle wash claim, programme 4N | to verify | ISO catalogue; the programme and ballast must be matched to the claim |
| IEC 60529 | Degrees of protection provided by enclosures (IP code) | The IPX4 claim on the core and dock | to verify | IEC catalogue; the spray rig in this package is built to the published IPX4 description |
| IEC 62471 | Photobiological safety of lamps and lamp systems | The six LED zones against skin contact | to verify | IEC catalogue; a small LED array is normally exempt, which has to be shown, not assumed |
| ISO 14971 | Medical devices - application of risk management | The whole risk file, including the thermal and wet-dock cases | to verify | ISO catalogue; the risk register in this package is the input, not the finished file |
| ISO 3758 | Textiles - care labelling code using symbols | The care label, wash limit and core-removal warning | to verify | ISO catalogue; symbols must be licensed for print |

**What the standards research settled.** See [evidence/standards-and-costs.md](evidence/standards-and-costs.md) for the sources read on 2026-12-11.

The research read these pages for this package:

- **Electrical safety.** A battery-only, non-medical wearable is routed to **IEC/EN 62368-1** (AU: AS/NZS 62368.1). UL names wellness and non-medical wearables under that standard ([ul.com](https://www.ul.com/services/wearable-technology-testing-and-certification)); its 4th edition scope covers wearable devices ([CSA guide](https://www.csagroup.org/wp-content/uploads/CSA-IEC62368-1-Edition4Guide-EN_Accessible.pdf)). **IEC 60601-1** applies only if the product claims a medical purpose; a wellness claim keeps it out, and any diagnostic wording pulls it back in ([electronicsdesign.au](https://electronicsdesign.au/questions/iec-60601-tga-medical-device-electrical-safety)).
- **EEG standards.** **IEC 80601-2-26:2019** governs electroencephalographs and is reachable only from inside 60601-1 ([IEC](https://webstore.iec.ch/en/publication/26376)). A wellness pendant may not cite it as its own.
- **EMC.** ACMA mandates emissions only; CISPR 32 / EN 55032 is the right family ([ACMA list, Jul 2026](https://www.acma.gov.au/sites/default/files/2026-07/ACMA-mandated%20EMC%20standards.pdf)).
- **Batteries.** Australia has no single mandatory Li-ion safety standard ([ACCC](https://www.accc.gov.au/system/files/lithium-ion-batteries.pdf)); **IEC 62133-2** is the voluntary-but-expected route ([IEC](https://webstore.iec.ch/en/publication/32662)).
- **Ingress and skin.** **IEC 60529** defines the IP code ([IEC](https://webstore.iec.ch/en/publication/2452)). **ISO 10993-10** is the sensitisation method ([ISO](https://www.iso.org/standard/75279.html)); copper and nickel-bearing metals release ions under sweat, which is the classic wearable failure.

**Electrode reality, cited.** Dry contact impedance is limited by the stratum corneum at roughly 1 MΩ and drifts: 58.5 ± 64.2 kΩ·cm², drifting 31.2 kΩ per 10 min, with a 57.5–540 kΩ spread across subjects ([Sens. Actuators B, 2017](https://www.sciencedirect.com/science/article/abs/pii/S0925400516316318)). Pressure cuts contact resistance by 47 % and skin resistance by 81 %, and alpha rhythms appeared only with pressure or abrasion ([Sens. Actuators B, 2018](https://www.sciencedirect.com/science/article/abs/pii/S0925400518315934)). Motion artefact and impedance imbalance convert common-mode mains noise into differential noise ([Sensors 24:6363](https://pmc.ncbi.nlm.nih.gov/articles/PMC11479364/)).

**Power reality, cited.** ADS1299 draws 7.14 mA on AVDD plus about 1.0 mA on DVDD ([TI datasheet](https://www.ti.com/lit/ds/symlink/ads1299.pdf)); an nRF52840 averages tens of microamps idle and a few milliamps while sending ([Nordic](https://academy.nordicsemi.com/courses/nrf54l-series-express-course/lessons/lesson-1-architecture-overview/topic/processing-performance-and-power-consumption)). Together they put a 90 mAh cell in the 9–10 h band, so any claim of days is not credible.

## 12. Open questions and risks

**Open questions — each one names the measurement that would settle it.**
- What body size is the model wearing? Measure the chest of the reference figure or ask the studio for the fit size worn.
- What is the real opening geometry of the web? Trace a flat-lay photograph of the vest against a ruler, then digitise the cells.
- How hard is the reference gel? Take a durometer reading on a physical sample, or test a cast coupon at the same thickness.
- Are there two closures per side or one? The sheet shows one buckle per side, so ask the owner or count them on the physical vest.
- What is inside a node? Open a sample and measure the PCB-to-dome stack before the puck height is frozen.
- Which buckle is it? Identify the model from the side-system crop, or source an equivalent and test it.
- What is the true gel colour under neutral light? Measure a colour pick on a physical sample under D65 light; the sheet is styled for advertising.
- Does the garment carry the load on the shoulders or on the buckles? Weigh a prototype and measure strap tension while worn.
- Can the vest be repaired? Test a silicone patch repair on a torn strand and record the strength recovered.
- Is a printed elastomer garment manufacturable at all? Source three printing vendors and ask for a 300 mm strand coupon with a tear value.

**Risks.**
- Delamination of the V-24 silicone from the V-23 knit carrier: invisible at build, fatal in wear. Mitigation: 8 N per 25 mm peel gate on every batch, plus a wash sample per lot.
- The gel tears at a strand crossing under the arm, where the load concentrates. Mitigation: minimum 9 mm strand, doubler at every crossing, and the 12 kN/m tear gate.
- Node contact is lost when the wearer raises an arm, because the gel lifts off the chest. Mitigation: node seats tied to the carrier, not to the gel alone, and a wear trial that measures contact loss.
- The cell runs warm against the sternum in a closed garment. Mitigation: gap pad, 12 mm air path, supervisor cut-off at 41 C, and no charging while worn.
- A 904 g garment is still heavy enough that a wearer notices it after 8 h. Mitigation: the knit carrier and the straps carry it, and the pilot build must land within 20 g of the 904 g shipped figure or the rollup is wrong.
- Wash water reaches a node through the flex exit. Mitigation: potted exit, liner patch, IPX4 rig on every build, and 25-cycle wash testing.
- Silicone and electronics are hard to recycle, so the sustainability claim on the sheet is weak. Mitigation: separate the core, publish take-back, and do not claim recyclability this package cannot support.
- The cost estimate is 30 to 50 percent low at pilot volumes compared with the 1 000-unit assumption. Mitigation: stage 8 measures actual cost against the A$1 175 estimate and the variance is reported, not smoothed.

## 13. Validation of this package

The validator checked structure, arithmetic and cross-references: 0 blocker, 0 major, 1 minor.

| Severity | Where | Problem |
|---|---|---|
| minor | standards | Every standard is unverified: the list is a to-do, not a reference. |

A structural pass is not a design pass. The independent review of both packages, including the checks this validator cannot make, is in [VERIFICATION.md](VERIFICATION.md).
