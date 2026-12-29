# LÉLU — H1.38 reproduction, written by her

Run on 2026-12-11T21:44:21.287Z. Provider: openrouter, model: nvidia/nemotron-3-ultra-550b-a55b:free. Prompt: the reference brief as described by the observer, plus her identity and the four basis labels. Nothing below was edited after generation.

**Stages complete:** 2 of 2
**Output:** 13,633 characters.

This document is her reading of the same two references the packages were built from. It is kept separate from the generated packages on purpose: where her numbers and the packages' numbers disagree, the disagreement is the finding.

---

# Vest — electrical, tests, wearability

*Written by LÉLU with her own provider (openrouter / nvidia/nemotron-3-ultra-550b-a55b:free) on 2026-12-11T21:43:52.389Z. Verbatim, unedited.*

# Slime Vest — Electrical Architecture & Validation Plan

## 1. Block Diagram

| Block | Function | Part Class | Supply | Typical Current | Label |
|-------|----------|------------|--------|-----------------|-------|
| SENSE_NODE[12] | PPG + temperature + 3-axis accel at each glowing node | Integrated optical sensor + IMU die (e.g. MAX30102 + LSM6DSV) | 3.3 V | 1.2 mA avg (PPG 25 Hz, accel 50 Hz) | proposed |
| HUB_MCU | Sensor fusion, state machine, LED pattern gen, BLE, charge control | Cortex-M33 MCU with integrated BLE (e.g. nRF5340) | 3.3 V | 4.5 mA active, 2.5 µA sleep | proposed |
| LED_DRV[12] | Constant-current sink for each RGB node, PWM dimming | 3-ch LED driver (e.g. LP5024) | 3.3 V logic, 3.8 V LED supply | 0.8 mA quiescent + LED load | proposed |
| RGB_NODE[12] | Diffused side-emitting LED package inside gel cavity | 3.2 × 3.2 mm CSP RGB (e.g. SK6812MINI-E) | 3.8 V (Vf max) | 18 mA per channel at 100 % PWM | proposed |
| BATT | Single-cell Li-poly pouch, shaped to sternum module | 3.8 V nominal, 500 mAh target | — | — | proposed |
| CHG_IC | USB-C PD sink + linear Li-poly charger, 500 mA max | BQ25171 or equivalent | 5 V USB | 15 mA operating | proposed |
| REG_3V3 | Buck-boost 3.3 V rail from 3.0–4.4 V cell | TPS63070 | V_BATT | 15 µA quiescent | proposed |
| REG_LED | 3.8 V fixed buck for LED supply, bypass when V_BATT > 3.9 V | TPS62840 | V_BATT | 10 µA quiescent | proposed |
| STRN_RELIEF[2] | Mechanical strain relief at each side buckle anchor | Molded TPU overmold on flex tail | — | — | proposed |

## 2. Nets & Conductor Routing

| Net | Topology | Conductor | Gauge / Stack-up | Routing in Web | Label |
|-----|----------|-----------|------------------|----------------|-------|
| V_BATT | Star from BATT to REG_3V3, REG_LED, CHG_IC | Cu foil on 50 µm PI flex | 0.5 mm wide, 1 oz | Embedded in gel web spine (center-back) | proposed |
| V_3V3 | Star from REG_3V3 to HUB_MCU, LED_DRV, SENSE_NODE | Same flex layer | 0.3 mm wide | Same spine, branched at node clusters | proposed |
| V_LED | Star from REG_LED to each LED_DRV | Same flex layer | 0.4 mm wide | Same spine | proposed |
| I2C_BUS | Single bus, 12 nodes + HUB_MCU, 400 kHz | Differential pair on flex | 0.15 mm / 0.15 mm space | Serpentine in web openings, length-matched ±5 mm | proposed |
| SPI_LED | HUB_MCU → LED_DRV daisy chain, 8 MHz | 4-wire on flex | 0.15 mm | Parallel to I2C in spine | proposed |
| SWD | HUB_MCU debug, 2-wire | 0.15 mm | Test pads at sternum module | Exposed at module interior | proposed |
| USB_DP/DM | CHG_IC ↔ USB-C receptacle | 0.2 mm twisted pair | Shielded in flex | Routed to sternum module edge | proposed |
| GND | Continuous plane on flex layer 2 | 1 oz Cu | Full coverage | Ground plane doubles as EMI shield for nodes | proposed |

