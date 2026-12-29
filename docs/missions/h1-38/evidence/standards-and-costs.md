# H1.38 — standards, electrode practice, power and prices

Research performed 2026-12-11 by the research assistant for Freebuff, at the request of the H1.38 packages.
Every claim below was read from the page cited. Where a figure is my own rough judgement it says **rough**.
Prices are indicative, in the currency named, at the date shown; they are **not** quotes.

## 1. Standards — what is mandatory and what is voluntary (AU / EU)

| Topic | Standard | Status for a non-medical "wellness" device |
|---|---|---|
| Electrical safety | **IEC/EN 62368-1** (AU: AS/NZS 62368.1) | The default route for a non-medical wearable; UL names wellness and non-medical wearables under it ([ul.com](https://www.ul.com/services/wearable-technology-testing-and-certification)), and edition 4 scope lists wearable devices ([CSA guide](https://www.csagroup.org/wp-content/uploads/CSA-IEC62368-1-Edition4Guide-EN_Accessible.pdf)). A battery-only pendant below the AU voltage thresholds is not caught by state electrical-safety law, so this is practice, not statute. |
| Medical safety | **IEC 60601-1** (+ 60601-1-11) | Applies only when the intended use is medical; that is decided by claims and labelling, not by the technology ([electronicsdesign.au](https://electronicsdesign.au/questions/iec-60601-tga-medical-device-electrical-safety)). A wellness claim keeps it out; "detects or measures brain state" pulls it back in. |
| EEG | **IEC 80601-2-26:2019** | Particular requirements for electroencephalographs, reachable only from inside 60601-1 ([IEC](https://webstore.iec.ch/en/publication/26376)). Not available to a wellness pendant as its own basis. |
| EMC emissions | **CISPR 32 / EN 55032** | AU: ACMA mandates emissions only; CISPR 32 is the correct family for a wireless multimedia wearable ([ACMA list, Jul 2026](https://www.acma.gov.au/sites/default/files/2026-07/ACMA-mandated%20EMC%20standards.pdf)). Radio: RED 2014/53/EU, AS/NZS 4268 + RCM. |
| Battery | **IEC 62133-2** | Australia has no single mandatory Li-ion safety standard ([ACCC](https://www.accc.gov.au/system/files/lithium-ion-batteries.pdf)); 62133-2 is the voluntary standard every credible cell supplier and insurer expects ([IEC](https://webstore.iec.ch/en/publication/32662)). EU Battery Regulation 2023/1542 applies regardless of medical status. |
| Ingress | **IEC 60529** | Defines IPX1–IPX8 and IP6X ([IEC](https://webstore.iec.ch/en/publication/2452)). Voluntary until a rating is printed on the box. |
| Skin | **ISO 10993-10:2021**, **10993-5** | Not mandatory for a non-medical device, but 10993-10 is the method for sensitisation ([ISO](https://www.iso.org/standard/75279.html)). Copper and nickel-bearing metals release ions under sweat — the classic wearable failure. Test the cured silicone, the gel and every metal that touches skin. |
| LEDs | **IEC 62471** | Photobiological safety of lamps; relevant to the vest's LED zones near skin. **Not verified here.** |

## 2. Dry EEG electrodes — what the literature says

- Wet electrodes sit below about 100 kΩ; dry contact electrodes are limited by the stratum corneum at roughly 1 MΩ ([IEEE 9149885](https://ieeexplore.ieee.org/document/9149885)).
- Measured dry impedance: **58.5 ± 64.2 kΩ·cm²**, drifting **31.2 ± 31.3 kΩ per 10 min**, with a **57.5–540 kΩ** spread across subjects ([Sens. Actuators B, 2017](https://www.sciencedirect.com/science/article/abs/pii/S0925400516316318)). Across the literature: 2.5 kΩ to 5 MΩ ([Biosensors 13:101](https://www.mdpi.com/2079-6374/13/1/101)).
- **Contact force is the mechanism.** Pressure cut contact resistance by **47 %** and skin resistance by **81 %**, and alpha rhythms appeared only with pressure or abrasion ([Sens. Actuators B, 2018](https://www.sciencedirect.com/science/article/abs/pii/S0925400518315934)). No published force target in newtons was found: characterise it on the part.
- Front end: ADS1299 has **1 µV_PP** input-referred noise (0.01–70 Hz, gain 24, 250 SPS), **300 pA** bias current, **1 GΩ** input impedance, **20 pF** input capacitance ([TI datasheet](https://www.ti.com/lit/ds/symlink/ads1299.pdf)). At 250 SPS the usable band is about 65 Hz, which suits EEG.
- Motion artefact and impedance imbalance convert common-mode mains noise into differential noise ([Sensors 24:6363](https://pmc.ncbi.nlm.nih.gov/articles/PMC11479364/)). A rigid pendant swinging on a chain is a motion-artefact generator.

## 3. Power sanity check

- nRF52840: **6.4 mA** TX at 0 dBm, **19.25 µA** connected idle, **1.87 mA** at about 50 kB/s; a measured 40 ms connection with 20-byte notifications averaged **215 µA** ([Nordic PS](https://devzone.nordicsemi.com/cfs-file/__key/support-attachments/beef5d1b77644c448dabbf31668f3a47-baf6f1ce0d0c45d6ae1ee7b66c9cd542/nRF52840_5F00_PS_5F00_v1.8.pdf), [Nordic Academy](https://academy.nordicsemi.com/courses/nrf54l-series-express-course/lessons/lesson-1-architecture-overview/topic/processing-performance-and-power-consumption)).
- ADS1299: **7.14 mA** on AVDD + **1.0 mA** on DVDD, 42 mW max ([datasheet](https://www.ti.com/lit/ds/symlink/ads1299.pdf)).
- Together, roughly **8.5–10 mA** from a 3.7 V cell. A 90 mAh cell therefore gives about **9–10 h**, not days. Any runtime claim over about 12 h from 90 mAh is not credible.
- LiPo energy density: a commercial NMC pouch measured **205 Wh/kg** ([JES 2026](https://iopscience.iop.org/article/10.1149/1945-7111/ae508f)). **Rough:** a small 90 mAh cell with protection and wiring lands at 0.3–0.35 Wh.

## 4. Materials

- Skin-soft platinum-cure silicone: **Shore 00-10 to 00-50**, or Shore A 10–30 where abrasion matters. Ecoflex 00-30: Shore 00-30, 200 psi tensile, 900 % elongation, **38 pli Die B tear** ([Smooth-On](https://www.smooth-on.com/products/ecoflex-00-30)).
- Tear strength rises with hardness; a 60 Shore A sheet reaches 22–35 N/mm ([Silex](https://www.silex.co.uk/shop/sheeting/platinum-cured-silicone-sheet)). Soft gel tears at thin sections — reinforce at every node and connector.
- Printing soft elastomer garments is limited: printable styrenic filaments run only to about **Shore 70A**, far harder than a gel; TPU bonds to fabric but hydrolyses in moist service ([Centexbel](https://www.centexbel.be/sites/default/files/2025-04/testing-thermoplastics-shu-article.pdf), [3D printing onto textiles review](https://pmc.ncbi.nlm.nih.gov/articles/PMC11057686)).
- **SEBS gel over knit** is the stretchable alternative: up to 600 % strain, printable and stitchable, survived about 5 000 cycles at 110 % elongation ([Adv. Electron. Mater. 2023](https://advanced.onlinelibrary.wiley.com/doi/10.1002/aelm.202201194), [Polymers 15:1618](https://www.mdpi.com/2073-4360/15/7/1618)). **Rough judgement:** good drape, but creeps and is oil-sensitive.

## 5. Indicative prices (read from a supplier page unless marked rough)

| Item | Price | Unit | Source | Date |
|---|---|---|---|---|
| C110 copper, 1 mm | USD 5.99 | 100×100 mm | [Makera](https://global.makera.com/products/copper-sheet-plate) | 2026 |
| C110 copper, 1.09 mm | USD 26.64 | per sq ft | [Material Price Book](https://www.materialpricebook.com/prices/copper/c110/sheet) | 2026 |
| 90 mAh LiPo pouch with PCM | USD 2.13 | each | [YDL Battery](https://ydlbattery.com/products/ydl-501515-90mah-3-7v-lithium-polymer-battery-5x15x17mm-with-ph2-0-connector) | 2026 |
| 120 mAh LiPo | AUD 5.65 | each | [Core Electronics](https://core-electronics.com.au/lipo-polymer-lithium-ion-battery-120mah.html) | 2026 |
| nRF52840 module, Fanstel BM832 | USD 8.37 (1) / 5.53 (1 000) | each | [DigiKey](https://www.digikey.com/en/products/detail/fanstel-corp/BM832/10296788) | 2026 |
| ADS1299IPAG | USD 100.35 (1) / 83.98 (10) | each | [DigiKey](https://www.digikey.com/en/products/detail/texas-instruments/ADS1299IPAG/3675170) | 2026 |
| Platinum-cure silicone, Ecoflex 00-30 | AUD 455.47 / 7.26 kg ≈ **AUD 62.70/kg** | gallon unit | [Rowe Advanced](https://roweadvanced.com.au/ecoflex-00-30) | 2026 |
| Platinum-cure silicone, Dalchem P35 | AUD 95.70/kg (1 kg) | kg | [Dalchem](https://dalchem.com.au/dalchem-p35) | 2026 |
| LRA, 10 mm coin | USD 12.00 (MOQ 1) | each | [SuperMagnetMan](https://supermagnetman.com/products/hmp0012) | 2026 |
| WS2812B 5050 | EUR 0.50 (1) → 0.20 (1 000) | each | [TinyTronics](https://www.tinytronics.nl/en/components/leds/leds/ws2812b-digital-5050-rgb-led-separate) | 2026 |
| IP67 USB-C, GCT USB4731-GF-A | USD 1.96 (1) → 1.15 (600) | each | [Mouser](https://www.mouser.com/c/connectors/usb-connectors?ip%20rating=IP67&product=USB%20Type%20C%20Connectors) | Sep 2026 |
| Dry EEG comb electrodes (Ag/AgCl) | USD 49.99 / 30 ≈ USD 1.67 | each | [OpenBCI](https://shop.openbci.com/products/5-mm-spike-electrode-pack-of-30) | 2026 |
| 316L sheet, mill base | USD 5.45/kg | kg | [Motun Metal](https://motunmetal.com/en/316l-stainless-steel-sheet-price) | Dec 2026 |

**Rough, not a catalogue line:**
- Dry **stainless** EEG electrode: no catalogue product found. Budget **AUD 3–8 each** at prototype volume by analogy.
- LRA at 1 000+: **USD 1–2.50 each**.
- C110 1 mm cut to size in Australia: **AUD 25–60 per 300×300 mm**.
- Laser-cut 316L blank: **AUD 15–40**.

## 6. What could not be verified

- AU statutory status of AS/NZS 62368.1 for a sub-50 V battery-only wearable.
- Any Australian Li-ion mandate introduced after the ACCC's 2024 statement.
- A published dry-electrode **contact force in newtons**.
- IEC 62471 for the vest's LEDs, and EN 71-3 heavy-metal migration.
- Stainless dry EEG electrodes as a distinct commercial product with a price.

**Consequence for the packages:** every BOM line stays `estimate`, `verifiedPrices` stays 0, and the standards stay `to-verify` until a compliance engineer signs them off. This note is evidence of the research, not a claim of certification.
