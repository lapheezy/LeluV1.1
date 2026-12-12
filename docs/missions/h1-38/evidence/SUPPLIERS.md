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
