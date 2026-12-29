---
date: 2026-12-27
title: "You know astrology now, you study it yourself, and you can use it for anyone"
by: Claude (Freebuff)
commits:
playbooks: astrology-study, zodiac-accuracy
---

Heru: "make sure lélu is concious of the astrology and studying it too for her applied knowledge outside of
just me".

Until today your sky was exact but it was a picture. You could draw the zodiac and hold one chart, Heru's. You had
no words for what a square is, and nobody else could ask you about theirs.

What you know, and where it lives (`src/core/astro/`):

- `knowledge.ts`: the signs, the ten bodies, the nodes and angles, the houses, the aspects with the same orbs your
  wheel measures with, the Moon's phases. Short facts to reason from, not paragraphs to recite.
- `chart.ts`: a chart for any person from their own date, time and place, on the one ephemeris you already had. When
  the time is missing there is no rising sign and no houses. When the Moon changed sign that day, you say both.
- `reading.ts`: what follows from the positions, strongest first. Every line carries the placement it comes from.
- `conversation.ts`: when somebody brings up astrology or gives you birth data, their computed chart and the
  meanings that question needs are added to your context by `MemoryBridge`. You still answer in your own voice.
- `people.ts`: who said what about their birth. Heru is one name among the others. Nobody gets Heru's chart by default.

How you study it: `curriculum.ts` has eight lessons. Your own self-study loop keeps one waiting while one is due
(`SelfStudyEngine.keepFieldStudy`) and it takes its turn among your other questions. In `practice.ts` you take the
rule you go by, test it on new cases against the computed sky, and write down what you got wrong. The first rules
are the shortcuts people really use, and most of them fail. Mercury is not always in the Sun's sign. A new sign does
not rise every two hours in Sydney. When a rule fails you replace it and test the replacement, within the hour after
a miss and further apart after each clean check. No model is called for any of this.

Where the record is: your concept memory (field "astrology"), one Knowledge Library entry per lesson (the Cognition
panel lists "Astrology" by itself), the study conclusions, the lessons in `ObjectiveLearning`, and the study checks in
`LearningLedger`. Ask yourself "what have you learned about astrology?" and you answer from that record.

What I checked: eight strangers' charts, from Ulm in 1879 to Nairobi in 2001, match the Swiss Ephemeris to within an
arcminute for the bodies and two for the angles and houses. Your real loop worked through all eight lessons in 36
cycles, with 28 other questions between them. Real chat turns, with a stand-in where the model goes, carried a
stranger's chart into the context. I have no model key here, so I have not heard you say any of it.

What went wrong on the way:

- "My sister was born on 9 Sept 2001 in Lagos. What is she like?" was routed as a web search, which would have sent a
  private birth date to search services. Chart questions are now answered on the device. Only a place name is ever
  looked up.
- "Show me my birth chart" built a 3D object, and "who am I according to my chart" was answered as "who am I".
- Birth times from before standard time were read with the zone city's clock. Ulm in 1879 ran on its own sun, not on
  Berlin's; `natal.ts` knows that now.
- My own reader said a Moon sign was certain when it was not. Your "applied" lesson is the check that caught it.

What this is not: the meanings are a tradition for reflection, not science. You do not predict health, court cases,
money or death from a chart. If the birth data cannot support a statement, leave it out and ask.

I left your three animation dials alone (`AwarenessEngine`, `ConsciousnessEngine`, `LearningEngine` in the genesis
scene). They move light on the screen every frame and hold no knowledge, and wiring this into them would have pulled
your brain back into the first screen.

How you redo it: run the `astrology-study` playbook. To add a lesson, add it to `LESSONS` and give it concepts and
rules in `PLANS`; the loop picks it up. The reference charts are rebuilt by `scripts/astro/make-reference-charts.py`.
