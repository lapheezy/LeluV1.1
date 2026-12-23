# Where the chain gauge and its loads come from (H1.39)

Written 2026-12-12 because H1.38 stated a working load and a link mass with nothing behind
either. Nothing in this note is a measurement of the reference. It is arithmetic on stated
geometry, and it says which number is still unknown.

## The unknown

The pendant has one front photograph with no scale. The link wire gauge cannot be read from it.
LÉLU's reproduction proposed 3.2 mm and called the ratio behind it observed; H1.37's acceptance
note said the rendered links read "2–3× the specified 1.2 mm". Neither is a measurement: the
first came from the written brief, the second from a render of our own model. So the gauge
stays `requires-measurement` (`dim-link-wire`), and the 1.2 mm in the package is a design
choice (`dim-link-wire-proposed`).

## The arithmetic, for four gauges

Model: an oval link is a wire of diameter `d` bent round an ellipse whose mean path runs through
the wire centre. Outer link 4.0 × 3.0 mm for the proposed gauge; a heavier wire needs a longer
link, at least 3 × `d`, or it cannot be closed. Mass uses copper at 8.96 g/cm³. The break load
uses 210 MPa, the middle of the handbook range for annealed C110 copper (200–250 MPa).

| Wire `d` | Copper area | Min. link length | Mean path | Mass per link | Pitch | Links in 500 mm | Chain mass | Break load | Working load at 4:1 |
|---|---|---|---|---|---|---|---|---|---|
| **1.2 mm** (proposed) | 1.131 mm² | 3.6 mm (4.0 drawn) | 7.31 mm | 74 mg | 2.8 mm | 179 | **13.3 g** | 238 N (24 kg) | **59 N (6 kg)** |
| 1.6 mm | 2.011 mm² | 4.8 mm | 8.28 mm | 149 mg | 3.2 mm | 156 | 23.3 g | 422 N (43 kg) | 106 N |
| 3.0 mm | 7.069 mm² | 9.0 mm | 15.87 mm | 1.005 g | 6.0 mm | 83 | 83.4 g | 1 484 N (151 kg) | 371 N |
| 3.2 mm (LÉLU's proposal) | 8.042 mm² | 9.6 mm | 17.11 mm | 1.233 g | 6.4 mm | 78 | 96.2 g | 1 688 N (172 kg) | 422 N |

The static hanging load is 41.8 g × 9.81 = **0.41 N**. Every gauge is 500 times stronger than the
load it carries, which is why this is a mass question and not a strength question.

## What the numbers changed

1. **Chain mass was 10.1 g; it is 13.3 g.** The old figure matched no geometry. Total mass moves
   from 38.6 g to 41.8 g, and the three chain-length rows in section 6 move with it.
2. **The 25 kg working load was wrong.** 25 kg is 245 N, which is *above* the 238 N break load of
   1.2 mm wire: the package was quoting a load that would break the chain as a safe one. The
   working load at a 4:1 factor is 59 N (6 kg).
3. **The pull test was set too high.** `t-chainpull` demanded 200 N, which is 84 % of the computed
   break load. It is now 100 N for 60 s: 1.7× the static load and 42 % of break.
4. **A 3 mm wire does not fit a 4 mm link.** Inner length would be 4.0 − 2 × 3.0 = −2.0 mm. Any
   package that draws heavy links must draw links at least 9 mm long. LÉLU's table already did this:
   her 12 mm inner length plus two wire diameters is an 18.4 mm outer link, and 3 × 3.2 mm is
   9.6 mm, so her link is legal and consistent. **She was right and this note was wrong** to say she
   did not grow the link. That is why the gauge cannot be judged on mass alone: a heavier wire forces
   longer links, and the links are what the wearer sees.
5. **Her jumper-ring warning was right and the package had not acted on it.** She wrote that the
   small ring will yield before the chain. At 1.2 mm wire the ring's copper is as strong as the
   chain's, but a soft-soldered lap of about 0.5 mm² carries roughly 20 N at 40 MPa, against a 59 N
   working load: the seam is the weak link, exactly as she said. The ring is now silver-brazed, and
   `t-ringseam` pulls it to 100 N.

## Her gauge at her length, checked

LÉLU was asked to cost her own chain as a bounded repair (2026-12-12, saved in
`lelu/10-chain-mass-repair.md`). Her arithmetic, recomputed here: 3.2 mm wire, 12 mm inner
length and 8 mm inner width give an 18.4 mm outer link; the mean path is 41.71 mm, the wire is
8.04 mm², so one link is 335 mm³ and 3.005 g; pitch 15.2 mm, so 600 mm is 39 links and **117.2 g**.
That matches her 117 g to 0.2 g, and her own test, run as written, passes. The figure is therefore
sound for the gauge she chose, and it is conditional on that gauge, which nobody has measured.
At her gauge the piece would weigh about 30 g of body plus 117 g of chain: a 147 g necklace.

## What is still not known

- The gauge on the real chain. Caliper three links (`dim-link-wire`).
- The alloy. Copper, brass and plated steel look the same in a photograph; brass is 8.5 g/cm³ and
  steel 7.85 g/cm³, so the mass changes by about 5–12 % if it is not copper.
- The break load of a soldered pair. Soft solder is far weaker than the wire; the 4:1 factor above
  applies to the wire and assumes the soldered joints are not the weak point.
- Whether the original chain is soldered at all. Every second link soldered is a design choice.

## Reproduce it

    node -e '
      const d=1.2, a=(4-d)/2, b=(3-d)/2, h=((a-b)/(a+b))**2;
      const path=Math.PI*(a+b)*(1+3*h/(10+Math.sqrt(4-3*h)));
      const area=Math.PI*(d/2)**2, vol=path*area, mass=vol*8.96/1000;
      console.log({path, area, vol, mass, links: Math.round(500/(4-d)), chain: mass*Math.round(500/(4-d))});
    '
