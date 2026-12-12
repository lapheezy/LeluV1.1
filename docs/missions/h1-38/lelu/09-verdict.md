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