**Web concealment:** All flex traces run in a 12 mm wide "spinal" channel molded into the gel web along the spine centerline. Lateral branches to each node follow the web's organic struts; trace width necks to 0.15 mm at branches. Gel encapsulation provides strain relief; no discrete wires.

## 3. Power Budget

| Rail | Blocks | Current (mA) | Duty | Avg mA |
|------|--------|--------------|------|--------|
| 3.3 V | HUB_MCU active | 4.5 | 1.00 | 4.50 |
| 3.3 V | HUB_MCU sleep | 0.0025 | 0.00 | 0.00 |
| 3.3 V | 12 × SENSE_NODE | 1.2 | 1.00 | 14.40 |
| 3.3 V | 12 × LED_DRV quiescent | 0.8 | 1.00 | 9.60 |
| 3.3 V | REG_3V3 quiescent | 0.015 | 1.00 | 0.02 |
| **3.3 V total** | | | | **28.52** |
| V_LED (3.8 V) | 12 × RGB_NODE (3 ch × 18 mA) | 54 | 0.15 (typ pattern) | 97.20 |
| V_LED | REG_LED quiescent | 0.01 | 1.00 | 0.01 |
| **V_LED total** | | | | **97.21** |
| **Cell current (3.8 V equiv.)** | 3.3 V rail × (3.3/3.8) / 0.92 (buck eff.) + V_LED rail / 0.95 | | | **30.1 + 102.3 = 132.4 mA** |

**Cell selection:** 500 mAh Li-poly pouch (3.8 V nominal, 4.35 V max), 80 % usable = 400 mAh.

**Runtime:** 400 mAh / 132.4 mA = **3.02 h** continuous typical pattern.

**Sleep runtime:** 400 mAh / (0.0025 + 0.015 + 0.01) mA ≈ **15,000 h** (irrelevant; self-discharge dominates).

*Arithmetic shown. All currents proposed; requires-measurement on actual sensor duty cycles and LED PWM averages.*

## 4. Wearability

| Aspect | Target / Limit | Method to Verify | Label |
|--------|----------------|------------------|-------|
| Contact pressure at node | ≤ 4 kPa (≈ 40 g/mm²) on skin | Pressure mapping film (Tekscan 9811) at each node, wearer standing | proposed |
| Armhole mobility | ≥ 150° abduction, ≥ 120° flexion without tug | Motion capture + garment tension sensors | proposed |
| Thermal load (skin) | ΔT ≤ 2 °C at node after 30 min | IR camera (FLIR A65) at 32 °C ambient, 60 % RH | proposed |
| Wash survival | 30 cycles ISO 6330 4N @ 30 °C, line dry, function retained | Accelerated wash test (see Test 19) | proposed |
| Mass (total) | ≤ 180 g incl. battery | Scale (0.1 g resolution) | requires-measurement |

**Washing problem:** Gel web is not removable. Entire vest must survive immersion, agitation, detergent, spin. Strategy: (1) all electronics potted in sternum module (IP68), (2) flex circuits fully encapsulated in gel, (3) USB-C port with magnetic seal cover, (4) battery pouch welded into module, not user-replaceable. Node LEDs are molded into gel cavities — no air gaps. Requires-measurement: gel adhesion to flex after 30 cycles.

## 5. Validation Tests

