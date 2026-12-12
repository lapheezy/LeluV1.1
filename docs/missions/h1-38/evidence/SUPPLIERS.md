# Supplier register — who could make the four quoted parts

Read on **2026-12-12**. Every line below comes from a page read on that date. No price is copied from
memory and none is estimated.

**The result is simple: not one of these shops publishes a per-part rate.** They publish a service, a
process envelope and a quote form. So the casting and machining estimates in the bill stay estimates, and
the count of verified price components stays at three.

## Silicone panels — `V-01`, `V-02`

| Shop | Town | What they do | Contact | Publishes a rate? |
|---|---|---|---|---|
| Baron Rubber (Trelleborg) | Sydney, NSW | Silicone and rubber compounding, injection and compression moulding, in-house tool room, medical and industrial | https://baronrubber.com.au/en/contact-us | **No.** No price, no rate card. RFQ required |
| Dorlen Rubber | Adelaide, SA | Custom silicone moulding, low volume through production | https://dorlenrubber.com.au/contact-us/ | **No.** "Request a quote" only. RFQ required |
| MOR Industries (Mills Ormiston Rubber) | Dandenong, VIC | Silicone extrusion and moulding, 20–90 Shore A, peroxide and platinum cure, Wacker polymer | https://www.morindustries.com.au/silicone | **No.** RFQ required |
| Formero | Australia-wide | Silicone compression moulding, envelope about 300 × 300 × 150 mm | https://formero.com.au/silicone-compression-moulding | **No.** RFQ required |
| Gulf Rubber | Australia-wide | Silicone mouldings, seals, gaskets | https://www.gulfrubber.com.au/manufacturing/silicone | **No.** RFQ required |

Formero's envelope is the one that matters for this part: the panel is 980 mm around the chest and
330 mm down the front, so a 300 mm mould cannot make it in one shot. Any quote must say how the panel is
made — a split mould, a larger press, or a joint that the drawing does not have. That question is now
written into `RFQ-V-01` and `RFQ-V-02`.

## Copper parts — `PN-01` frame, `PN-20` bail

| Shop | Town | What they do | Contact | Publishes a rate? |
|---|---|---|---|---|
| ArpTech | Mulgrave, VIC | CNC milling and turning, copper listed as a material, online quote | https://arptech.com.au/materials/cnc-copper.htm · https://arptech.com.au/quotes.php | **No.** Free online quote from CAD. RFQ required |
| Southside Engineering | Melbourne, VIC | CNC machining to ±0.01 mm, copper listed, 500 × 500 × 200 mm envelope | https://ssengineering.com.au/get-a-quote | **No.** Quote form. RFQ required |
| JFD Manufacturing | Minto, NSW | CNC machining, copper listed, one-off prototypes to batches | https://www.jfdmanufacturing.com.au/cnc-machining | **No.** "Request a quote". RFQ required |
| Accufab Solutions | Sydney, NSW | 3, 4 and 5-axis milling, copper components, quote from DXF, STEP or PDF | https://www.accufabsolutions.com.au/cnc-machining/ | **No.** RFQ required |
| CNC Precision Machining | Ingleburn, NSW | CNC precision machining for medical and defence work | https://cncpm.au/get-a-quote | **No.** RFQ required |
| Elite CNC | Sydney, NSW | Copper machining, job design | https://elitecnc.com.au/ | **One published figure:** "Job design prices start from $197". That is a starting price for job design, not a per-part rate, and it cannot be converted into one. Recorded, not used |
| Leussink | Australia-wide | CNC machining, "do and charge" or fixed contract | https://leussink.com.au/engineering/cnc-machining | **No.** RFQ required |

## Checked and not used

| Shop | Why not |
|---|---|
| Forge Labs | Vacuum casting in **polyurethane**. "Typical projects start from $500+" is a real published figure, but for the wrong process: the panels are platinum-cure silicone, and a PU cast is not the part the package specifies |
| Myka Candles & Moulds | Pours platinum-cure silicone **moulds**, not silicone parts. Wrong side of the process |

## What this changes in the bill

Nothing. The four lines and their estimate components stay as they are:

