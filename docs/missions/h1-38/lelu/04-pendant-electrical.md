# Pendant — electrical, tests, wearability

*Written by LÉLU with her own provider (openrouter / nvidia/nemotron-3-ultra-550b-a55b:free) on 2026-12-11T21:32:02.162Z. Verbatim, unedited.*

# EEG Sensor Pendant — Electrical Architecture & Validation Plan

## 1. Block List

| Block | Function | Part Class | Supply | Typical Current | Label |
|-------|----------|------------|--------|-----------------|-------|
| AFE | Biopotential front-end: 2–4 ch, 24-bit, 250–500 SPS, integrated RLD/DRL, lead-off detect | Analog front-end IC (e.g., ADS1299, MAX30003) | 3.3 V (AVDD), 1.8 V (DVDD) | 0.6 mA (4 ch, 250 SPS) | proposed |
| MCU+Radio | Application processor, BLE 5.3 stack, sensor fusion, emblem PWM, charge control | Wireless MCU (e.g., nRF5340, EFR32BG24) | 3.3 V (VBAT) | 5.2 mA (active, radio TX 0 dBm), 3.5 µA (sleep) | proposed |
| PMIC | Buck-boost, battery charger (4.2 V CC/CV, 100 mA), LDO for AFE rails, ship-mode FET | Integrated PMIC (e.g., BQ25120, MAX20303) | 3.7 V (cell), 5 V (USB) | 0.15 mA (quiescent) | proposed |
| Cell | Energy storage | Li-poly pouch, 3.7 V nominal | — | — | proposed |
| Emblem Driver | Constant-current sink for 3-channel LED emblem (RGB or gradient string) | 3-ch LED driver (e.g., LP5024, AW20216) | 3.3 V (VBAT) | 18 mA (3 × 6 mA @ 100%) | proposed |
| Emblem | Light guide + RGB LED array producing cyan→violet gradient | Custom light-guide + 3× SMD LED (0404) | 3.3 V (anode) | 18 mA (max) | proposed |
| Sensor Pad Interface | Spring-loaded dry-electrode contacts (Au-plated) to skin; series 10 kΩ + TVS per channel | Mechanical contacts + passive protection | — | — | proposed |
| Debug/Program | SWD + UART on right-module connector heads (2× 4-pin 0.5 mm pitch) | FPC connector / pogo pads | 3.3 V | <1 mA | inferred |
| Copper Shell | Structural enclosure, RF ground/shield, possible antenna counterpoise | Machined/stamped copper, satin + polished | — | — | observed |

## 2. Nets

| Net | Endpoints | Carries | Label |
|-----|-----------|---------|-------|
| VBAT | Cell+ → PMIC VBAT → MCU VBAT → Emblem Driver VIN → AFE AVDD (via LDO) | 3.0–4.2 V battery voltage | proposed |
| VREG_3V3 | PMIC BUCK → MCU VDDIO, Emblem Driver, AFE DVDD (via LDO) | 3.3 V regulated | proposed |
| VREG_1V8 | PMIC LDO → AFE DVDD | 1.8 V regulated | proposed |
| CHG_IN | USB-C (hidden) → PMIC CHGIN | 5 V charge input | proposed |
| CHG_STAT | PMIC → MCU GPIO | Charge state (logic) | proposed |
| SWDIO / SWCLK / SWO / NRST | Right-module connector ↔ MCU | Debug/program | inferred |
| UART_TX / UART_RX | Right-module connector ↔ MCU | Console / DFU | inferred |
| AFE_SPI_CS / SCLK / MOSI / MISO / DRDY | MCU ↔ AFE | SPI control + data ready | proposed |
| AFE_IN[1..N]_P / _N | Sensor pads → AFE inputs (via series R + TVS) | Differential biopotential | proposed |
| RLD_IN / RLD_OUT | AFE ↔ Sensor pad (reference) | Right-leg drive | proposed |
| EMB_PWM_R / _G / _B | MCU PWM → Emblem Driver | LED current setpoints | proposed |
| EMB_LED_A | Emblem Driver → Emblem anode (common) | LED supply | proposed |
| EMB_LED_K_R / _G / _B | Emblem cathodes → Emblem Driver sinks | LED return | proposed |
| ANT_FEED | MCU RF pin → π-match → PCB trace antenna (on flex) | 2.4 GHz RF | proposed |
| GND_PLANE | All blocks → copper shell (via stitching vias + conductive adhesive) | RF return, safety earth | proposed |
| SHIELD_CAN | AFE local can → GND_PLANE | AFE EMI shield | proposed |

## 3. Power Budget

