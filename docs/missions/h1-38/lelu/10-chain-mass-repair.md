<!-- Saved verbatim by scripts/h1-39/lelu-repair-task.mts on 2026-12-12T19:08:56.475Z.
     Provider: groq/openai/gpt-oss-120b (GROQ_API_KEY_1). Task: chain mass rollup, one bounded repair.
     Her answer is checked in docs/missions/h1-38/VERIFICATION.md section 10; it is not merged into any package. -->

## REPRODUCE
The original specification listed the wire gauge, link inner dimensions, and total chain length but never converted those parameters into a chain mass. Consequently, the bill of materials omitted any mass figure for the copper chain despite its significant contribution to the pendant’s weight.

## EDIT
| P27 | chain mass (total) | 117 | g | derived |
The chain mass of ≈ 117 g is obtained by calculating the volume of each oval link (perimeter ≈ 41.7 mm, cross‑section area ≈ 8.04 mm²) and multiplying by copper density (8.96 g cm⁻³), then multiplying by the rounded link count (39). No body (pendant) mass was previously defined, so the chain mass stands alone.

## TEST
```typescript
import test from 'node:test';
import assert from 'node:assert/strict';

function chainMass(input: {
  d: number;               // wire diameter in mm
  innerLength: number;     // inner major axis in mm
  innerWidth: number;      // inner minor axis in mm
  chainLength: number;     // total chain length in mm
}) {
  const { d, innerLength, innerWidth, chainLength } = input;

  // Outer dimensions
  const outerLength = innerLength + 2 * d;
  const outerWidth = innerWidth + 2 * d;

  // Mean‑path ellipse semi‑axes
  const a = (outerLength - d) / 2;
  const b = (outerWidth - d) / 2;

  // Ramanujan's first approximation for ellipse perimeter
  const h = Math.sqrt((3 * a + b) * (a + 3 * b));
  const perimeter = Math.PI * (3 * (a + b) - h); // mm

  // Cross‑sectional area of the wire
  const area = Math.PI * Math.pow(d / 2, 2); // mm²

  // Volume per link (mm³) → cm³
  const volumeCm3 = (perimeter * area) / 1000;

  // Copper density (g/cm³)
  const density = 8.96;
  const massPerLink = volumeCm3 * density; // g

  // Pitch and link count
  const pitch = outerLength - d; // mm
  const linkCount = Math.round(chainLength / pitch);

  const totalMass = massPerLink * linkCount; // g

  return { mass: totalMass, linkCount };
}

test('chain mass calculation matches expected values', () => {
  const result = chainMass({
    d: 3.2,
    innerLength: 12.0,
    innerWidth: 8.0,
    chainLength: 600,
  });

  // Expected mass ≈ 117.2 g, allow ±1 g tolerance
  assert.ok(Math.abs(result.mass - 117.2) <= 1, `Mass ${result.mass} g not within 1 g of expected`);

  // Expected integer link count (rounded)
  assert.strictEqual(result.linkCount, 39, `Link count ${result.linkCount} is not the expected integer`);
});
```