| Line | Total | Verified component | Estimate component |
|---|---|---|---|
| `PN-01` frame | A$18.00 | C110 plate blank A$5.05 | Machining A$12.95 |
| `PN-20` bail | A$1.60 | — | Forming A$1.60 |
| `V-01` front panel | A$210.00 | Silicone A$11.04 | Casting, trimming, mould A$198.96 |
| `V-02` back panel | A$195.00 | Silicone A$9.56 | Casting, trimming, mould A$185.44 |

**Verified price components: 3 before, 3 after.** No shop publishes a per-part rate, and no rate was
invented to make the number look better. The estimate components are the work nobody has quoted, and
they stay labelled `estimate` until a shop answers an RFQ.

## What an RFQ must contain, from what these shops ask for

Each shop's quote page asks for the same four things. The packs in `rfq/` carry all four:

1. A drawing, as PDF or STEP. ArpTech asks for STEP, IGES or Parasolid up to 300 MB.
2. The material and its grade. Every machinist page lists the metals it will not touch.
3. The quantity, and whether a batch or a one-off.
4. The tolerance, or the drawing that carries it.

Two more things this package adds, because the answer changes the part:

5. Which inspections the shop can certify, and which it cannot.
6. Whether it will bond the seam, or whether the buyer does.

## Can a 538 mm panel be moulded in one piece? Three routes, checked, 2026-12-12

The developed front panel of `V-01` is **538 mm wide x 330 mm high** — chest 980 mm divided by two
panels, plus a 48 mm seam lap (`d-v-flat-width`, `d-v-flat-height`). That is the size a mould has to
take. The question below is not what it costs; it is whether the size can be made at all.

| Route | Shops found | Largest envelope each publishes | Tooling cost basis | Rate basis |
|---|---|---|---|---|
| Cast silicone in one large mould | Formero (AU) | Silicone compression moulding, practical size range about **300 x 300 x 150 mm** | Not published | Not published |
| Liquid silicone rubber injection moulding | Element Manufacturing (AU); machine makers Sodick, King's Solution, Jing-Day, Matsuda, TYM | Element publishes a **max mould 300 x 200 x 100 mm** and **25 cm³** shot. Machines are bigger than their moulds: Sodick GL30G2-LSR platen 440 x 440, tie bars 310 x 310; King's Solution KL460-400 platens 620 x 460, 460 x 300 between columns; Jing-Day JD-LS200T plate 550 x 620, tie bars 675 x 365; Matsuda platen 600 x 600 at 180 t; TYM L6048-3RT tie bars 600 x 680 to 700 x 780 at 150 t | Not published by any of them | Not published by any of them |
| Segmented panel, bonded or moulded in sections | Rema Tip Top Australia (presses); Sikasil and WACKER (adhesive data) | A platen size is not a part size, but Rema's REMAPRESS IVE AIR splicing press is published up to **1600 x 1000 mm**, which takes a 538 mm lap easily. Segment envelopes come from the casting row above: 300 x 300 | Not published. Rema sells the press, not the panel; no shop publishes a rate for bonding cast silicone | Bond data is published: Sikasil SG-20 density 1.36 kg/l, tensile 2.2 MPa, elongation 450 %, tear 7 N/mm. No shop publishes a bonding rate |

Two things this table does not say, and should not:

- A machine platen is not a mould envelope. A 620 x 460 platen can close a 620 x 460 mould, but the
  clamp force and the 25 cm³ shot a supplier publishes for LSR parts are the numbers that bind. Where a
  supplier publishes a max mould, that is the number used here.
- No shop on this list publishes a tooling price or a per-part rate for a silicone panel of this size.
  The rows say "not published" because that is the finding, not because the search stopped early.

**Check against the flat size, per route:**

- Cast in one shot: 538 mm against a 300 mm published envelope. Fails by 238 mm on width and 30 mm on
  height. No Australian shop found publishes an envelope that takes it.
- LSR in one shot: 538 mm against a 300 x 200 mm published mould limit and a 25 cm³ shot. Fails on
  both, and the shot volume would not fill a panel of that area at 3 mm anyway.
- Segments: 538 / 300 = 2 columns, 330 / 300 = 2 rows, so **4 segments per panel, 8 per garment**,
  each 281 x 177 mm flat with a 12 mm lap. Each segment sits inside 300 x 300 with 19 mm to spare on
  width and 123 mm on height.