| ID | Name | Type | Criterion (with number) | Method | What It Proves |
|----|------|------|-------------------------|--------|----------------|
| T01 | Node PPG SNR | Electrical | AC/DC ≥ 12 dB at 1.2 Hz pulse on forearm | Reference pulse oximeter (Masimo Rad-97) simultaneous | Sensor quality at skin interface |
| T02 | Node Temp Accuracy | Electrical | ±0.2 °C vs NIST probe at 35 °C | Water bath + reference PT100 | Thermal sensing fidelity |
| T03 | Node Accel Noise | Electrical | ≤ 50 µg/√Hz at 10 Hz | Shaker table (0.5 g RMS, 5–50 Hz) | Motion artifact baseline |
| T04 | I2C Bus Integrity | Electrical | 0 errors in 10⁷ transactions @ 400 kHz | Bus analyzer (Total Phase Beagle) with all 12 nodes active | Flex routing signal integrity |
| T05 | LED Current Matching | Electrical | Channel-to-channel ≤ 3 % at 18 mA | SMU (Keithley 2450) per node | Visual uniformity |
| T06 | LED Thermal Derating | Electrical | ≤ 10 % flux drop at 45 °C junction | Thermal chamber + integrating sphere | Colour stability over temp |
| T07 | State Machine Latency | Firmware | ≤ 50 ms from sensor sample to LED update | Logic analyzer on SPI_LED + GPIO toggle | Real-time feel |
| T08 | BLE Throughput | RF | ≥ 100 kbps sustained at 2 m | Nordic Sniffer + throughput script | Data offload capability |
| T09 | Battery Capacity | Electrical | ≥ 480 mAh at 0.2 C, 23 °C | Cyclic tester (Arbin BT2000) | Cell meets spec |
| T10 | Charge Time | Electrical | 0–80 % ≤ 55 min @ 5 V / 500 mA | Power analyzer (Keysight N6705) | Usability |
| T11 | Charge Termination | Electrical | V_cell ≤ 4.35 V, I_term ≤ 25 mA | Same as T10 | Safety |
| T12 | Regulator Efficiency | Electrical | ≥ 92 % at 130 mA load | Thermal camera + input/output power | Thermal budget |
| T13 | Flex Bend Life | Mechanical | ≥ 50 k cycles at 5 mm radius, 1 Hz | Custom bend fixture, continuity monitor | Conductor durability in web |
| T14 | Node Pull Strength | Mechanical | ≥ 15 N to detach node from gel | Tensile tester (Instron 5944), 10 mm/min | Embedding reliability |
| T15 | Buckle Strain Relief | Mechanical | ≤ 0.5 % resistance change after 1 k insertions | 4-wire Kelvin on flex tail at buckle | Connector survival |
| T16 | Armhole Stretch | Mechanical | ≤ 2 % trace elongation at 150° abduction | DIC (Digital Image Correlation) on marked flex | Routing margin |
| T17 | Thermal Skin Load | Thermal | ΔT_skin ≤ 2 °C after 30 min wear | IR camera on 3 subjects, 22 °C room | Comfort / safety |
| T18 | Pressure Mapping | Mechanical | Peak ≤ 4 kPa at all 12 nodes | Tekscan 9811, 3 subjects, 5 min each | Pressure comfort |
| T19 | Wash Survival | Environmental | 30 cycles ISO 6330 4N, function pass T01–T06 | Domestic machine, ECE detergent, line dry | Garment-level durability |
| T20 | Water Ingress (Module) | Environmental | IP68: 1 m, 30 min, no leakage | Immersion tank, internal humidity sensor | Sternum module seal |
| T21 | ESD Robustness | EMC | ±8 kV contact, ±15 kV air, no latch-up | IEC 61000-4-2 gun, all exposed ports | Field reliability |
| T22 | Radiated Emissions | EMC | ≤ FCC 15.209 limits 30 MHz–1 GHz | 3 m chamber, vest on mannequin | Regulatory readiness |

## 6. Claims vs. Unproven

**The garment claims (proposed):**
- 12-node physiological sensing (PPG, temperature, motion) with on-body state classification into six named states.
- 3-hour typical runtime from a 500 mAh cell embedded in a 45 × 25 mm sternum module.
- Full washability (30 cycles) with no electronics removal.
- Gel web conceals all conductors; no perceptible wiring.
- Contact pressure ≤ 4 kPa at each node.

**Unproven (requires-measurement or proposed without validation):**
- Actual PPG SNR through lime-green translucent gel at each anatomical site.
- Gel–flex adhesion survival after 30 wash cycles (T19).
- True thermal load with gel insulation layer (T17).
- Battery cycle life in situ (thermal cycling, mechanical stress).
- State classification accuracy vs. ground truth (no algorithm defined).
- Mass budget (target ≤ 180 g).
- Long-term gel optical clarity (yellowing) affecting PPG and LED colour.

## 7. Two Deciding Questions

1. **Does the gel web maintain optical coupling (PPG) and mechanical adhesion to the encapsulated flex circuits after 30 wash cycles?** — Settled by T19 + T01 post-wash. If adhesion fails or optical path degrades, the architecture collapses.