| Mode | Block | Current (mA) | Duty | Avg (mA) |
|------|-------|--------------|------|----------|
| **Active Streaming** (BLE connected, 250 SPS, 4 ch, emblem 30%) | AFE | 0.60 | 1.00 | 0.60 |
| | MCU+Radio (TX 0 dBm, 10% duty) | 5.20 | 0.10 | 0.52 |
| | MCU (processing) | 3.00 | 0.90 | 2.70 |
| | PMIC quiescent | 0.15 | 1.00 | 0.15 |
| | Emblem Driver + LEDs | 18.0 | 0.30 | 5.40 |
| | **Total** | | | **9.37** |
| **Sleep** (BLE advertising 1 s interval, emblem off) | AFE (power-down) | 0.001 | 1.00 | 0.001 |
| | MCU+Radio (sleep + adv) | 0.0035 | 1.00 | 0.0035 |
| | PMIC quiescent | 0.15 | 1.00 | 0.15 |
| | **Total** | | | **0.155** |

**Cell selection (proposed):** Li-poly pouch 3.7 V, 120 mAh (typical 25×20×4 mm, fits teardrop cavity).  
**Usable capacity:** 120 mAh × 0.80 = 96 mAh (80% DoD limit).  
**Runtime (active streaming continuous):** 96 mAh / 9.37 mA = **10.2 h**.  
**Runtime (typical use: 2 h active / 22 h sleep per day):**  
Daily charge = 2 h × 9.37 mA + 22 h × 0.155 mA = 18.74 + 3.41 = 22.15 mAh/day.  
**Battery life:** 96 mAh / 22.15 mAh/day = **4.3 days**.

*Arithmetic shown. Cell dimensions require-measurement (cavity volume unknown).*

## 4. Signal Integrity & Safety

| Aspect | Measure | Rationale | Label |
|--------|---------|-----------|-------|
| Input protection | Each electrode: series 10 kΩ 0402 → bidirectional TVS (e.g., ESD8704, ±15 kV IEC 61000-4-2) → AFE pin | Limits fault current, clamps ESD, defibrillation withstand per IEC 60601-1 | proposed |
| Bias / RLD | AFE internal RLD loop drives reference electrode at common-mode potential; bias resistors (10 MΩ) to mid-supply on each input | Stabilises CM voltage, rejects mains interference | proposed |
| Shielding vs copper shell | AFE + MCU on flex PCB inside conductive copper shell; shell tied to GND_PLANE via conductive adhesive + 6 stitching vias; local can over AFE | Shell becomes Faraday cage; prevents shell acting as antenna for CM noise | proposed |
| Radio vs metal body | 2.4 GHz antenna: inverted-F on flex, placed at bail end (max distance from shell), π-match tuned with shell grounded; keep-out 5 mm around feed; simulate SAR | Copper shell detunes and attenuates radiation; bail region is only aperture | proposed |
| Creepage / clearance | All patient-connected nets (electrodes, RLD) isolated from VBAT/CHG by ≥ 4 mm creepage, ≥ 2.5 mm clearance (IEC 60601-1 MOPP) | Mains isolation not required (battery only), but defibrillation proof needed | proposed |
| Leakage current | Patient leakage < 10 µA normal, < 50 µA single-fault (IEC 60601-1) | Verified by design: no conductive path from electrodes to shell except via AFE inputs | proposed |
| Thermal | Max dissipation 9.37 mA × 3.7 V ≈ 35 mW; shell thermal resistance to skin ~10 K/W → ΔT < 0.4 K | No burn risk | proposed |

## 5. Validation Tests

| ID | Name | Type | Criterion | Method | Proves |
|----|------|------|-----------|--------|--------|
| T01 | AFE Noise Floor | electrical | Input-referred noise ≤ 0.5 µVpp (0.5–40 Hz) | Short inputs, capture 60 s, compute µVpp | AFE meets EEG spec |
| T02 | CMRR | electrical | ≥ 110 dB @ 50/60 Hz | Apply 1 Vpp CM sine, measure differential output | Rejection of mains |
| T03 | Lead-Off Detect | electrical | Detect 10 MΩ series impedance within 2 s | Inject 10 MΩ, poll status register | Electrode contact monitoring |
| T04 | RLD Effectiveness | electrical | CM rejection improves ≥ 20 dB with RLD active vs floating | Compare T02 with RLD on/off | Bias loop functional |
| T05 | ESD Immunity | electrical | No latch-up, no param shift after ±8 kV contact / ±15 kV air (IEC 61000-4-2) | ESD gun on electrode pads, shell, connector | Input protection adequate |
| T06 | Defibrillation Withstand | electrical | Survive 360 J monophasic dump via 100 Ω (IEC 60601-1) | Defib tester on electrode pads, post-test T01 | Clinical safety |
| T07 | BLE Sensitivity | electrical | PER ≤ 30.8% at -95 dBm (BLE 1M PHY) | Conducted RX test with CMW | Radio meets spec |
| T08 | BLE Output Power | electrical | +3 dBm ± 1.5 dBm at antenna feed | Conducted TX measurement | Link budget |
| T09 | Antenna Efficiency (in-shell) | electrical | Total radiated power ≥ -20 dBm EIRP @ 0 dBm conducted | Chamber measurement on phantom head | Shell coupling characterised |
| T10 | SAR | electrical | 1g SAR ≤ 1.6 W/kg (FCC) / 2.0 W/kg (CE) | SAR phantom test at max TX duty | Regulatory compliance |
| T11 | Emblem Luminance Uniformity | electrical | ΔCCT ≤ 150 K across emblem face at 30% PWM | Imaging colorimeter, 9-point grid | Gradient quality |
| T12 | Emblem Current Accuracy | electrical | Each channel ±5% of target 6 mA | Sense resistor + DMM per channel | Driver calibration |
| T13 | Charge Cycle | electrical | CC/CV to 4.200 V ± 25 mV, termination at 10 mA ± 2 mA | Battery cycler, log V/I | PMIC charge profile |
| T14 | Ship Mode Current | electrical | ≤ 5 µA from cell with MCU in ship mode | SourceMeter, 24 h soak | Shelf life |
| T15 | Battery Life (Active) | electrical | ≥ 9.5 h continuous streaming at 25°C | Automated run until VBAT < 3.3 V | Power budget validity |
| T16 | Mechanical Drop | mechanical | No functional failure after 6 drops 1 m onto concrete (IK07) | Drop tester, post-test T01, T07 | Structural integrity |
| T17 | Bail Pull Strength | mechanical | Bail withstands 50 N for 30 s without deformation | Tensile tester | Wear safety |
| T18 | Thermal Comfort | environmental | Shell ΔT ≤ 2 K above ambient at max load, 25°C still air | IR camera, 30 min soak | No burn risk |
| T19 | Humidity Cycling | environmental | 10 cycles 25°C/95% RH ↔ 40°C/95% RH, no corrosion, T01 passes | Climate chamber | Seal / conformal coat |
| T20 | EMC Emissions | electrical | CISPR 11 Class B radiated ≤ 30 dBµV/m @ 3 m | Anechoic chamber | Regulatory |
| T21 | EMC Immunity | electrical | Criteria A at 3 V/m 80–2700 MHz (IEC 60601-1-2) | TEM cell, monitor T01 | Clinical environment |
| T22 | Manufacturing: AFE Solder Void | manufacturing | ≤ 15% voiding on AFE thermal pad (X-ray) | X-ray inspection | Thermal / ground integrity |
| T23 | Manufacturing: Shell Adhesion | manufacturing | Conductive adhesive shear ≥ 2 MPa | Shear test on coupons | RF ground continuity |
| T24 | Manufacturing: Emblem Light Guide Bond | manufacturing | No delamination after 100 thermal cycles -40/+85°C | Thermal shock + visual | Optical reliability |

## 6. Verdict on the Photographed Object

The photographed object is **not a functional EEG device**.

For it to become one, the following must be true (none are visible in the photograph):

1. **Dry electrodes** — at least two skin-contact pads (plus reference/RLD) on the back face, spring-loaded, Au-plated, with series protection and TVS. The photograph shows no back face.
2. **Internal PCB/flex** — carrying AFE, MCU+radio, PMIC, emblem driver, antenna, and stitching vias to the copper shell. The photograph shows no internal structure.
3. **Battery** — Li-poly cell sized to fit the teardrop cavity, with charge FET and fuel gauge. The photograph shows no cell, no charge port.
4. **Antenna implementation** — tuned inverted-F on flex at the bail end, π-matched with the grounded copper shell as counterpoise. The photograph shows no RF design.
5. **Emblem light guide + RGB LED array** — bonded under the black inset, driven by constant-current sinks. The photograph shows only the glow, not the stack.
6. **Firmware** — BLE stack, EEG acquisition, lead-off detection, RLD control, emblem animation, charge management, ship mode. The photograph shows no code.
7. **Regulatory clearance** — IEC 60601-1, IEC 60601-1-2, IEC 60601-2-26 (EEG), FCC/CE/UKCA, biocompatibility (ISO 10993) for skin contacts. The photograph shows no markings.

The photograph depicts a **mechanical enclosure concept with a cosmetic light feature**. Every electrical, firmware, safety, and regulatory element remains to be engineered, integrated, and validated.