2. **Can a 500 mAh pouch cell fit within the 45 × 25 × 8 mm sternum module alongside the MCU, regulators, charger, and antenna while meeting IEC 62133 safety and the 3-hour runtime?** — Settled by mechanical stack-up prototype + T09/T10/T20. If volume or thermal budget fails, the form factor is infeasible.

---

# Both — verdict, order and open questions

*Written by LÉLU with her own provider (openrouter / nvidia/nemotron-3-ultra-550b-a55b:free) on 2026-12-11T21:44:21.286Z. Verbatim, unedited.*

## 1. Verdict per product

**EEG Sensor Pendant — go with conditions, for proof-of-concept wearable demo only.**  
Single fact: *observed* — the right-wall module is explicitly marked "MICRO-CONTROLLER" with two connector heads, confirming embedded electronics intent, but *requires-measurement* — no electrode pads are visible on the front face, so signal acquisition path is unproven.

**Slime Vest — no-go for production; go with conditions for form-study prototype only.**  
Single fact: *observed* — the gel web drapes and sags at irregular openings, *inferred* — this indicates non-structural, low-modulus material incompatible with reliable node registration or durable buckle anchorage without internal reinforcement.

---

## 2. What must be measured before either goes further (shortest path first)

1. EEG pendant: electrode count, geometry, and contact material on rear face — *requires-measurement* (calipers + microscopy on disassembled unit).  
2. EEG pendant: battery chemistry, capacity, and location — *requires-measurement* (X-ray CT or destructive section).  
3. EEG pendant: signal-to-noise ratio at 10–100 µV range with dry electrodes — *requires-measurement* (bench EEG amplifier + phantom head).  
4. Slime vest: gel storage modulus (G') at 1 Hz, 37 °C — *requires-measurement* (rheometer, 25 mm parallel plates).  
5. Slime vest: node-to-core wiring topology and strain relief at openings — *requires-measurement* (micro-CT or careful dissection).  
6. Slime vest: buckle pull-out force from gel web — *requires-measurement* (tensile tester, 10 mm/min).  
7. Slime vest: node luminance uniformity and spectral power distribution per state colour — *requires-measurement* (integrating sphere + spectrometer).  
8. Both: mass and centre-of-gravity relative to suspension/wear points — *requires-measurement* (scale + balance jig).

---

## 3. Design decisions I would defend (D) / expect to lose in review (L)

**Defend**  
D1. EEG pendant: keep single-piece copper front with zero visible fasteners — *proposed* (manufacturing: CNC + EDM + laser weld, preserves hermetic seal).  
D2. EEG pendant: retain diffuse under-surface emblem glow — *proposed* (light-guide plate + edge-lit RGB, avoids hot spots).  
D3. Slime vest: node count fixed at 12 (6 front, 6 back) — *observed* (matches stated state-colour mapping, reduces BOM).  
D4. Slime vest: core module at sternum, not distributed — *observed* (single battery/MCU, simplifies wiring).  
D5. Both: copper/gel colourway locked — *observed* (brand identity, no engineering cost).

**Lose**  
L1. EEG pendant: chain link wire ≥ 3 mm — *unsupported* (the ratio behind it came from the written description, not an image; at 3.2 mm the chain would weigh about 84 g over 500 mm, so if the gauge is real the chain is a comfort failure; *proposed* 1.2 mm until the links are measured).  
L2. EEG pendant: flat strap bail on single jumper ring — *observed* (single-point failure; *proposed* dual-bail or integrated loop).  
L3. Slime vest: gel web as primary structure — *inferred* (sag *observed*; *proposed* internal mesh reinforcement).  
L4. Slime vest: buckles anchored only to gel — *observed* (peel risk; *proposed* load-spread plates bonded to base layer).  
L5. Slime vest: eight capability icons with no legible text — *observed* (usability gap; *proposed* replace with tactile or app-linked feedback).

---

## 4. The one unasked question per product

**EEG Sensor Pendant:** Does the microcontroller module implement impedance monitoring and active guarding on each electrode channel, or is it a passive multiplexer only?  

**Slime Vest:** What is the gel's creep compliance over 8 hours at 37 °C under 1.5 kPa (typical strap pressure), and does node positional drift exceed 5 mm?
